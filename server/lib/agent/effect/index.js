/* Учит ли Мармелад (а не только безопасен ли): метрики эффекта, агент против контроля. Считаются ночью (tools/agent-nightly.js → effect.night),
   хранятся только агрегатами: ag_cfg 'eff|last' (админу: GET /api/admin/effect), ag_ix 'eff|ДЕНЬ' (история), блоки групп преподавателя
   ag_cfg 'eff|g|ГРУППА|НЕДЕЛЯ' (только агрегаты, правило ≥ K и защита от вычитания поимённых — как lib/teacher). Заранее зафиксированный план —
   docs/agent/EFFECT-PLAN.md (его числа — PLAN ниже; хэш файла сверяется каждую ночь, изменение помечает отчёт).
   Плечи: ученик — route.armPure (контроль = holdout AGENT_HOLD + вне доли AGENT_SHARE; анализ по назначению, ITT);
   задача — taskArm (РКИ по задаче, AGENT_TASK_RCT: внутри ученика с агентом стабильный жребий по (id, тип задачи)).
   Метрики (наблюдения ученика → среднее ученика → среднее плеча с 95 % ДИ по t, разность Уэлча; n — число учеников):
     lc       — кривая обучения: доля ошибок на n-м подходе к типу шага (ошибка — первая сверка неверна ИЛИ была подсказка до неё, как в DataShop);
                итог — доля ошибок на подходах n ≥ PLAN.opp.late (меньше — лучше); err@n — сама кривая (n = 1…maxN)
     hint     — затухание подсказок: ступень лестницы (assist 0…3: подсказок до ответа) на задачу при n ≥ late; hint@n — кривая;
                fade — ступень на первых двух подходах минус на поздних (больше — подсказки затухают); deep — доля задач со ступенью ≥ 2
     xfer     — перенос без подсказок: доля верных в задаче «реши сам» (новый вариант того же типа, сверка ядром, AGENT_TRANSFER; probe.js)
     r14, r28 — удержание: доля верных без подсказки в новой задаче того же типа через 11–18 / 24–35 суток после прошлой практики
                (повтор периодизации и пробы удержания probe.js)
     give     — доля просьб готового ответа среди вопросов Мармеладу (только плечо агента: у контроля вопросов нет); give@w — по неделям
                от первой недели ученика; giveTrend — последние 2 недели минус первые 2 (меньше — лучше)
     rct      — РКИ по задаче: у ученика верность на РК (сверки в режиме РК преподавателя) в типах задач «с Мармеладом» минус «без»;
                rctN — то же по самостоятельным попыткам вне РК (новый подход к типу шага через ≥ 1 сутки, без подсказки).
   Подгруппы: lv (терциль начального уровня — первые 20 самостоятельных сверок; наблюдения до конца выжигания в lv не идут), dv (устройство,
   один бит по User-Agent), tp (семейство задач: тема РК3, dz, wb). */
'use strict';
const S=require('./stats');
const DAY=864e5, WEEK=7*DAY, MIN=6e4;

/* план анализа: числа те же, что в docs/agent/EFFECT-PLAN.md (тест сверяет) */
const PLAN=Object.freeze({ver:'2026-12-21', alpha:0.05, primary:['lc','xfer','r28','rct'], minN:30, minPair:30, maxWeeks:20, window:180,
  opp:{gap:20, late:3, maxN:10}, ret:{r14:[11,18], r28:[24,35]}, rctP:0.3, rctGap:1, give:{weeks:8}, k:5});
/* направление пользы: −1 — меньше лучше */
const DIR={lc:-1, hint:-1, deep:-1, fade:1, xfer:1, r14:1, r28:1, give:-1, giveTrend:-1, rct:1, rctN:1};
const MAIN=['lc','hint','fade','deep','xfer','r14','r28','give','giveTrend','rct','rctN'];

/* ── ссылки: тип шага (без варианта), тип задачи, семейство ── */
function stepType(ref){ const p=String(ref||'').split(':'); if(p[0]==='dz'&&p[1]) p[1]=p[1].replace(/\.\d+$/,''); return p.join(':'); }
function taskType(ref){ const p=stepType(ref).split(':'); return p.length>2?p.slice(0,2).join(':'):p.join(':'); }
function family(ref){ const p=String(ref||'').split(':'); return p[0]==='rk3'?(p[1]||'rk3'):p[0]==='dz'||p[0]==='wb'?p[0]:p[0]||'na'; }
/* тип задачи по id задачи клиента (тема РК3 или задача сайта) — тот же ключ, что taskType(ref) */
function taskTypeOfId(t){ t=String(t||''); const ST=require('../sites'); if(ST.isSite(t)){ const r=ST.refOf(t); return r?taskType(r+':ans'):null; } return /^[a-z0-9]{1,12}$/.test(t)?'rk3:'+t:null; }

