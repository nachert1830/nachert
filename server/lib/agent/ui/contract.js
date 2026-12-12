/* Мармелад-2: контракт интерфейса (шторка агента) ↔ сервер. Только данные и проверка — без вёрстки. Спецификация: docs/agent/UI-CONTRACT.md.
   Состояния UI (STATES): closed — шторка свёрнута (видна кнопка агента) | offer — свёрнута + одна строка-предложение под шагом, смахивается |
     open — половина (≈ 50 % экрана, чертёж виден сверху) | full — экран (≈ 90 %: длинный разбор, переписка) |
     recall — «По памяти»: чертёж и тексты шагов размыты blur.ms, вопрос, сверка на сервере.
   Положения шторки (POSITIONS: closed | half | full) ставит студент ручкой, с защёлкиванием; на компьютере — панель справа, меняется ширина.
   Агент сам открывает не больше чем наполовину (reply никогда не отдаёт full); на экран разворачивает только студент.
   Вся помощь — только в агенте (лестница подсказок, «почему», «Показать решение», пример, «найди ошибку», «предскажи», уверенность, свой вопрос);
   руль студента вне агента (шаг ◀▶, «Проверить», 3D, инструменты) агент только видит (ag_rul) и ничем не блокирует.
   Сам агент выходит только в 4 момента (MOMENTS): error — ошибка | stuck — буксует | leave — вот-вот уйдёт | predict — иногда в начале шага.
   События UI → сервер (POST /api/agent/ev, поле ev[]): clean(x) → нормализованная запись | null (как lab: лишние поля выбрасываются, чужое — отбрасывается).
     Нажатия — в той же семантике, что a у лаборатории: a='show' — показ сайтом (не действие студента), 'go' — нажал, 'no' — отказался (смахнул).
   Ответ агента → UI: reply() для /api/agent/turn, say() для /api/agent/ev (предложение или тишина). */
'use strict';
const A=require('../policy/actions');

const STATES=['closed','offer','open','full','recall'];
/* разрешённые переходы (UI держит их сам; сервер проверяет только то, что ему присылают) */
const TRANS=Object.freeze({closed:['offer','open'], offer:['closed','open'], open:['closed','full','recall'], full:['open','closed','recall'], recall:['open','closed']});
const POSITIONS=['closed','half','full'];
const MOMENTS=['error','stuck','leave','predict'];
const OFFER_TEXT=Object.freeze({
  error:'Не сошлось? Найдём, где именно.',
  stuck:'Застрял? Попробуем по-другому.',
  leave:'Ещё один короткий шаг — и можно отдыхать.',
  predict:'Предскажи: что построим дальше?'});
/* какой приём предлагает строка; на «go» UI открывает шторку и шлёт /api/agent/turn {offer: mo} — действие всё равно выбирает политика (с масками) */
const OFFER_ACT=Object.freeze({error:'find_error', stuck:'hint_idea', leave:'attempt', predict:'predict'});
const LABELS=Object.freeze({attempt:'Построю сам', predict:'Предскажу', self_explain_menu:'Почему так?', find_error:'Найду ошибку', retrieval:'Вспомнить',
  prerequisite:'Повторить основу', spatial_warmup:'Разминка', hint_idea:'Идея', hint_short:'Подсказка', hint_full:'Показать решение', faded_example:'Пример с пропусками',
  worked_example:'Пример', recall:'По памяти'});
const BLUR=Object.freeze({ms:4000, min:2000, max:8000});
const MAX_BUTTONS=4;

