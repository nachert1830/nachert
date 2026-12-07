/* ═══ Лаборатория обучения (docs/LAB.md) ═══
   Агент учится не на 👍, а на том, решает ли студент потом сам. Здесь — то, что одинаково у сайта (self.LAB) и сервера (require):
     EXPS     — эксперименты, записанные ДО начала (предрегистрация). После даты start поля из FROZEN менять нельзя:
                их отпечаток лежит в server/lib/lab/prereg.lock.json, и проверка (server/test/lab.test.js) упадёт.
                Хотите другой дизайн — новый эксперимент с новым id.
     arm      — ветвь студента: хеш (анонимный id браузера + id эксперимента). Сервер пересчитывает её сам и браузеру не верит.
     analyze  — разбор по заранее объявленным метрикам; до набора minN в каждой ветви разница НЕ показывается никому,
                даже владельцу (защита от «подглядывания» и остановки на удачном шуме).
   Единица наблюдения — студент (анонимный id), а не попытка: одно наблюдение на студента по каждой метрике. */
(function(){ 'use strict';

const EXPS=[
  { id:'e1-nudge',
    start:'2026-12-07',
    title:'Наставник сам предлагает первую подсказку в «Решу сам»',
    arms:['wait','nudge'], control:'wait',
    /* ветвь nudge: на скрытом шаге «Решу сам» после idle секунд без касаний экрана — одна тихая строка под шагом (не окно, не звук):
       предложение первой ступени подсказки (та же кнопка «Подсказка», что у студента; не ответ). Студент в это время чертит на бумаге,
       поэтому порог большой и строка ничего не перекрывает. Не чаще одного раза на шаг задачи, «Больше не предлагать» выключает совсем. */
    idle:150,
    hypothesis:'Проактивное предложение первой подсказки (ветвь nudge) повышает долю студентов, которые заканчивают «Решу сам» до сверки, '+
      'и при этом не снижает их самостоятельность: на следующей задаче того же типа они решают сами без подсказок не реже, чем без предложения (ветвь wait).',
    primary:'transfer',
    secondary:['finish','osr'],
    /* решение — по нижней и верхней границе 95 % доверительного интервала разницы долей (nudge − wait), Ньюкомб-Уилсон */
    margin:-0.05,
    minN:400,
    decision:'Только когда в каждой ветви transfer наблюдался у ≥ minN студентов. '+
      'transfer: нижняя граница > 0 — «учит лучше»; верхняя < 0 — «вредит самостоятельности, выключить»; '+
      'нижняя > margin и у finish нижняя > 0 — «не вредит и вовлекает: включить всем»; иначе — «разницы не видно, оставить как было».' },
  /* ── 07.12: волна недели РК3 (docs/PREREG-2026-12-07.md). Ветви — hash:'fmix' (независимы от e1 и друг от друга).
     Разбор — tools/analyze-ab.js по выгрузке GET /api/admin/lab/export (ext); здесь сводка показывает только набор.
     stop не заморожен: после него события этих экспериментов не пишутся. ── */
  { id:'e2-socratic', start:'2026-12-08', stop:'2026-12-13', hash:'fmix', ext:'tools/analyze-ab.js',
    title:'После ошибки в «Решу сам» — сократовский вопрос наставника вместо простого «Неверно»',
    arms:['plain','socratic'], control:'plain',
    hypothesis:'После неверной сверки в «Решу сам» РК3 сократовский вопрос наставника (ветвь socratic) вместо простого «Неверно» (plain) '+
      'повышает долю студентов, которые дорешивают тот же вариант сами, и долю верных без подсказок на следующем варианте той же темы.',
    primary:'fix', secondary:['next','next_try','reveal','abandon','tfix'],
    analysis:'Студент — единица; триггер — первая неверная сверка (fail, kind num|self). fix: retry ok=1 того же варианта (t, sd) за 30 мин до reveal. '+
      'next: первая сверка res нового варианта (sd другой) той же темы за 48 ч — ok=1 и h=0 (среди попробовавших). Подтверждающее семейство Холма: '+
      'e2.fix, e2.next, e3.d1, e4.solo48; двусторонний α = 0,05; ДИ Ньюкомба; z-тест (Фишер при ожидаемых < 5). Срез 2026-12-14T00:00Z.',
    minN:50,
    decision:'fix: p(Холм) < 0,05 и нижняя граница > 0 — «помогает дорешать»; next: p(Холм) < 0,05 и нижняя > 0 — «переносится». '+
      'Включить всем, если fix подтверждён и у next нижняя граница > −5 п. п., а abandon не выше контроля (нижняя граница разницы ≤ 0). '+
      'abandon: нижняя граница разницы > +5 п. п. — «вредит», выключить. Меньше minN студентов с fix в ветви — только описание, без вывода.' },
  { id:'e3-plan', start:'2026-12-08', stop:'2026-12-13', hash:'fmix', ext:'tools/analyze-ab.js',
    title:'«План на завтра» от наставника после первой сверки — возвращаются ли на следующий день',
    arms:['none','plan'], control:'none',
    hypothesis:'Карточка наставника «план на завтра» после первой сверки «Решу сам» (тема от движка, выбор времени) повышает долю студентов, вернувшихся на следующий день (D1).',
    primary:'d1', secondary:['d3','starts48'],
    analysis:'Триггер — первая сверка res в окне. d1: любое событие студента в следующий календарный день по Москве (UTC+3); '+
      'триггеры, у которых следующий день не закончился к срезу, не входят. Холм по семейству из 4 (см. e2-socratic).',
    minN:50,
    decision:'d1: p(Холм) < 0,05 и нижняя граница > 0 — «возвращает»: включить всем. Иначе — оставить как было; интервал публикуется в любом случае.' },
  { id:'e4-predict', start:'2026-12-08', stop:'2026-12-13', hash:'fmix', ext:'tools/analyze-ab.js',
    title:'«Как думаешь, что дальше?» перед шагом в «Смотрю»',
    arms:['next','predict'], control:'next',
    hypothesis:'Вопрос «Как думаешь, что строим дальше?» перед показом шага в «Смотрю» РК3 (predict) вместо кнопки «Дальше» (next) '+
      'повышает долю студентов, которые за 48 ч решают сами без подсказок новый вариант той же темы.',
    primary:'solo48', secondary:['try48','solo_cond','watch_done'],
    analysis:'Триггер — первое открытие «Смотрю» (watch, t, sd). solo48: за 48 ч res той же темы с другим sd, ok=1, h=0 (все с триггером, ITT; '+
      'не попробовавшие — 0). Холм по семейству из 4 (см. e2-socratic).',
    minN:50,
    decision:'solo48: p(Холм) < 0,05 и нижняя граница > 0 — «предсказание учит»: включить всем, если watch_done не ниже контроля больше чем на 10 п. п. '+
      '(нижняя граница разницы > −10 п. п.). Иначе — оставить как было.' }
];
/* поля, которые после start заморожены */
const FROZEN=['id','start','arms','control','idle','hypothesis','primary','secondary','margin','minN','decision','hash','analysis','ext'];   /* hash, analysis, ext — нет у e1-nudge, его отпечаток прежний */
const METRICS={
  transfer:'Самостоятельность: на следующей задаче того же типа «сошлось» без единой подсказки (первая такая пара у студента)',
  finish:'Доведение до конца: начатое «Решу сам» дошло до сверки ответа хотя бы раз',
  osr:'Удержание: через 7+ дней после прошлой попытки той же темы — «сошлось» без подсказок (первое такое событие у студента)',
  /* волна 07.12 (разбор — tools/analyze-ab.js, определения — docs/PREREG-2026-12-07.md) */
  fix:'Дорешал тот же вариант сам за 30 мин после первой ошибки (до «Показать решение»)',
  next:'Следующий вариант той же темы за 48 ч — сошлось без подсказок (среди попробовавших)',
  next_try:'Попробовал новый вариант той же темы за 48 ч после ошибки', reveal:'Нажал «Показать решение» за 30 мин после ошибки',
  abandon:'Ни одного действия 30 мин после ошибки (ограничитель)', tfix:'Секунд от ошибки до верного повтора (описательно)',
  d1:'Вернулся на следующий календарный день (МСК)', d3:'Вернулся в дни d+1…d+3', starts48:'Начатых «Решу сам» за 48 ч',
  solo48:'За 48 ч решил сам без подсказок новый вариант той же темы (ITT)', try48:'За 48 ч начал новый вариант той же темы',
  solo_cond:'Первая сверка нового варианта — без подсказок (среди попробовавших)', watch_done:'Досмотрел разбор до конца за 60 мин (ограничитель)' };
const MLIST=x=>[x.primary].concat(x.secondary);
const EVENTS=['start','res','osr','nudge','nudge_ok','nudge_no','nudge_off','rk3',
  /* волна 07.12 (docs/PREREG-2026-12-07.md, приложение Б) */
  'fail','retry','reveal','visit','plan','plan_ok','plan_no','plan_back','watch','watch_end','pred','pred_skip'];   /* rk3 — после РК3: какие задачи решил (проверка движка, lk/lib/rk3engine.js → check) */

const byId=id=>EXPS.find(x=>x.id===id)||null;
const dayOf=t=>new Date(t).toISOString().slice(0,10);
const active=(x,t)=>dayOf(t)>=x.start&&!(x.stop&&dayOf(t)>x.stop);
/* FNV-1a, 32 бита: одинаково в браузере и на сервере, равномерно по ветвям */
function hash(s){ let h=0x811c9dc5; s=String(s); for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,0x01000193)>>>0; } return h>>>0; }
const okLid=s=>typeof s==='string'&&/^[a-z0-9]{16}$/.test(s);
/* 07.12: у FNV-1a младший бит — чётность младших битов символов (множитель нечётный), поэтому hash(lid|id) % 2 у ЛЮБЫХ двух
   экспериментов с двумя ветвями совпадает или противоположен у всех студентов: параллельные эксперименты были бы полностью
   скоррелированы. Новые эксперименты пишут hash:'fmix' — хеш перемешивается финализатором MurmurHash3, ветви независимы
   (server/test/lab.test.js). e1-nudge идёт с 07.12 по старой формуле и не меняется: сменить ветви на ходу нельзя. */