/* стабильный жребий задачи внутри ученика: 'off' — тип задачи без Мармелада (доля p) */
const u01=s=>require('../safety/breaker').u01(s);
function taskArm(sid,type,p){ return p>0&&type&&u01('trct|'+sid+'|'+type)<p?'off':'on'; }

/* исход, который считается: сверка ядром на сервере (или экстернат), попытка с исходом, не «По памяти» */
const kernelAttempt=e=>e&&(e.prov==='kernel'||e.prov==='challenge')&&e.ok!=null&&e.kind==='attempt'&&!e.rc;

/* подходы к типу шага: подряд идущие сверки того же типа шага в пределах gap минут — один подход (повтор той же задачи после ошибки);
   ошибка подхода — первая сверка неверна или была подсказка (assist > 0); ступень — наибольшая assist в подходе */
function opps(events,P){ P=P||PLAN; const gap=P.opp.gap*MIN, by=new Map(), out=[];
  for(const e of events.filter(kernelAttempt).sort((a,b)=>a.t-b.t)){ const st=stepType(e.ref); let L=by.get(st); if(!L) by.set(st,L=[]);
    const last=L[L.length-1];
    if(last&&e.t-last.tl<=gap&&!last.solved){ last.tl=e.t; last.assist=Math.max(last.assist,e.assist|0); if(e.ok) last.solved=1; continue; }
    const o={st, tt:taskType(e.ref), f:family(e.ref), n:L.length+1, t:e.t, tl:e.t, err:e.ok&&!(e.assist|0)?0:1, assist:e.assist|0, solved:e.ok?1:0, gapd:last?(e.t-last.tl)/DAY:null};
    L.push(o); out.push(o); }
  return out.sort((a,b)=>a.t-b.t); }

/* начальный уровень: первые 20 самостоятельных серверных сверок (≥ 5) → доля верных; until — конец выжигания */
function level(events){ const f=events.filter(e=>kernelAttempt(e)&&e.prov==='kernel'&&!(e.assist|0)).sort((a,b)=>a.t-b.t).slice(0,20);
  return f.length>=5?{acc:f.reduce((s,e)=>s+(e.ok?1:0),0)/f.length, until:f[f.length-1].t}:null; }

/* наблюдения одного ученика. o: {now, from, sid, probes:[{kind, t, ok, sp, at}], weeks:[{r:'YYYY-MM-DD', n, give, dv}], rk:[{tp, ok, a, t}], p (доля РКИ)}
   → {lv, dv, obs:[{m, v, f, t}]} — f: семейство задач ('*' — по всем), t — время наблюдения (для выжигания уровня) */
