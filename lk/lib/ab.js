/* ═══ Разбор A/B по предрегистрации docs/PREREG-2026-12-07.md — ядро без файлов (Node и браузер) ═══
   Вынесено из tools/analyze-ab.js 07.12, чтобы карточка «Эксперименты» в #/me (new/lab-ui.js) считала те же числа, что CLI.
   Node: require('lk/lib/ab.js'); браузер: self.LABAB (нужен ../lk/lib/lab.js → self.LAB). Определения метрик — без изменений. */
(function(){ 'use strict';
const LAB=typeof module!=='undefined'&&module.exports?require('./lab.js'):self.LAB;
const MIN=60e3, HOUR=3600e3, DAY=864e5, MSK=3*HOUR;
const mskDay=ts=>Math.floor((ts+MSK)/DAY);
const mskDayEnd=d=>(d+1)*DAY-MSK;   /* первая миллисекунда следующего дня по Москве, в UTC */

/* ── эксперименты волны 07.12 — из lk/lib/lab.js (там же предрегистрация под замком CI: tools/lab/lock.js), разбор — здесь ── */
/* подтверждающее семейство для поправки Холма — 4 проверки (docs/PREREG-2026-12-07.md, раздел 5) */
const FAMILY=[['e2-socratic','fix'],['e2-socratic','next'],['e3-plan','d1'],['e4-predict','solo48']];
/* волна W1–W6 (07.12, вечер; docs/HYPOTHESES-2026-12-07.md §2, PREREG §8): своё семейство Холма из первичных метрик волны
   (W3 e7-next и W6 e10-aar исключены до старта; их метрики topics72 и mockfix72 остались определёнными, но ни в одной записи не участвуют),
   отдельно от H1–H3 (их поверхность не меняется). Эксперимент, снятый с волны, — удалить его строку здесь, в GUARD и TRIGGER. */
const WAVE2=[
  ['e5-stuck','done2h'],
  ['e6-gap','solo48'],
  ['e8-back','solo48'],
  ['e9-bank','clean72']];
/* волна 2 (08.12; docs/WEEK-MAX-2026-12-07.md §2, PREREG §8): своё семейство Холма WAVE3 — 6 первичных метрик, отдельно от FAMILY и WAVE2.
   e12-explain (по шагу) и e14-first (по аккаунту) считаются своими скриптами (tools/lab/step-ab.js, tools/lab/tutor-ab.js); их p передаются
   в analyzeAll через o.extP {'e12-explain.nx1': p, 'e14-first.out30': p} (CLI --extp=файл.json). Нет p — в поправке стоит 1 (консервативно:
   m = 6 всегда). Эксперимент, снятый с волны, — удалить его строку здесь, в GUARD и TRIGGER. */
const WAVE3=[
  ['e11-fade','solo48'],
  ['e12-explain','nx1'],
  ['e7-next','topics48'],
  ['e10-aar','mockfix48'],
  ['e13-conf','mockfix48'],
  ['e14-first','out30']];
/* 08.12, поздний вечер: U1 (e18-think, gacc72) и e20-why (gnext) — семьи из одной проверки, разбор tools/lab/guess-ab.js; U3 (e19) — hold.
   Здесь остаются только определения back48 / next_s / self_ok / rk3try (их берёт и guess-ab.js) */
const U1=[['e18-think','gacc72']], U3=[['e20-why','gnext']];
const FAMILIES=[FAMILY,WAVE2,WAVE3];
const GUARD={'e2-socratic':['abandon'],'e4-predict':['watch_done'],   /* ограничители: смотрят на вред, решения «включить» не дают */
  'e5-stuck':['abandon'],
  'e6-gap':['abandon'],
  'e8-back':['abandon'],
  'e9-bank':['abandon'],
  /* волна 2 (e12-explain, e14-first — ограничители в своих скриптах: quit_s, down) */
  'e11-fade':['abandon'],
  'e7-next':['abandon'],
  'e10-aar':['abandon'],
  'e13-conf':['abandon'],
  'e18-think':['next_s'],'e19-explain':['next_s']};
const EXPS=LAB.EXPS.filter(x=>x.ext==='tools/analyze-ab.js').map(x=>Object.assign({},x,{
  confirm:FAMILIES.reduce((a,F)=>a.concat(F),[]).filter(f=>f[0]===x.id).map(f=>f[1]), guard:GUARD[x.id]||[] }));

/* ── метрики: функция от событий студента (по времени) и момента среза → значение или null (нет наблюдения) ── */
/* события, которые показывает сайт сам, а не делает студент: не считаются действием */
const AUTO=['fail','visit','plan','nudge'];
/* волна W1–W6: показы приёмов сайтом (нет поля a или a='show') — тоже не действие студента; нажатие (a = go | no | off) и открытие цепочки gap — действие.
   Этих событий до волны не было, поэтому abandon у e1–e4 по прежним событиям считается как раньше. */
const SHOWN=['stuck','back','bank','aar','fade'];   /* fade (волна 2, F1): показ кнопки a=show — не действие, a=go — действие; до 09.12 событий fade нет — счёт волны 1 прежний */
/* волна 2 (08.12): событий волны 2 до 09.12 не было. Разбор экспериментов, начатых раньше (H1–H3, волна 1), их не видит — иначе «Сверить» шага (stp),
   использование (use) и т. п. стали бы «действием» в abandon и «заходом» в d1 с середины эксперимента. Их определения и поток событий — прежние. */
const W2EV=['rk3res','fade','stp','chk','expl','conf','rkg_start','rkg_done','ig_nk','dzc','use','svy','fin','dzstk','dzq','dzpl','dzout','dzt','open','next','self'];   /* fin, stp с m — поведение по шагам (08.12): прежние метрики их не видят, видит m2 */
/* 08.12: старт волны 2 перенесён на 08.12 — тот же день, что у волны 1, поэтому «волна 1» определяется не датой, а списком: не в WAVE3 */
const inW2=x=>WAVE3.some(f=>f[0]===x.id)||x.start>='2026-12-09';   /* записи со стартом 09.12 и позже (U1, U3) видят все события, включая B0 */
/* начало окна эксперимента: фактический старт go (ISO, волна 2 — время выпуска), если записан; иначе 00:00 UTC даты start */
const t0Of=x=>x.go?Date.parse(x.go):Date.parse(x.start+'T00:00:00Z');
/* тетради и ДЗ (08.12): события-инструмент wbs, wbr, dzs, dzchk появятся на сайте не раньше 09.12. Эксперименты со стартом до 09.12 (H1–H3, волна 1,
   волна 2) записаны без них — их разбор эти события не видит: иначе открытие тетради стало бы «действием» в abandon и «заходом» в d1. */
const W4EV=['wbs','wbr','dzs','dzchk'], W4START='2026-12-09';   /* волна 3 — с 09.12 (решение владельца 08.12) */
/* подача через наставника (08.12, до старта волны 2): у expl, conf, rk3res свечение — a='show' (не действие), без a — ответ студента (действие) */
const SHOWA=['expl','conf','rk3res'];
const acted=x=>AUTO.indexOf(x.e)<0&&!(SHOWN.indexOf(x.e)>=0&&(x.a==null||x.a==='show'))&&!(SHOWA.indexOf(x.e)>=0&&x.a==='show');
const same=(a,b)=>a.t===b.t&&String(a.sd)===String(b.sd);
const firstOf=(L,f)=>{ for(const x of L) if(f(x)) return x; return null; };
const METRICS={
  /* e2: триггер — первая неверная сверка (fail, kind num|self) */
  fix:{type:'bin',title:'Дорешал тот же вариант сам за 30 мин (retry ok=1 до «Показать решение»)',
    f:(L,F,asof)=>{ if(F.ts+30*MIN>asof) return null;
      const rv=firstOf(L,x=>x.e==='reveal'&&same(x,F)&&x.ts>F.ts);
      const ok=firstOf(L,x=>x.e==='retry'&&same(x,F)&&x.ok&&x.ts>F.ts&&x.ts<=F.ts+30*MIN);
      return ok&&(!rv||rv.ts>ok.ts)?1:0; }},
  next:{type:'bin',title:'Следующий вариант той же темы за 48 ч: сошлось без подсказок (среди попробовавших)',
    f:(L,F,asof)=>{ const r=firstOf(L,x=>x.e==='res'&&x.t===F.t&&String(x.sd)!==String(F.sd)&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR);
      if(r) return r.ok&&!r.h?1:0; return null; }},
  next_try:{type:'bin',title:'Попробовал новый вариант той же темы за 48 ч',
    f:(L,F,asof)=>{ if(F.ts+48*HOUR>asof) return null;
      return firstOf(L,x=>(x.e==='res'||x.e==='start')&&x.t===F.t&&x.sd!=null&&String(x.sd)!==String(F.sd)&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR)?1:0; }},
  reveal:{type:'bin',title:'Нажал «Показать решение» за 30 мин (меньше — лучше)',
    f:(L,F,asof)=>{ if(F.ts+30*MIN>asof) return null; return firstOf(L,x=>x.e==='reveal'&&same(x,F)&&x.ts>F.ts&&x.ts<=F.ts+30*MIN)?1:0; }},
  abandon:{type:'bin',title:'Ушёл: ни одного действия 30 мин после ошибки (ограничитель, меньше — лучше)',
    f:(L,F,asof)=>{ if(F.ts+30*MIN>asof) return null; return firstOf(L,x=>x.ts>F.ts&&x.ts<=F.ts+30*MIN&&acted(x))?0:1; }},
  tfix:{type:'num',title:'Секунд от ошибки до верного повтора (только дорешавшие; описательно)',
    f:(L,F)=>{ const ok=firstOf(L,x=>x.e==='retry'&&same(x,F)&&x.ok&&x.ts>F.ts&&x.ts<=F.ts+30*MIN); return ok?(ok.ts-F.ts)/1000:null; }},
  /* e3: триггер — первая сверка res в окне */
  d1:{type:'bin',title:'D1: любое событие на следующий календарный день (МСК)',
    f:(L,F,asof)=>{ const d=mskDay(F.ts); if(mskDayEnd(d+1)>asof) return null; return L.some(x=>mskDay(x.ts)===d+1)?1:0; }},
  d3:{type:'bin',title:'Вернулся в дни d+1…d+3 (МСК)',
    f:(L,F,asof)=>{ const d=mskDay(F.ts); if(mskDayEnd(d+3)>asof) return null; return L.some(x=>{ const y=mskDay(x.ts); return y>d&&y<=d+3; })?1:0; }},
  starts48:{type:'num',title:'Число начатых «Решу сам» за 48 ч после триггера',
    f:(L,F,asof)=>{ if(F.ts+48*HOUR>asof) return null; return L.filter(x=>x.e==='start'&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR).length; }},
  /* e4: триггер — первое открытие «Смотрю» (watch) */
  solo48:{type:'bin',title:'За 48 ч решил сам без подсказок новый вариант той же темы (все, ITT)',
    f:(L,F,asof)=>{ if(F.ts+48*HOUR>asof) return null;
      return firstOf(L,x=>x.e==='res'&&x.t===F.t&&String(x.sd)!==String(F.sd)&&x.ok&&!x.h&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR)?1:0; }},
  try48:{type:'bin',title:'За 48 ч начал «Решу сам» новый вариант той же темы',
    f:(L,F,asof)=>{ if(F.ts+48*HOUR>asof) return null;
      return firstOf(L,x=>(x.e==='start'||x.e==='res')&&x.t===F.t&&String(x.sd)!==String(F.sd)&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR)?1:0; }},
  solo_cond:{type:'bin',title:'Первая сверка нового варианта той же темы — без подсказок (среди попробовавших)',
    f:(L,F)=>{ const r=firstOf(L,x=>x.e==='res'&&x.t===F.t&&String(x.sd)!==String(F.sd)&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR); return r?(r.ok&&!r.h?1:0):null; }},
  watch_done:{type:'bin',title:'Досмотрел разбор до последнего шага за 60 мин (ограничитель)',
    f:(L,F,asof)=>{ if(F.ts+60*MIN>asof) return null; return firstOf(L,x=>x.e==='watch_end'&&same(x,F)&&x.ts>=F.ts&&x.ts<=F.ts+60*MIN)?1:0; }},
  /* ── волна W1–W6 (lk/lib/lab.js, analysis каждой записи) ── */
  /* e5: триггер — первое начало «Решу сам» (start) */
  done2h:{type:'bin',title:'За 2 ч после начала «Решу сам» — верная сверка того же варианта (подсказки разрешены; ITT)',
    f:(L,F,asof)=>{ if(F.ts+2*HOUR>asof) return null; return firstOf(L,x=>x.e==='res'&&same(x,F)&&x.ok&&x.ts>F.ts&&x.ts<=F.ts+2*HOUR)?1:0; }},
  /* e9: триггер — первая неверная сверка (fail) */
  clean72:{type:'bin',title:'За 72 ч после ошибки решил чисто новый вариант той же темы (ok, без подсказок; ITT)',
    f:(L,F,asof)=>{ if(F.ts+72*HOUR>asof) return null;
      return firstOf(L,x=>x.e==='res'&&x.t===F.t&&String(x.sd)!==String(F.sd)&&x.ok&&!x.h&&x.ts>F.ts&&x.ts<=F.ts+72*HOUR)?1:0; }},
  /* e7: триггер — первый заход в раздел РК3 (visit pg=rk3) */
  topics72:{type:'num',title:'Число разных тем, решённых без подсказок за 72 ч после первого захода в РК3 (все, ITT; Уэлч)',
    f:(L,F,asof)=>{ if(F.ts+72*HOUR>asof) return null; const T=new Set();
      for(const x of L) if(x.e==='res'&&x.t&&x.ok&&!x.h&&x.ts>F.ts&&x.ts<=F.ts+72*HOUR) T.add(x.t); return T.size; }},
  /* e10: триггер — первая сверка задачи пробного РК3 (res src=2); тот же билет — res src=2 за 60 мин от триггера */
  mockfix72:{type:'bin',title:'За 72 ч решил чисто тему, проваленную в пробном РК3 (среди провалившихся хотя бы одну)',
    f:(L,F,asof)=>{ if(F.ts+72*HOUR>asof) return null; const bill=x=>x.e==='res'&&x.src===2&&x.ts>=F.ts&&x.ts<=F.ts+60*MIN;
      const bad=new Set(L.filter(x=>bill(x)&&!x.ok&&x.t).map(x=>x.t)); if(!bad.size) return null;
      return firstOf(L,x=>x.e==='res'&&bad.has(x.t)&&x.ok&&!x.h&&!bill(x)&&x.ts>F.ts&&x.ts<=F.ts+72*HOUR)?1:0; }},
  /* ── волна 2 (08.12; analysis каждой записи lk/lib/lab.js): окна 48 ч — данные до 12.12, срез 14.12 ── */
  /* e7: триггер — первый заход в раздел РК3 (visit pg=rk3) */
  topics48:{type:'num',title:'Число разных тем, решённых без подсказок за 48 ч после первого захода в РК3 (все, ITT; Уэлч)',
    f:(L,F,asof)=>{ if(F.ts+48*HOUR>asof) return null; const T=new Set();
      for(const x of L) if(x.e==='res'&&x.t&&x.ok&&!x.h&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR) T.add(x.t); return T.size; }},
  /* e10, e13: триггер — первая сверка задачи пробного РК3 (res src=2); тот же билет — res src=2 за 60 мин от триггера */
  mockfix48:{type:'bin',title:'За 48 ч решил чисто тему, проваленную в пробном РК3 (среди провалившихся хотя бы одну)',
    f:(L,F,asof)=>{ if(F.ts+48*HOUR>asof) return null; const bill=x=>x.e==='res'&&x.src===2&&x.ts>=F.ts&&x.ts<=F.ts+60*MIN;
      const bad=new Set(L.filter(x=>bill(x)&&!x.ok&&x.t).map(x=>x.t)); if(!bad.size) return null;
      return firstOf(L,x=>x.e==='res'&&bad.has(x.t)&&x.ok&&!x.h&&!bill(x)&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR)?1:0; }},
  mockfail:{type:'bin',title:'Провалил хотя бы одну задачу пробного РК3 в том же билете (проверка баланса для e13)',
    f:(L,F,asof)=>{ if(F.ts+60*MIN>asof) return null; return firstOf(L,x=>x.e==='res'&&x.src===2&&!x.ok&&x.ts>=F.ts&&x.ts<=F.ts+60*MIN)?1:0; }},
  /* ── поведение по шагам (поправка 08.12, поле m2 у e1–e9; lk/lib/lab.js → M2). stp с полем m — переход на шаг, fin — дошёл до последнего.
     F — триггер TRIGGER2: событие и, где нужно, K (шаг, на котором вмешались) и at (момент вмешательства; нет — F.ts) ── */
  b_adv30:{type:'bin',title:'После момента вмешательства за 30 мин перешёл к следующему шагу того же варианта (не бросил)',
    f:(L,F,asof)=>{ const at=F.at||F.ts; if(at+30*MIN>asof) return null; return firstOf(L,x=>isStp(x)&&same(x,F)&&x.k>F.K&&x.ts>F.ts&&x.ts<=at+30*MIN)?1:0; }},
  b_gapadv30:{type:'bin',title:'После «Почему так?» (gap) за 30 мин перешёл к следующему шагу того же варианта (только ветвь on, описательно)',
    f:(L,F,asof)=>{ const g=firstOf(L,x=>x.e==='gap'&&x.ts>=F.ts); if(!g||g.ts+30*MIN>asof) return null;
      return firstOf(L,x=>isStp(x)&&same(x,g)&&x.k>(g.k==null?-1:g.k)&&x.ts>g.ts&&x.ts<=g.ts+30*MIN)?1:0; }},
  b_watchfin:{type:'bin',title:'Досмотрел вариант «Смотрю» до последнего шага за 60 мин (fin m=watch)',
    f:(L,F,asof)=>{ if(F.ts+60*MIN>asof) return null; return firstOf(L,x=>x.e==='fin'&&x.m==='watch'&&same(x,F)&&x.ts>=F.ts&&x.ts<=F.ts+60*MIN)?1:0; }},
  b_next48:{type:'bin',title:'За 48 ч начал «Решу сам» (stp m=try) или другую тему (ITT)',
    f:(L,F,asof)=>{ if(F.ts+48*HOUR>asof) return null; return firstOf(L,x=>isStp(x)&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR&&(x.m==='try'||x.t!==F.t))?1:0; }},
  b_finnext48:{type:'bin',title:'За 48 ч дошёл до последнего шага другого варианта той же темы (fin; ITT)',
    f:(L,F,asof)=>{ if(F.ts+48*HOUR>asof) return null; return firstOf(L,x=>x.e==='fin'&&x.t===F.t&&String(x.sd)!==String(F.sd)&&x.ts>F.ts&&x.ts<=F.ts+48*HOUR)?1:0; }},
  b_fin2h:{type:'bin',title:'За 2 ч дошёл до последнего шага того же варианта (fin)',
    f:(L,F,asof)=>{ if(F.ts+2*HOUR>asof) return null; return firstOf(L,x=>x.e==='fin'&&same(x,F)&&x.ts>=F.ts&&x.ts<=F.ts+2*HOUR)?1:0; }},
  b_ret2:{type:'bin',title:'Вернулся на следующий календарный день (МСК) и прошёл ≥ 2 шагов в любой теме',
    f:(L,F,asof)=>{ const d=mskDay(F.ts); if(mskDayEnd(d+1)>asof) return null; return L.filter(x=>isStp(x)&&mskDay(x.ts)===d+1).length>=2?1:0; }}
};
/* m2: триггеры по записи шагов (L — события студента по времени, [t0, t1) — окно) → F или null */
function isStp(x){ return x.e==='stp'&&x.m!=null; }
const rk3Stp=x=>isStp(x)&&(x.m==='watch'||x.m==='try');
function dwell(L,t0,t1,idle){ for(let i=0;i<L.length;i++){ const s=L[i]; if(!(isStp(s)&&s.m==='try'&&s.ts>=t0&&s.ts<t1)) continue;
    const nx=firstOf(L.slice(i+1),x=>isStp(x)&&x.m==='try'&&same(x,s)); if(!nx||nx.ts-s.ts>=idle*1000) return Object.assign({},s,{K:s.k,at:s.ts+idle*1000}); }
  return null; }
function backTwice(L,t0,t1){ const V=new Map();
  for(const s of L){ if(!(isStp(s)&&s.m==='try'&&s.ts>=t0&&s.ts<t1)) continue; const key=s.t+'|'+s.sd, v=V.get(key)||{prev:null,pp:null,ret:[]}; V.set(key,v);
    /* возврат на K: K → K−1 → K (шаг перед откатом — тот же K) */
    if(v.prev&&v.pp&&v.prev.k===s.k-1&&v.pp.k===s.k){ v.ret=v.ret.filter(r=>r.k===s.k&&s.ts-r.ts<=60e3); v.ret.push({k:s.k,ts:s.ts}); if(v.ret.length>=2) return Object.assign({},s,{K:s.k,at:s.ts}); }
    v.pp=v.prev; v.prev=s; }
  return null; }
const TRIGGER2={
  'e1-nudge':(L,t0,t1)=>dwell(L,t0,t1,(LAB.byId('e1-nudge')||{}).idle||150),
  'e5-stuck':backTwice,
  'e6-gap':(L,t0,t1)=>{ const s=firstOf(L,x=>rk3Stp(x)&&x.k<x.n-1&&x.ts>=t0&&x.ts<t1); return s?Object.assign({},s,{K:s.k}):null; },
  'e4-predict':(L,t0,t1)=>firstOf(L,x=>isStp(x)&&x.m==='watch'&&x.ts>=t0&&x.ts<t1),
  'e2-socratic':(L,t0,t1)=>firstOf(L,x=>TRIGGER['e2-socratic'](x)&&x.ts>=t0&&x.ts<t1),
  'e3-plan':(L,t0,t1)=>firstOf(L,x=>TRIGGER['e3-plan'](x)&&x.ts>=t0&&x.ts<t1),
  'e8-back':(L,t0,t1)=>firstOf(L,x=>TRIGGER['e8-back'](x)&&x.ts>=t0&&x.ts<t1),
  'e9-bank':(L,t0,t1)=>firstOf(L,x=>TRIGGER['e9-bank'](x)&&x.ts>=t0&&x.ts<t1)};
/* U1 / U3: триггер — первое open (B0) */
const sameTask=(a,b)=>a.sec===b.sec&&String(a.id)===String(b.id);
Object.assign(METRICS,{
  back48:{type:'bin',title:'Вернулся к той же задаче (тот же раздел и id) через 24–72 ч (ITT)',
    f:(L,F,asof)=>{ if(F.ts+72*HOUR>asof) return null; return firstOf(L,x=>x.e==='open'&&sameTask(x,F)&&x.ts>=F.ts+24*HOUR&&x.ts<=F.ts+72*HOUR)?1:0; }},
  next_s:{type:'bin',title:'За 30 мин после открытия открыл другую задачу того же раздела (ограничитель, больше — лучше)',
    f:(L,F,asof)=>{ if(F.ts+30*MIN>asof) return null; return firstOf(L,x=>x.e==='next'&&x.sec===F.sec&&x.ts>F.ts&&x.ts<=F.ts+30*MIN)?1:0; }},
  self_ok:{type:'bin',title:'Первая проверка за 48 ч — верно (среди ответивших)',
    f:(L,F)=>{ const r=firstOf(L,x=>x.e==='self'&&x.sec!=null&&x.ts>=F.ts&&x.ts<=F.ts+48*HOUR); return r?(r.ok?1:0):null; }},
  rk3try:{type:'bin',title:'За 72 ч начал «Решу сам» РК3 (start или stp m=try)',
    f:(L,F,asof)=>{ if(F.ts+72*HOUR>asof) return null; return firstOf(L,x=>(x.e==='start'||x.e==='stp'&&x.m==='try')&&x.ts>=F.ts&&x.ts<=F.ts+72*HOUR)?1:0; }},
  end_ok:{type:'bin',title:'Первая проба «Проверь себя» (dzt end) за 72 ч — верно (где есть, описательно)',
    f:(L,F)=>{ const r=firstOf(L,x=>x.e==='dzt'&&x.kind==='end'&&x.ts>=F.ts&&x.ts<=F.ts+72*HOUR); return r?(r.ok?1:0):null; }}});
const TRIGGER={
  'e18-think':x=>x.e==='open'&&!!x.sec,
  'e19-explain':x=>x.e==='open'&&!!x.sec,
  'e2-socratic':x=>x.e==='fail'&&(x.kind==='num'||x.kind==='self'),
  'e3-plan':x=>x.e==='res',
  'e4-predict':x=>x.e==='watch',
  /* волна W1–W6 */
  'e5-stuck':x=>x.e==='start',
  'e6-gap':x=>x.e==='watch'||x.e==='start',
  'e8-back':x=>x.e==='res'&&!!x.ok&&x.src!==2,   /* экран результата «Решу сам», не пробный РК3 */
  'e9-bank':x=>x.e==='fail',
  /* волна 2 */
  'e11-fade':x=>(x.e==='watch'||x.e==='start')&&!!x.t,
  'e7-next':x=>x.e==='visit'&&x.pg==='rk3',
  'e10-aar':x=>x.e==='res'&&x.src===2,
  'e13-conf':x=>x.e==='res'&&x.src===2
};

/* ── статистика ── */
function normCdf(z){ /* Φ(z) = 1 − erfc(z/√2)/2; erfc — аппроксимация Чебышёва (Numerical Recipes, erfcc), погрешность < 1,2e-7 */
  const x=Math.abs(z)/Math.SQRT2, t=1/(1+0.5*x), y=t*Math.exp(-x*x-1.26551223+t*(1.00002368+t*(0.37409196+t*(0.09678418+t*(-0.18628806+t*(0.27886807+t*(-1.13520398+t*(1.48851587+t*(-0.82215223+t*0.17087277)))))))));
  return Math.min(1,Math.max(0,z>=0?1-y/2:y/2)); }
function normInv(p){ /* обратная Φ, алгоритм Акклама (погрешность ~1e-9) */
  if(p<=0||p>=1) return p<=0?-Infinity:Infinity;
  const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239],
    b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572],
    c=[-0.007784894002430293,-0.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783],
    d=[0.007784695709041462,0.3224671290700398,2.445134137142996,3.754408661907416], pl=0.02425;
  let q,r; if(p<pl){ q=Math.sqrt(-2*Math.log(p)); return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
  if(p>1-pl){ q=Math.sqrt(-2*Math.log(1-p)); return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
  q=p-0.5; r=q*q; return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1); }
function lgamma(x){ const g=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];
  let y=x, t=x+5.5; t-=(x+0.5)*Math.log(t); let s=1.000000000190015; for(const c of g) s+=c/++y; return -t+Math.log(2.5066282746310005*s/x); }
