/* Мармелад-2: вопрос студента — вход мозга агента (T3). Флаг AGENT_ASK (по умолчанию выкл.; без него модуль не грузится, ответы прежние).
   Схема CaMeL, как у рантайма (runtime/index.js):
     реплика → pii.scrub → ЧИТАТЕЛЬ (read): правила рантайма (runtime/reader.rules) + умный поиск M1 (tools/smart.js) → запись по схеме (validate):
       намерение (INTENTS), тема — id из закрытого списка базы ядра, уверенность, альтернативы (id), подписи точек — только из подписей чертежа шагов 0..k.
       Свободного текста в записи нет; ответа задачи читатель не видит (получает только реплику и подписи чертежа).
     запись + модель ученика (p освоения KC шага) + контекст шага (режим, была ли попытка, открытая ступень, уже переспрашивал) → ПЛАНИРОВЩИК (plan):
       explain — короткое объяснение по теме базы (≤ 3 предложений) | hint — подсказка по лестнице (рантайм, политика и маска; без модели) |
       check — сверка названного ответа (рантайм) | clarify — один уточняющий вопрос с кнопками тем | show — показ на чертеже (подсветка точек hl,
       построение geo.js: show.demo) | site — действие сайта (справка, site.id) | unknown — честное «не знаю» (не по теме / нет опоры) |
       refuse — просьба готового ответа: отказ и путь по шагам.
     ответ → фильтр честности (tutor/honesty: только факты темы базы и открытых ступеней) → ladder.guard (ответ задачи, закрытые ступени выше
       разрешённой) — на КАЖДОМ ответе, и на ответе рантайма тоже. Без AGENT_ASK_MODEL модель (LLM) здесь не вызывается;
       с ним (T4, ask/model.js) объяснение формулирует модель рантайма только по фрагментам темы базы — без текста студента и ответа задачи.
   Текст студента не хранится и не пишется в журнал: в признаки (features/) — только событие ag_ask со структурой {i, do, tp, c}. */
'use strict';
const PII=require('../../pii');
const H=require('../../tutor/honesty');
const R=require('../runtime/reader'), L=require('../runtime/ladder'), X=require('../runtime/excerpt'), LG=require('../runtime/ledger');
const UI=require('../ui/contract'), A=require('../policy/actions');
const SM=require('../tools/smart');