function student(events,o){ o=o||{}; const P=o.plan||PLAN, from=o.from==null?-Infinity:o.from, to=o.now==null?Infinity:o.now, obs=[];
  const push=(m,v,f,t)=>{ if(v!=null&&isFinite(v)&&t>=from&&t<=to) obs.push({m, v:+v, f:f||'*', t}); };
  const O=opps(events||[],P);
  for(const x of O){ if(x.n<=P.opp.maxN){ push('err@'+x.n,x.err,x.f,x.t); push('hint@'+x.n,x.assist,x.f,x.t); }
    if(x.n>=P.opp.late&&x.n<=P.opp.maxN){ push('lc',x.err,x.f,x.t); push('hint',x.assist,x.f,x.t); push('deep',x.assist>=2?1:0,x.f,x.t); }
    /* удержание (естественное): новый подход через 11–18 / 24–35 суток после прошлого */
    if(x.gapd!=null){ for(const k of ['r14','r28']){ const [a,b]=P.ret[k]; if(x.gapd>=a&&x.gapd<=b) push(k,1-x.err,x.f,x.t); } } }
  /* затухание: ступень на подходах 1–2 минус на поздних — одно наблюдение на ученика (нужны оба) */
  const early=O.filter(x=>x.n<=2&&x.t>=from&&x.t<=to), late=O.filter(x=>x.n>=P.opp.late&&x.n<=P.opp.maxN&&x.t>=from&&x.t<=to);
  if(early.length&&late.length) push('fade',S.mean(early.map(x=>x.assist))-S.mean(late.map(x=>x.assist)),'*',late[late.length-1].t);
  /* пробы «реши сам» (probe.js): испорченные подсказкой (sp) не идут */
  for(const p of o.probes||[]) if((p.ok===0||p.ok===1)&&!p.sp){ const f=family('rk3:'+p.t), k=p.kind==='r14'||p.kind==='r28'?p.kind:'xfer'; push(k,p.ok,f,p.done||p.at); }
  /* просьбы готового ответа по неделям (от первой недели с вопросами) */
  const W=(o.weeks||[]).filter(w=>w.n>0).sort((a,b)=>String(a.r)<String(b.r)?-1:1);
  if(W.length){ const w0=Date.parse(W[0].r+'T00:00:00Z'), sh=[];
    for(const w of W){ const t=Date.parse(w.r+'T00:00:00Z'), i=Math.floor((t-w0)/WEEK)+1, v=(w.give|0)/w.n; if(i<=P.give.weeks) push('give@'+i,v,'*',t+WEEK-1); push('give',v,'*',t+WEEK-1); sh.push({i,v,t}); }
    const a=sh.filter(x=>x.i<=2), b=sh.filter(x=>x.i>=Math.max(3,sh[sh.length-1].i-1));
    if(a.length&&b.length&&sh[sh.length-1].i>=3) push('giveTrend',S.mean(b.map(x=>x.v))-S.mean(a.map(x=>x.v)),'*',sh[sh.length-1].t+WEEK-1); }
  /* РКИ по задаче: верность «с Мармеладом» минус «без» внутри ученика — на РК (rct) и вне РК (rctN) */
  const p=o.p==null?P.rctP:o.p;
  if(p>0&&o.sid!=null){ const diff=(rows,m)=>{ const A={on:[],off:[]}; let tl=-Infinity;
      for(const r of rows){ if(!(r.t>=from&&r.t<=to)||!r.tt) continue; A[taskArm(o.sid,r.tt,p)].push(r.ok); tl=Math.max(tl,r.t); }
      if(A.on.length&&A.off.length) push(m,S.mean(A.on)-S.mean(A.off),'*',tl); };
    diff((o.rk||[]).map(r=>({tt:r.tp, ok:r.ok&&!(r.a|0)?1:0, t:r.t})),'rct');
    diff(O.filter(x=>x.n>=2&&x.gapd!=null&&x.gapd>=P.rctGap).map(x=>({tt:x.tt, ok:1-x.err, t:x.t})),'rctN'); }
  const lv=level(events||[]), dv=(()=>{ let m=0, d=0; for(const w of o.weeks||[]){ m+=w.dm|0; d+=w.dd|0; } return m||d?(m>d?'m':'d'):'na'; })();
  return {lv, dv, obs}; }

/* ── агрегаты ── */
const cut=xs=>{ const a=xs.slice().sort((x,y)=>x-y), q=f=>{ const i=(a.length-1)*f, lo=Math.floor(i); return a[lo]+(a[Math.min(a.length-1,lo+1)]-a[lo])*(i-lo); }; return a.length?[q(1/3),q(2/3)]:null; };

/* studs: [{id, arm:'on'|'ctl', lv, dv, obs}] → {groups:{all, 'lv:low', …}, curves, n}
   opt.enough(set id) → bool — правило видимости (преподаватель); нет — показывается всё, где n ≥ 1. opt.metrics — какие метрики (по умолчанию MAIN);
   opt.allOnly — без подгрупп, opt.noCurves — без кривых, opt.alpha — уровень ДИ (по умолчанию 0,05) */