function betacf(a,b,x){ const EPS=3e-14, FP=1e-300; let qab=a+b, qap=a+1, qam=a-1, c=1, d=1-qab*x/qap; if(Math.abs(d)<FP) d=FP; d=1/d; let h=d;
  for(let m=1;m<=300;m++){ const m2=2*m; let aa=m*(b-m)*x/((qam+m2)*(a+m2)); d=1+aa*d; if(Math.abs(d)<FP) d=FP; c=1+aa/c; if(Math.abs(c)<FP) c=FP; d=1/d; h*=d*c;
    aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2)); d=1+aa*d; if(Math.abs(d)<FP) d=FP; c=1+aa/c; if(Math.abs(c)<FP) c=FP; d=1/d; const del=d*c; h*=del; if(Math.abs(del-1)<EPS) break; }
  return h; }
function ibeta(a,b,x){ if(x<=0) return 0; if(x>=1) return 1; const bt=Math.exp(lgamma(a+b)-lgamma(a)-lgamma(b)+a*Math.log(x)+b*Math.log(1-x));
  return x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b; }
const tTwoSided=(t,df)=>ibeta(df/2,0.5,df/(df+t*t));   /* P(|T| ≥ |t|) */
function tInv(p,df){ /* квантиль t: бисекция по tTwoSided */ let lo=0, hi=1e3; const target=2*(1-p); for(let i=0;i<200;i++){ const m=(lo+hi)/2; if(tTwoSided(m,df)>target) lo=m; else hi=m; } return (lo+hi)/2; }