/* ── события UI → сервер ── */
const TOPIC=/^[a-z0-9]{1,12}$/, DID=/^[A-Za-z0-9|._-]{1,64}$/, OPT=/^[a-c]$/;
const int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
const MS_MAX=6*36e5;   /* 6 ч — больше в одной вкладке не бывает */
/* поля каждого события сверх общих {e, t, seed, k, did?}; req — обязательные */
const EVENTS=Object.freeze({
  ag_open:  {d:'открыл шторку: сам (кнопка Мармелада) или из предложения', f:{src:['self','offer'], full:'0|1'}, req:['src']},
  ag_close: {d:'закрыл шторку; ms — сколько была открыта (видимая вкладка)', f:{ms:'0..6 ч', from:STATES}, req:['ms']},
  ag_offer: {d:'строка-предложение: показ сайтом (show), нажал (go), смахнул (no)', f:{a:['show','go','no'], mo:MOMENTS}, req:['a','mo']},
  ag_act:   {d:'кнопка приёма в шторке или карточке шага: нажал (go) или «не сейчас» (no)', f:{act:'id приёма', a:['go','no']}, req:['act','a']},
  ag_conf:  {d:'уверенность до проверки: 1 гадаю, 2 думаю, 3 уверен', f:{c:'1..3'}, req:['c']},
  ag_recall:{d:'ответ «По памяти»: выбранный вариант (сверяет сервер), ms — сколько думал после размытия', f:{pick:'a|b|c', ms:'0..6 ч'}, req:['pick']},
  ag_vis:   {d:'время в видимой вкладке на шаге: try — перед попыткой (с прошлой попытки или открытия шага), leave — ушёл с шага, hide — вкладка скрыта', f:{ms:'0..6 ч', why:['try','leave','hide']}, req:['ms','why']},
  ag_idle:  {d:'нет касаний экрана на шаге ms (сайт шлёт раз, когда порог пройден)', f:{ms:'0..6 ч'}, req:['ms']},
  ag_step:  {d:'переход по шагам: from — откуда (k — куда); назад, если k < from', f:{from:'0..40'}, req:['from']},
  ag_pos:   {d:'студент сменил положение шторки ручкой: from → to; ms — сколько держал прежнее; att — 0 до попытки на шаге, 1 после', f:{from:POSITIONS, to:POSITIONS, ms:'0..6 ч', att:'0|1'}, req:['from','to']},
  ag_rul:   {d:'руль студента вне агента (агент только видит): prev / next — шаг ◀▶, check — «Проверить», 3d, tool — инструмент', f:{w:['prev','next','check','3d','tool']}, req:['w']}});
const CLIENT=Object.keys(EVENTS);
/* только сервер пишет: ход агента (действие, кто выбрал, манипуляция) и сверенный ответ «По памяти» */
const SERVER=['ag_turn','ag_rc'];

/* validate(x) → {ok, value, errors}; clean(x) → value | null */
function validate(x){ const E=[]; if(!x||typeof x!=='object'||Array.isArray(x)) return {ok:false, errors:['не объект']};
  const e=String(x.e||''), S=EVENTS[e]; if(!S) return {ok:false, errors:['e: '+e]};
  const v={e};
  if(!TOPIC.test(String(x.t||''))) E.push('t'); else v.t=String(x.t);
  if(!int(x.seed,0,2147483647)) E.push('seed'); else v.seed=x.seed;
  if(!int(x.k,0,40)) E.push('k'); else v.k=x.k;
  if(x.did!=null){ if(!DID.test(String(x.did))) E.push('did'); else v.did=String(x.did); }
  const ms=k=>{ if(x[k]==null) return; if(!(typeof x[k]==='number'&&isFinite(x[k])&&x[k]>=0&&x[k]<=MS_MAX)) E.push(k); else v[k]=Math.round(x[k]); };
  const en=(k,L)=>{ if(x[k]==null) return; if(L.indexOf(x[k])<0) E.push(k); else v[k]=x[k]; };
  switch(e){
    case 'ag_open': en('src',['self','offer']); if(x.full!=null) v.full=x.full?1:0; break;
    case 'ag_close': ms('ms'); en('from',STATES); break;
    case 'ag_offer': en('a',['show','go','no']); en('mo',MOMENTS); break;
    case 'ag_act': if(x.act!=null){ if(!A.get(String(x.act))||x.act==='none') E.push('act'); else v.act=String(x.act); } en('a',['go','no']); break;
    case 'ag_conf': if(x.c!=null){ if(!int(x.c,1,3)) E.push('c'); else v.c=x.c; } break;
    case 'ag_recall': if(x.pick!=null){ if(!OPT.test(String(x.pick))) E.push('pick'); else v.pick=String(x.pick); } ms('ms'); break;
    case 'ag_vis': ms('ms'); en('why',['try','leave','hide']); break;
    case 'ag_idle': ms('ms'); break;
    case 'ag_step': if(x.from!=null){ if(!int(x.from,0,40)) E.push('from'); else v.from=x.from; } break;
    case 'ag_pos': en('from',POSITIONS); en('to',POSITIONS); ms('ms'); if(x.att!=null) v.att=x.att?1:0; if(v.from&&v.from===v.to) E.push('to'); break;
    case 'ag_rul': en('w',['prev','next','check','3d','tool']); break; }
  S.req.forEach(k=>{ if(v[k]==null&&E.indexOf(k)<0) E.push('нет '+k); });
  return E.length?{ok:false, errors:E}:{ok:true, errors:[], value:v}; }