function aggregate(studs,opt){ opt=opt||{}; const P=opt.plan||PLAN, a=opt.alpha||0.05, enough=opt.enough;
  const cuts=cut(studs.filter(s=>s.lv).map(s=>s.lv.acc)), lvOf=s=>!s.lv||!cuts?null:s.lv.acc<=cuts[0]?'low':s.lv.acc<=cuts[1]?'mid':'high';
  const fams=new Map(); for(const s of studs){ const seen=new Set(s.obs.map(x=>x.f).filter(f=>f!=='*')); for(const f of seen) fams.set(f,(fams.get(f)||0)+1); }
  const topF=[...fams.entries()].filter(([,n])=>n>=(opt.minFam||5)).sort((x,y)=>y[1]-x[1]).slice(0,opt.maxFam||8).map(([f])=>f);
  const G0=[['all',()=>true,()=>true]].concat(['low','mid','high'].map(l=>['lv:'+l,s=>lvOf(s)===l,(s,x)=>x.t>s.lv.until]),
    ['m','d'].map(d=>['dv:'+d,s=>s.dv===d,()=>true]), topF.map(f=>['tp:'+f,()=>true,(s,x)=>x.f===f])), G=opt.allOnly?G0.slice(0,1):G0;
  const hide={hidden:true, why:'мало данных'};
  function cell(m,keep,okObs){ const arms={on:[],ctl:[]}, ids={on:new Set(),ctl:new Set()};
    for(const s of studs){ if(!keep(s)) continue; const v=s.obs.filter(x=>x.m===m&&okObs(s,x)); if(!v.length) continue; arms[s.arm].push(S.mean(v.map(x=>x.v))); ids[s.arm].add(s.id); }
    const out={}; for(const k of ['on','ctl']){ const c=S.mci(arms[k],a); out[k]=enough&&c.n&&!enough(ids[k])?hide:c; }
    /* РКИ по задаче — только ученики с агентом (у контроля Мармелада нет ни в одной задаче): парная разность внутри ученика */
    if(m==='rct'||m==='rctN') return enough&&!enough(ids.on)?{all:hide, d:null}:{all:S.mci(arms.on,a), d:S.paired(arms.on,a)};
    out.d=out.on.hidden||out.ctl.hidden?null:S.welch(arms.on,arms.ctl,a); return out; }
  const metrics=opt.metrics||MAIN, groups={};
  for(const [g,keep,okObs] of G){ groups[g]={}; for(const m of metrics){ if(g!=='all'&&(m==='giveTrend'||m==='fade')&&g.startsWith('tp:')) continue; groups[g][m]=cell(m,keep,okObs); } }
  /* кривые — только по всем */
  const curves={err:[], hint:[], give:[]};
  if(!opt.noCurves){ for(let n=1;n<=P.opp.maxN;n++){ curves.err.push(Object.assign({n},cell('err@'+n,()=>true,()=>true))); curves.hint.push(Object.assign({n},cell('hint@'+n,()=>true,()=>true))); }
    for(let w=1;w<=P.give.weeks;w++) curves.give.push(Object.assign({w},cell('give@'+w,()=>true,()=>true))); }
  const n={on:studs.filter(s=>s.arm==='on').length, ctl:studs.filter(s=>s.arm==='ctl').length};
  return {n, groups, curves, cuts:cuts&&cuts.map(S.r4)}; }

/* решение по плану: промежуточные взгляды — только описание; итог — когда в каждом плече ≥ minN (РКИ: ≥ minPair пар) или прошло maxWeeks недель.
   На итоге — Бонферрони по первичным метрикам (α / k), направление пользы DIR. Вред — отдельно (выключатель, safety/breaker.js). */
function decide(R,o){ o=o||{}; const P=o.plan||PLAN, k=P.primary.length, weeks=o.weeks||0, out={};
  const ready=m=>{ const c=R.groups.all[m]; if(!c) return false; return m==='rct'||m==='rctN'?(c.all.n|0)>=P.minPair:(c.on.n|0)>=P.minN&&(c.ctl.n|0)>=P.minN; };
  const final=P.primary.every(ready)||weeks>=P.maxWeeks;
  for(const m of P.primary){ const c=R.groups.all[m]; if(!ready(m)){ out[m]={status:final?'не набрано':'набор', ready:false}; continue; }
    if(!final){ out[m]={status:'промежуточно — решения нет', ready:true}; continue; }
    const st=o.stats&&o.stats[m]; const d=st&&st.d;
    if(!d){ out[m]={status:'не набрано', ready:false}; continue; }
    const dir=DIR[m]||1, good=dir>0?d.lo>0:d.hi<0, bad=dir>0?d.hi<0:d.lo>0;
    out[m]={status:good?'эффект есть':bad?'хуже контроля':'эффект не найден', ready:true, d}; }
  return {final, weeks, alpha:P.alpha/k, metrics:out}; }

module.exports={PLAN, DIR, MAIN, stepType, taskType, family, taskTypeOfId, taskArm, opps, level, student, aggregate, decide, kernelAttempt};