const wilson=LAB.wilson, newcombe=LAB.newcombe;
function propZ(k1,n1,k0,n0){ const p=(k1+k0)/(n1+n0), se=Math.sqrt(p*(1-p)*(1/n1+1/n0)); if(!se) return 1; const z=(k1/n1-k0/n0)/se; return Math.min(1,2*(1-normCdf(Math.abs(z)))); }
function lfact(n){ return lgamma(n+1); }
function fisher(a,b,c,d){ /* точный двусторонний для таблицы [[a,b],[c,d]] */
  const r1=a+b, r2=c+d, c1=a+c, n=r1+r2, lp=x=>lfact(r1)+lfact(r2)+lfact(c1)+lfact(n-c1)-lfact(n)-lfact(x)-lfact(r1-x)-lfact(c1-x)-lfact(r2-c1+x);
  const p0=lp(a); let s=0; for(let x=Math.max(0,c1-r2);x<=Math.min(r1,c1);x++){ const v=lp(x); if(v<=p0+1e-7) s+=Math.exp(v); } return Math.min(1,s); }
function pBin(k1,n1,k0,n0){ const N=n1+n0, K=k1+k0, e=[n1*K/N,n1*(N-K)/N,n0*K/N,n0*(N-K)/N];
  return e.some(v=>v<5)?{p:fisher(k1,n1-k1,k0,n0-k0),test:'Фишер'}:{p:propZ(k1,n1,k0,n0),test:'z'}; }