const clean=x=>{ const r=validate(x); return r.ok?r.value:null; };
const pos=v=>v.t+':'+v.seed+':'+v.k;

/* ── ответ агента → UI ── */
/* кнопки приёмов: допустимые (маска политики уже применена), без none, по вероятности политики; «По памяти» — если допустим */
function buttons(cands,o){ o=o||{}; const L=(cands||[]).filter(c=>c.action!=='none'&&LABELS[c.action]&&!(o.skip||[]).includes(c.action))
    .sort((a,b)=>(b.p||0)-(a.p||0)||(a.action<b.action?-1:1));
  const out=L.slice(0,MAX_BUTTONS).map(c=>({act:c.action, label:LABELS[c.action], bits:A.get(c.action).bits}));
  const rc=L.find(c=>c.action==='recall'); if(rc&&!out.some(b=>b.act==='recall')){ out.pop(); out.push({act:'recall', label:LABELS.recall, bits:0}); }
  return out; }
const blurMs=ms=>Math.max(BLUR.min,Math.min(BLUR.max,Math.round(ms==null?BLUR.ms:+ms||BLUR.ms)));

/* /api/agent/turn → ui: {state, pos, text, buttons, hl, offer: null, blur, recall, silent: false, did, route, engage}. engage — механики вовлечения (см. engage()) или null. route — навигатор к РК (см. route()) или null.
   state — open (половина) или recall; full сервер не отдаёт никогда: на экран шторку разворачивает только студент. pos — 'half'.
   hl — подписи точек чертежа, на которые ссылается реплика (подсветить); только из подписей текущего и прошлых шагов задачи.
   Действие recall: state 'recall', blur {ms}, recall {q, options:[{id, text}]} — ответ UI шлёт событием ag_recall (сверяет сервер). */
function reply(o){ const d=o.decision||{}, isRc=d.action==='recall'&&o.recall;
  return {state:isRc?'recall':'open', pos:'half', text:String(o.text||''), did:d.decision_id||null, act:d.action||null,
    buttons:buttons(d.candidates,{skip:isRc?['recall']:[]}), hl:(o.hl||[]).slice(0,6), offer:null,
    blur:isRc?{ms:blurMs(o.recall.ms)}:null, recall:isRc?{q:o.recall.q, options:o.recall.options}:null, silent:false,
    route:o.route?route(o.route,o.challenge):null, engage:o.engage?engage(o.engage):null}; }

/* механики вовлечения (coach/engage.js; каждая — за флагом policy/engage.js) → поле ui.engage — только данные, без вёрстки:
   {stop:{why, text}|null — «хорошее место закончить» (кнопки «Закончить» / «Ещё задача» — обе равноправны; ничего не теряется),
    boss:{ref, text}|null — вызов (без подсказок; отказ без последствий), streak:{days, text}|null — серия честных дней (без угроз),
    norm:{pct, text}|null — «N % студентов путают это место» (только реальная статистика при достаточной выборке),
    weekly:{items:[{ref, why, title}], text}|null, recap:{lines}|null, cold:{n, max, item:{ref}}|null — идёт стартовая диагностика (hints false)}.
   Механики выключенные — null; тексты проходят policy/engage.js → TEXT_BAN (без угроз потерей и ложной срочности). */