function fmix(h){ h^=h>>>16; h=Math.imul(h,0x85ebca6b)>>>0; h^=h>>>13; h=Math.imul(h,0xc2b2ae35)>>>0; h^=h>>>16; return h>>>0; }
function arm(lid,id){ const x=byId(id); if(!x||!okLid(lid)) return x?x.control:null; const h=hash(lid+'|'+x.id); return x.arms[(x.hash==='fmix'?fmix(h):h)%x.arms.length]; }
function arms(lid,t){ const o={}; EXPS.forEach(x=>{ if(active(x,t)) o[x.id]=arm(lid,x.id); }); return o; }
/* канонический вид замороженных полей — для отпечатка предрегистрации (сам sha256 считает сервер/проверка) */
function frozen(x){ const o={}; FROZEN.forEach(k=>{ if(x[k]!==undefined) o[k]=x[k]; }); return JSON.stringify(o); }

/* ── статистика: доля и разница долей с 95 % интервалом ── */
const Z=1.959964;
function wilson(k,n){ if(!n) return {p:null,lo:null,hi:null}; const p=k/n, z2=Z*Z, d=1+z2/n, c=(p+z2/(2*n))/d, h=Z*Math.sqrt(p*(1-p)/n+z2/(4*n*n))/d;
  return {p,lo:Math.max(0,c-h),hi:Math.min(1,c+h)}; }