function welch(x1,x0){ const m=a=>a.reduce((s,v)=>s+v,0)/a.length, v=(a,mu)=>a.reduce((s,y)=>s+(y-mu)**2,0)/(a.length-1);
  const n1=x1.length, n0=x0.length; if(n1<2||n0<2) return {d:null,lo:null,hi:null,p:null};
  const m1=m(x1), m0=m(x0), v1=v(x1,m1), v0=v(x0,m0), se=Math.sqrt(v1/n1+v0/n0);
  if(!se) return {d:m1-m0,lo:m1-m0,hi:m1-m0,p:m1===m0?1:0};
  const df=(v1/n1+v0/n0)**2/((v1/n1)**2/(n1-1)+(v0/n0)**2/(n0-1)), t=(m1-m0)/se, q=tInv(0.975,df);
  return {d:m1-m0,lo:m1-m0-q*se,hi:m1-m0+q*se,p:tTwoSided(t,df),df}; }
function holm(ps){ /* ps: массив p (null — пропуск) → скорректированные, монотонные */
  const idx=ps.map((p,i)=>[p,i]).filter(x=>x[0]!=null).sort((a,b)=>a[0]-b[0]), m=idx.length, out=ps.map(()=>null); let run=0;
  idx.forEach(([p,i],j)=>{ run=Math.max(run,Math.min(1,(m-j)*p)); out[i]=run; }); return out; }