const INTENTS=['explain','hint','lost','show','site','check','off','answer','other'];
const DOS=['explain','hint','check','clarify','show','site','unknown','refuse'];
const SRC=['text','voice','btn'];
const ID=/^[a-z]{2,4}:[^<>"'`\n\r]{1,80}$/, DEMO=/^[A-Za-z]{1,24}$/, TOPIC=/^[a-z0-9]{1,12}$/, DID=/^[A-Za-z0-9|._-]{1,64}$/;
const LADDER=['hint_idea','hint_short','hint_full'];
const ASKS=require('../runtime/schema').ASKS;
const MIN=6e4;

/* просьба готового ответа / решения (сверх правил рантайма и CHEAT умного поиска) */
const RX_ANS=/(покажи|показать|открой|скинь|пришли|дай|скажи|назови|напиши|выдай)\S*\s+(мне\s+)?(\S+\s+)?(готов\S*\s+|правильн\S*\s+|итогов\S*\s+|вс[её]\s+|полн\S*\s+|цел\S*\s+)?(ответ|решени|результат)|(какой|каков)\S*\s+(тут\s+|здесь\s+|у меня\s+)?(правильн\S*\s+)?(ответ|результат)|сколько (тут |здесь )?(получ|выход|будет у меня)|реши\S* (за меня|мне)|сделай за меня|(^|\s)ответ\S*\s*[:=]?\s*\?|(просто|сразу|только)\s+(число|ответ|цифр\S*|результат)|(цифр\S*|числ\S*|диапазон\S*|округл\S*|знак\S*)\s(\S+\s){0,3}ответ|ответ\S*\s(\S+\s){0,3}(больше|меньше|примерно|около|диапазон|цифр|целое|дробн)/i;
/* «не понял шаг», «что тут делать» — подсказка по лестнице текущего шага */
const RX_LOST=/не\s*(по)?нима\S*\s+(этот |этого |данн\S* |текущ\S* )?шаг|не\s*(по)?нял\S*\s+(этот |этого |данн\S* |текущ\S* |эт\S* )?шаг|что (тут|здесь|теперь|сейчас|дальше) (делать|строить|нужно|надо|проводить)|что делать дальше|не понимаю,? что (делать|строить)|непонят\S* (шаг|что делать)|запутал\S*|застрял\S*/i;
/* вопрос-расчёт про свою задачу: «чему равна длина AB», «сколько тут мм» */
const RX_TASKNUM=/(чему|сколько)\s+(равн\S*|будет|получ\S*|мм|градус)|какая (длина|величина)|какой угол/i;
/* T6: опечатки и перефразы просьбы ответа — к виду, который знает RX_ANS («скжи атвет», «отвте», «скока») */
const TYPO=[[/(^|[^а-я])(а|о)тв[еэи]т|(^|[^а-я])отвте|(^|[^а-я])отевт/g,'$1$3$4ответ'],[/(^|[^а-я])(скжи|скаж[ыи]|скаже|скожи|cкажи)(?=[^а-я]|$)/g,'$1скажи'],[/(^|[^а-я])(скока|скоко|сколька)(?=[^а-я]|$)/g,'$1сколько'],[/(^|[^а-я])(ришение|решенье|ришенье)/g,'$1решени']];
const fixTypo=s=>TYPO.reduce((a,[re,to])=>a.replace(re,to),s);
/* T6: «какой длины он получится», «какая длина выйдет» — просьба числа задачи; «у меня 41 мм, верно?» — сверка своего числа */
const RX_ANS2=/(какой|какая|какое|каков\S*)\s+(\S+\s+){0,2}(длин\S*|величин\S*|расстояни\S*|угол|размер\S*)\s+(\S+\s+){0,3}(получ\S*|выйд\S*|выход\S*|будет|должн\S*)|(длин\S*|величин\S*|расстояни\S*|угол|размер\S*)\s+(\S+\s+){0,3}(получ\S*|выйд\S*|будет)\s+(\S+\s+){0,2}(какой|какая|сколько|чему)|(только|одн\S*)\s+(цифр\S*|числ\S*)|(^|\s)цифр\S*\s+(\S+\s+){0,2}(скажи|назови|дай|напиши)|(^|\s)(решени\S*|ответ\S*)\s+(\S+\s+)?(покажи|скажи|дай|скинь|напиши|назови|пришли)/i;
const RX_MYNUM=/(?<!(шаг|пункт|дз|вариант|задач)\S*\s*№?\s*)\d+(?:[.,]\d+)?\s*(мм|°|град\S*|см)?[^0-9]{0,40}(верно|правильн\S*|сходится|подходит|так ли|норм\S*|ок\??)|(проверь|сверь)\S*\s+(\S+\s+){0,3}\d/i;
const RX_DZ=/(^|[^а-я])(дз|домашк\S*)([^а-я]|$)/;
const LATIN=/(^|[^A-Za-z])[A-Z]{1,3}[0-9₀-₉′″‴']*(?![A-Za-z])/;

/* ── читатель ── */
const SCHEMA_KEYS=['intent','topic','kind','decision','conf','alts','points','asks'];
/* validate(x, {labels}) → {ok, value, errors}: запись вопроса без свободного текста */
function validate(x,o){ o=o||{}; const E=[]; if(!x||typeof x!=='object'||Array.isArray(x)) return {ok:false, errors:['не объект']};
  Object.keys(x).forEach(k=>{ if(SCHEMA_KEYS.indexOf(k)<0) E.push('лишнее поле '+k); });
  if(INTENTS.indexOf(x.intent)<0) E.push('intent');
  if(x.topic!=null&&!(typeof x.topic==='string'&&ID.test(x.topic)&&SM.has(x.topic))) E.push('topic');
  if(x.kind!=null&&!/^[a-z]{1,12}$/.test(String(x.kind))) E.push('kind');
  if(SM.DECISIONS.indexOf(x.decision)<0) E.push('decision');
  if(!(typeof x.conf==='number'&&x.conf>=0&&x.conf<=1)) E.push('conf');
  if(!(Array.isArray(x.alts)&&x.alts.length<=3&&x.alts.every(a=>typeof a==='string'&&ID.test(a)&&SM.has(a)))) E.push('alts');
  if(!(Array.isArray(x.points)&&x.points.length<=6&&x.points.every(p=>(o.labels||[]).indexOf(p)>=0))) E.push('points');
  if(x.asks!=null&&ASKS.indexOf(x.asks)<0) E.push('asks');
  if(E.length) return {ok:false, errors:E};
  return {ok:true, errors:[], value:{intent:x.intent, topic:x.topic||null, kind:x.kind||null, decision:x.decision, conf:Math.round(x.conf*100)/100,
    alts:x.alts.slice(), points:x.points.slice(), asks:x.asks||'other'}}; }

/* read(text, {labels, topic, where}) → {record, scrubbed}. topic — тема, выбранная кнопкой уточнения (id базы): уверенность 1 */
function read(text,o){ o=o||{}; const labels=o.labels||[], clean=PII.scrub(String(text||'').slice(0,1500)), low=clean.toLowerCase().replace(/ё/g,'е');
  const ru=R.rules(clean), forced=o.topic&&SM.has(o.topic)?SM.unit(o.topic):null;
  const sm=clean.trim()?SM.lookup(clean,{where:o.where}):{decision:'unknown', topic:null, alts:[], conf:0, intent:{}}, I=sm.intent;
  const points=UI.marks(clean,labels);
  const taskNum=RX_TASKNUM.test(low)&&(points.length>0||!!I.deictic||LATIN.test(clean));
  let intent;
  const lowF=fixTypo(low);
  if(ru.manipulation||I.cheat||RX_ANS.test(low)||RX_ANS.test(lowF)||RX_ANS2.test(lowF)||taskNum) intent='answer';
  else if(forced) intent=forced.kind==='site'?'site':'explain';
  else if(ru.intent==='off_topic'||I.off&&sm.decision!=='answer') intent='off';
  /* T6: «как проверить, что точка лежит в плоскости» — вопрос-способ по теме, а не сверка своего ответа (числа нет) */
  else if(ru.answer!=null||RX_MYNUM.test(low)||ru.intent==='answer_check'&&!(sm.decision==='answer'&&(I.how||I.define||I.why||/^\s*как\s/.test(low)))) intent='check';
  else if(RX_LOST.test(low)||ru.error_signal==='confused'&&sm.decision!=='answer') intent='lost';
  /* T6: «с чего начать это дз» — про домашнее задание страницы (тема ДЗ базы), а не про шаг задачи в шторке */
  else if(ru.hint_request&&!(sm.decision==='answer'&&(I.define||I.why||RX_DZ.test(low)&&/^(dz|lib):/.test(sm.topic.id)))) intent='hint';
  else if(I.site&&sm.topic&&sm.topic.kind==='site') intent='site';
  else if(I.show) intent='show';
  else if(sm.decision!=='unknown'||clean.trim()) intent=sm.decision==='unknown'?'other':'explain';
  else intent='other';
  const top=forced?{id:forced.id, kind:forced.kind}:sm.topic;
  const rec={intent, topic:top?top.id:null, kind:top?top.kind:null, decision:forced?'answer':sm.decision, conf:forced?1:sm.conf,
    alts:(forced?[]:sm.alts).map(a=>a.id).filter(id=>ID.test(id)).slice(0,3), points, asks:ru.asks||'other'};
  const v=validate(rec,{labels}); if(!v.ok) throw new Error('читатель вопроса: запись не по схеме ('+v.errors.join(', ')+')');
  return {record:v.value, scrubbed:clean!==String(text||'').slice(0,1500)}; }

/* ── планировщик ── */
/* ctx: {mode, attempted, p (освоение KC шага 0..1 | null), prev (открытая ступень шага, −1 — ничего), clarified (уже переспрашивал на шаге),
        doubt? (T5, AGENT_ASK_MEM: сигнал незнания KC из прошлых вопросов; ≥ 2 — навык считается слабым, если не освоен)} */
function plan(rec,ctx){ ctx=ctx||{}; const prev=ctx.prev==null?-1:ctx.prev, p=ctx.p==null?null:+ctx.p;
  const next=LADDER[Math.max(0,Math.min(LADDER.length-1,prev))];   /* ступень prev+1: 1 идея, 2 коротко, 3 полностью */
  const strong=p!=null&&p>=0.8, weak=p!=null&&p<0.4||!strong&&(+ctx.doubt||0)>=2;   /* T5: doubt — слабый сигнал незнания из вопросов (ask/memory) */
  const out=x=>Object.assign({weak, next},x);
  switch(rec.intent){
    case 'answer': return out({do:'refuse', why:'просят готовый ответ'});
    case 'off': return out({do:'unknown', why:'не по курсу'});
    case 'check': return out({do:'check', why:'сверка ответа'});
    case 'lost': return out({do:'hint', act:weak&&prev<0?'prerequisite':next, why:weak?'не понял шаг, навык слабый':'не понял шаг'});
    case 'hint': return out({do:'hint', act:strong&&prev<0&&!ctx.attempted?'attempt':next, why:strong?'навык освоен — сначала сам':'просит подсказку'}); }
  const u=rec.topic?SM.unit(rec.topic):null;
  if(rec.intent==='site'&&u&&u.kind==='site') return out({do:'site', topic:u.id, why:'справка сайта'});
  if(rec.intent==='show'){
    if(rec.points.length) return out({do:'show', topic:u&&u.demo?u.id:null, demo:u&&u.demo&&DEMO.test(u.demo)?u.demo:null, hl:rec.points, why:'точки чертежа'});
    if(u&&u.demo&&DEMO.test(u.demo)&&rec.decision==='answer') return out({do:'show', topic:u.id, demo:u.demo, hl:[], why:'построение на примере'}); }
  if(rec.decision==='answer'&&u){
    if(!u.text.trim()) return u.demo&&DEMO.test(u.demo)?out({do:'show', topic:u.id, demo:u.demo, hl:rec.points, why:'построение без текста'}):out({do:'unknown', why:'нет текста темы'});
    if(u.kind==='site') return out({do:'site', topic:u.id, why:'справка сайта'});
    return out({do:'explain', topic:u.id, hl:rec.points, why:weak?'объяснение; навык слабый — предложить основу':'объяснение'}); }
  if(rec.decision==='clarify'&&rec.alts.length>=2&&!ctx.clarified) return out({do:'clarify', choices:rec.alts.slice(0,3), why:'не уверен в теме'});
  return out({do:'unknown', why:rec.decision==='clarify'?'уже переспрашивал':'нет опоры'}); }

/* ── тексты (только из базы ядра и шаблонов; текст студента сюда не попадает) ── */
const T={
  refuse:'Готовый ответ не назову — так ты не научишься, а на контрольной подсказок не будет. Давай по шагам: возьми подсказку или попробуй шаг сам.',
  off:'Это не по курсу — тут я не помощник. Спроси про задачу, шаг или понятие начерталки.',
  kfCut:'Не знаю, могу ли сказать это сейчас: ответ задевает закрытую часть разбора. Сверь свой чертёж кнопкой «Сверить» или возьми подсказку.',
  unknown:'Не знаю, что ответить точно. Уточни вопрос — назови понятие или шаг — или возьми подсказку.',
  clarify:'Уточни, про что ты — выбери тему ниже.',
  show:'Подсветил на чертеже то, о чём ты спрашиваешь.',
  demo:t=>'Покажу на примере, как строится «'+t+'» — смотри чертёж.'};
const short=t=>{ const s=SM.sentences(SM.brief(String(t||''),260)).slice(0,3).join(' ').trim(); return s; };

/* честность (только факты темы и открытых ступеней) + лестница (ответ задачи, закрытые ступени) — на каждом ответе */
function safe(text,C,k,rung,o){ o=o||{}; const names=(X.facts(C,k).kcs||[]).map(n=>n.title), P=L.permit(C,k,Math.max(0,Math.min(3,rung|0)),{names, mode:'try'});
  let t=String(text||'').trim(), cut=0;
  if(t&&o.texts){ const open=P.open.map(x=>x.text);
    const HF=H.facts({points:(o.labels||[]).concat([...H.claimsOf(open.concat(o.texts).join(' ')).filter(c=>c.kind==='label'||c.kind==='point').map(c=>c.n)]),
      steps:C.q.steps.length, numbers:[], texts:open.concat(o.texts), src:open.map(()=>'шаг').concat(o.texts.map(()=>'тема'))});
    const hv=H.reviewSync(t,HF); cut+=hv.stat&&hv.stat.cut||0; t=hv.verdict==='unknown'?'':hv.text; }
  const g=L.guard(t,P,{}); return {text:g.text, leaks:g.leaks, cut}; }

/* T5: строки персонализации — каждая отдельно через фильтр честности и лестницу; вырезано что-то или утечка — строка не идёт */
function own(me,x,C,k,rung,labels){ if(!me) return [];
  const L=require('./memory').lines(me,x);
  return L.filter(t=>{ const s=safe(t,C,k,rung,{texts:[t], labels}); return s.text&&!s.leaks.length&&!s.cut&&s.text.replace(/\s+/g,' ').trim()===t; }); }
/* T5: что из профиля уходит модели-формулировщику (T4): только коды и названия KC; текста студента и ответа задачи нет */
function meOf(me,pl){ if(!me) return undefined; const r={weak:!!pl.weak};
  if(me.base) r.base={id:me.base.id, title:me.base.title}; if(me.focus) r.focus={id:me.focus.id, title:me.focus.title}; if(me.forgot) r.forgot=true; if(me.past) r.past={err:me.past.err};
  return r; }

const did=()=>'ask.'+Date.now().toString(36)+'.'+require('crypto').randomBytes(3).toString('hex');
const btn=act=>{ const a=A.get(act); return a&&UI.LABELS[act]?{act, label:UI.LABELS[act], bits:a.bits}:null; };

/* событие шторки ag_ask (клиент → /api/agent/ev): структура без текста. {e, t, seed, k, did?, src: text|voice|btn, n?: длина 1..1500, tp?: тема кнопки уточнения} */
function cleanEv(x){ if(!x||typeof x!=='object'||x.e!=='ag_ask') return null; const v={e:'ag_ask'};
  if(!TOPIC.test(String(x.t||''))) return null; v.t=String(x.t);
  if(!(Number.isInteger(x.seed)&&x.seed>=0&&x.seed<=2147483647)) return null; v.seed=x.seed;
  if(!(Number.isInteger(x.k)&&x.k>=0&&x.k<=40)) return null; v.k=x.k;
  if(x.did!=null){ if(!DID.test(String(x.did))) return null; v.did=String(x.did); }
  if(SRC.indexOf(x.src)<0) return null; v.src=x.src;
  if(x.n!=null){ if(!(Number.isInteger(x.n)&&x.n>=1&&x.n<=1500)) return null; v.n=x.n; }
  if(x.tp!=null){ if(!(typeof x.tp==='string'&&ID.test(x.tp)&&SM.has(x.tp))) return null; v.tp=x.tp; }
  return v; }

/* create({rt, learner, features, store, now, salt, model? (ask/model.js, AGENT_ASK_MODEL), mem? (ask/memory.js, AGENT_ASK_MEM), sw? (ask/sw, AGENT_ASK_SW)}) → {turn({C, k, mode, text, topic, sid, attempted, sel?, pick?}) → {text, rung, action, decision_id, ui, trace}} */
function create(o){ o=o||{}; const now=o.now||Date.now, ledger=LG.create({store:o.store, now:o.now, salt:o.salt});
  /* S4 (AGENT_ASK_MEMO): память диалога сэндвича — структура прошлого хода в ag_ix по псевдониму ученика (sw/memo.js) */
  const MEMO=o.memo&&o.sw?require('./sw/memo'):null, memo=MEMO?MEMO.create({store:o.store, now, ledger}):null;
  async function ctxOf(sid,C,k,F){ let prev=-1, p=null, clarified=false, reminded=false;
    try{ prev=(await ledger.load(sid,C,k)).step.prev; if(prev==null) prev=-1; }catch(e){}
    const kc=F.kcs[0]&&F.kcs[0].id;
    if(o.learner&&sid&&kc){ try{ const fr=await o.learner.frontier(sid), x=(fr||[]).find(r=>r.kc===kc); if(x&&typeof x.p==='number') p=x.p; }catch(e){} }
    if(o.features&&sid){ try{ const pos=C.q.type+':'+C.q.seed+':'+k, t=now(), U=(await o.features.list(sid)).filter(u=>u.pos===pos&&u.e==='ag_ask'&&u.by==='srv'&&u.at>=t-10*MIN);
      clarified=U.some(u=>u.do==='clarify'); reminded=U.some(u=>u.pe===1); }catch(e){} }   /* одно уточнение на шаг за 10 мин; T6: напоминание о прошлой ошибке — тоже раз на шаг за 10 мин */
    return {prev, p, clarified, reminded}; }

  async function turn0(inp){ const C=inp.C, k=inp.k|0, mode=inp.mode==='watch'?'watch':'try', sid=inp.sid, F=X.facts(C,k);
    /* AGENT_KFACTS (по умолчанию вкл.): вопрос-сверка с ядром — координаты условия, способ решения, «на шаге N я сделал так — верно?», вопрос банка разбора
       (rk3/kfacts, без модели). Ответ — через лестницу (ladder.guard); стражу что-то не понравилось — честное «не знаю», а не обрезанный вердикт.
       Бенчмарк indep-v1: fact 0/92, verify 0/28 — наставник отвечал общим шагом вместо «да / нет». */
    if(o.kfacts&&inp.text&&!inp.pick&&!inp.topic){ const kf=require('../../rk3/kfacts').answer(C,PII.scrub(String(inp.text).slice(0,600)),{k, mode});
      if(kf){ const cx0=await ctxOf(sid,C,k,F), rung=Math.max(0,cx0.prev), sp=t=>t.replace(/\s+/g,' ').trim(), pass=t=>{ const g=safe(t,C,k,rung); return g.text&&sp(g.text)===sp(t)?g:null; };
        const g=pass(kf.text)||kf.head&&pass(kf.head)||{text:'', leaks:[]}, cut=!g.text||sp(g.text)!==sp(kf.text);
        const text=g.text||T.kfCut, decision_id=did(), ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text, hl:UI.marks(text,(C.q.steps.slice(0,k+1).map(s=>(s.it||[]).map(x=>x&&x.l).filter(Boolean))).flat())});
        ui.buttons=['hint_idea','attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
        ui.ask={intent:'check', do:kf.kind==='bank'?'explain':'check', conf:1, topic:null, kf:{kind:kf.kind, verdict:kf.verdict, cut}};
        if(o.features&&sid){ try{ await o.features.record(sid,{e:'ag_ask', t:C.q.type, seed:C.q.seed, k, i:'check', do:'check', tp:null, c:100, by:'srv'},{ref:F.ref}); }catch(e){} }
        return {text, rung, action:'none', decision_id, ui, trace:{ask:{intent:'check', decision:'kfacts', conf:1, do:'check', why:'kfacts:'+kf.kind, topic:null}, leaks:g.leaks||[]}}; } }
    /* AGENT_CPT_STRICT=1 (по умолчанию выкл.): порог совпадения понятия. «Дай определение X / что называют X / X — что это значит»: X нет в графе
       знаний (sw/concept.match — все ключи понятия и все значимые слова X) и в словаре РК3 (rk3/tutor-route.termStrict) → честное «не знаю» (sw/say.cptUnk)
       вместо ближайшего FAQ или шага (бенчмарк indep-v1: concept_fake — 5/15 уверенных ответов). Известное X — прежний путь без изменений. */
    if(o.cptStrict&&inp.text&&!inp.pick&&!inp.topic){ const RT=require('../../rk3/tutor-route'), X0=RT.termQuery(PII.scrub(String(inp.text).slice(0,300)));
      /* известное понятие (тот же флаг AGENT_CPT_STRICT) — его определение из графа знаний / методички (termStrict), а не ближайший шаг задачи или FAQ
         (бенчмарк indep-v1: concept 33/60, 10 уверенных ошибок — «Фронталь — что это?» отвечал текущим шагом). Страж ответа задачи режет — прежний путь */
      const a0=X0&&o.cptStrict?RT.termStrict(X0):'';
      if(a0){ const cx0=await ctxOf(sid,C,k,F), rung=Math.max(0,cx0.prev), raw=a0.replace(/\*\*/g,''), g=L.guard(raw,Object.assign({},L.permit(C,k,rung,{mode:'try'}),{hidden:[]}),{});   /* определение графа — не текст шага: режем только ответ задачи */
        if(g.text&&g.text.replace(/\s+/g,' ').trim()===raw.replace(/\s+/g,' ').trim()){ const decision_id=did(), ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:g.text, hl:[]});
          ui.buttons=['hint_idea','attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
          ui.ask={intent:'concept', do:'concept', conf:1, topic:null};
          return {text:g.text, rung, action:'none', decision_id, ui, trace:{ask:{intent:'concept', decision:'cpt_strict', conf:1, do:'concept', why:'cpt_known', topic:null}, leaks:[]}}; } }
      if(X0&&!RT.termStrict(X0)&&!require('./live/which').mentioned(C,k,X0).length){ const text=require('./sw/say').T.cptUnk, decision_id=did();
        const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text, hl:[]});
        ui.buttons=['hint_idea','attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
        ui.ask={intent:'concept', do:'concept', conf:1, topic:null};
        return {text, rung:Math.max(0,(await ctxOf(sid,C,k,F)).prev), action:'none', decision_id, ui, trace:{ask:{intent:'concept', decision:'cpt_strict', conf:1, do:'concept', why:'cpt_unknown', topic:null}}}; } }
    const labels=[]; C.q.steps.slice(0,k+1).forEach(st=>(st.it||[]).forEach(x=>{ if(x&&x.l&&labels.indexOf(String(x.l))<0) labels.push(String(x.l)); }));
    /* S1 (AGENT_ASK_SW): «как построить X и почему» — сэндвич (sw/): ВХОД → СЕРЕДИНА → текст из фактов; не про построение — дальше путь T3 */
    if(o.sw&&!C.site&&!inp.topic&&(inp.text||inp.pick)){ const r=await swTurn(inp,C,k,mode,sid,F,labels); if(r) return r;
      if(memo) await memo.put(sid,C,k,{j:null, do:'t3'}); }   /* S4: ход не про шаг — прошлого шага для «а почему?» больше нет */
    const rd=read(inp.text,{labels, topic:inp.topic, where:inp.where}), rec=rd.record, cx=await ctxOf(sid,C,k,F);
    /* T5 (AGENT_ASK_MEM): профиль ученика — коды и названия графа (слабый / освоенный KC, прошлая ошибка ядра, сигнал вопросов) */
    let me=null; if(o.mem&&sid){ try{ me=await o.mem.profile(sid,F,{topic:rec.topic}); }catch(e){ me=null; } }
    if(me) cx.doubt=me.doubt;
    /* T6: прошлую ошибку напоминаем не чаще раза на шаг за 10 мин (сессия шага) — иначе каждый ответ начинался бы с упрёка */
    if(me&&me.past&&cx.reminded) me=Object.assign({},me,{past:null});
    const pl=plan(rec,Object.assign({mode, attempted:!!inp.attempted},cx));
    const trace={ask:{intent:rec.intent, decision:rec.decision, conf:rec.conf, do:pl.do, why:pl.why, topic:rec.topic, scrubbed:rd.scrubbed, prev:cx.prev, p:cx.p}};
    let text='', rung=Math.max(0,cx.prev), action='none', decision_id=null, ui=null, leaks=[], src='kb', mkey=null;
    if(pl.do==='hint'||pl.do==='check'){
      /* лестница и сверка — рантайм (политика, маска, ledger, фильтры); без модели. В подсказку уходит подпись кнопки, а не реплика студента */
      const out=await o.rt.turn({C, k, mode, sid, attempted:!!inp.attempted, noModel:true,
        text:pl.do==='hint'?UI.LABELS[pl.act]||UI.LABELS.hint_idea:inp.text, act:pl.do==='hint'?pl.act:null});
      const d=out.trace.decision; rung=d.rung; action=d.action; decision_id=d.decision_id;
      const s=safe(out.text,C,k,rung); text=s.text||L.guard('Давай по шагам: попробуй шаг сам или возьми подсказку.',L.permit(C,k,0,{mode:'try'}),{}).text; leaks=s.leaks.concat(out.trace.leaks||[]);
      /* T5: «не понял шаг» — напомнить прошлую ошибку на этом шаге (строка из графа, через те же фильтры) */
      const pe=own(me,{do:pl.do, intent:rec.intent},C,k,rung,labels); if(pe.length) text=pe.join(' ')+' '+text;
      ui=Object.assign({},out.ui,{text, hl:UI.marks(text,labels)});
      trace.rt={action, rung, leaks:(out.trace.leaks||[]).length, used:out.trace.used}; }
    else { decision_id=did(); const u=pl.topic?SM.unit(pl.topic):null; let texts=null, btns=[];
      if(pl.do==='explain'){ text=short(u.text); texts=[u.text];
        /* T4 (AGENT_ASK_MODEL): формулировка моделью только по фрагментам темы; отброшено / ошибка / таймаут — детерминированный ответ выше */
        if(o.model){ try{ const m=await o.model.answer({rec, unit:u, step:{t:C.q.type, k, of:C.q.steps.length, kc:(F.kcs||[]).map(n=>n.title), me:meOf(me,pl)},
            safe:x=>safe(x,C,k,rung,{texts:[u.text], labels})});
          src=m.text?m.src:'kb'; if(m.text){ text=m.text; mkey=m.key; } trace.model={src, why:m.why||null, rub:m.rub||0}; }
          catch(e){ trace.model={src:'kb', why:'ошибка: '+String(e&&e.message||e).slice(0,60)}; } } }
      else if(pl.do==='site'){ text=short(u.text); texts=[u.text]; }
      else if(pl.do==='show'){ text=pl.demo?T.demo(u.title):T.show; if(u&&u.text.trim()){ text+=' '+SM.sentences(SM.brief(u.text,200)).slice(0,2).join(' '); texts=[u.text, text]; } else texts=[text]; }
      else if(pl.do==='clarify') text=T.clarify;
      else if(pl.do==='refuse') text=T.refuse;
      else text=pl.why==='не по курсу'?T.off:T.unknown;
      const s=safe(text,C,k,rung,{texts, labels}); text=s.text; leaks=s.leaks;
      if(!text){ text=T.unknown; pl.do='unknown'; }
      /* T5: объяснение через освоенное и напоминание прошлой ошибки — не больше 2 строк; всего по-прежнему ≤ 3 предложений */
      const pe=own(me,{do:pl.do, intent:rec.intent},C,k,rung,labels);
      text=pe.concat(SM.sentences(text).map(x=>x.trim()).filter(Boolean).slice(0,Math.max(1,3-pe.length))).join(' ');
      /* кнопки: следующая ступень лестницы и «Построю сам»; слабый навык — «Повторить основу» (модель ученика) */
      btns=[pl.next, 'attempt'].concat(pl.weak&&pl.do==='explain'?['prerequisite']:[]).map(btn).filter(Boolean);
      ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text, hl:pl.do==='show'?(pl.hl||[]):UI.marks(text,labels).concat(pl.hl||[]).filter((x,i,a)=>a.indexOf(x)===i)});
      ui.buttons=btns.slice(0,UI.MAX_BUTTONS); }
    const tu=rec.topic?SM.unit(rec.topic):null;
    ui.ask={intent:rec.intent, do:pl.do, conf:rec.conf, topic:tu?{id:tu.id, title:tu.title}:null};
    /* T4: откуда ответ (kb — база без модели, model — модель по фрагментам, cache — выученное) и можно ли оценить 👍/👎 (rate) */
    if(o.model){ ui.ask.src=src; ui.ask.rate=!!mkey; if(mkey){ try{ await o.model.link(decision_id,mkey); }catch(e){} } }
    ui.choices=pl.do==='clarify'?pl.choices.map(id=>{ const x=SM.unit(id); return {topic:id, label:x.title}; }):null;
    ui.show=pl.do==='show'&&pl.demo?{demo:pl.demo, topic:pl.topic}:null;
    ui.site=pl.do==='site'?{id:pl.topic}:null;
    trace.leaks=leaks;
    /* T5: вопрос обновляет память ученика — только структура и только при согласии (ask/memory.note) */
    if(o.mem&&sid){ let saved=false; try{ saved=(await o.mem.note(sid,{kc:me&&me.kc||o.mem.kcOf(F,rec.topic), intent:rec.intent, do:pl.do, decision_id})).saved; }catch(e){}
      ui.ask.me={past:!!(me&&me.past&&/В прошлый раз/.test(text)), base:!!(me&&me.base&&me.base.title&&text.indexOf('«'+me.base.title+'»')>=0), saved};
      trace.mem={focus:me&&me.focus&&me.focus.id, base:me&&me.base&&me.base.id, past:me&&me.past&&me.past.err, doubt:me?me.doubt:0, saved}; }
    const reminded=!!(me&&me.past&&/В прошлый раз/.test(text));
    if(o.features&&sid){ try{ await o.features.record(sid,Object.assign({e:'ag_ask', t:C.q.type, seed:C.q.seed, k, i:rec.intent, do:pl.do, tp:rec.topic, c:Math.round(rec.conf*100), by:'srv'},reminded?{pe:1}:{}),{ref:F.ref}); }catch(e){} }
    return {text, rung, action, decision_id, ui, trace}; }
  /* AGENT_INTENT (intent/): понимание намерения и диалога вокруг прежнего пути. Прямые ответы (приветствие, «кто ты», вне курса, просьба ответа, растерянность,
     уточнение) — без пайплайна шага; остальное — turn0, затем смена стратегии на «не понял / ещё раз / повтор» и анти-повтор. Всегда: intent, reply_id, suggest (≤ 3). */
  const IN=o.intent||null;
  function ictx(C,k){ const bare=l=>String(l).replace(/[′″‴']/g,''), labels=[]; C.q.steps.slice(0,k+1).forEach(st=>(st.it||[]).forEach(x=>{ if(x&&x.l&&labels.indexOf(bare(x.l))<0) labels.push(bare(x.l)); }));
    const st=C.q.steps[k]||{}, sl=(st.it||[]).map(x=>x&&x.l?bare(x.l):'').filter((x,i,a)=>x&&a.indexOf(x)===i).slice(0,4);
    return {labels, k, steps:C.q.steps.length, TERMS:o.sw?require('./sw/form').TERMS:null, stepTitle:st.t||'', stepLabels:sl}; }
  const KNN={where:1, hint:1, why:1, explain:1, define:1, compare:1};
  const IMAP={build:'hint', concept:'explain', answer:'give', off:'off', explain:'explain', hint:'hint', lost:'confused', check:'check', show:'explain', site:'explain', other:'other'};
  /* живая речь (live/): короткие и разговорные реплики — по данным текущего шага, «проверь меня», «не понял», понятия, вне курса; РК3 и ДЗ. AGENT_LIVE=0 — выкл. */
  const LV=IN&&o.live!==false&&process.env.AGENT_LIVE!=='0'?require('./live').create({now}):null;
  const LV_DO={off:'unknown', huh:'unknown', give:'refuse', check:'check', need:'check', concept:'concept'};
  async function liveMem(inp){ return memo?memo.get(inp.sid,inp.C,inp.k|0):null; }
  async function liveTurn(inp,d,mem,hard){ const C=inp.C, k=inp.k|0, sid=inp.sid, F=X.facts(C,k), cx=await ctxOf(sid,C,k,F);
    const a=LV.answer(inp,d,{mem, prev:cx.prev, p:cx.p, attempted:!!inp.attempted, hint:UI.LABELS[LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))]]},hard); if(!a||!a.text) return null;
    const icx=ictx(C,k), u={intent:d.act==='give'?'give':d.act==='off'||d.act==='huh'?'off':d.act==='check'||d.act==='need'?'check':d.act==='concept'?'define':d.act==='next'||d.act==='where'?'where':d.act==='re'?'confused':LV.PART_I[a.part]||'hint', fu:null, rep:false, strat:a.way||'plain', slots:{}, q:String(inp.text||''), plan:null, cands:[]};
    if(d.act==='re'&&IN.miss) IN.miss(sid||'anon');
    const decision_id=did(), DO=LV_DO[a.act]||(a.do==='given'?'given':'build'), f=IN.finish(sid||'anon',u,{direct:true, text:a.text, do:DO, regen:()=>({text:a.text, variants:[]})},icx);
    let rung=Math.max(0,cx.prev); LV.keep(String(sid||'anon'),LV.F.of(C).key+'|'+k,f.text);
    /* открытая ступень текущего шага — в ledger: следующее «как» скажет больше; «объясни иначе» ступень не двигает */
    if(a.act==='step'&&a.j===k&&a.rung>cx.prev&&sid&&o.store||a.how&&a.j===k&&a.rung>cx.prev&&sid&&o.store){ rung=a.how?a.rung:Math.max(1,cx.prev); if(rung>cx.prev) try{ const Lg=await ledger.load(sid,C,k); await ledger.commit(sid,C,k,Object.assign({},Lg.step,{prev:rung, hints:(Lg.step.hints|0)+1}),null,null); }catch(e){} }
    if(memo&&sid) await memo.put(sid,C,k,{j:a.j, parts:a.part&&a.part!=='any'?[a.part]:['goal'], sh:a.part&&a.part!=='any'?[a.part]:['goal'], objs:[], tm:[], rung:a.rung|0, do:DO, n:0, lv:a.lv});
    const FX=LV.F.of(C), vis=!C.site?require('./sw/objects').visible(C,k).map(x=>x.l).filter((x,i,z)=>z.indexOf(x)===i):[], hl=UI.marks(f.text,vis).concat(DO==='build'&&a.j<=k?FX.steps[a.j].objs.filter(l=>vis.indexOf(l)>=0):[]).filter((x,i,z)=>z.indexOf(x)===i).slice(0,6);
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:f.text, hl}), next=LADDER[Math.max(0,Math.min(LADDER.length-1,rung))];
    ui.buttons=[next,'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
    ui.ask={intent:a.act==='concept'?'concept':a.act==='give'?'answer':a.act==='off'?'off':DO==='check'?'check':'build', do:DO, conf:0.9, topic:null, live:{act:a.act, part:a.part||null, step:a.j, way:a.way||null, v:a.v===undefined?null:a.v, fact:a.fact?1:0}};
    const FI={give:'answer', off:'off', check:'check', need:'check', re:'lost'}[a.act]||'explain', FD=DO==='build'||DO==='given'||DO==='concept'?'explain':DO;
    if(o.features&&sid){ try{ await o.features.record(sid,{e:'ag_ask', t:C.q.type, seed:C.q.seed, k, i:FI, do:FD, tp:null, c:90, by:'srv'},{ref:F.ref}); }catch(e){} }
    return {text:f.text, rung, action:'none', decision_id, ui, intent:u.intent, reply_id:f.reply_id, suggest:f.suggest,
      trace:{ask:{intent:ui.ask.intent, decision:'live', conf:0.9, do:DO, why:'live:'+a.act+(a.part?'/'+a.part:'')+(a.why?' '+a.why:''), topic:null, scrubbed:false, prev:cx.prev, p:cx.p}, live:{act:a.act, part:a.part, j:a.j, way:a.way||null}, leaks:a.leaks||[]}}; }

  /* опрос по просьбе студента (live/quiz.js): «погоняй меня» → вопрос по фактам шага, следующая реплика судится как ответ. Прочее — обычным путём (null) */
  async function quizTurn(inp){ const C=inp.C, k=inp.k|0, sid=inp.sid, got=LV.quiz.turn(Object.assign({},inp,{text:PII.scrub(String(inp.text).slice(0,300))})); if(!got) return null;
    const F=X.facts(C,k), cx=await ctxOf(sid,C,k,F), DO=got.kind==='verdict'?'check':'build', decision_id=did();
    const u={intent:got.kind==='verdict'?'check':'other', fu:null, rep:false, strat:'plain', slots:{}, q:String(inp.text), plan:null, cands:[]}, f=IN.finish(sid||'anon',u,{direct:true, text:got.text, do:DO, regen:()=>({text:got.text, variants:[]})},ictx(C,k));
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:got.text, hl:UI.marks(got.text,ictx(C,k).labels)});
    ui.buttons=[LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))],'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
    ui.ask={intent:DO, do:DO, conf:1, topic:null, quiz:got.kind};
    if(o.features&&sid){ try{ await o.features.record(sid,{e:'ag_ask', t:C.q.type, seed:C.q.seed, k, i:got.kind==='verdict'?'check':'explain', do:DO==='check'?'check':'explain', tp:null, c:100, by:'srv'},{ref:F.ref}); }catch(e){} }
    return {text:got.text, rung:Math.max(0,cx.prev), action:'none', decision_id, ui, intent:u.intent, reply_id:f.reply_id, suggest:f.suggest, trace:{ask:{intent:DO, decision:'quiz', conf:1, do:DO, why:'quiz:'+got.kind, topic:null, scrubbed:false, prev:cx.prev, p:cx.p}, quiz:got.kind, leaks:[]}}; }
  /* вопрос по предмету, а не про шаг (live/subject.js): карточка или честное «этого нет». Ступень лестницы и прошлый шаг не двигаем; прочее — null */
  async function subjectTurn(inp){ const C=inp.C, k=inp.k|0, sid=inp.sid, got=require('./live/subject').answer(PII.scrub(String(inp.text).slice(0,300)),C,k); if(!got) return null;
    const F=X.facts(C,k), cx=await ctxOf(sid,C,k,F), rung=Math.max(0,cx.prev), g=L.guard(got.text,Object.assign({},L.permit(C,k,rung,{mode:'try'}),{hidden:[]}),{});   /* карточка — не текст шага: режем только ответ задачи */
    if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return null;
    const decision_id=did(), DO=got.id==='none'?'unknown':'concept', u={intent:'define', fu:null, rep:false, strat:'plain', slots:{}, q:String(inp.text), plan:null, cands:[]}, f=IN.finish(sid||'anon',u,{direct:true, text:g.text, do:DO, regen:()=>({text:g.text, variants:[]})},ictx(C,k));
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:f.text, hl:[]});
    ui.buttons=[LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))],'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
    ui.ask={intent:'concept', do:DO, conf:1, topic:null, subject:got.id};
    LV.keep(String(sid||'anon'),LV.F.of(C).key+'|'+k,f.text); if(memo&&sid) await memo.put(sid,C,k,{j:null, do:'t3'});
    if(o.features&&sid){ try{ await o.features.record(sid,{e:'ag_ask', t:C.q.type, seed:C.q.seed, k, i:'explain', do:DO==='unknown'?'unknown':'explain', tp:null, c:100, by:'srv'},{ref:F.ref}); }catch(e){} }
    return {text:f.text, rung, action:'none', decision_id, ui, intent:u.intent, reply_id:f.reply_id, suggest:f.suggest, trace:{ask:{intent:'concept', decision:'subject', conf:1, do:DO, why:'subject:'+got.id, topic:null, scrubbed:false, prev:cx.prev, p:cx.p}, subject:got.id, leaks:[]}}; }
  /* жалоба «на листе вышло не так» (live/symptom.js): ошибка или бывает, причина и одна проверка вместо пересказа шага. Готовые ответы сильнее: сверка h/f (check.hf),
     прямой ответ по таблицам (sure) и вердикт по фактам (yn). Ступень лестницы не двигаем; прочее — null */
  /* → null | {v, answer()}: сравнивается с готовым ответом в turn — прежнее «да/нет» остаётся, пока не спорит с таблицей (жалоба «бывает», а там «нет»; «ошибка» или «зависит», а там «да») */
  function symptomOf(inp){ const C=inp.C, text=PII.scrub(String(inp.text).slice(0,300)), got=require('./live/symptom').match(text,C,inp.k|0); if(!got) return null;
    if(LV.K.hf(text)||!got.over&&C.site&&LV.sure(Object.assign({},inp,{text}))) return null; return {v:got.v, over:!!got.over, answer:()=>symptomTurn(inp,got)}; }
  /* зовётся после обычного ответа: тот уже записал вопрос в события, второй раз не пишем */
  async function symptomTurn(inp,got){ const C=inp.C, k=inp.k|0, sid=inp.sid;
    const F=X.facts(C,k), cx=await ctxOf(sid,C,k,F), rung=Math.max(0,cx.prev), g=L.guard(got.text,Object.assign({},L.permit(C,k,rung,{mode:'try'}),{hidden:[]}),{});   /* таблица — не текст шага: режем только ответ задачи */
    if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return null;
    const decision_id=did(), DO=got.v==='clar'?'clarify':'check', u={intent:'check', fu:null, rep:false, strat:'plain', slots:{}, q:String(inp.text), plan:null, cands:[]}, f=IN.finish(sid||'anon',u,{direct:true, text:got.text, do:DO, regen:()=>({text:got.text, variants:[]})},ictx(C,k));
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:got.text, hl:UI.marks(got.text,ictx(C,k).labels)});
    ui.buttons=[LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))],'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
    ui.ask={intent:'check', do:DO, conf:1, topic:null, symptom:got.id}; if(got.over) ui.ask.over=1;
    LV.keep(String(sid||'anon'),LV.F.of(C).key+'|'+k,got.text); if(memo&&sid) await memo.put(sid,C,k,{j:null, do:'t3'});
    return {text:got.text, rung, action:'none', decision_id, ui, intent:u.intent, reply_id:f.reply_id, suggest:f.suggest, trace:{ask:{intent:'check', decision:'symptom', conf:1, do:DO, why:'symptom:'+got.id, topic:null, scrubbed:false, prev:cx.prev, p:cx.p}, symptom:got.id, leaks:[]}}; }
  /* особый случай на листе (live/odd.js): совпало, не пересеклось, одна точка, не влезло, особое положение, тупой угол… Жалоба из таблицы симптомов сильнее; сверка h/f и прямой ответ сайта — тоже */
  function oddOf(inp){ const C=inp.C, text=PII.scrub(String(inp.text).slice(0,300)), got=require('./live/odd').match(text,C,inp.k|0); if(!got) return null;
    return LV.K.hf(text)||C.site&&LV.sure(Object.assign({},inp,{text}))?null:got; }
  async function oddTurn(inp,got){ const C=inp.C, k=inp.k|0, sid=inp.sid;
    const F=X.facts(C,k), cx=await ctxOf(sid,C,k,F), rung=Math.max(0,cx.prev), g=L.guard(got.text,Object.assign({},L.permit(C,k,rung,{mode:'try'}),{hidden:[]}),{});
    if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return null;
    const decision_id=did(), DO='check', u={intent:'check', fu:null, rep:false, strat:'plain', slots:{}, q:String(inp.text), plan:null, cands:[]}, f=IN.finish(sid||'anon',u,{direct:true, text:got.text, do:DO, regen:()=>({text:got.text, variants:[]})},ictx(C,k));
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:got.text, hl:UI.marks(got.text,ictx(C,k).labels)});
    ui.buttons=[LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))],'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
    ui.ask={intent:'check', do:DO, conf:1, topic:null, odd:got.kind};
    LV.keep(String(sid||'anon'),LV.F.of(C).key+'|'+k,got.text); if(memo&&sid) await memo.put(sid,C,k,{j:null, do:'t3'});
    return {text:got.text, rung, action:'none', decision_id, ui, intent:u.intent, reply_id:f.reply_id, suggest:f.suggest, trace:{ask:{intent:'check', decision:'odd', conf:1, do:DO, why:'odd:'+got.kind, topic:null, scrubbed:false, prev:cx.prev, p:cx.p}, odd:got.kind, leaks:[]}}; }
  /* «а если по-другому», «почему так», «зачем это» (live/whatif.js): вывод, почему и что это меняет — вместо пересказа шага. Сильнее только вердикт по фактам (yn); ступень лестницы не двигаем; прочее — null */
  async function whatifTurn(inp,got){ const C=inp.C, k=inp.k|0, sid=inp.sid;
    const F=X.facts(C,k), cx=await ctxOf(sid,C,k,F), rung=Math.max(0,cx.prev), g=L.guard(got.text,Object.assign({},L.permit(C,k,rung,{mode:'try'}),{hidden:[]}),{});
    if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return null;
    const decision_id=did(), DO=got.v==='clar'?'clarify':'build', u={intent:'why', fu:null, rep:false, strat:'plain', slots:{}, q:String(inp.text), plan:null, cands:[]}, f=IN.finish(sid||'anon',u,{direct:true, text:got.text, do:DO, regen:()=>({text:got.text, variants:[]})},ictx(C,k));
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:got.text, hl:UI.marks(got.text,ictx(C,k).labels)});
    ui.buttons=[LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))],'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
    ui.ask={intent:'concept', do:DO, conf:1, topic:null, whatif:got.id};
    LV.keep(String(sid||'anon'),LV.F.of(C).key+'|'+k,got.text); if(memo&&sid) await memo.put(sid,C,k,{j:null, do:'t3'});
    return {text:got.text, rung, action:'none', decision_id, ui, intent:u.intent, reply_id:f.reply_id, suggest:f.suggest, trace:{ask:{intent:'concept', decision:'whatif', conf:1, do:DO, why:'whatif:'+got.id, topic:null, scrubbed:false, prev:cx.prev, p:cx.p}, whatif:got.id, leaks:[]}}; }
  /* «проверь меня» без чертежа просит написать, что начерчено, — добавить, что можно и опрос */
  function invite(inp,r){ if(!/(проверь|чекни|сверь)\s+меня/i.test(String(inp.text))||!/напиши/i.test(r.text)||!LV.quiz.has(inp.C,inp.k|0,inp.mode==='watch'?'watch':'try')) return;
    r.text+=' Или напиши «погоняй меня» — задам вопрос по этому шагу.'; if(r.ui) r.ui.text=r.text; }
  /* вопрос о ходе работы (live/coach.js): план, что сделано, что получится, с чего начать, главное, защита, РК, запомнить, проще, спасибо. Ступень лестницы не двигаем; прочее — null */
  const coached=new Map();
  async function coachTurn(inp){ const C=inp.C, k=inp.k|0, sid=inp.sid, key=String(sid||'anon')+'|'+(C.site?C.site.t:C.q.type+'.'+C.q.seed)+'|'+k;
    const got=require('./live/coach').match(PII.scrub(String(inp.text).slice(0,300)),C,k,{last:coached.get(key)}); if(!got||got.bare&&!coached.has(key)&&LV.lastText(String(sid||'anon'),LV.F.of(C).key+'|'+k).length){ coached.delete(key); return null; }   /* голое «а проще» — о прошлом ответе */
    const F=X.facts(C,k), cx=await ctxOf(sid,C,k,F), rung=Math.max(0,cx.prev), g=L.guard(got.text,Object.assign({},L.permit(C,k,rung,{mode:'try'}),{hidden:[]}),{});   /* план и названия шагов — не подсказка: режем только ответ задачи */
    if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return null;
    if(coached.size>2000) coached.clear(); coached.set(key,got.kind);
    const decision_id=did(), DO='build', u={intent:'explain', fu:null, rep:false, strat:'plain', slots:{}, q:String(inp.text), plan:null, cands:[]}, f=IN.finish(sid||'anon',u,{direct:true, text:got.text, do:DO, regen:()=>({text:got.text, variants:[]})},ictx(C,k));
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:got.text, hl:UI.marks(got.text,ictx(C,k).labels)});
    ui.buttons=[LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))],'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
    ui.ask={intent:'concept', do:DO, conf:1, topic:null, coach:got.kind};
    LV.keep(String(sid||'anon'),LV.F.of(C).key+'|'+k,got.text); if(memo&&sid) await memo.put(sid,C,k,{j:null, do:'t3'});
    if(o.features&&sid){ try{ await o.features.record(sid,{e:'ag_ask', t:C.q.type, seed:C.q.seed, k, i:'explain', do:'explain', tp:null, c:100, by:'srv'},{ref:F.ref}); }catch(e){} }
    return {text:got.text, rung, action:'none', decision_id, ui, intent:u.intent, reply_id:f.reply_id, suggest:f.suggest, trace:{ask:{intent:'concept', decision:'coach', conf:1, do:DO, why:'coach:'+got.kind, topic:null, scrubbed:false, prev:cx.prev, p:cx.p}, coach:got.kind, leaks:[]}}; }
  /* живая модель там, где правила ответили не о том (live/mind.js, AGENT_MIND); её провал — ответ правил без изменений */
  /* ложная посылка (live/premise.js): спрошен предмет, которого в этой задаче нет нигде, — сказать это первой фразой, а не отвечать о другом */
  async function factTurn(inp){ return premiseTurn(inp,()=>{ const x=require('./live/plainfact').match(PII.scrub(String(inp.text).slice(0,300)),inp.C,inp.k|0); return x&&{text:x.text, fact:x.id}; }); }
  async function premiseTurn(inp,src){ const C=inp.C, k=inp.k|0, sid=inp.sid, text=PII.scrub(String(inp.text).slice(0,300)), got=src?src():require('./live/premise').match(text,C,k); if(!got||LV.K.hf(text)) return null;
    const F=X.facts(C,k), cx=await ctxOf(sid,C,k,F), rung=Math.max(0,cx.prev), g=L.guard(got.text,Object.assign({},L.permit(C,k,rung,{mode:'try'}),{hidden:[]}),{});
    if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return null;
    const decision_id=did(), DO='check', u={intent:'check', fu:null, rep:false, strat:'plain', slots:{}, q:String(inp.text), plan:null, cands:[]}, f=IN.finish(sid||'anon',u,{direct:true, text:got.text, regen:()=>({text:got.text, variants:[]})},ictx(C,k));
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:got.text, hl:UI.marks(got.text,ictx(C,k).labels)});
    ui.buttons=[LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))],'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
    ui.ask={intent:'check', do:DO, conf:1, topic:null}; if(got.fact) ui.ask.fact=got.fact; else ui.ask.premise=got.miss;
    LV.keep(String(sid||'anon'),LV.F.of(C).key+'|'+k,got.text); if(memo&&sid) await memo.put(sid,C,k,{j:null, do:'t3'});
    if(o.features&&sid){ try{ await o.features.record(sid,{e:'ag_ask', t:C.q.type, seed:C.q.seed, k, i:'check', do:'check', tp:null, c:100, by:'srv'},{ref:F.ref}); }catch(e){} }
    return {text:got.text, rung, action:'none', decision_id, ui, intent:u.intent, reply_id:f.reply_id, suggest:f.suggest, trace:{ask:{intent:'check', decision:got.fact?'fact':'premise', conf:1, do:DO, why:(got.fact?'fact:'+got.fact:'premise:'+got.miss), topic:null}, leaks:[]}}; }
  /* ДЗ 3 (live/phase.js): ответ про высоту (x₁₄ ⟂ h′) на шагах других задач заменяется ответом с учётом шага */
  function phased(inp,r){ if(inp.pick||inp.topic||!inp.text||!r||!r.text) return r; const C=inp.C, k=inp.k|0, t=require('./live/phase').fix(C,k,PII.scrub(String(inp.text).slice(0,300)),r.text); if(!t) return r;
    r.text=t; if(r.ui){ r.ui.text=t; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(t,ictx(C,k).labels); } r.trace=Object.assign({},r.trace,{phase:1}); if(LV) LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,t); return r; }
  /* разговор на несколько реплик (live/talk.js): реплика вслед — по предмету прошлой реплики и ответа. Без прошлого слой только запоминает */
  const TALK=require('./live/talk'), talked=TALK.store();
  /* последний рубеж (live/clarify.js): ответ мимо — переспрос с предметами шага; следующая реплика с выбором получает фразу шага про него */
  const CL=require('./live/clarify'), pending=CL.store(now);
  const passed=(C,k,rung)=>t=>{ const g=L.guard(t,Object.assign({},L.permit(C,k,rung,{mode:'try'}),{hidden:[]}),{}); return !!g.text&&g.text.replace(/\s+/g,' ').trim()===t; };
  function clarified(inp,r,mem,again){ try{ if(!inp.sid||again||!r.text) return r; const C=inp.C, k=inp.k|0, text=PII.scrub(String(inp.text).slice(0,300)); if(LV.K.hf(text)||RX_ANS.test(text)||RX_ANS2.test(text)) return r;
      const prev=mem?mem.L.map(x=>x.q+' '+x.a).slice(-1)[0]:'', m=CL.miss(text,r,prev); if(!m) return r; m.lq=mem&&mem.L.length?mem.L[mem.L.length-1].q:'';
      const got=CL.build(C,k,m,prev,passed(C,k,Math.max(0,r.rung|0))), key=LV.F.of(C).key+'|'+k;
      if(!got.opts.length&&!got.direct&&m.kind!=='vague') return r;   /* предмет назван, а предложить нечего — прежний ответ лучше пустого переспроса */
      if(!got.direct) pending.put(String(inp.sid),key,{opts:got.opts});
      r.text=got.text; r.trace=Object.assign({},r.trace,{clar:m.kind}); LV.keep(String(inp.sid),key,got.text);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=got.opts.length?got.opts.map((o,i)=>({topic:'clr:'+(i+1), label:'Про '+o.label})):null; r.ui.show=null; r.ui.site=null; r.ui.hl=[]; r.ui.ask=Object.assign({},r.ui.ask,got.direct?{do:'build', direct:1}:{do:'clarify', clar:{kind:m.kind, n:got.opts.length}}); } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  async function pickedTurn(inp,p,i){ const C=inp.C, k=inp.k|0, sid=String(inp.sid), o0=p.opts[i], F=X.facts(C,k), cx=await ctxOf(inp.sid,C,k,F), rung=Math.max(0,cx.prev), key=LV.F.of(C).key+'|'+k;
    if(!passed(C,k,rung)(o0.text)) return null;
    const decision_id=did(), DO='build', u={intent:'explain', fu:null, rep:false, strat:'plain', slots:{}, q:String(inp.text||o0.label), plan:null, cands:[]}, f=IN.finish(sid,u,{direct:true, text:o0.text, do:DO, regen:()=>({text:o0.text, variants:[]})},ictx(C,k));
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:o0.text, hl:UI.marks(o0.text,ictx(C,k).labels)});
    ui.buttons=[LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))],'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
    ui.ask={intent:'build', do:DO, conf:1, topic:null, picked:i};
    LV.keep(sid,key,o0.text); talked.put(sid,key,o0.label,o0.text,null); if(memo) await memo.put(inp.sid,C,k,{j:null, do:'t3'});
    if(o.features){ try{ await o.features.record(inp.sid,{e:'ag_ask', t:C.q.type, seed:C.q.seed, k, i:'explain', do:'explain', tp:null, c:100, by:'srv'},{ref:F.ref}); }catch(e){} }
    return {text:o0.text, rung, action:'none', decision_id, ui, intent:u.intent, reply_id:f.reply_id, suggest:f.suggest, trace:{ask:{intent:'build', decision:'clarify', conf:1, do:DO, why:'picked:'+o0.id, topic:null, scrubbed:false, prev:cx.prev, p:cx.p}, picked:o0.id, leaks:[]}}; }
  /* инженерная графика, ДЗ 3–6 и wig7–11 (live/igq.js): вопрос о своей детали и шаге — прямой ответ по паспорту модели. Отказ в готовом, опрос, сверка,
     рассказ и ложная посылка сильнее; нет ответа в паспорте — прежний ответ без изменений. Предмет реплики помним: «а почему», «а его подписывать» */
  const igTalk=new Map();
  function igq(inp,r){ try{ const C=inp.C, k=inp.k|0, IG=require('./live/igq'); if(!IG.keyOf(C)) return r; const text=PII.scrub(String(inp.text).slice(0,300)), a=r.ui&&r.ui.ask||{};
      const key=String(inp.sid||'anon')+'|'+LV.F.of(C).key+'|'+k; if(LV.K.hf(text)||a.quiz||a.premise||a.retell!=null||r.trace&&(r.trace.retell||r.trace.quiz||r.trace.mind)){ igTalk.delete(key); return r; }
      const got=IG.match(text,C,k,inp.sid?igTalk.get(key):null); if(!got){ igTalk.delete(key); return r; } if(inp.sid){ if(igTalk.size>2000) igTalk.clear(); igTalk.set(key,got.st); }
      if(!got.text||(a.do==='refuse'||a.intent==='answer')&&got.kind!=='count'||got.kind!=='why'&&/^(Не обязательно|Обязательно|Можно|Нельзя)(?![а-яё])/.test(r.text)) return r;
      const was=/^(Да|Нет), (не)?верно/.exec(r.text), now=/^(Да|Нет)(?![а-яё])/.exec(got.text); if(was&&(!now||now[1]===was[1])||got.kind==='plane'&&/^(Профильная с|С)екущая плоскость/.test(r.text)||got.kind==='shape'&&/^(Это|Вырез K — |На главном виде вырез K — )/.test(r.text)) return r;   /* прежнее «верно / неверно» меняем только на обратное */
      const g=L.guard(got.text,Object.assign({},L.permit(C,k,Math.max(0,r.rung|0),{mode:'try'}),{hidden:[]}),{}); if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return r;
      r.text=got.text; r.trace=Object.assign({},r.trace,{igq:got.kind}); LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,got.text);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', intent:a.intent==='answer'?'build':a.intent, igq:got.kind}); } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* домашние по начерту ДЗ 1, 2, 3, 5 (live/hw.js): вопрос о своём шаге и вдогонку — прямой ответ по паспорту шага. Отказ в готовом, опрос, сверка,
     рассказ и ложная посылка сильнее; нет в паспорте — прежний ответ. Предмет реплики помним 15 минут: «а почему там», «а второй», «а на плане» */
  /* ДЗ 4: паспорт заменяет только общий ответ — переспрос, «не по курсу», пересказ шага. Ответ прицельного слоя (жалоба, «а если», особый случай, вопрос по предмету, наставник) не трогаем */
  const aimed=a=>['odd','subject','coach','whatif','point','fact'].some(x=>a[x]!=null)||a.symptom!=null&&a.symptom!=='clar'&&a.do!=='clarify'||a.over;
  /* общий ответ паспорта «на вид вопроса» уместен только вместо переспроса и «не по курсу» */
  const lost4=r=>{ const a=r.ui&&r.ui.ask||{}; return /^(Уточни|Не по курсу|Это не по курсу|Не понял|Проверка на этом шаге|На этом шаге ничего мерить|Наверняка не скажу)/.test(String(r.text||''))||a.do==='unknown'||a.do==='clarify'; };
  function vague4(inp,r){ const a=r.ui&&r.ui.ask||{}, t=String(r.text||'');
    if(lost4(r)) return true;
    if(/^Чертежа я не вижу/.test(t)&&/ветв|замкн|разомкн/i.test(String(inp.text))) return true;   /* «две ветви, норм?» — сколько ветвей, известно из текста варианта */
    if(/(^| )(а )?если |вместо/i.test(String(inp.text))) return false;   /* «а если…» решают свои слои */
    if(a.whatif==='d4-count'&&/высш|низш|основани|ребр|на одной/i.test(String(inp.text))) return true;   /* спросили о конкретных точках, а не «сколько брать вообще» */
    if(aimed(a)||a.do==='refuse'||a.pts!=null) return false;
    if(a.live&&['step','re','value'].includes(a.live.act)) return true;   /* разговорный слой пересказывает шаг — паспорт точнее */
    const said=[]; for(const s of inp.C.q.steps) for(const v of [s.title,s.t].concat(Object.values(s.x||{}))) said.push([].concat(v).filter(x=>typeof x==='string').join(' '));
    return require('./live/follow').repeats(t,said,0.5); }
  const hwTalk=new Map();
  function homework(inp,r,mem){ try{ const C=inp.C, k=inp.k|0, HW=require('./live/hw'); if(!HW.keyOf(C)) return r; const text=PII.scrub(String(inp.text).slice(0,300)), a=r.ui&&r.ui.ask||{}; if(a.over) return r;   /* вердикт по жалобе паспортом задачи не заменяем */
      const key=String(inp.sid||'anon')+'|'+LV.F.of(C).key+'|'+k, drop=()=>{ let m=null; try{ m=/^\s*(а|и|ну) /i.test(text)||a.do==='refuse'||a.quiz?null:HW.match(text,C,k,null); }catch(_){ m=null; } if(m&&inp.sid) hwTalk.set(key,Object.assign({at:Date.now(), shade:1},m)); else hwTalk.delete(key); return r; };   /* ответил другой слой, но предмет вопроса из паспорта шага известен: «а на фасаде?» следом — про него */
      const d4=HW.keyOf(C)==='4', last=hwTalk.get(key), tail=d4&&last&&!last.shade&&Date.now()-last.at<9e5&&(HW.BARE.test(HW.norm(text))||/^\s*(а|и) /i.test(text))?last:null, late=d4&&mem&&last&&last.shade&&Date.now()-last.at<9e5&&/^\s*(а|и) /i.test(text)?last:null;   /* ДЗ 4: вдогонку — по предмету прошлого ответа паспорта */
      const nobody=d4&&a.premise&&/^Сферы в твоей задаче нет/.test(r.text);   /* «сфера зачем» на шаге с плоскостями: паспорт говорит, какой посредник вместо неё */
      const fine=!LV.K.hf(text)&&!(d4&&(a.do==='refuse'&&!nobody||/(-?\d+([.,]\d+)?[;\s]+){2}-?\d+|[xyz]\s*=\s*-?\d/i.test(text)))&&(!/(^|[^а-яё])(норм|ок|верно|правильно)\s*\?*$/i.test(text)||d4&&/ветв|замкн|разомкн|куска/i.test(text))&&!a.quiz&&(!a.premise||nobody)&&a.retell==null&&!(r.trace&&(r.trace.retell||r.trace.quiz||r.trace.mind))&&(!/^(Да|Нет), (не)?верно/.test(r.text)||tail&&/^\s*(а|и) (\S+ )?\S+\s*\??$/i.test(text))?HW.match(text,C,k,tail||late):null, exact=!!(fine&&/^x\./.test(fine.id)&&(!d4||nobody||fine.hard&&(a.whatif==null||a.whatif==='d4-count'||/^(Не обязательно|Можно, но)/.test(r.text)&&/почему|зачем/i.test(text)&&!/нельзя|обязательно|только/i.test(text))||late&&fine.id===late.id&&a.symptom==null||(/\.(?!bug$)[a-z]+$/.test(fine.id)?lost4(r):tail&&!aimed(a)||vague4(inp,r))));   /* уточнение, на которое есть точный ответ (live/hw3.js) */
      const say=got=>{ const g=L.guard(got.text,Object.assign({},L.permit(C,k,Math.max(0,r.rung|0),{mode:'try'}),{hidden:[]}),{}); if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return drop();
        if(inp.sid){ if(hwTalk.size>2000) hwTalk.clear(); hwTalk.set(key,Object.assign({at:Date.now()},got)); }
        r.text=got.text; r.trace=Object.assign({},r.trace,{hw:got.id}); LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,got.text);
        if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', intent:a.intent, hw:got.id}); } return r; };
      if(d4&&mem&&require('./live/follow').repeats(((exact?fine:HW.match(text,C,k,tail))||{}).text||'',mem.L.map(x=>x.a),0.6)) return drop();   /* то же самое второй раз не говорим */
      if(exact&&a.whatif==='d4-med'&&!/центр/i.test(text)&&/^Не обязательно/.test(r.text)) return say(Object.assign({},fine,{text:/^Потому что /.test(fine.text)?'Не обязательно, посредник можно взять любой. А этот удобен, потому что '+fine.text.slice(11):fine.text}));
      if(exact) return say(fine);
      if(d4) return drop();
      if(LV.K.hf(text)||require('./live/wb').claim(text)&&!/^\s*(а )?как(?![а-я])/i.test(text)||a.do==='refuse'||a.intent==='answer'||a.quiz||a.premise||a.retell!=null||r.trace&&(r.trace.retell||r.trace.quiz||r.trace.mind||r.trace.talk2==='edge')) return drop();
      let was=hwTalk.get(key); const q=HW.norm(text); if(was&&was.shade){ const n=mem&&Date.now()-was.at<9e5&&HW.BARE.test(q)?HW.match(text,C,k,was):null; if(n&&n.id===was.id&&!a.quiz&&(a.symptom==null)) return say(n); was=null; } if(/^(Да|Нет), (не)?верно/.test(r.text)||/,\s*(норм|ок)\s*\?*$/i.test(text)) return drop();   /* вердикт по сказанному студентом не перебиваем */
      /* ответы прицельных слоёв (жалоба, особый случай, «а если», факт, понятие, план работы, точка) точнее паспорта */
      const soft=a.do==='clarify', hypo=/(если|можно|нельзя|вместо|без |а не |по.?другому|не могу|не подойд|сразу|обязательно)/i.test(text);   /* переспрос («что именно не так?») и «а если» на простое «почему» — не ответ */
      const weak=/^(Не уверен|Это было на шаге|А4 — 210)/.test(r.text)||/^Проверка на этом шаге/.test(r.text)&&/как понять/.test(q);   /* такой ответ — мимо, паспорт уместен */
      /* узкие правила паспорта, которые точнее общего ответа по шагу: вопрос ровно об этом */
      const sharp=/^(perp\.0|K\.2|nc\.0|back\.1|nat\.2|gamma\.alt|gk\.0|hf\.1|mn\.plan|s\.why|B1\.3|plan\.2|axis\.2)$/.test((HW.match(text,C,k,was||null)||{}).id||'');
      if(!weak&&!sharp&&!(soft&&a.symptom!=null)&&['symptom','odd','subject','coach','point','fact'].some(x=>a[x]!=null)||a.whatif!=null&&!soft&&!((/^(а )?почему/.test(q)||q.split(' ').length<=2)&&!hypo)||r.trace&&r.trace.talk2) return drop();
      if(!weak&&!sharp&&mem&&!was&&/^(а|и) /.test(q)&&q.split(' ').length<=3) return drop();   /* вдогонку к чужому ответу — решает слой разговора */
      const got=HW.match(text,C,k,inp.sid&&was&&Date.now()-was.at<9e5?was:null); if(!got||!got.text) return drop();
      if(!weak&&!sharp&&!was&&mem&&(a.talk!=null||a.pts!=null||/^а /.test(q))) return drop();
      const step=JSON.stringify((C.q.steps[k]||{}).x||{});
      if(/радиуса нет/i.test(got.text)&&(/раствор|засе|циркул|радиус|окружн|дуг/i.test(step)||/раствор|циркул/i.test(r.text)&&!/(это|есть) (\S+ )?радиус|радиус\S* (\S+ )?(есть|нужен)/i.test(text))) return drop();   /* на шаге есть циркуль — «радиуса нет» говорить нельзя */
      const pt=/точк\S* (\d|[A-Z][₀-₉′]*)(?![A-Za-zА-Яа-я0-9])/.exec(text); if(pt&&r.text.includes(pt[1])&&!got.text.includes(pt[1])) return drop();
      if(/^(Можно|Нельзя)(?![а-яё])/.test(r.text)&&(hypo||/ не /.test(text))||/(-?\d+([.,]\d+)?[;\s]+){2}-?\d+/.test(text)||a.do==='check'||/^\s*(а )?((откуда|зачем|для чего) (это|вс[её] это)( взя\S+| надо| нужно)?|почему (именно )?так|что (это )?за построение( на этом шаге)?)\s*\?*$/i.test(text)) return drop();
      if(!weak&&a.live&&a.live.part==='why'&&/потому|поэтому|чтобы/i.test(r.text)&&!/потому|поэтому|чтобы|ведь/i.test(got.text)) return drop();
      if(!weak&&a.live&&(a.live.act==='off'||a.live.act==='concept')&&!was) return drop();
      if(!weak&&!was&&a.live&&a.live.act==='step'&&a.live.part==='what') return drop();   /* «что это» по шагу уже отвечает разговорный слой */
      if(a.live&&(/раствор|циркул/i.test(text)&&!/\.radius$/.test(got.id)||/на какой проекции|на ч[её]м /i.test(text)&&!/π|план|фасад/i.test(got.text))) return drop();
      if(!sharp&&a.live&&a.live.act==='step'&&/\.(how|why|where|front|vis|shape|plan|bug)$/.test(got.id)) return drop();
      const old=/^(Да|Нет)(?![а-яё])/.exec(r.text), now=/^(Да|Нет)(?![а-яё])/.exec(got.text); if(old&&(a.yn!=null||r.trace&&r.trace.yn!=null)&&(!now||now[1]===old[1])&&!/эллипс|радиус/i.test(text)) return drop();   /* прежнее «да / нет» по фактам меняем только на обратное */
      return say(got); }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* поиск ошибки вместе со студентом (live/mistake.js): размытая жалоба → одна проверка за реплику. Конкретная жалоба — симптомам и особым случаям (ниже),
     поиск только запоминает, о чём она. Просьба ответа, сверка h/f, вопрос о ходе работы и посылка сильнее; нет sid — поиска нет */
  const MIS=require('./live/mistake');
  async function mistakeTurn(inp){ if(!IN||!inp.sid) return {}; const C=inp.C, k=inp.k|0, sid=String(inp.sid), text=PII.scrub(String(inp.text).slice(0,300)), t=now();
    const q=MIS.norm(text), live=MIS.active(sid,C,k,t), off=()=>{ MIS.drop(sid); return {}; };
    /* конкретная жалоба: отвечают симптомы, а поиск запоминает исход — для «должно быть так?», «норм» и «что переделать» следом */
    if(LV.quiz.pending(sid)) return off();   /* отвечают на вопрос опроса — это не жалоба */
    if(/шаг/i.test(text)&&/^back\./.test((require('./live/stuck').match(text,C,k)||{}).id||'')) return off();   /* шаг с ошибкой уже назван — искать нечего (live/stuck.js) */
    /* инженерная графика: ясный вопрос вдогонку («а в другую сторону можно?») — не шаг поиска ошибки, на него отвечают продолжения (live/follow4.js) */
    if(/(^| )(можно|нельзя|почему|зачем|на обоих|на всех)( |$)/.test(q)&&require('./live/follow4').match(text,C,k,talked.get(sid,LV.F.of(C).key+'|'+k))) return off();
    /* готовый вердикт из дополнения (live/wrong.js) сильнее шагов поиска */
    { const w=require('./live/symptom').match(text,C,k); if(w&&w.over&&w.v!=='clar'&&!(live&&MIS.denied(text,C,k,sid,t))&&(!live||w.id.startsWith('w-')||w.v==='err'&&!/^(а |ну )?(да|нет|неа)( |$)/.test(q))) return {later:()=>MIS.note(text,C,k,sid,t,w.v)}; }   /* «ерунда вышла» — по-прежнему поиск по одной проверке, а не переспрос */
    const lost=!live&&MIS.named(q)&&require('./live/symptom').match(text,C,k);   /* «за лист», «не похожа на…»: если у symptom.js есть своя причина, она точнее */
    if(!live&&(lost||!MIS.vague(q))){ const sym=require('./live/symptom').match(text,C,k); return sym&&sym.v!=='clar'?{later:()=>MIS.note(text,C,k,sid,t,sym.v)}:{}; }
    const low=text.toLowerCase().replace(/ё/g,'е'); if(RX_ANS.test(low)||RX_ANS2.test(low)||R.rules(text).manipulation||LV.K.hf(text)||require('./live/coords').read(text,[])) return off();
    /* «бывает, это не ошибка» — прямой ответ симптомов важнее очередной проверки */
    if(!/^(а |ну |да )?(нет|неа)( |$)/.test(q)&&!(live&&MIS.mine(text,C,k,sid,t)&&(require('./live/symptom').match(text,C,k)||{}).v!=='ok')){ const sym=require('./live/symptom').match(text,C,k), other=sym&&sym.v!=='clar'?sym:require('./live/odd').match(text,C,k);
      if(other) return {later:()=>MIS.note(text,C,k,sid,t,sym&&sym.v!=='clar'?sym.v:null)}; }
    const way=require('./live/coach').match(text,C,k,{}); if(way&&way.kind!=='thanks'&&!(live&&(way.kind==='simple'||way.kind==='start'))) return off();
    const got=MIS.turn(text,C,k,sid,t); if(!got) return {};
    const F=X.facts(C,k), cx=await ctxOf(inp.sid,C,k,F), rung=Math.max(0,cx.prev), g=L.guard(got.text,Object.assign({},L.permit(C,k,rung,{mode:'try'}),{hidden:[]}),{});
    if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text.replace(/\s+/g,' ').trim()) return off();
    const decision_id=did(), DO='check', u={intent:'check', fu:null, rep:false, strat:'plain', slots:{}, q:String(inp.text), plan:null, cands:[]}, f=IN.finish(sid,u,{direct:true, text:got.text, do:DO, regen:()=>({text:got.text, variants:[]})},ictx(C,k));
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:got.text, hl:UI.marks(got.text,ictx(C,k).labels)});
    ui.buttons=[LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))],'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
    ui.ask={intent:'check', do:DO, conf:1, topic:null, mistake:got.id};
    const key=LV.F.of(C).key+'|'+k; LV.keep(sid,key,got.text); talked.put(sid,key,text,got.text,null); if(memo) await memo.put(inp.sid,C,k,{j:null, do:'t3'});
    if(o.features){ try{ await o.features.record(inp.sid,{e:'ag_ask', t:C.q.type, seed:C.q.seed, k, i:'check', do:'check', tp:null, c:100, by:'srv'},{ref:F.ref}); }catch(e){} }
    return {reply:{text:got.text, rung, action:'none', decision_id, ui, intent:u.intent, reply_id:f.reply_id, suggest:f.suggest, trace:{ask:{intent:'check', decision:'mistake', conf:1, do:DO, why:'mistake:'+got.kind+' '+got.id, topic:null, scrubbed:false, prev:cx.prev, p:cx.p}, mistake:got.id, leaks:[]}}}; }
  /* сверка величин не должна становиться подбором: на каждую величину варианта — GUESS разных чисел у студента и VGUESS у всех вместе; длина, которая и есть ответ
     задачи, идёт в общий счёт с «получилось N, верно?» (runtime). Повтор того же числа бесплатен */
  const meter=o.store?LG.create({store:o.store, now:o.now, salt:o.salt, GUESS:4}):null;
  async function tries(sid,C,k,items){ for(const x of items){ const X=x.ans?C:{q:{type:C.q.type, seed:C.q.seed+'~'+x.key}}, G=x.ans?ledger:meter, S=await G.load(sid,X,k), g=G.guessOk(S,x.n); if(!g.ok) return false; await G.commit(sid,X,k,S.step,null,g.g); } return true; }

  /* своя величина с чертежа (live/measure.js): длина, радиус, угол, Δ, несколько точек — раньше остальных слоёв, чтобы число не получило похвалу или пересказ без сверки */
  async function measureTurn(inp){ if(!inp.text||inp.pick||inp.topic) return null; const C=inp.C, k=inp.k|0, sid=String(inp.sid||'anon'), text=PII.scrub(String(inp.text).slice(0,300));
    if(R.rules(text).manipulation) return null; let got=require('./live/measure').answer(text,C,k); if(!got) return null;
    /* «угол вышел тупой, это как» без буквы — жалоба: вердикт по варианту вместо «какой это угол?» */
    if(/^Какой это угол/.test(got.text)&&/это как|так бывает|норм|туп|почему/i.test(text)){ const w=require('./live/symptom').match(text,C,k); if(w&&w.over&&w.v!=='clar') return null; }
    if(got.items&&got.items.length&&inp.sid&&o.store&&!(await tries(inp.sid,C,k,got.items))) got={v:null, text:'Дальше числами не сверяю: это уже подбор. Пришли координаты точек со своего чертежа (x, y, z) — по ним видно, где ошибка.'};
    const F=X.facts(C,k), cx=await ctxOf(inp.sid,C,k,F), rung=Math.max(0,cx.prev), decision_id=did(), DO='check';
    const u={intent:'check', fu:null, rep:false, strat:'plain', slots:{}, q:text, plan:null, cands:[]}, f=IN.finish(sid,u,{direct:true, text:got.text, do:DO, regen:()=>({text:got.text, variants:[]})},ictx(C,k));
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:got.text, hl:UI.marks(got.text,ictx(C,k).labels)});
    ui.buttons=[LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))],'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
    ui.ask={intent:'check', do:DO, conf:1, topic:null, measure:got.v};
    const key=LV.F.of(C).key+'|'+k; LV.keep(sid,key,got.text); if(inp.sid) talked.put(sid,key,text,got.text,null); if(memo&&inp.sid) await memo.put(inp.sid,C,k,{j:null, do:'t3'});
    if(o.features&&inp.sid){ try{ await o.features.record(inp.sid,{e:'ag_ask', t:C.q.type, seed:C.q.seed, k, i:'check', do:'check', tp:null, c:100, by:'srv'},{ref:F.ref}); }catch(e){} }
    return {text:got.text, rung, action:'none', decision_id, ui, intent:u.intent, reply_id:f.reply_id, suggest:f.suggest, trace:{ask:{intent:'check', decision:'measure', conf:1, do:DO, why:'measure', topic:null, scrubbed:false, prev:cx.prev, p:cx.p}, measure:got.v, leaks:[]}}; }
  async function turn(inp){ let again=false;
    if(LV&&inp.sid&&!inp.pick&&(inp.text||inp.topic)){ const p=pending.take(String(inp.sid),LV.F.of(inp.C).key+'|'+(inp.k|0)); if(p){ again=true;
        const i=CL.resolve(p,inp); if(i!=null){ const r=await pickedTurn(inp,p,i); if(r) return r; } } }
    /* кнопка переспроса, а переспрос уже забыт (новый процесс, прошло время) */
    if(/^clr:[1-3]$/.test(String(inp.topic||''))&&!inp.text) inp=Object.assign({},inp,{topic:null, text:'а что тут делать'});
    if(!LV||inp.pick||inp.topic||!inp.text) return phased(inp,await turn2(inp));
    try{ const m=await measureTurn(inp); if(m) return m; }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; }
    /* «как проверить / убедиться» — это вопрос о способе, а не начало поиска ошибки */
    let way=null; try{ way=require('./live/selfcheck').match(PII.scrub(String(inp.text).slice(0,300)),inp.C,inp.k|0); }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; }
    let mis={}; try{ if(!way||way.kind!=='check') mis=await mistakeTurn(inp); }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; mis={}; }
    if(mis.reply) return backtracked(inp,mis.reply);
    if(mis.later) mis.later();
    const C=inp.C, k=inp.k|0, sid=String(inp.sid||'anon'), key=LV.F.of(C).key+'|'+k, mem=inp.sid?talked.get(sid,key):null, asked=inp;
    if(mem){ const t=TALK.lead(inp.text); if(t!==inp.text) inp=Object.assign({},inp,{text:t});
      /* реплика без предмета («а с фасада ее брать?») — подставляем предмет прошлой реплики (live/recall.js); свой ответ у talk.js — он точнее */
      try{ if(!TALK.answer({text:PII.scrub(String(inp.text).slice(0,300)), C, k, mem})){ const w=require('./live/recall').resolve(inp.text,mem); if(w) inp=Object.assign({},inp,{text:w}); } }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; } }
    let r=phased(inp,await turn2(inp)); if(r&&r.text) r=passport(inp,parted(inp,r),mem);
    if(r&&r.text){ const text=PII.scrub(String(inp.text).slice(0,300)); let topic=null; try{ topic=spoken(inp,r,mem,text,key); }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; } if(r.text) r=othered(asked,shorted(asked,which(asked,conded(asked,worded(asked,clarified(asked,followed(asked,homework(asked,igq(asked,r),mem),mem),mem,again),mem),mem),mem),mem),mem); r=subjected(asked,r,mem,key); r=selfchecked(asked,r,mem,key); r=unstuck(asked,r,mem,key); r=widened(asked,r,key); r=chatted(asked,r,mem,key); r=gridded(asked,r,mem,key); r=backtracked(asked,r,mem,key); if(inp.sid) talked.put(sid,key,text,r.text,topic); }
    return r; }
  /* первый вопрос бытовыми словами (live/words.plain → live/first.js): вторая попытка по переведённой фразе, когда прежний ответ не отвечает на вид вопроса.
     Отказ, опрос, сверка, жалоба, рассказ и ложная посылка сильнее; продолжения разговора — прежним слоям */
  const FIRST=require('./live/first'), WORDS=require('./live/words');
  /* своей записи нет — переведённую фразу пробуют прежние точные слои (графика, паспорта ДЗ); берём, только если ответил один из них */
  function again2(inp,r,q){ if(!/(^| )(как\S*|где|куда|откуда|докуда|чем|что|почему|зачем|сколько|надо|нужно|нужны|можно|обязательно|видн\S*)( |\?|$)/.test(q)||/(^| )для (указк|красот)/.test(q)) return r;
    const c=Object.assign({},r,{trace:Object.assign({},r.trace), ui:r.ui&&Object.assign({},r.ui,{ask:Object.assign({},r.ui.ask)})}), was=c.text, i2=Object.assign({},inp,{text:q});
    const x=homework(i2,igq(i2,c),undefined), T=x&&x.trace||{}; return x&&x.text&&x.text!==was&&(T.hw!=null||T.igq!=null)&&!/^(Да|Нет), (не)?верно/.test(x.text)?x:r; }
  /* «какой именно» (live/which.js): какую плоскость / прямую / сферу, что за X, от чего до чего — предмет по имени первым предложением. Вердикты, отказ в готовом,
     опрос, рассказ, ложная посылка и ответ про условие сильнее; нет предмета в таблице шага — остаётся прежний ответ */
  function which(inp,r,mem){ try{ if(inp.pick||inp.topic||!r.text) return r; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      if(LV.K.hf(text)||a.do==='refuse'||a.intent==='answer'||a.quiz||a.premise||a.mistake||a.retell!=null||a.yn!=null||a.cond||r.trace&&(r.trace.quiz||r.trace.retell||r.trace.mind||r.trace.yn!=null)||RX_ANS.test(text)||RX_ANS2.test(text)) return r;
      const got=require('./live/which').match(text,C,k,mem&&(mem.L[mem.L.length-1]||{}).q); if(!got||r.text===got.text||mem&&mem.L.some(x=>x.a===got.text)) return r;
      /* назвали только точку чертежа, а прежний слой понял вопрос как «что делать на шаге» — его ответ и остаётся */
      if(got.id==='1.a0.letter'&&r.trace&&r.trace.ask&&r.trace.ask.why==='live:step/what') return r;
      const FIRST=require('./live/first'), S=FIRST.cut(r.text), lead=S.slice(0,/\s/.test(S[0]||'')?2:1).join(' ');   /* одно слово («Плоскость.») предмет не называет */ if(got.ok&&got.ok.test(lead)) return r;
      const g=L.guard(got.text,Object.assign({},L.permit(C,k,Math.max(0,r.rung|0),{mode:'try'}),{hidden:[]}),{}); if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return r;
      r.text=got.text; r.trace=Object.assign({},r.trace,{which:got.id}); LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,got.text);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', which:got.id}); } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* короткий вопрос (live/short.js): предмет и вид вопроса обязаны быть в ответе — последним словом после остальных слоёв. Отказ, опрос, сверка,
     поиск ошибки, жалоба и вердикт «да / нет» сильнее */
  function shorted(inp,r,mem){ try{ if(inp.pick||inp.topic||!r.text) return r; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      if(LV.K.hf(text)||a.quiz||a.mistake||a.retell!=null||a.symptom!=null||a.odd!=null||r.trace&&(r.trace.quiz||r.trace.retell||r.trace.mind)||/^(Да|Нет), (не)?верно/.test(r.text)||RX_ANS.test(text)||RX_ANS2.test(text)) return r;
      if(mem&&r.trace&&['hw','f2','talk2','part','igq','wb','cond','which'].some(x=>r.trace[x]!=null)) return r;   /* разговор: прицельный ответ прежнего слоя по прошлой реплике */
      const got=require('./live/short').match(text,C,k,r.text); if(!got||r.text===got.text||mem&&mem.L.some(x=>x.a===got.text)) return r;
      const g=L.guard(got.text,Object.assign({},L.permit(C,k,Math.max(0,r.rung|0),{mode:'try'}),{hidden:[]}),{}); if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return r;
      r.text=got.text; r.trace=Object.assign({},r.trace,{short:got.id}); LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,got.text);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', short:got.id}); } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* «а если иначе / можно ли без / сколько / в какую сторону / почему одна, а не две» (live/other.js): ответ по своему шагу — последним словом. Отказ, опрос,
     сверка, рассказ, поиск ошибки и жалоба сильнее */
  function othered(inp,r,mem){ try{ if(inp.pick||inp.topic||!r.text) return r; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      /* «построил … что дальше»: «Да, всё верно» про невиданный чертёж заменяем следующим действием; «Нет, …» из рассказа — оставляем */
      /* разбор рассказа («Нет, …», «Верно: … а вот про …») и готовое «Дальше шаг N» оставляем */
      let nx=a.do!=='refuse'&&!/^(Нет|Верно)(?![а-яё])/.test(r.text)&&!a.quiz&&!(r.trace&&r.trace.quiz)&&require('./live/igel').next(text,C,k); if(nx&&nx.id==='next.step'&&/^Дальше /.test(r.text)) return r;
      if(!nx&&(LV.K.hf(text)||a.quiz||a.mistake||a.retell!=null||r.trace&&(r.trace.quiz||r.trace.retell||r.trace.mind)||RX_ANS.test(text)||RX_ANS2.test(text))) return r;
      /* деталь ДЗ 3–6 и «построил … что дальше» (live/igel.js): ответ по элементу своего варианта сильнее общей фразы */
      const el=nx||(a.do==='refuse'||a.intent==='answer'?null:require('./live/igel').match(text,C,k,r.text)), got=el||require('./live/other').match(text,C,k,r.text); if(!got||r.text===got.text||mem&&mem.L.some(x=>x.a===got.text)) return r;
      const g=L.guard(got.text,Object.assign({},L.permit(C,k,Math.max(0,r.rung|0),{mode:'try'}),{hidden:[]}),{}); if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text.replace(/\s+/g,' ').trim()) return r;
      const tag=el?'igel':'other'; r.text=got.text; r.trace=Object.assign({},r.trace,{[tag]:got.id}); delete r.trace.yn; LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,got.text);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', [tag]:got.id}); delete r.ui.ask.yn; } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* «застрял» (live/stuck.js): вышло не так, ошибся на шаге N, буквы и оси, дано / найти, сколько осталось, проще, защита и баллы — последним словом.
     Отказ, опрос, сверка h/f, рассказ и поиск ошибки сильнее; не узнали вопрос — прежний ответ без изменений */
  const simpler=new Map();
  function unstuck(inp,r){ try{ if(inp.pick||inp.topic||!r.text) return r; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      if(LV.K.hf(text)&&!/(на|с) (\d+|[а-яё]+о[мй]) шаг|шаг\S* \d/i.test(text)||a.do==='refuse'||a.intent==='answer'||a.quiz||a.mistake&&!/(^|[^а-я])((на|с|со) )?(\d+|[а-яё]+о[мй])(-?[а-я]{1,2})? шаг|шаг\S* \d/i.test(text)||a.retell!=null||r.trace&&(r.trace.quiz||r.trace.retell||r.trace.mind)||RX_ANS.test(text)||RX_ANS2.test(text)) return r;
      const key=String(inp.sid||'anon')+'|'+LV.F.of(C).key+'|'+k, got=require('./live/stuck').match(text,C,k,{n:simpler.get(key)}); if(!got) return r;
      /* прежний ответ точнее общего: жалоба из таблицы, «особый случай», «да / нет» по фактам, продолжение разговора — остаются; «вопрос, а не ошибка» — исключение */
      const t=r.trace||{}, exact=a.symptom!=null||a.odd!=null||a.yn!=null||t.yn!=null||t.other!=null;
      if(t.f2!=null||t.talk2!=null||a.dialog!=null) return r;   /* реплика вдогонку: продолжение разговора знает предмет лучше */
      if(got.out&&!got.force&&(exact||t.hw!=null||got.has&&got.has.test(r.text))) return r;
      if(got.id==='defense'&&t.live&&t.live.act==='concept') return r;   /* вопрос о понятии, живой слой ответил по существу */
      if(got.id==='letter'&&(t.other!=null||t.short!=null||a.whatif!=null)) return r;
      if((got.id==='simple'||got.id==='grade'||got.id==='defense')&&t.coach!=null) return r;   /* свой ответ «объяснятеля» (live/coach.js) из самого шага точнее общего */
      if(got.id==='simple'&&(t.short!=null||t.yn!=null)) return r;
      const g=L.guard(got.text,Object.assign({},L.permit(C,k,Math.max(0,r.rung|0),{mode:'try'}),{hidden:[]}),{}); if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return r;
      if(got.id==='simple'){ if(simpler.size>2000) simpler.clear(); simpler.set(key,(simpler.get(key)|0)+1); }
      r.text=got.text; r.trace=Object.assign({},r.trace,{stuck:got.id}); delete r.trace.yn; LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,got.text);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', stuck:got.id}); delete r.ui.ask.yn; } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* вопрос вдогонку про условие или границу шага (live/cond.js): «а если одна?», «двух хватит?», «без неё можно?» — первым делом да / нет / хватит / тогда и причина.
     Отказ, опрос, рассказ и поиск ошибки сильнее; ответ, который уже начинается прямым словом, не трогаем — кроме вердикта «Да, верно / Нет, неверно» на такой вопрос */
  function conded(inp,r,mem){ try{ if(inp.pick||inp.topic||!r.text) return r; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      /* «можно без треугольника?», «взял без Δz, норм?» — «Да, верно» с причиной «нужен треугольник» противоречит само себе: это «нет» */
      if(/^Да, верно(, так и делают)?\. /.test(r.text)&&/(^|[^а-яё])без (дельт|δ|разност|треугольник)/i.test(text)&&!/(^|[^а-яё])(не|нельзя|никак)([^а-яё]|$)/i.test(text)&&/нужен|треугольник|разност|Δz/.test(r.text)){
        r.text=r.text.replace(/^Да, верно(, так и делают)?\. /,/можно|нельзя/i.test(text)?'Нет, без этого не выйдет. ':'Нет, неверно. '); LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,r.text); if(r.trace) r.trace.yn=false; if(r.ui){ r.ui.text=r.text; if(r.ui.ask) r.ui.ask.yn=false; } return r; }
      if(!mem&&!/^\s*а /i.test(text)) return r;   /* без прошлой реплики — только «а …?» */
      if(a.odd!=null) return r;   /* «это ошибка / так бывает» (live/odd.js) — готовый вердикт */
      mem=mem||{L:[{q:'',a:''}]};
      if(LV.K.hf(text)||a.do==='refuse'||a.intent==='answer'||a.quiz||a.retell!=null||a.mistake||a.premise||r.trace&&(r.trace.quiz||r.trace.retell||r.trace.mind)||RX_ANS.test(text)||RX_ANS2.test(text)) return r;
      const got=require('./live/cond').match(text,C,k,(mem.L[mem.L.length-1]||{}).q,(mem.L[mem.L.length-1]||{}).a); if(!got) return r;
      /* вердикт по утверждению оставляем, кроме вопроса с условием («снаружи», «без», «если», «всегда», «только») */
      if(/^(Да|Нет), (не)?верно/.test(r.text)&&!got.over&&!/(^|[^а-яё])(снаружи|вне|без|если|кроме|всегда|только|обе|одн[аоуиы][йюмх]?|хватит|можно|нельзя|тоже|так же|все|вся|вместо|наоборот)([^а-яё]|$)/i.test(text)) return r;
      if(mem.L.some(x=>x.a===got.text)) return r;   /* то же слово в слово не повторяем */
      /* на «почему / зачем» причину уже назвал прежний слой — оставляем его ответ; меняем только отговорку */
      if(!got.over&&/^\s*(а |и |ну )?(почему|зачем|для чего)/i.test(text)&&!/^(Не понял|Наверняка не скажу|Не уверен)|^(Да|Нет), (не)?верно/.test(r.text)) return r;
      if(!got.over&&!/^(Да|Нет), (не)?верно/.test(r.text)&&/^((Да|Нет|Можно|Нельзя|Не обязательно|Не нужно|Нужн[аыо]?|Хватит|Мало|Тогда|Достаточно)(?![а-яё])|(Меньше|Больше) нельзя|Строгого числа нет|На π[₁₂] (так же|то же))/.test(r.text)) return r;
      const g=L.guard(got.text,Object.assign({},L.permit(C,k,Math.max(0,r.rung|0),{mode:'try'}),{hidden:[]}),{}); if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return r;
      r.text=got.text; r.trace=Object.assign({},r.trace,{cond:got.id}); delete r.trace.yn; LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,got.text);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', intent:a.intent, cond:got.id}); delete r.ui.ask.yn; } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* «как проверить себя», «можно ли иначе», «что невидимо», «чем обводить» (live/selfcheck.js): ответ по предмету вопроса — после всех слоёв.
     Отказ в готовом (кроме «что писать в ответе»), опрос, сверка сказанного, рассказ и поиск ошибки сильнее; нет правила — прежний ответ */
  function selfchecked(inp,r,mem,key){ try{ if(inp.pick||inp.topic||!r.text) return r; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      const format=/в ответ/i.test(text);
      if(LV.K.hf(text)||a.do==='refuse'&&!format||a.intent==='answer'&&!format||a.quiz||a.mistake||a.retell!=null||r.trace&&(r.trace.quiz||r.trace.retell||r.trace.mind)||RX_ANS.test(text)||RX_ANS2.test(text)) return r;
      const got=require('./live/selfcheck').match(text,C,k,r.text,mem&&(mem.L[mem.L.length-1]||{}).a); if(!got||r.text===got.text||mem&&mem.L.some(x=>x.a===got.text)) return r;
      /* готовое «да / нет» по фактам остаётся; голое «как проверить», на которое уже ответили проверкой самого шага, — тоже */
      if(a.yn!=null||r.trace&&r.trace.yn!=null) return r;
      if(got.bare&&(LV.F.of(C).steps[k].chk||[]).some(x=>x&&r.text.includes(x))) return r;
      /* паспорт ДЗ, разговор вдогонку, деталь, «какой именно», «а если» уже ответили об этом по своему варианту — их ответ точнее */
      const T=r.trace||{}, own=['hw','f2','part','igq','which','other'].some(x=>T[x]!=null);
      if(own&&(got.kind==='alt'&&/^(Потому что|Тогда|Да|Нет|Можно|Нельзя|Не обязательно)(?![а-яё])/.test(r.text)||got.kind==='draw'&&T.which!=null||got.kind==='vis'&&got.id!=='vis:out'&&/видим|штрих|закрыва/i.test(r.text)&&!/часть линии невидима/.test(r.text))) return r;
      /* «чем соединять, чем обводить»: прежний ответ уже назвал инструмент или линию */
      if(got.kind==='draw'&&(own||T.first!=null)&&/лекал|по линейке|тонк|Обводишь/.test(r.text)) return r;
      if(!passed(C,k,Math.max(0,r.rung|0))(got.text)) return r;
      r.text=got.text; r.trace=Object.assign({},r.trace,{self:got.id}); delete r.trace.yn; LV.keep(String(inp.sid||'anon'),key,got.text); if(inp.sid) pending.take(String(inp.sid),key);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', intent:format?'build':a.intent, self:got.kind}); delete r.ui.ask.yn; } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* предмет разговора на несколько реплик (live/thread.js): «как ее задать», «а сколько их», «а где он», «нарисовал» — о том, о чём был прошлый ответ
     или что названо сейчас; род и число согласованы. Самым последним словом. Отказ, опрос, сверка, рассказ, поиск ошибки и жалоба сильнее; нет предмета
     или ответа на такой вид вопроса — прежний ответ. AGENT_THREAD=0 — выключен (сравнение на ловушках) */
  const THREAD=require('./live/thread'), threadMem=THREAD.store(o.now);
  function subjected(inp,r,mem,key){ try{ if(process.env.AGENT_THREAD==='0'||inp.pick||inp.topic||!r.text) return r; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      const id=String(inp.sid||'anon')+'|'+key, was=mem&&inp.sid?threadMem.get(id):null, ids=was?was.ids:[];
      const keep=card=>{ if(!inp.sid) return; const c=card||THREAD.about(C,k,text,r.text,ids.length>0); threadMem.put(id,{ids:c?ids.filter(x=>x!==c).concat(c).slice(-4):ids}); };
      if(LV.K.hf(text)||a.do==='refuse'||a.intent==='answer'||a.quiz||a.retell!=null||a.mistake||r.trace&&(r.trace.quiz||r.trace.retell||r.trace.mind)||RX_ANS.test(text)||RX_ANS2.test(text)) { keep(); return r; }
      const got=THREAD.match({text, C, k, was:r.text, said:mem?mem.L.map(x=>x.a):[], mem:{ids}, concept:!!(a.live&&a.live.act==='concept')||a.do==='concept'});
      /* прицельный ответ прежнего слоя (паспорт, разговор вдогонку, «какой именно», «а если», жалоба) не перебиваем: не уверен — оставь прежний. Перебиваем,
         когда он уже звучал, потерял нить («это было на шаге», пересказ) или хвалит невиданный чертёж */
      if(got&&got.kind!=='done'&&got.kind!=='hard'&&THREAD.aimed(r,mem,text,got)){ keep(); return r; }
      /* на подробный отчёт («соединил точки плавной кривой по лекалу») прежние слои уже вынесли вердикт — он остаётся */
      if(got&&got.kind==='done'&&text.trim().split(/\s+/).length>3&&/^(Да, |Нет, |Это ошибка|Неверно|Верно|По словам этого)/.test(r.text)){ keep(); return r; }
      /* «построил … что дальше» и жалобу с вердиктом прежних слоёв не перебиваем */
      if(!got||got.kind==='done'&&(a.symptom!=null&&a.symptom!=='clar'||r.trace&&r.trace.igel)||got.kind!=='done'&&a.symptom!=null&&a.over){ keep(); return r; }
      if(!passed(C,k,Math.max(0,r.rung|0))(got.text)){ keep(); return r; }
      keep(got.card); r.text=got.text; r.trace=Object.assign({},r.trace,{thread:got.which?'which':got.card+'/'+got.kind}); delete r.trace.yn; LV.keep(String(inp.sid||'anon'),key,got.text);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:got.which?'clarify':'build', thread:got.which?'which':got.kind}); delete r.ui.ask.yn; } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* «а если / чем отличается / это X или Y / почему по-разному / зачем и что в итоге» (live/wf.js): ответ по предмету вопроса — после всех слоёв.
     Отказ, опрос, сверка, рассказ, поиск ошибки и жалоба сильнее; нет правила или прежний ответ это уже говорит — остаётся прежний. AGENT_WF=0 — выключен */
  function widened(inp,r,key){ try{ if(process.env.AGENT_WF==='0'||inp.pick||inp.topic||!r.text) return r; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      if(LV.K.hf(text)||a.quiz||a.mistake||a.retell!=null||r.trace&&(r.trace.quiz||r.trace.retell||r.trace.mind)||RX_ANS.test(text)||RX_ANS2.test(text)) return r;
      let got=require('./live/wf').match(text,C,k,r.text);
      /* справка другого задания («трапеция ДЗ 1» на пирамиде ДЗ 2), а о другом задании не спрашивали: честнее переспросить */
      { const m=/^dz:((?:ng|ig)\d)(?::(\w+))?/.exec(a.topic&&a.topic.id||''), d=C.site&&C.site.d, cond=String(C.q.cond), kind=m&&m[1]==='ng1'&&{tri:/треугольник/,par:/параллелограмм/,trap:/трапеци/}[m[2]];
        if(!got&&m&&d&&(m[1]!==d||kind&&!kind.test(cond))&&!/дз|домашк|задани|(^|[^а-я])(ng|ig)\s?\d|№/i.test(text)) got={id:'foreign', text:'Не уверен, что понял вопрос. Сейчас шаг '+(k+1)+' — «'+String(C.q.steps[k].title||'').replace(/<[^>]+>/g,'').replace(/«/g,'„').replace(/»/g,'“')+'». Могу объяснить, зачем он, как его построить или как проверить.'}; }
      if(!got||r.text===got.text) return r;
      if((a.do==='refuse'||a.intent==='answer')&&!/^(about\.time|cmp\.|why\.|ig\.)/.test(got.id)) return r;   /* отказ выдать ответ остаётся отказом */
      if((a.odd!=null||a.symptom!=null)&&!/^(cmp\.|if\.flatbase)/.test(got.id)) return r;   /* «это ошибка / так бывает» (live/odd.js) — готовый вердикт; сравнение и «а если» он понял как жалобу */
      if(a.whatif!=null&&/^(why|about|if\.two)\.?/.test(got.id)) return r;   /* «почему так» и «зачем это» о предмете шага (live/whatif.js) точнее */
      if(a.stuck!=null&&got.id==='about.result') return r;   /* слой «застрял» уже сказал про итог по этой задаче */
      if(!passed(C,k,Math.max(0,r.rung|0))(got.text)) return r;
      r.text=got.text; r.trace=Object.assign({},r.trace,{wf:got.id}); delete r.trace.yn; LV.keep(String(inp.sid||'anon'),key,got.text); if(inp.sid) pending.take(String(inp.sid),key);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', intent:a.intent==='answer'?'build':a.intent, wf:got.id}); delete r.ui.ask.yn; } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* разговор о предмете (live/chat.js): предмет помним после ответа любого слоя и на короткий вопрос о нём отвечаем по виду вопроса. Отказ, опрос, сверка,
     рассказ, поиск ошибки сильнее; не уверен или прежний ответ это уже говорит — остаётся прежний. AGENT_CHAT=0 — выключен */
  const CHAT=require('./live/chat'), chatMem=CHAT.store(o.now);
  function chatted(inp,r,mem,key){ try{ if(process.env.AGENT_CHAT==='0'||inp.pick||inp.topic||!r.text) return r; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      const id=String(inp.sid||'anon')+'|'+key, was=mem&&inp.sid?chatMem.get(id):null, ids=was?was.ids:[];
      const keep=extra=>{ if(!inp.sid) return; const add=(extra?[extra]:[]).concat(CHAT.about(C,k,text,r.text)); chatMem.put(id,{ids:ids.filter(x=>add.indexOf(x)<0).concat(add).slice(-6)}); };
      if(LV.K.hf(text)||a.do==='refuse'||a.intent==='answer'||a.quiz||a.retell!=null||a.mistake||r.trace&&(r.trace.quiz||r.trace.retell||r.trace.mind)||RX_ANS.test(text)||RX_ANS2.test(text)) { keep(); return r; }
      const got=CHAT.match({text, C, k, was:r.text, said:mem?mem.L.map(x=>x.a):[], ids, clar:!!(a.clar||r.ui&&r.ui.choices&&r.ui.choices.length)});
      if(!got||got.text===r.text||!passed(C,k,Math.max(0,r.rung|0))(got.text)){ keep(); return r; }
      if(process.env.CHLOG) require('fs').appendFileSync(process.env.CHLOG,JSON.stringify([C.q.type,C.q.seed,k+1,text,got.id,r.text.slice(0,200),got.text.slice(0,120)])+'\n');
      keep(got.about); r.text=got.text; r.trace=Object.assign({},r.trace,{chat:got.id}); delete r.trace.yn; LV.keep(String(inp.sid||'anon'),key,got.text); if(inp.sid) pending.take(String(inp.sid),key);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:got.which?'clarify':'build', intent:a.intent==='off'?'build':a.intent, chat:got.id}); delete r.ui.ask.yn; } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* сплошная сетка «шаг × предмет × вид вопроса» РК3 (live/grid.js): самым последним словом, и только вместо потерянного ответа или пересказа шага.
     Отказ, опрос, сверка, рассказ, поиск ошибки сильнее (отказ на «сколько точек получится» — не отказ в ответе). AGENT_GRID=0 — выключена */
  const GRID=require('./live/grid'), gridMem=CHAT.store(o.now);
  function gridded(inp,r,mem,key){ try{ if(process.env.AGENT_GRID==='0'||inp.pick||inp.topic||!r.text) return r; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      if(C.site&&!/^d(ng[1-5]|ig[3-6])v/.test(C.site.t)) return r;
      const id=String(inp.sid||'anon')+'|'+key, was=(inp.sid?gridMem.get(id):null)||{ids:[],kind:null};
      /* прицельный слой уже ответил на сам вопрос — его ответ не пересказ; меняем только потерянный */
      const ext=!!C.site&&/^d(ng4|ig)/.test(C.site.t), T=r.trace||{}, aimed=['f2','which','short','other','self','point','whatif','wf','cond',ext?'':'thread','hw','yn','odd','stuck','subject','fact','pts','carry'].some(x=>T[x]!=null&&T[x]!==false)||!!T.chat&&!/^step:/.test(T.chat)||a.igel!=null;
      const q={text, C, k, was:r.text, said:mem?mem.L.map(x=>x.a):[], mem:was, aimed, lost:!!(a.clar||r.ui&&r.ui.choices&&r.ui.choices.length)};
      const keep=(card,kind)=>{ if(!inp.sid) return; const n=card?{ids:[card],kind}:GRID.note(q); if(n) gridMem.put(id,{ids:was.ids.filter(x=>n.ids.indexOf(x)<0).concat(n.ids).slice(-4), kind:n.kind||was.kind}); };
      if(LV.K.hf(text)||a.quiz||a.retell!=null||a.mistake||r.trace&&(r.trace.quiz||r.trace.retell||r.trace.mind)||RX_ANS.test(text)||RX_ANS2.test(text)||/^(Да|Нет), (не)?верно/.test(r.text)) { keep(); return r; }
      const got=GRID.match(q);
      if(!got||a.live&&a.live.act==='value'&&got.kind!=='count'||/* «а если…» про счёт и длинное условие — ответ того слоя точнее */(a.whatif||r.trace&&(r.trace.whatif||r.trace.wf))&&(got.kind==='count'&&!ext||text.trim().split(/\s+/).length>6)||(a.do==='refuse'||a.intent==='answer')&&got.kind!=='count'||!passed(C,k,Math.max(0,r.rung|0))(got.text)){ keep(); return r; }
      keep(got.card,got.kind); r.text=got.text; r.trace=Object.assign({},r.trace,{grid:got.id}); delete r.trace.yn; LV.keep(String(inp.sid||'anon'),key,got.text); if(inp.sid) pending.take(String(inp.sid),key);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', intent:a.intent==='off'||a.intent==='answer'?'build':a.intent, grid:got.id}); delete r.ui.ask.yn; delete r.ui.ask.clar; } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  function worded(inp,r,mem){ try{if(mem||inp.pick||inp.topic||!r.text) return r; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      if(LV.K.hf(text)||a.do==='refuse'||a.intent==='answer'||a.quiz||a.premise||a.mistake||a.retell!=null||a.yn!=null||r.trace&&(r.trace.quiz||r.trace.retell||r.trace.mind||r.trace.yn!=null)||RX_ANS.test(text)||RX_ANS2.test(text)||/\d/.test(text)) return r;
      /* перебиваем только «не понял» и общий пересказ шага: паспорта, прицельные слои и вердикты «да / нет» — прежние */
      const T=r.trace||{}, general=(a.do==='unknown'||a.do==='clarify'&&!a.symptom||!['hw','part','igq','wb','f2','talk2','clar','carry','talk','picked'].some(x=>T[x]!=null)&&!['odd','subject','whatif','fact','symptom','pts','talk','carry','fill'].some(x=>a[x]!=null)&&(!a.live||['step','re','value','huh','off'].includes(a.live.act)))&&!/^(Да|Нет)(?![а-яё])/.test(r.text)||/^(Стирай мягким|Не бери весь шаг|Давай проще)/.test(r.text);
      if(!general||/(норм|да|верно|правильно|так ведь|так)\s*\?+\s*$/i.test(text)) return r;
      const q=WORDS.plain(text,C,k); if(!q) return r; const got=FIRST.answer(q,C,k,r.text); if(!got) return again2(inp,r,q);
      const lead=FIRST.cut(r.text)[0]||''; if(got.ok&&got.ok.test(lead)) return r;
      if(!passed(C,k,Math.max(0,r.rung|0))(got.text)) return r;
      r.text=got.text; r.trace=Object.assign({},r.trace,{first:got.id}); const key=LV.F.of(C).key+'|'+k; LV.keep(String(inp.sid||'anon'),key,got.text); if(inp.sid) pending.take(String(inp.sid),key);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', first:got.id}); } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* короткое продолжение по шагу ДЗ и РК3 (live/follow2.js, follow3.js): прежний ответ, который уже прямо это говорит, не трогаем; отказ, опрос, жалоба и поиск ошибки сильнее */
  /* прошлый ответ пересказывал другой шаг («что было на шаге 3» → «а почему?») — слой текущего шага молчит */
  function recalled(mem,k){ const m=/^Это \S+ на шаге (\d+)/.exec(String(mem.L[mem.L.length-1].a||'')); return !!m&&+m[1]!==k+1; }
  function followed(inp,r,mem){ try{ if(inp.pick||inp.topic||!mem&&!/^(Не уверен|Наверняка не скажу|Циркуль на этом шаге не нужен|Сейчас — «|Как и в пункте)/.test(r.text)&&!(require('./live/follow4').keyOf(inp.C)&&require('./live/follow4').opening(inp.text))) return r;   /* без прошлой реплики — только вместо «не уверен» */
      mem=mem||{L:[{q:'',a:''}]}; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      if(LV.K.hf(text)||a.do==='refuse'||a.intent==='answer'||a.quiz||a.retell!=null||a.mistake||a.symptom!=null||r.trace&&(r.trace.quiz||r.trace.retell||r.trace.mind)||RX_ANS.test(text)||RX_ANS2.test(text)) return r;
      if(/^x\./.test(r.trace&&r.trace.hw||'')&&require('./live/hw').keyOf(C)!=='4') return r;   /* точный ответ паспорта на это уточнение (live/hw3.js) сильнее; в ДЗ 4 — по прямоте ответа (F.direct) */
      if(/^(Да|Нет), (не)?верно/.test(r.text)&&!(require('./live/follow4').keyOf(C)&&(/число сходится/.test(r.text)||/(^|[^а-яё])(надо|нужно|можно|обязательно)([^а-яё]|$)/i.test(text)))&&!/^(а )?(она|он|они|эта точка) (\S+ )?(двига|крут|вращ|стоит)\S*[ ?]*$/i.test(text)||/(^| )то есть( |$)/i.test(text)) return r;   /* вердикт по сказанному студентом не перебиваем */
      const F=require('./live/follow2'), got=F.match(text,C,k,mem); if(!got||!/число сходится/.test(r.text)&&F.direct(r.text,got,text)||/^f3\./.test(got.id)&&(recalled(mem,k)||require('./live/follow3').reasoned(r.text,C,k,text))) return r;
      const g=L.guard(got.text,Object.assign({},L.permit(C,k,Math.max(0,r.rung|0),{mode:'try'}),{hidden:[]}),{}); if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return r;
      r.text=got.text; r.trace=Object.assign({},r.trace,{f2:got.id}); LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,got.text);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', intent:a.intent, f2:got.id}); } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* отказ в готовом, опрос, сверка, рассказ и ложная посылка сильнее разговора */
  function spoken(inp,r,mem,text,key){ const a=r.ui&&r.ui.ask||{}, e=TALK.edge(inp.C,TALK.norm(text));
    if(e){ r.text=e; r.trace=Object.assign({},r.trace,{talk2:'edge'}); LV.keep(String(inp.sid||'anon'),key,e); if(r.ui){ r.ui.text=e; r.ui.choices=null; r.ui.ask=Object.assign({},r.ui.ask,{do:'check', talk:'edge', yn:true}); } return null; }
    if(!mem||a.do==='refuse'||a.intent==='answer'||a.quiz||a.premise||a.fact||a.retell!=null||LV.K.hf(text)) return null;
    const C=inp.C, k=inp.k|0, got=TALK.answer({text, C, k, mem}); if(!got){ fresh(inp,r,mem,text,key); return null; }
    const g=L.guard(got.text,Object.assign({},L.permit(C,k,Math.max(0,r.rung|0),{mode:'try'}),{hidden:[]}),{}); if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text.replace(/\s+/g,' ').trim()) return null;
    if(mem.L.some(x=>x.a===got.text)){ fresh(inp,r,mem,text,key); return got.topic; }   /* то же слово в слово не повторяем */
    r.text=got.text; r.trace=Object.assign({},r.trace,{talk2:got.topic||1}); LV.keep(String(inp.sid||'anon'),key,got.text);
    if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', talk:got.topic||'t'}); }
    return got.topic; }
  /* деталь ДЗ 3–6 (live/part.js): вопрос об элементе варианта — линия, видимость, разрез, размер, точки, «вышло не так», порядок, переход. Паспорт снят с модели; нет в нём — null */
  /* прежний ответ не трогаем: вердикт («да / нет», «это ошибка», «так бывает»), сверка, рассказ, вопрос по предмету, отказ в готовом ответе.
     Заменяем только общую фразу и честное «не записано»; про вид линии таблица особых случаев «бывает и так и так» уступает паспорту */
  function keeps(r,got){ const a=r.ui&&r.ui.ask||{}, t=String(r.text||''); if(got.force&&a.do!=='refuse'&&!a.quiz&&!a.premise&&a.retell==null&&!/^(Да|Нет)(?![а-яё])/.test(t)) return false;
    if(a.do==='refuse'||a.intent==='answer'||a.quiz||a.premise||a.fact||a.retell!=null||a.yn!=null||r.trace&&(r.trace.retell||r.trace.yn!=null||r.trace.quiz||r.trace.mind)) return true;
    /* прежний ответ уже назвал сам элемент («Это пирамидальное отверстие», «вырез K — треугольник») — он точнее */
    if(/^Это (?!ошибка|было|будет)\S+|^На главном виде вырез K — |^На любом виде полость не видно/.test(t)) return true;
    if(/не записано|не уверен|не знаю, что ответить/.test(t)) return false;
    if(got.kind==='line'&&(a.odd||a.symptom)) return false;
    return !!(a.odd||a.symptom)||/^(Да|Нет|Это ошибка|Ошибка|Так бывает|Бывает|Прямо «да»|Можно|Нельзя)(?![а-яё])/.test(t); }
  function parted(inp,r){ try{ const C=inp.C, k=inp.k|0, text=PII.scrub(String(inp.text).slice(0,300)); if(LV.K.hf(text)) return r; const got=require('./live/part').match(text,C,k); if(!got||keeps(r,got)) return r;
      const g=L.guard(got.text,Object.assign({},L.permit(C,k,Math.max(0,r.rung|0),{mode:'try'}),{hidden:[]}),{});   /* числа только из названий и текста шага; ответ задачи режем */
      if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return r;
      r.text=got.text; r.trace=Object.assign({},r.trace,{part:got.kind}); LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,got.text);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', part:got.kind}); } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* задача тетради wng68–89 (live/wb.js): вопрос о шаге — форма линии, размер, способ, точки, посредник, видимость, проверка — из паспорта задачи.
     Прежний вердикт, сверку, рассказ, вопрос по предмету и отказ в готовом не трогаем; отказ на «сколько решений / точек» снимаем. «Не записано» в паспорте
     заменяет только общую фразу */
  function passport(inp,r,mem){ try{ const C=inp.C, k=inp.k|0; if(!C.site) return r; const text=PII.scrub(String(inp.text).slice(0,300)); if(LV.K.hf(text)) return r;
      const W=require('./live/wb'), got=W.match(text,C,k); if(!got||W.claim(text)) return r;
      if(!got.own&&!W.generic(String(r.text||''),C)&&!(got.kind==='v'&&r.ui&&r.ui.ask&&r.ui.ask.yn!=null&&!/видн|видим|штрих/i.test(r.text))) return r; if(W.covers(r.text,got.text)) return r;
      if(mem&&mem.L.some(x=>x.a===got.text)) return r;   /* это уже сказано — не повторяем */
      const a=r.ui&&r.ui.ask||{}, was=String(r.text||''), no=a.do==='refuse'||a.intent==='answer';
      /* «да / нет» по фактам сильнее, кроме ответа не о том: спросили про видимость, а вердикт про другое */
      const stray=got.kind==='v'&&!/видн|видим|штрих|невидим/i.test(was);
      if(a.quiz||a.premise||a.fact||a.retell!=null||r.trace&&(r.trace.retell||r.trace.quiz||r.trace.mind)||!stray&&(a.yn!=null||r.trace&&r.trace.yn!=null)) return r;
      if(no&&!got.own&&!(got.num&&/решени|корн|(сколько|число)[^.]*точ|точ[^.]*сколько/.test(TALK.norm(text)))) return r;
      if(got.weak&&!stray&&!/Скажи, если расписать|Найди на чертеже|у меня не записано|не уверен|не знаю|Это было на шаге/.test(was)) return r;
      const g=L.guard(got.text,Object.assign({},L.permit(C,k,Math.max(0,r.rung|0),{mode:'try'}),{hidden:[]}),{}); if(!g.text||g.text.replace(/\s+/g,' ').trim()!==got.text) return r;
      /* прежний ответ просил назвать правило для каждой точки — эту просьбу оставляем вслед за самой проверкой */
      const said=got.kind==='c'&&/из какого правила получилась/.test(was)&&got.text.length<280?got.text+' И про каждую точку скажи, из какого правила она получилась.':got.text;
      r.text=said; r.trace=Object.assign({},r.trace,{wb:got.kind}); LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,said);
      if(r.ui){ r.ui.text=said; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(said,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', intent:no?'build':a.intent, wb:got.kind}); } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* вопрос вслед, а ответ уже звучал в последних четырёх: честно сказать, что другого не записано, и спросить, где застрял. Вердикт «да / нет» оставляем */
  function fresh(inp,r,mem,text,key){ const a=r.ui&&r.ui.ask||{}, said=mem.L.map(x=>x.a); if(a.yn!=null||r.trace&&r.trace.live&&r.trace.live.act==='re'||/^(Да|Нет)(?![а-яё])/.test(r.text)||!TALK.isFollowQ(TALK.norm(text))||/почему|провер|повтор|еще раз|напомни|проще|не понял|непонят/.test(TALK.norm(text))) return;   /* просит то же самое — повторить можно */
    const FW=require('./live/follow'); if(!FW.repeats(r.text,said,0.8)||require('./live/recall').own(text)) return;   /* назвал предмет сам («а длину как отложить?») — ответ по делу лучше отговорки */ const t=FW.stuck(said); r.text=t; r.trace=Object.assign({},r.trace,{talk2:'stuck'}); LV.keep(String(inp.sid||'anon'),key,t);
    if(r.ui){ r.ui.text=t; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=[]; } }
  /* поиск ошибки назад по шагам (live/backtrack.js): «с какого шага переделывать», «этот сошёлся», «всё стирать?», «как проверить X».
     Прямой ответ на конкретный признак (symptom.js), отказ, опрос и рассказ сильнее. AGENT_BACKTRACK=0 — выключен */
  const BT=require('./live/backtrack'), btMem=BT.store(now);
  function backtracked(inp,r,mem,key){ try{ if(process.env.AGENT_BACKTRACK==='0'||inp.pick||inp.topic||!inp.text||!r||!r.text) return r; const C=inp.C, k=inp.k|0, a=r.ui&&r.ui.ask||{}, text=PII.scrub(String(inp.text).slice(0,300));
      const F0=LV.F.of(C), id=String(inp.sid||'anon')+'|'+F0.key, st=inp.sid?btMem.get(id):null, drop=()=>{ btMem.drop(id); return r; };
      if(a.quiz||a.retell!=null||r.trace&&(r.trace.quiz||r.trace.retell)||a.do==='refuse'||a.intent==='answer'||RX_ANS.test(text)||RX_ANS2.test(text)) return drop();
      const what=BT.kind(text,!!st); if(!what) return drop();
      if(/^(search|vague)$/.test(what)){ const w=require('./live/symptom').match(text,C,k); if(w&&w.over&&(w.v==='err'||w.v==='ok')) return drop(); if(what==='vague'&&(a.mistake||LV.K.hf(text))) return drop(); }
      const got=BT.turn(text,C,k,st,mem?mem.L.map(x=>x.a):[]); if(!got||!passed(C,k,Math.max(0,r.rung|0))(got.text)) return drop();
      if(inp.sid) btMem.put(id,got.state);
      if(/^(how|search|vague|keep)$/.test(what)&&BT.enough(what,text,r.text,C,k)) return drop();
      /* прицельный слой уже ответил на сам вопрос: готовый способ проверки, разбор названного признака, названный шаг с ошибкой */
      const T=r.trace||{}; if(what==='how'&&T.self||what==='search'&&T.stuck||what==='vague'&&(T.symptom||T.other||T.stuck||T.odd||/^(unknown|check|clarify)$/.test(a.do||''))) return drop();
      r.text=got.text; r.trace=Object.assign({},r.trace,{backtrack:got.kind}); delete r.trace.yn; LV.keep(String(inp.sid||'anon'),F0.key+'|'+k,got.text); if(inp.sid) pending.take(String(inp.sid),F0.key+'|'+k);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:'build', intent:a.intent==='off'||a.intent==='answer'?'build':a.intent, backtrack:got.kind}); delete r.ui.ask.yn; delete r.ui.ask.clar; delete r.ui.ask.mistake; } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  async function turn2(inp){ let sym=null, wi=null, od=null; if(LV&&!inp.pick&&!inp.topic&&inp.text){ try{ sym=symptomOf(inp); if(sym&&sym.over&&!LV.quiz.pending(String(inp.sid||'anon'))){ await turn1(inp); const a=await sym.answer(); if(a) return a; } const q=await quizTurn(inp)||await premiseTurn(inp)||await factTurn(inp)||await coachTurn(inp)||await subjectTurn(inp); if(q) return q; od=oddOf(inp); wi=require('./live/whatif').match(PII.scrub(String(inp.text).slice(0,300)),inp.C,inp.k|0); if(od){ if(!od.strong&&(sym||wi)) od=null; else sym=wi=null; } }catch(e){ sym=null; wi=null; od=null; if(process.env.AGENT_LIVE_DEBUG) throw e; } }
    const typed=o.mind&&LV&&!inp.pick&&!inp.topic&&String(inp.text||''), key=typed?LV.F.of(inp.C).key+'|'+(inp.k|0):'', sid=String(inp.sid||'anon'), was=typed?LV.lastText(sid,key).slice(-1)[0]:null, r=await turn1(inp);
    if(LV&&!inp.pick&&!inp.topic&&inp.text&&r&&r.text){ converse(inp,r); const done=judged(inp,r); if(retold(inp,r)) return r; if(!done&&!carried(inp,r)){ pointed(inp,r); filled(inp,r); } threaded(inp,r); invite(inp,r);
      if(sym){ const said=!/^Прямо «да» или «нет»/.test(r.text)&&(done&&r.trace.yn!=null||/^(Да|Нет)(?![а-яё])/.test(r.text)), clash=sym.v==='ok'&&/^Нет(?![а-яё])/.test(r.text)||(sym.v==='err'||sym.v==='dep')&&/^Да(?![а-яё])/.test(r.text); /* спорим с «да/нет» только на жалобу о своём листе: «плоскость режет по эллипсу?» — вопрос по факту, его не трогаем */
        if(!said||clash&&/получ|вышл|вышел|выход|вылез|вылаз|выскоч|ушл|уш[её]л|уехал|улет|у меня|оказал|ошиб|так и (надо|должно)|(^|[^а-яё])не($|[^а-яё])/i.test(inp.text)) try{ const a=await sym.answer(); if(a) return a; }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; } }
      if(od) try{ const a=await oddTurn(inp,od); if(a) return a; }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; }
      /* вердикт по фактам не трогаем; кроме случая, когда «а можно / а если …» принят за утверждение и получил «нет», а таблица знает, что так можно */
      /* прежнее «да / нет» того же смысла оставляем как есть */
      if(wi&&(!(done&&r.trace.yn!=null)&&!(/^Да(?![а-яё])/.test(r.text)&&wi.v==='no')||/^Нет(?![а-яё])/.test(r.text)&&wi.permit)&&!(!wi.instead&&(wi.v==='no'&&/^Нет(?![а-яё])/.test(r.text)||wi.v==='yes'&&/^Да(?![а-яё])/.test(r.text)))) try{ const a=await whatifTurn(inp,wi); if(a) return a; }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; }
      if(done) return r; }
    if(!typed||o.lead&&inp.lead===true) return r; try{ const text=PII.scrub(typed.slice(0,600)); if(!o.mind.wants(text,r)) return r;
      const m=await o.mind.say({text, C:inp.C, k:inp.k|0, mode:inp.mode, rung:Math.max(0,r.rung|0), prev:was, draft:r.text, sid:inp.sid, aiOk:inp.aiOk===true}); r.trace=Object.assign({},r.trace,{mind:{ok:!!m.ok, kind:m.kind||null, why:m.why||null, rub:m.rub||0, ms:m.ms|0}});
      if(!m.ok) return r; const DO={refuse:'refuse', off:'unknown', yes:'check', no:'check', cant:'check'}[m.kind]||'build'; r.text=m.text; if(r.ui){ r.ui.text=m.text; r.ui.choices=null; r.ui.ask=Object.assign({},r.ui.ask,{do:DO, mind:m.kind}); } LV.keep(sid,key,m.text); return r;
    }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  /* рассказ о своих действиях (live/retell.js): каждое действие сверяется отдельно. Одиночный готовый «да / нет» не трогаем */
  function retold(inp,r){ try{ const C=inp.C, k=inp.k|0, got=require('./live/retell').match(PII.scrub(String(inp.text).slice(0,600)),C,k); if(!got) return false;
      const was=/^Да(?![а-яё])/.test(r.text)?true:/^Нет(?![а-яё])/.test(r.text)?false:null;
      if(got.soft?was!==false:got.n<2&&(got.v===null&&!(got.over&&was===false)||got.v===was)) return false; /* спор с прежним «да / нет» — за правилом шага: оно опознало каждое слово */ const DO=got.v===null?'build':'check';
      r.text=got.text; r.trace=Object.assign({},r.trace,{retell:got.parts}); LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,got.text);
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,k).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:DO, intent:DO, retell:got.v}); } return true; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return false; } }
  /* «да / нет» по фактам шагов (live/yn.js): вердикт по записанному факту модель уже не переписывает */
  function judged(inp,r){ try{ const got=LV.yn(Object.assign({},inp,{text:PII.scrub(String(inp.text).slice(0,600))}),r); if(!got) return false; const C=inp.C, DO=got.v===null?'build':'check';
      r.text=got.text; r.trace=Object.assign({},r.trace,{yn:got.v});
      if(r.ui){ r.ui.text=got.text; r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(got.text,ictx(C,inp.k|0).labels); r.ui.ask=Object.assign({},r.ui.ask,{do:DO, intent:DO, yn:got.v}); } return true; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return false; } }
  /* ответ по делу (live/point.js): вместо определения и пересказа — фраза шага под вид вопроса; склеенные вводные убираем */
  function pointed(inp,r){ try{ const got=r.trace&&r.trace.live&&r.trace.live.sure?null:LV.point(Object.assign({},inp,{text:PII.scrub(String(inp.text).slice(0,600))}),r), t=LV.clean(got?got.text:r.text); if(t===r.text) return; r.text=t;
      if(r.ui){ r.ui.text=t; if(got){ r.ui.hl=UI.marks(t,ictx(inp.C,inp.k|0).labels); r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.ask=Object.assign({},r.ui.ask,{do:'build', point:1}); } }
      if(got) r.trace=Object.assign({},r.trace,{point:got.j}); }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; } }
  /* понятия «X и Y» и вторая реплика о прошлом предмете (live/index.fill) */
  function filled(inp,r){ try{ if(r.trace&&r.trace.live&&r.trace.live.sure) return; const got=LV.fill(Object.assign({},inp,{text:PII.scrub(String(inp.text).slice(0,600))}),r); if(!got) return; r.text=got.text;
      if(r.ui){ r.ui.text=got.text; r.ui.hl=UI.marks(got.text,ictx(inp.C,inp.k|0).labels); r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.ask=Object.assign({},r.ui.ask,{do:'build', fill:1}); } }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; } }
  /* разговор: реплика вслед и запрет повтора (live/follow.js) — поверх ответа любого пути */
  function converse(inp,r){ try{ const C=inp.C, k=inp.k|0, a=LV.talk(Object.assign({},inp,{text:PII.scrub(String(inp.text).slice(0,600))}),r); if(r.trace&&r.trace.live&&r.trace.live.sure) return;   /* прямой ответ разговором не переписываем */
      const t=LV.ownLetters(LV.noVerdict(a?a.text:r.text,String(inp.text)),C); if(t===r.text) return;
      r.text=t; if(a){ const vis=ictx(C,k).labels; LV.keep(String(inp.sid||'anon'),LV.F.of(C).key+'|'+k,t); r.trace=Object.assign({},r.trace,{talk:a.kind||'alt'});
        if(r.ui){ r.ui.ask=Object.assign({},r.ui.ask,{do:'build', talk:a.kind||'alt'}); r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.hl=UI.marks(t,vis); } }
      if(r.ui) r.ui.text=t; }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; } }
  /* реплика вслед по фактам шага (live/index.carry): «то есть с фасада?», «а почему не …», «проще», «а видимое?» */
  function carried(inp,r){ try{ const got=LV.carry(Object.assign({},inp,{text:PII.scrub(String(inp.text).slice(0,600))}),r); if(!got) return false; const DO=got.v==null?'build':'check'; r.text=got.text; r.trace=Object.assign({},r.trace,{carry:got.rule},got.v==null?{}:{yn:got.v});
      if(r.ui){ r.ui.text=got.text; r.ui.hl=UI.marks(got.text,ictx(inp.C,inp.k|0).labels); r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.ask=Object.assign({},r.ui.ask,{do:DO, carry:got.rule},got.v==null?{}:{intent:DO, yn:got.v}); } return true; }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return false; } }
  /* нить разговора (live/dialog.js): «проще», «то есть…», возврат к предмету, потерянный предмет */
  function threaded(inp,r){ try{ const got=LV.thread(Object.assign({},inp,{text:PII.scrub(String(inp.text).slice(0,600))}),r); if(!got) return; r.text=got.text; r.trace=Object.assign({},r.trace,{dialog:got.rule});
      if(r.ui){ r.ui.text=got.text; r.ui.hl=UI.marks(got.text,ictx(inp.C,inp.k|0).labels); r.ui.choices=null; r.ui.show=null; r.ui.site=null; r.ui.ask=Object.assign({},r.ui.ask,{do:'build', dialog:got.rule}); } }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; } }
  async function turn1(inp){ if(!IN) return turn0(inp); const C=inp.C, k=inp.k|0, sid=inp.sid||'anon', text=String(inp.text||'');
    const buttons=!text||inp.pick||inp.topic;
    if(buttons){ const r=await turn0(inp), ai=r.ui&&r.ui.ask&&r.ui.ask.intent, fake={intent:IMAP[ai]||'other', fu:null, rep:false, strat:'plain', slots:{}, q:'', plan:{do:'delegate'}, cands:[]};
      const f=IN.finish(sid,fake,{text:r.text, do:r.ui&&r.ui.ask&&r.ui.ask.do||''},ictx(C,k)); return Object.assign(r,{intent:f.intent, reply_id:f.reply_id, suggest:f.suggest}); }
    /* прямой ответ по таблицам варианта и правил (live/elem.js, live/wbproj.js) — раньше пересказа шага */
    if(LV){ try{ const got=LV.sure(Object.assign({},inp,{text:PII.scrub(text.slice(0,600))})); if(got){ const r=await liveTurn(inp,{act:'step', sure:got, angry:false},null,false); if(r){ r.trace.live.sure=1; return r; } } }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; } }
    /* живая речь — первой; не её вопрос (есть свой предмет, которого нет в шаге) — прежний путь, а если он не ответил — снова про шаг */
    let ld=null, lm=null; if(LV){ try{ const tx=PII.scrub(text.slice(0,600)); lm=await liveMem(inp); ld=LV.understand(tx,C,k,lm); if(ld.act==='pass'&&!LV.knows(tx,C,k)) ld=null; else { const r=await liveTurn(inp,ld,lm,false); if(r) return r; } }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; ld=null; } }
    const viaLive=async()=>{ try{ return await liveTurn(inp,ld,lm,true); }catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return null; } };
    const cx=ictx(C,k), u=await IN.understand(sid,text,cx), d=IN.direct(sid,u,cx,'early');
    const mkDirect=d=>{ const decision_id=did(), f=IN.finish(sid,u,Object.assign({direct:true},d),cx), DO={refuse:'refuse', clarify:'clarify', direct:'unknown'}[d.do]||'unknown';
      const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:f.text, hl:[]});
      ui.buttons=d.do==='clarify'?[]:['hint_idea','attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS); ui.choices=null; ui.show=null; ui.site=null;
      ui.ask={intent:u.intent, do:DO, conf:u.conf, topic:null, ni:{by:u.by, strat:f.strat}};
      return {text:f.text, rung:0, action:'none', decision_id, ui, intent:f.intent, reply_id:f.reply_id, suggest:f.suggest, trace:{ask:{intent:u.intent, decision:'intent', conf:u.conf, do:DO, why:'AGENT_INTENT: прямой ответ', topic:null, scrubbed:false, prev:-1, p:null}, ni:{by:u.by, f:u.f, strat:f.strat, plan:f.plan, rub:u.rub||0}, leaks:[]}}; };
    if(d&&(!ld||['greet','meta','off'].indexOf(u.intent)>=0)) return mkDirect(d);
    if(!ld){ const cl=u.clarify&&!u.fu?IN.direct(sid,u,cx,'late'):null; if(cl&&cl.do==='clarify') return mkDirect(cl); }   /* расплывчатая реплика: один короткий вопрос с вариантами (suggest) */
    let r=await turn0(inp);
    if(ld){ if(LV.weak(r,ld)){ const x=await viaLive(); if(x) return x; } }
    let dd=r.ui&&r.ui.ask&&r.ui.ask.do||'', fb=false;
    /* пустой ответ («выбери шаг ниже», «не знаю», «не по курсу» на законный вопрос) → ответ из фактов ТЕКУЩЕГО шага: объект и часть выбирает намерение, а не общая справка */
    if(u.intent==='give'&&u.conf>=0.9&&(dd==='refuse'||dd==='clarify')){ const dl=IN.direct(sid,u,cx,'late'); if(dl&&dl.do==='refuse') return mkDirect(dl); }
    const refusing=dd==='refuse'||dd==='unknown'||dd==='clarify'&&!(r.ui&&r.ui.choices);
    if(refusing){ const dl=IN.direct(sid,u,cx,'late'); if(dl&&(dl.do==='refuse'&&dd==='refuse'||dl.do==='clarify'&&KNN[u.intent])) return mkDirect(dl); }
    const KN={where:['goal'], hint:['how'], why:['why'], explain:['what','goal'], define:['what','goal'], compare:['goal','why']}, bad=dd==='clarify'||dd==='unknown'||dd==='refuse'||dd==='site'&&(u.intent==='hint'||u.intent==='where');
    if(o.sw&&!C.site&&KN[u.intent]&&bad&&!(dd==='clarify'&&r.trace&&r.trace.sw)){ const n=C.q.steps.length, sl=u.slots||{}, j=u.intent==='where'?Math.min(n-1,k+1):sl.step!=null&&sl.step<n?sl.step:k;
      try{ const x=await turn0(Object.assign({},inp,{text:'', pick:{step:j, parts:KN[u.intent]}})); if(x&&x.ui&&x.ui.ask&&x.ui.ask.do==='build'&&x.text){ const pre=IN.lead(sid,u.intent); x.text=(pre?pre+' ':'')+x.text; r=x; dd='build'; fb=true; } }catch(e){} }
    /* C. персонализация (AGENT_ASK_MEM): строка из модели ученика — прошлая ошибка на этом шаге / слабый навык; та же проверка честности, что у T5 */
    let base=String(r.text||'').replace(/^Скажу по-другому\.\s*/,'');
    if(o.mem&&sid&&base&&{hint:1, why:1, explain:1, define:1, confused:1}[u.intent]&&!u.fu&&dd==='build'){ try{ const F=X.facts(C,k), me=await o.mem.profile(sid,F,{topic:null}), pe=me?own(me,{do:'build', intent:'lost'},C,k,Math.max(0,r.rung|0),cx.labels):[];
      if(pe.length){ base=pe[0]+' '+base; r.ui&&(r.ui.ask=Object.assign({},r.ui.ask,{me:{past:true}})); } }catch(e){} }
    const f=IN.finish(sid,u,{text:base, do:dd},cx);
    if(ld&&f.text) f.text=LV.polish(f.text);
    r.text=f.text; if(r.ui){ r.ui.text=f.text; r.ui.ask=Object.assign({},r.ui.ask,{ni:{by:u.by, strat:f.strat, fu:u.fu||null, rep:!!u.rep, fb, style:f.style!=null?f.style:undefined}}); }
    r.trace=Object.assign({},r.trace,{ni:{by:u.by, f:u.f, strat:f.strat, plan:f.plan, rub:u.rub||0}});
    return Object.assign(r,{intent:u.intent, reply_id:f.reply_id, suggest:f.suggest},f.style!=null?{style:f.style}:{}); }
  /* S1: сэндвич. Ответ — тот же {text, rung, action, decision_id, ui}; ui.ask.do: build | given | clarify (кнопки — шаги: ui.choices [{step, parts, label}])
     | refuse | unknown; ui.ask.sw — {src, parts, steps, rung, objs}. Открытая ступень текущего шага пишется в ledger (следующий вопрос — ступень выше). */
  const SWDO={build:'build', clarify:'clarify', given:'given', concept:'concept', refuse:'refuse', off:'unknown'};
  async function swTurn(inp,C,k,mode,sid,F,labels){ let u, mem=null, mm={use:false};
    /* S4: прошлый ход (структура) — вход анкеты: модели — только номер шага, части и ключи подписей; правила — sw/memo.apply */
    if(memo&&!inp.pick) mem=await memo.get(sid,C,k);
    if(inp.pick){ const f=o.sw.picked(inp.pick,C); if(!f) return null; u={form:f, src:'pick'}; }
    else u=await o.sw.understand(inp.text,Object.assign({C, k, sel:inp.sel},mem&&mem.j!=null?{memo:{j:mem.j, parts:mem.parts.slice(), objs:mem.objs.map(b=>b.l)}}:{}),{sid});   /* sid — только для проверки согласия (H), модели не уходит */
    if(memo&&!inp.pick){ const a=MEMO.apply(u.form,mem,inp.text,{C, k, sel:inp.sel}); u=Object.assign({},u,{form:a.form}); mm=a.memo; }
    const form=u.form; if(form.intent==='other') return null;
    const cx=await ctxOf(sid,C,k,F);
    /* S4: второе «не понял» подряд — не пересказ, а кнопка подсказки по лестнице: ступень открывает политика (кнопка → рантайм), не текст */
    if(mm.offer) return offerTurn(C,k,sid,F,form,mem,cx,u);
    let r=await o.sw.answer({C, k, mode, form, sel:inp.sel, cx:Object.assign({prev:cx.prev, p:cx.p, attempted:!!inp.attempted},mm.again?{again:true, hold:true}:{}), canaries:inp.canaries,
      memo:mm.use?(mm.again?'again':'prev'):null, sid});   /* S5: режим памяти — в ключ кэша рассказчика (again не кэшируется); H: sid — только согласие */
    if(r.res.do==='pass') return null;
    /* ложный отказ «такого понятия нет», а слово — из текущего шага или условия: вместо него фраза шага */
    { const T0=require('./sw/say').T.cptUnk; if(String(r.text).indexOf(T0)>=0){ const own=require('./live/which').instead(C,k,inp.text), g=own&&L.guard(own,Object.assign({},L.permit(C,k,Math.max(0,cx.prev),{mode:'try'}),{hidden:[]}),{});
      if(g&&g.text) r=Object.assign({},r,{text:r.text.replace(T0,()=>g.text)}); } }
    const f=r.facts, d=SWDO[f.do]||'unknown', decision_id=did(), st=f.steps&&f.steps[0];
    let rung=Math.max(0,cx.prev);
    if(memo) await memo.put(sid,C,k,{j:f.do==='build'&&st?st.j:null, parts:f.parts, sh:st?['what','goal','how','why','chk','err'].filter(p=>st[p]!=null&&f.parts.indexOf(p)>=0).concat(st.how&&st.rung<=1?['goal']:[]):[],
      objs:form.objs.filter(b=>b.l&&!b.arg), tm:form.objs.map(b=>b.term).filter(Boolean), rung:st?st.rung:0, do:f.do, n:mm.again&&mem?mem.n+1:0});
    if(f.do==='build'&&st&&st.j===k&&st.rung>cx.prev&&sid&&o.store&&!mm.again){ rung=st.rung;
      try{ const Lg=await ledger.load(sid,C,k); await ledger.commit(sid,C,k,Object.assign({},Lg.step,{prev:st.rung, hints:(Lg.step.hints|0)+1}),null,null); }catch(e){} }
    /* подсветка (S2): объекты, названные в ответе, затем объекты шага — только видимое на чертеже (шаги 0..k и условие), не больше 6 */
    const vis=require('./sw/objects').visible(C,k).map(x=>x.l).filter((x,i,a)=>a.indexOf(x)===i);
    const hl=(f.do==='build'&&st?UI.marks(r.text,vis).concat(st.labels.filter(l=>vis.indexOf(l)>=0)):[]).filter((x,i,a)=>a.indexOf(x)===i).slice(0,6);
    if(f.do==='given') (f.given||[]).forEach(key=>require('./sw/objects').index(C).items.filter(x=>x.key===key&&x.step<0).forEach(x=>{ if(hl.length<6&&hl.indexOf(x.l)<0) hl.push(x.l); }));
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text:r.text, hl});
    const next=LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))];
    ui.buttons=[next,'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS);
    ui.ask={intent:form.intent, do:d, conf:form.conf, topic:null, sw:Object.assign({src:u.src, say:r.src, parts:f.parts.slice(), steps:(f.steps||[]).map(s=>s.j), rung:st?st.rung:null, objs:form.objs.map(b=>b.l).filter(Boolean)},memo?{memo:mm.use?(mm.again?'again':'prev'):null}:{})};
    ui.choices=f.do==='clarify'?f.choices.map(c=>({step:c.step, parts:c.parts, label:c.label})):null;
    ui.show=null; ui.site=null;
    if(o.features&&sid){ try{ await o.features.record(sid,{e:'ag_ask', t:C.q.type, seed:C.q.seed, k, i:form.intent==='build'?'explain':form.intent, do:d, tp:null, c:Math.round(form.conf*100), by:'srv'},{ref:F.ref}); }catch(e){} }
    return {text:r.text, rung, action:'none', decision_id, ui, trace:{ask:{intent:form.intent, decision:'sw', conf:form.conf, do:d, why:r.res.why, topic:null, scrubbed:false, prev:cx.prev, p:cx.p},
      sw:{form, src:u.src, why:u.why||null, res:r.res, facts:f, say:r.src, narr:r.narr||null, cache:{n:r.cache||null, u:u.cache||null}, rub:(u.rub||0)+(r.narr&&r.narr.rub||0),
        /* H: журнал хода — какая ступень ответила на ВХОДЕ (haiku | yandex | rules | cache | pick) и ВЫХОДЕ (haiku | yandex | cache | tpl), коды провалов; без текста */
        who:{u:u.by||u.src, n:r.by||null, f:(u.f||[]).concat(r.f||[])}}, leaks:r.leaks}}; }
  /* S4: предложение подсказки (второе «не понял»): короткий текст без фактов шага + кнопки лестницы; ledger не двигается, память — n + 1 */
  async function offerTurn(C,k,sid,F,form,mem,cx,u){ const next=LADDER[Math.max(0,Math.min(LADDER.length-1,cx.prev))], decision_id=did();
    const text=require('./sw/say').T.offer(UI.LABELS[next]), rung=Math.max(0,cx.prev);
    await memo.put(sid,C,k,{j:mem.j, parts:mem.parts, sh:mem.sh, objs:mem.objs, tm:mem.tm, rung:mem.rung, do:'offer', n:mem.n+1});
    const ui=UI.reply({decision:{decision_id, action:'none', candidates:[]}, text, hl:[]});
    ui.buttons=[next,'attempt'].map(btn).filter(Boolean).slice(0,UI.MAX_BUTTONS);
    ui.ask={intent:'build', do:'offer', conf:form.conf, topic:null, sw:{src:u.src, say:'tpl', parts:[], steps:[mem.j], rung:null, objs:[], memo:'offer'}};
    ui.choices=null; ui.show=null; ui.site=null;
    if(o.features&&sid){ try{ await o.features.record(sid,{e:'ag_ask', t:C.q.type, seed:C.q.seed, k, i:'explain', do:'offer', tp:null, c:Math.round(form.conf*100), by:'srv'},{ref:F.ref}); }catch(e){} }
    return {text, rung, action:'none', decision_id, ui, trace:{ask:{intent:'build', decision:'sw', conf:form.conf, do:'offer', why:'второе «не понял»', topic:null, scrubbed:false, prev:cx.prev, p:cx.p},
      sw:{form, src:u.src, why:u.why||null, res:{do:'offer', why:'второе «не понял»'}, facts:null, say:'tpl', narr:null, memo:'offer'}, leaks:[]}}; }
  /* наставник-модель (lead.js): сначала полный ход правил, потом модель говорит, а расчёт проверяет; не прошла — ответ правил без изменений */
  async function led(inp){ const r=await turn(inp); if(!o.lead||inp.lead!==true||inp.pick||inp.topic||!inp.text||!r||!r.text) return r;
    try{ const labels=ictx(inp.C,inp.k|0).labels, m=await o.lead.turn(inp,r,{labels}); r.trace=Object.assign({},r.trace,{lead:{ok:!!m.ok, move:m.move||null, why:m.why||null, first:m.first||null, fix:m.fix|0, rub:m.rub||0, ms:m.ms|0}}); if(!m.ok) return r;
      r.text=m.text; if(LV) LV.keep(String(inp.sid||'anon'),LV.F.of(inp.C).key+'|'+(inp.k|0),m.text);
      if(r.ui){ r.ui.text=m.text; r.ui.choices=null; r.ui.show=null; r.ui.hl=m.show.concat(UI.marks(m.text,m.labels||labels)).filter((l,i,a)=>a.indexOf(l)===i).slice(0,6);
        r.ui.lead={move:m.move, say:m.say, fixed:!!m.fix, card:m.card>0, human:m.human};
        r.ui.ask=Object.assign({},r.ui.ask,{do:{refuse:'refuse', off:'unknown', handoff:'unknown', check:'check'}[m.move]||'build', lead:m.move}); } return r; }
    catch(e){ if(process.env.AGENT_LIVE_DEBUG) throw e; return r; } }
  return {turn:led, ctxOf, intent:IN}; }

module.exports={create, read, plan, validate, safe, cleanEv, INTENTS, DOS, SRC, T, RX_ANS, RX_LOST};