/* Newcombe (1998), метод 10: разница p1 − p0 с интервалом из интервалов Уилсона — честен на малых выборках и у 0 % / 100 % */
function newcombe(k1,n1,k0,n0){ if(!n1||!n0) return {d:null,lo:null,hi:null}; const a=wilson(k1,n1), b=wilson(k0,n0), d=a.p-b.p;
  return {d,lo:d-Math.sqrt((a.p-a.lo)**2+(b.hi-b.p)**2),hi:d+Math.sqrt((a.hi-a.p)**2+(b.p-b.lo)**2)}; }

/* ── разбор эксперимента. ev: [{lid, e, t (тема), ok, h (подсказок), ts, arms:{id:ветвь}}] — как лежит в таблице lab ── */
function outcomes(list){ const o={}, res=list.filter(x=>x.e==='res').sort((a,b)=>a.ts-b.ts), seen=new Set();
  if(list.some(x=>x.e==='start')) o.finish=res.length?1:0;
  for(const r of res){ if(seen.has(r.t)){ o.transfer=r.ok&&!r.h?1:0; break; } seen.add(r.t); }
  const s=list.filter(x=>x.e==='osr').sort((a,b)=>a.ts-b.ts)[0]; if(s) o.osr=s.ok?1:0;
  const n=list.filter(x=>x.e==='nudge').length; if(n) o.nudged=1;
  return o; }