function srm(counts){ /* хи-квадрат согласия с равными долями */ const n=counts.reduce((a,b)=>a+b,0), k=counts.length; if(!n) return {chi2:0,p:1};
  const e=n/k, chi2=counts.reduce((s,c)=>s+(c-e)**2/e,0); return {chi2,p:Math.min(1,k===2?2*(1-normCdf(Math.sqrt(chi2))):1-gammaP((k-1)/2,chi2/2))}; }
function gammaP(a,x){ /* регуляризованная нижняя неполная гамма (ряд) — для SRM при > 2 ветвях */ let s=1/a, t=s; for(let n=1;n<500;n++){ t*=x/(a+n); s+=t; if(t<s*1e-15) break; }
  return s*Math.exp(-x+a*Math.log(x)-lgamma(a)); }

/* ── мощность: минимальный детектируемый эффект для двух долей (нормальное приближение, двусторонний α) ── */
function nPerArm(p0,p1,alpha,power){ const za=normInv(1-alpha/2), zb=normInv(power), pb=(p0+p1)/2;
  return Math.ceil((za*Math.sqrt(2*pb*(1-pb))+zb*Math.sqrt(p0*(1-p0)+p1*(1-p1)))**2/(p1-p0)**2); }
function mde(p0,n,alpha,power){ let lo=p0, hi=1-1e-9; if(nPerArm(p0,hi,alpha,power)>n) return null;
  for(let i=0;i<100;i++){ const m=(lo+hi)/2; if(nPerArm(p0,m,alpha,power)>n) lo=m; else hi=m; } return hi-p0; }

/* ── события → студенты ── */
function normalize(rows){ return rows.map(r=>{ const x=Object.assign({},r); if(x.e==null&&x.name!=null) x.e=x.name; /* 12.12: выгрузка отдаёт id задачи (B0, gs) в tid — для sameTask/back48/next_s это id события */ if(x.id==null&&x.tid!=null) x.id=x.tid; x.ts=typeof x.ts==='string'?Date.parse(x.ts):+x.ts; return x; })
  .filter(x=>x&&LAB.okLid(x.lid)&&Number.isFinite(x.ts)&&x.e); }
/* ветвь — та же формула, что у сервера (lk/lib/lab.js → arm): FNV-1a(lid|id), для hash:'fmix' — перемешанный финализатором
   MurmurHash3 (без него ветви всех экспериментов с двумя ветвями совпадают у всех студентов — см. комментарий в lab.js) */
const armOf=(lid,x)=>{ const h=LAB.hash(lid+'|'+x.id), v=x.hash==='fmix'?LAB.fmix(h):h; if(!x.w) return x.arms[v%x.arms.length];   /* w — веса ветвей (i2-guess) */
  const S=x.w.reduce((a,b)=>a+b,0); let r=v%S; for(let i=0;i<x.arms.length;i++){ if(r<x.w[i]) return x.arms[i]; r-=x.w[i]; } return x.arms[x.arms.length-1]; };

function analyzeExp(x,ev,o){ o=o||{}; const t0=t0Of(x), t1=x.stop?Date.parse(x.stop+'T00:00:00Z')+DAY:Infinity;
  const asof=o.asof||Math.max.apply(null,ev.map(e=>e.ts).concat([0]));
  const by=new Map(); let mism=0;
  for(const e of ev){ const a=e.arms&&e.arms[x.id]; if(x.arms.indexOf(a)<0) continue; if(e.ts<t0) continue;
    if(o.checkArms!==false&&a!==armOf(e.lid,x)){ mism++; continue; }   /* ветвь в записи не по формуле — запись отбрасывается и считается */
    if(!inW2(x)&&(W2EV.indexOf(e.e)>=0||e.sec!=null)) continue;   /* волна 1 и H1–H3 — без событий волны 2 и B0 (у B0 есть sec) */
    if(x.start<W4START&&W4EV.indexOf(e.e)>=0) continue;   /* до 09.12 — без событий тетрадей и ДЗ */
    let s=by.get(e.lid); if(!s){ s={arm:a,L:[]}; by.set(e.lid,s); } s.L.push(e); }
  const per={}; x.arms.forEach(a=>{ per[a]={students:0,triggered:0,m:{}}; });
  const names=o.guard?x.guard.slice():x.confirm.concat(x.secondary.filter(m=>x.confirm.indexOf(m)<0));   /* --guard: только ограничители (промежуточный взгляд на вред) */
  for(const s of by.values()){ s.L.sort((p,q)=>p.ts-q.ts); const P=per[s.arm]; P.students++;
    const F=firstOf(s.L,e=>TRIGGER[x.id](e)&&e.ts>=t0&&e.ts<t1); if(!F) continue; P.triggered++;
    for(const m of names){ const v=METRICS[m].f(s.L,F,asof); if(v==null) continue; (P.m[m]=P.m[m]||[]).push(v); } }
  const ctrl=x.control, tr=x.arms.find(a=>a!==ctrl), S=srm(x.arms.map(a=>per[a].students));
  const out={id:x.id,hypothesis:x.hypothesis,arms:x.arms,control:ctrl,asof:new Date(asof).toISOString(),armMismatch:mism,
    students:Object.fromEntries(x.arms.map(a=>[a,per[a].students])),triggered:Object.fromEntries(x.arms.map(a=>[a,per[a].triggered])),
    srm:{chi2:S.chi2,p:S.p,alarm:S.p<0.001},metrics:[]};
  if(o.blind) return out;
  for(const m of names){ const M=METRICS[m], v1=per[tr].m[m]||[], v0=per[ctrl].m[m]||[], role=x.confirm.indexOf(m)>=0?(m===x.primary?'первичная':'подтверждающая'):(x.guard.indexOf(m)>=0?'ограничитель':'вторичная');
    const r={metric:m,title:M.title,type:M.type,role};
    if(M.type==='bin'){ const k1=v1.reduce((a,b)=>a+b,0), k0=v0.reduce((a,b)=>a+b,0);
      r.arms={[ctrl]:Object.assign({k:k0,n:v0.length},wilson(k0,v0.length)),[tr]:Object.assign({k:k1,n:v1.length},wilson(k1,v1.length))};
      if(v1.length&&v0.length){ r.diff=newcombe(k1,v1.length,k0,v0.length); const P=pBin(k1,v1.length,k0,v0.length); r.p=P.p; r.test=P.test; } }
    else { const mean=a=>a.length?a.reduce((s,y)=>s+y,0)/a.length:null;
      r.arms={[ctrl]:{n:v0.length,mean:mean(v0)},[tr]:{n:v1.length,mean:mean(v1)}}; const W=welch(v1,v0); r.diff={d:W.d,lo:W.lo,hi:W.hi}; r.p=W.p; r.test='Уэлч'; }
    out.metrics.push(r); }
  return out; }