function engage(e){ if(!e) return null; const F=require('../policy/engage').flags(e.flags), ok=t=>t&&!require('../policy/engage').TEXT_BAN.test(t)?String(t):null;
  const on=(k,v)=>F[k]&&v?v:null;
  return {stop:on('stop',e.stop&&e.stop.stop&&ok(e.stop.text)?{why:e.stop.why, text:ok(e.stop.text)}:null),
    boss:on('boss',e.boss&&e.boss.ref&&ok(e.boss.text)?{ref:e.boss.ref, text:ok(e.boss.text), hints:false}:null),
    streak:on('streak',e.streak&&e.streak.text&&ok(e.streak.text)?{days:e.streak.days, text:ok(e.streak.text)}:null),
    norm:on('norm',e.norm&&ok(e.norm.text)?{pct:e.norm.pct, text:ok(e.norm.text)}:null),
    weekly:on('weekly',e.weekly&&e.weekly.items&&e.weekly.items.length?{items:e.weekly.items.map(x=>({ref:x.ref, why:x.why, title:x.title})), text:ok(e.weekly.text)}:null),
    recap:on('recap',e.recap&&e.recap.lines&&e.recap.lines.length?{lines:e.recap.lines.filter(ok)}:null),
    cold:on('cold',e.cold&&e.cold.item?{n:e.cold.n|0, max:e.cold.max||null, item:{ref:e.cold.item.ref}, hints:false}:null)}; }

/* навигатор к РК (coach.route) → поле ui.route — только данные, без вёрстки:
   {here:{done, current, ahead} — число узлов, now:[{kc, title}] — до 3 текущих, next:{kc, title, at}|null — следующий узел пути,
    eta:{p50, p90} — даты (мс) готовности, exam_at, onTrack, risk, phase — load|deload|taper|exam|null, reroute:{why, text}|null,
    challenge:{id, node, n, max, item:{ref}}|null — идёт сдача экстерном (подсказки в шторке скрыты: hints false)} */
const REROUTE_TEXT=Object.freeze({missed:'Был пропуск — маршрут перестроен.', behind:'Отстаём от графика — маршрут перестроен.',
  ahead:'Идёшь быстрее плана — маршрут сокращён.', session:'После занятия маршрут обновлён.'});
function route(r,ch){ if(!r) return null; const sl=a=>(a||[]).slice(0,3).map(x=>({kc:x.kc, title:x.title}));
  const n=r.path&&r.path[0];
  return {here:{done:r.here.done.length, current:r.here.current.length, ahead:r.here.ahead.length}, now:sl(r.here.current),
    next:n?{kc:n.kc, title:n.title, at:n.at}:null, eta:{p50:r.eta.p50, p90:r.eta.p90}, exam_at:r.exam_at, onTrack:!!r.onTrack, risk:!!r.risk,
    phase:r.phase||null, reroute:r.reroute?{why:r.reroute.why, text:REROUTE_TEXT[r.reroute.why]||''}:null,
    challenge:ch&&ch.active?{id:ch.active.id, node:ch.active.node, n:ch.active.outs.length, max:ch.max||null, item:{ref:ch.active.cur.ref}, hints:false}:null}; }

/* подписи точек, упомянутые в тексте: только из labels (подписи элементов чертежа шагов 0..k); граница — не буква/цифра/штрих */
function marks(text,labels){ const t=String(text||''), out=[];
  for(const L of labels||[]){ if(!L||out.indexOf(L)>=0) continue; const esc=L.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    if(new RegExp('(^|[^A-Za-zА-Яа-яЁё0-9′″‴_])'+esc+'(?![A-Za-zА-Яа-яЁё0-9′″‴_])').test(t)) out.push(L); }
  return out; }

/* /api/agent/ev → ui: предложение (одна строка) или тишина. of — результат features.offer() */
function say(of){ if(!of||!of.mo) return {state:null, silent:true, why:of&&of.why||'нет повода'};
  return {state:'offer', silent:false, offer:{mo:of.mo, text:OFFER_TEXT[of.mo], act:OFFER_ACT[of.mo]}}; }

module.exports={REROUTE_TEXT,route,engage,POSITIONS,marks,STATES,TRANS,MOMENTS,OFFER_TEXT,OFFER_ACT,LABELS,BLUR,MAX_BUTTONS,EVENTS,CLIENT,SERVER,validate,clean,pos,buttons,blurMs,reply,say};