function analyze(x,ev,at){ if(typeof x==='string') x=byId(x); if(!x) return null;
  const t0=Date.parse(x.start+'T00:00:00Z'), by={}, MS=MLIST(x);
  if(x.ext){ /* разбор — внешним скриптом по предрегистрации; здесь только набор по ветвям (без исходов — слепо) */
    const seen={}; x.arms.forEach(a=>{ seen[a]=new Set(); }); (ev||[]).forEach(e=>{ if(!e||!okLid(e.lid)||e.ts<t0) return; const a=e.arms&&e.arms[x.id]; if(seen[a]) seen[a].add(e.lid); });
    const arms={}; x.arms.forEach(a=>{ arms[a]={students:seen[a].size}; });
    return {id:x.id,title:x.title,start:x.start,hypothesis:x.hypothesis,primary:x.primary,metrics:[],minN:x.minN,ready:false,progress:null,arms,effects:{},at:at||Date.now(),
      verdict:'Идёт набор (слепо): '+x.arms.map(a=>a+' '+arms[a].students).join(', ')+' студентов. Разбор — node '+x.ext+' по выгрузке GET /api/admin/lab/export после '+(x.stop||'конца')+' (docs/PREREG-2026-12-07.md).'}; }
  (ev||[]).forEach(e=>{ if(!e||!okLid(e.lid)||e.ts<t0) return; const a=e.arms&&e.arms[x.id]; if(x.arms.indexOf(a)<0) return;
    /* одна ветвь на студента: сервер её не меняет, но на всякий случай берём первую увиденную */
    const s=by[e.lid]||(by[e.lid]={arm:a,list:[]}); if(s.arm===a) s.list.push(e); });
  const per={}; x.arms.forEach(a=>{ per[a]={students:0}; MS.forEach(m=>per[a][m]={n:0,k:0}); per[a].nudged=0; });
  Object.values(by).forEach(s=>{ const P=per[s.arm], o=outcomes(s.list); P.students++; if(o.nudged) P.nudged++;
    MS.forEach(m=>{ if(o[m]!=null){ P[m].n++; P[m].k+=o[m]; } }); });
  const tr=x.arms.filter(a=>a!==x.control), m0=x.primary, nMin=Math.min.apply(null,x.arms.map(a=>per[a][m0].n));
  const ready=nMin>=x.minN, out={id:x.id,title:x.title,start:x.start,hypothesis:x.hypothesis,primary:x.primary,metrics:MS,minN:x.minN,ready,
    progress:nMin, arms:{}, effects:{}, verdict:null, at:at||Date.now()};
  x.arms.forEach(a=>{ const P=per[a]; out.arms[a]={students:P.students,nudged:P.nudged}; MS.forEach(m=>{ out.arms[a][m]={n:P[m].n}; }); });
  if(!ready){ out.verdict='Идёт набор: '+nMin+' из '+x.minN+' студентов с исходом «'+m0+'» в каждой ветви. Результаты скрыты до набора — так записано в предрегистрации.'; return out; }
  /* набор есть — доли, интервалы, разница с контролем и решение по правилу из предрегистрации */
  x.arms.forEach(a=>MS.forEach(m=>{ const c=per[a][m]; Object.assign(out.arms[a][m],{k:c.k},wilson(c.k,c.n)); }));
  tr.forEach(a=>{ out.effects[a]={}; MS.forEach(m=>{ const c=per[a][m], b=per[x.control][m]; out.effects[a][m]=newcombe(c.k,c.n,b.k,b.n); }); });
  const e=out.effects[tr[0]], T=e[m0], F=e.finish;
  out.verdict=T.lo>0?'учит лучше':T.hi<0?'вредит самостоятельности — выключить':(T.lo>x.margin&&F&&F.lo>0)?'не вредит и вовлекает — включить всем':'разницы не видно — оставить как было';
  return out; }

const pct=v=>v==null?'—':(Math.round(v*1000)/10).toString().replace('.',',')+' %';
const pp=v=>v==null?'—':((v>0?'+':'')+(Math.round(v*1000)/10).toString().replace('.',',')+' п. п.');
/* короткий отчёт для сводки владельцу и задачи «обращения» (markdown) */
function report(r){ if(!r) return ''; const L=['**'+r.title+'** (`'+r.id+'`, с '+r.start+')','Гипотеза: '+r.hypothesis];
  Object.keys(r.arms).forEach(a=>{ const A=r.arms[a]; L.push('- ветвь `'+a+'`: студентов '+A.students+(A.nudged?', получили предложение '+A.nudged:'')+'; '+
    (r.metrics||[]).map(m=>m+' '+(r.ready&&A[m].p!=null?pct(A[m].p)+' (n='+A[m].n+')':'n='+A[m].n)).join(', ')); });
  Object.keys(r.effects).forEach(a=>{ const E=r.effects[a]; L.push('- разница `'+a+'` − контроль: '+Object.keys(E).map(m=>m+' '+pp(E[m].d)+' [95 % ДИ '+pp(E[m].lo)+'; '+pp(E[m].hi)+']').join('; ')); });
  L.push('Итог: **'+r.verdict+'**'); return L.join('\n'); }

const M={EXPS,FROZEN,METRICS,MLIST,EVENTS,byId,active,hash,fmix,okLid,arm,arms,frozen,wilson,newcombe,outcomes,analyze,report};
if(typeof module!=='undefined'&&module.exports) module.exports=M; else self.LAB=M;
})();