function analyzeAll(rows,o){ o=o||{}; const ev=normalize(rows), list=o.exp?EXPS.filter(x=>x.id===o.exp):EXPS;
  const res=list.map(x=>analyzeExp(x,ev,o));
  let ext=null;
  if(!o.blind&&!o.guard){ /* Холм по каждому семейству отдельно — H1–H3 (FAMILY) и волна W1–W6 (WAVE2): только присутствующие в разборе */
    [FAMILY,WAVE2].forEach(FM=>{ const cells=FM.map(([id,m])=>{ const r=res.find(y=>y.id===id); return r&&r.metrics.find(z=>z.metric===m)||null; });
      const adj=holm(cells.map(c=>c&&c.p!=null?c.p:null)); cells.forEach((c,i)=>{ if(c) c.pHolm=adj[i]; }); });
    /* волна 2 (WAVE3): всегда m = 6 — p внешних скриптов из o.extP, нет p (или эксперимент не в разборе) — 1 */
    if(!o.exp){ const X=o.extP||{}; ext={};
      const cells=WAVE3.map(([id,m])=>{ const r=res.find(y=>y.id===id); return r&&r.metrics.find(z=>z.metric===m)||null; });
      const ps=WAVE3.map(([id,m],i)=>{ const c=cells[i]; if(c) return c.p!=null?c.p:1; const v=X[id+'.'+m]; return Number.isFinite(+v)&&v!==null&&v!==''?Math.min(1,Math.max(0,+v)):1; });
      const adj=holm(ps); WAVE3.forEach(([id,m],i)=>{ if(cells[i]) cells[i].pHolm=adj[i]; else ext[id+'.'+m]={p:X[id+'.'+m]!=null?ps[i]:null,pHolm:adj[i]}; }); } }
  /* e1-nudge — своим разбором, со слепотой до minN (lk/lib/lab.js) */
  let e1=null; if(!o.exp||o.exp==='e1-nudge'){ try{ e1=LAB.analyze('e1-nudge',ev,o.asof); }catch(e){ e1=null; } }
  /* m2 (поправка 08.12): поведенческие главные метрики e1–e9; Холм по семейству M2 — главные m2 присутствующих; --guard — без m2 */
  let m2=null; if(!o.guard){ m2=(o.exp?M2EXPS.filter(x=>x.id===o.exp):M2EXPS).map(x=>analyzeM2(x,ev,o));
    if(!o.blind){ const cells=m2.map(r=>r.metrics.find(z=>z.metric===r.m2)||null), adj=holm(cells.map(c=>c&&c.p!=null?c.p:null)); cells.forEach((c,i)=>{ if(c) c.pHolm=adj[i]; }); } }
  return {exps:res,e1,events:ev.length,wave3ext:ext,m2}; }

/* ── m2: поведенческие главные метрики e1–e9 (поправка 08.12). Окно — с выпуска записи stp: первое stp с полем m в данных (o.m2from — вручную).
   Студент входит, если хоть одна его запись несёт ветвь эксперимента; ветвь — по формуле (не совпала с записью — студент отброшен и посчитан);
   все события студента — и после стопа (исходы 48 ч и «следующий день» выходят за стоп). --blind — только объёмы. ── */
const M2EXPS=LAB.EXPS.filter(x=>x.m2);
function behFrom(ev,o){ if(o&&o.m2from) return o.m2from; let t=Infinity; for(const e of ev) if(isStp(e)&&e.ts<t) t=e.ts; return t; }
function analyzeM2(x,ev,o){ o=o||{}; const from=behFrom(ev,o), t0=Math.max(x.go?Date.parse(x.go):Date.parse(x.start+'T00:00:00Z'),from),
    t1=x.stop?Date.parse(x.stop+'T00:00:00Z')+DAY:Infinity, asof=o.asof||Math.max.apply(null,ev.map(e=>e.ts).concat([0]));
  const by=new Map(), bad=new Set();
  for(const e of ev){ let s=by.get(e.lid); if(!s){ s={L:[],in:false}; by.set(e.lid,s); } s.L.push(e);
    const a=e.arms&&e.arms[x.id]; if(x.arms.indexOf(a)>=0){ s.in=true; if(a!==armOf(e.lid,x)) bad.add(e.lid); } }
  const names=[x.m2.primary].concat(x.m2.secondary||[]), per={}; x.arms.forEach(a=>{ per[a]={students:0,triggered:0,m:{}}; });
  for(const [lid,s] of by){ if(!s.in||bad.has(lid)) continue; const P=per[armOf(lid,x)]; P.students++; if(!Number.isFinite(t0)) continue;
    s.L.sort((p,q)=>p.ts-q.ts); const F=TRIGGER2[x.id](s.L,t0,t1); if(!F) continue; P.triggered++;
    for(const m of names){ const v=METRICS[m].f(s.L,F,asof); if(v!=null) (P.m[m]=P.m[m]||[]).push(v); } }
  const ctrl=x.control, tr=x.arms.find(a=>a!==ctrl);
  const out={id:x.id,m2:x.m2.primary,few:!!x.m2.few,from:Number.isFinite(from)?new Date(from).toISOString():null,asof:new Date(asof).toISOString(),armMismatch:bad.size,
    students:Object.fromEntries(x.arms.map(a=>[a,per[a].students])),triggered:Object.fromEntries(x.arms.map(a=>[a,per[a].triggered])),arms:x.arms,control:ctrl,metrics:[]};
  if(o.blind) return out;
  for(const m of names){ const v1=per[tr].m[m]||[], v0=per[ctrl].m[m]||[], k1=v1.reduce((a,b)=>a+b,0), k0=v0.reduce((a,b)=>a+b,0);
    const r={metric:m,title:METRICS[m].title,type:'bin',role:m===x.m2.primary?'главная m2':'вторичная m2',
      arms:{[ctrl]:Object.assign({k:k0,n:v0.length},wilson(k0,v0.length)),[tr]:Object.assign({k:k1,n:v1.length},wilson(k1,v1.length))}};
    if(v1.length&&v0.length){ r.diff=newcombe(k1,v1.length,k0,v0.length); const P=pBin(k1,v1.length,k0,v0.length); r.p=P.p; r.test=P.test; }
    out.metrics.push(r); }
  return out; }

/* ── вывод ── */
const f1=v=>v==null?'—':(Math.round(v*1000)/10).toFixed(1).replace('.',',')+' %';
const fpp=v=>v==null?'—':((v>0?'+':'')+(Math.round(v*1000)/10).toFixed(1).replace('.',','));
const fp=v=>v==null?'—':v<0.001?'<0,001':v.toFixed(3).replace('.',',');
const fn=v=>v==null?'—':(Math.round(v*100)/100).toString().replace('.',',');
function markdown(R){ const L=[];
  for(const r of R.exps){ const tr=r.arms.find(a=>a!==r.control);
    L.push('## '+r.id,'',r.hypothesis,'','Срез: '+r.asof+' · студентов: '+r.arms.map(a=>a+' '+r.students[a]).join(', ')+' · с триггером: '+r.arms.map(a=>a+' '+r.triggered[a]).join(', ')+
      ' · SRM χ² = '+fn(r.srm.chi2)+', p = '+fp(r.srm.p)+(r.srm.alarm?' — **ТРЕВОГА: перекос ветвей, разбор недействителен**':'')+(r.armMismatch?' · записей с чужой ветвью отброшено: '+r.armMismatch:''),'');
    if(!r.metrics.length){ L.push('_Слепой срез: исходы скрыты._',''); continue; }
    L.push('| Метрика | Роль | '+r.control+' (контроль) | '+tr+' | Разница, п. п. [95 % ДИ] | p | p (Холм) |','|---|---|---|---|---|---|---|');
    for(const m of r.metrics){ const A=m.arms[r.control], B=m.arms[tr];
      if(m.type==='bin') L.push('| `'+m.metric+'` '+m.title+' | '+m.role+' | '+A.k+'/'+A.n+' = '+f1(A.p)+' ['+f1(A.lo)+'; '+f1(A.hi)+'] | '+B.k+'/'+B.n+' = '+f1(B.p)+' ['+f1(B.lo)+'; '+f1(B.hi)+'] | '+
        (m.diff?fpp(m.diff.d)+' ['+fpp(m.diff.lo)+'; '+fpp(m.diff.hi)+']':'—')+' | '+fp(m.p)+(m.test?' ('+m.test+')':'')+' | '+(m.pHolm!=null?fp(m.pHolm):'')+' |');
      else L.push('| `'+m.metric+'` '+m.title+' | '+m.role+' | n='+A.n+', среднее '+fn(A.mean)+' | n='+B.n+', среднее '+fn(B.mean)+' | '+fn(m.diff.d)+' ['+fn(m.diff.lo)+'; '+fn(m.diff.hi)+'] | '+fp(m.p)+' (Уэлч) | |'); }
    L.push(''); }
  if(R.wave3ext&&Object.keys(R.wave3ext).length){ L.push('## Волна 2 — внешние разборы в семействе Холма WAVE3 (m = 6)','');
    Object.keys(R.wave3ext).forEach(k=>{ const v=R.wave3ext[k]; L.push('- `'+k+'`: p = '+(v.p==null?'нет (в поправке — 1; передать --extp)':fp(v.p))+' · p (Холм WAVE3) = '+fp(v.pHolm)); }); L.push(''); }
  if(R.e1) L.push('## e1-nudge (по своей предрегистрации, lk/lib/lab.js)','',LAB.report(R.e1),'');
  if(R.m2&&R.m2.length){ L.push('## Поведенческие главные метрики m2 (поправка 08.12; сверка — вторичная)','',
      'Окно — с выпуска записи stp: '+(R.m2[0].from||'записи stp в данных нет')+'. Холм — по семейству M2 (главные m2).','');
    for(const r of R.m2){ const tr=r.arms.find(a=>a!==r.control);
      L.push('### '+r.id+' · `'+r.m2+'`'+(r.few?' — **мало данных** (запуск от сверки)':''),'','студентов: '+r.arms.map(a=>a+' '+r.students[a]).join(', ')+
        ' · с триггером m2: '+r.arms.map(a=>a+' '+r.triggered[a]).join(', ')+(r.armMismatch?' · отброшено с чужой ветвью: '+r.armMismatch:''),'');
      if(!r.metrics.length){ L.push('_Слепой срез: исходы скрыты._',''); continue; }
      L.push('| Метрика | Роль | '+r.control+' (контроль) | '+tr+' | Разница, п. п. [95 % ДИ] | p | p (Холм M2) |','|---|---|---|---|---|---|---|');
      for(const m of r.metrics){ const A=m.arms[r.control], B=m.arms[tr];
        L.push('| `'+m.metric+'` '+m.title+' | '+m.role+' | '+A.k+'/'+A.n+' = '+f1(A.p)+' | '+B.k+'/'+B.n+' = '+f1(B.p)+' | '+(m.diff?fpp(m.diff.d)+' ['+fpp(m.diff.lo)+'; '+fpp(m.diff.hi)+']':'—')+
          ' | '+fp(m.p)+(m.test?' ('+m.test+')':'')+' | '+(m.pHolm!=null?fp(m.pHolm):'')+' |'); }
      L.push(''); } }
  return L.join('\n'); }

function powerTable(p0s,ns,alpha,power){ const L=['| p₀ \\ n на ветвь | '+ns.join(' | ')+' |','|---|'+ns.map(()=>'---').join('|')+'|'];
  for(const p0 of p0s) L.push('| '+f1(p0)+' | '+ns.map(n=>{ const d=mde(p0,n,alpha,power); return d==null?'—':'+'+(Math.round(d*1000)/10).toFixed(1).replace('.',',')+' п. п.'; }).join(' | ')+' |');
  return L.join('\n'); }

/* ── синтетические данные (для проверки и репетиции разбора) ── */
function rng(seed){ let s=seed>>>0||1; return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296); }
function lidOf(i,seed){ const AB='abcdefghijklmnopqrstuvwxyz0123456789', r=rng(i*7919+seed*104729+13); let v=''; for(let j=0;j<16;j++) v+=AB[Math.floor(r()*36)]; return v; }
/* eff: {fix:[p0,p1], next:[p0,p1], d1:[p0,p1], solo:[p0,p1], abandon:[p0,p1]} — вероятности в контроле и в лечении */
function synth(o){ o=o||{}; const N=o.students||800, seed=o.seed||1, r=rng(seed*31+7), T0=Date.parse((o.start||'2026-12-08')+'T06:00:00Z'), rows=[];
  const E=Object.assign({fix:[0.35,0.50],next:[0.45,0.58],d1:[0.25,0.35],solo:[0.20,0.30],abandon:[0.25,0.25],pfail:0.6,pwatch:0.5},o.eff||{});
  const topics=['perp','par','tang','cone'];
  for(let i=0;i<N;i++){ const lid=lidOf(i,seed), arms={}; EXPS.forEach(x=>{ arms[x.id]=armOf(lid,x); });
    if(o.skew&&arms['e2-socratic']==='socratic'&&r()<o.skew) continue;   /* потеря части ветви — для проверки SRM */
    const put=(e,ts,f)=>rows.push(Object.assign({lid,e,ts,arms},f||{}));
    const t=topics[Math.floor(r()*topics.length)], ts0=T0+Math.floor(r()*3*DAY), sd1='a'+i, sd2='b'+i;
    const P=(k,arm,treat)=>E[k][arm===treat?1:0];
    put('visit',ts0-60e3,{pg:'rk3'});
    /* e4: «Смотрю» */
    if(r()<E.pwatch){ const w=ts0-30*MIN; put('watch',w,{t,sd:'w'+i}); if(r()<0.8) put('watch_end',w+10*MIN,{t,sd:'w'+i});
      if(r()<P('solo',arms['e4-predict'],'predict')){ put('start',w+5*HOUR,{t,sd:'c'+i}); put('res',w+5*HOUR+600e3,{t,sd:'c'+i,ok:1,h:0}); } }
    put('start',ts0,{t,sd:sd1});
    const bad=r()<E.pfail; put('res',ts0+5*MIN,{t,sd:sd1,ok:bad?0:1,h:0});
    if(bad){ const F=ts0+5*MIN+1000, soc=arms['e2-socratic']==='socratic'; put('fail',F,{t,sd:sd1,kind:r()<0.5?'num':'self',fb:soc?'socratic':'plain',src:soc?'kb':'none'});
      const gone=r()<P('abandon',arms['e2-socratic'],'socratic');
      if(!gone){ if(r()<P('fix',arms['e2-socratic'],'socratic')) put('retry',F+(2+Math.floor(r()*10))*MIN,{t,sd:sd1,ok:1,n:1});
        else { put('retry',F+3*MIN,{t,sd:sd1,ok:0,n:1}); if(r()<0.5) put('reveal',F+4*MIN,{t,sd:sd1}); }
        if(r()<0.7){ const ok=r()<P('next',arms['e2-socratic'],'socratic'); put('start',F+6*HOUR,{t,sd:sd2}); put('res',F+6*HOUR+8*MIN,{t,sd:sd2,ok:ok?1:0,h:ok?0:1}); } } }
    /* e3: возврат на следующий день */
    if(arms['e3-plan']==='plan'){ put('plan',ts0+5*MIN+2000,{t}); if(r()<0.5) put('plan_ok',ts0+5*MIN+5000,{t,w:1+Math.floor(r()*3)}); }
    if(r()<P('d1',arms['e3-plan'],'plan')){ const d=mskDay(ts0+5*MIN)+1; put('visit',d*DAY-MSK+10*HOUR,{pg:'rk3'}); } }
  /* o.mock (волна W1–W6, e10-aar): ещё 40 % студентов — только пробный РК3 (3 задачи res src=2) и починка проваленных тем.
     Отдельный генератор и отдельные студенты: данные без o.mock — прежние, e2–e4 их не видят иначе как лишних студентов. */
  if(o.mock){ const r2=rng(seed*53+11), fx=E.mockfix||[0.35,0.5];
    for(let i=0;i<Math.round(N*0.4);i++){ const lid=lidOf(100000+i,seed), arms={}; EXPS.forEach(x=>{ arms[x.id]=armOf(lid,x); });
      const put=(e,ts,f)=>rows.push(Object.assign({lid,e,ts,arms},f||{})), ts=T0+Math.floor(r2()*3*DAY);
      put('visit',ts-60e3,{pg:'rk3'}); const sh=topics.slice().sort(()=>r2()-0.5).slice(0,3);
      sh.forEach((t,j)=>{ const ok=r2()<0.5; put('res',ts+j*3*MIN,{t,ok:ok?1:0,h:0,src:2});
        if(!ok&&r2()<fx[arms['e10-aar']==='on'?1:0]){ const u=ts+(1+Math.floor(r2()*48))*HOUR; put('start',u,{t,sd:'m'+i+j}); put('res',u+9*MIN,{t,sd:'m'+i+j,ok:1,h:0}); } }); } }
  /* o.w2 (волна 2, 08.12): ещё 50 % студентов с 09.12 — заход в РК3, «Смотрю» / «Решу сам», темы и пробный РК3 с эффектами e11, e7, e10, e13.
     Отдельный генератор и отдельные студенты: данные без o.w2 — прежние. */
  if(o.w2){ const r3=rng(seed*71+5), T2=Date.parse('2026-12-09T06:00:00Z'), W=Object.assign({fade:[0.2,0.3],topics:[1.0,1.4],aar:[0.35,0.5],conf:[0.35,0.45]},o.w2eff||{});
    for(let i=0;i<Math.round(N*0.5);i++){ const lid=lidOf(200000+i,seed), arms={}; EXPS.forEach(x=>{ arms[x.id]=armOf(lid,x); });
      const put=(e,ts,f)=>rows.push(Object.assign({lid,e,ts,arms},f||{})), ts=T2+Math.floor(r3()*2*DAY), t=topics[Math.floor(r3()*topics.length)];
      put('visit',ts,{pg:'rk3'}); put('watch',ts+MIN,{t,sd:'v'+i}); if(r3()<0.8) put('watch_end',ts+11*MIN,{t,sd:'v'+i});
      if(arms['e11-fade']==='on'){ put('fade',ts+2*MIN,{t,sd:'v'+i,a:'show'}); if(r3()<0.5) put('fade',ts+3*MIN,{t,sd:'v'+i,k:3,a:'go'}); }
      if(r3()<W.fade[arms['e11-fade']==='on'?1:0]){ put('start',ts+6*HOUR,{t,sd:'f'+i}); put('res',ts+6*HOUR+9*MIN,{t,sd:'f'+i,ok:1,h:0}); }
      /* e7: число разных тем без подсказок за 48 ч — Пуассон со средним по ветви */
      const lam=W.topics[arms['e7-next']==='engine'?1:0]; let k=0, pr=Math.exp(-lam), c=pr; const u=r3(); while(u>c&&k<4){ k++; pr*=lam/k; c+=pr; }
      topics.slice().sort(()=>r3()-0.5).slice(0,k).forEach((tt,j)=>{ const u2=ts+(8+j*3)*HOUR; put('start',u2,{t:tt,sd:'g'+i+j}); put('res',u2+7*MIN,{t:tt,sd:'g'+i+j,ok:1,h:0}); });
      if(r3()<0.5){ const tm=ts+20*HOUR, sh=topics.slice().sort(()=>r3()-0.5).slice(0,3), conf=arms['e13-conf']==='on';
        sh.forEach((tt,j)=>{ if(conf) put('conf',tm+j*3*MIN-30e3,{t:tt,L:'abv'[j],c:1+Math.floor(r3()*3)}); const ok=r3()<0.5; put('res',tm+j*3*MIN,{t:tt,ok:ok?1:0,h:0,src:2});
          const p=(W.aar[arms['e10-aar']==='on'?1:0]+W.conf[conf?1:0])/2;
          if(!ok&&r3()<p){ const u3=tm+(2+Math.floor(r3()*40))*HOUR; put('start',u3,{t:tt,sd:'h'+i+j}); put('res',u3+9*MIN,{t:tt,sd:'h'+i+j,ok:1,h:0}); } });
        if(arms['e10-aar']==='on') put('aar',tm+10*MIN,{n:1,a:'show'}); } } }
  return rows; }


const M={EXPS,FAMILY,WAVE2,WAVE3,U1,U3,GUARD,W4EV,t0Of,METRICS,TRIGGER,TRIGGER2,M2EXPS,analyzeM2,analyzeAll,analyzeExp,armOf,synth,normalize,markdown,powerTable,
  stat:{normCdf,normInv,wilson,newcombe,propZ,fisher,pBin,welch,holm,srm,tTwoSided,tInv,nPerArm,mde},mskDay};
if(typeof module!=='undefined'&&module.exports) module.exports=M; else self.LABAB=M;
})();
