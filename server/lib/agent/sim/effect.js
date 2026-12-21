/* Цифровой двойник класса для метрик эффекта (agent/effect): подсадить ИЗВЕСТНЫЙ эффект и проверить, что метрики его находят,
   а при нулевом — ложных срабатываний ≤ 5 %. Генератор студента свой (как sim/student.js: не модель ученика агента), события —
   в формате журнала (learner/events: attempt, prov kernel, assist 0…3), пробы, недели вопросов и исходы РК — в формате effect/probe.js;
   плечи — настоящие route.armPure (holdout AGENT_HOLD) и effect.taskArm (РКИ по задаче). Дальше — тот же код, что ночью: effect.student → aggregate.
     klass({n, seed, hold, p, weeks, eff}) → [{id, arm, lv, dv, obs}]
       eff — подсаженный эффект (логиты): learn — прибавка скорости обучения у задач с агентом (доля, 0,5 = в 1,5 раза быстрее),
             xfer — сдвиг верности в пробе «реши сам», ret — доля забывания, которую агент снимает (0…1), give — снижение просьб ответа за неделю
     trial(o) → {d: {метрика: {d, lo, hi, n}}, hit: {метрика: +1 | −1 | 0}} — одна симуляция; +1 — ДИ исключает 0 в сторону пользы
     power(o, reps) → {метрика: {pos, neg, any}} — доли по повторам. */
'use strict';
const E=require('../effect');
const DAY=864e5, MIN=6e4, START=Date.parse('2026-09-07T00:00:00Z');
const TOPICS=['tsph','tcone','ttor','tpl','tln','tpt'];
const sig=z=>1/(1+Math.exp(-z));
function rng(seed){ let a=seed>>>0||1; return ()=>{ a=(a+0x6D2B79F5)>>>0; let t=a; t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; }; }
function normal(R){ let u=0; while(u<=1e-12) u=R(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*R()); }

function student(id,arm,R,o){ const eff=o.eff||{}, W=o.weeks||12, p=o.p||0, theta=0.8*normal(R), ev=[], probes=[], weeks=[], rk=[];
  const k=new Map(), last=new Map(), seen=new Map(); let cid=0;
  const boost=t=>arm==='on'&&E.taskArm(id,'rk3:'+t,p)==='on';
  const know=(t,at)=>{ const k0=k.has(t)?k.get(t):theta-0.6, l=last.get(t); if(l==null) return k0;
    const forget=0.9*Math.min(1,(at-l)/DAY/28)*(boost(t)?1-(eff.ret||0):1); return k0-forget; };
  const dv=R()<0.4?'m':'d';
  for(let w=0;w<W;w++){ const t0=START+w*7*DAY, wk=new Date(t0).toISOString().slice(0,10);
    const main=TOPICS[w%TOPICS.length], rev=w>=2&&R()<0.6?TOPICS[Math.floor(R()*Math.min(TOPICS.length,w))]:null;
    for(const [t,m] of [[main,1+Math.floor(R()*3)],[rev,rev?1+Math.floor(R()*2):0]]){ if(!t) continue;
      for(let j=0;j<m;j++){ const at=t0+(1+Math.floor(R()*5))*DAY+Math.floor(R()*10)*36e5, kk=know(t,at);
        /* помощь: тот, кто знает хуже, чаще берёт подсказку; eff.offer — агент сам предлагает её чаще (сдвиг логита) */
        const help=R()<sig(-kk-0.8+(boost(t)?(eff.offer||0):0)), assist=help?1+Math.min(2,Math.floor(R()*3*sig(-kk))):0;
        const ok=R()<sig(kk+(help?1.5:0)), ref='rk3:'+t+':ans';
        ev.push({sid:id, ref, kind:'attempt', ok:ok?1:0, assist, t:at, prov:'kernel', check_id:'c'+(cid++)});
        if(!ok) ev.push({sid:id, ref, kind:'attempt', ok:1, assist:Math.max(assist,1), t:at+5*MIN, prov:'kernel', check_id:'c'+(cid++)});
        const b=0.35*(boost(t)?1+(eff.learn||0):1); k.set(t,kk+b*(help?0.8:1)+0.6*(k.has(t)?0:0)); last.set(t,at+5*MIN); seen.set(t,(seen.get(t)||0)+1); } }
    /* проба «реши сам»: тема недели прошлой недели, новый вариант, без подсказки (10 % — испорчена подсказкой) */
    if(o.transfer!==false&&w>=1){ const t=TOPICS[(w-1)%TOPICS.length], at=t0+6*DAY, kk=know(t,at)+(boost(t)?(eff.xfer||0):0);
      probes.push({kind:'xfer', t, seed:1+Math.floor(R()*99999), at, done:at, ok:R()<sig(kk)?1:0, sp:R()<0.1?1:0}); }
    /* вопросы Мармеладу (только плечо агента): доля просьб ответа снижается сама и сильнее при эффекте give */
    if(arm==='on'){ const n=1+Math.floor(R()*5); let g=0; for(let i=0;i<n;i++) if(R()<sig(-0.8-0.05*w-(eff.give||0)*w)) g++; weeks.push({r:wk, n, give:g, dm:dv==='m'?1:0, dd:dv==='d'?1:0}); }
    else weeks.push({r:wk, n:0, give:0, dm:dv==='m'?1:0, dd:dv==='d'?1:0});
    /* РК раз в 4 недели: по каждой пройденной теме, без подсказок (режим РК) */
    if(w%4===3) for(const t of TOPICS.slice(0,Math.min(TOPICS.length,w+1))){ const at=t0+6*DAY+36e5; rk.push({tp:'rk3:'+t, ok:R()<sig(know(t,at))?1:0, a:0, t:at}); } }
  return {ev, probes, weeks, rk}; }

function klass(o){ o=Object.assign({n:100, seed:1, hold:50, p:0.3, weeks:12},o||{}); const R=rng(o.seed*2654435761), RT=require('../route'), out=[];
  const cfg={share:100, safety:{breaker:1}, hold:o.hold};
  for(let i=0;i<o.n;i++){ const id='s'+o.seed+'x'+i, arm=RT.armPure(id,cfg)==='on'?'on':'ctl', d=student(id,arm,R,o);
    out.push(Object.assign({id, arm},E.student(d.ev,{now:START+(o.weeks+1)*7*DAY, sid:id, p:o.p, probes:d.probes, weeks:d.weeks, rk:d.rk}))); }
  return out; }

const METRICS=['lc','hint','xfer','r14','r28','rct','rctN','giveTrend'];
/* одна симуляция: d — разности с 95 % ДИ (give — тренд внутри плеча агента: контроля нет), hit — +1 польза / −1 вред / 0 / null (нет данных);
   plan — решение по плану в конце исследования (effect.decide: Бонферрони по первичным, минимальная выборка), fam — сработало ли хоть одно */
function trial(o){ const st=klass(o), P=E.PLAN, all=[...new Set(METRICS.concat(P.primary))];
  const A=E.aggregate(st,{allOnly:true, noCurves:true, metrics:all, alpha:o.alpha}), adj=E.aggregate(st,{allOnly:true, noCurves:true, metrics:P.primary, alpha:P.alpha/P.primary.length}).groups.all;
  const d={}, hit={};
  for(const m of METRICS){ const c=A.groups.all[m], x=m==='giveTrend'?(c&&c.on&&c.on.n>1?{d:c.on.m, lo:c.on.lo, hi:c.on.hi, n:[c.on.n]}:null):c&&c.d; d[m]=x;
    if(!x||x.lo==null){ hit[m]=null; continue; }
    const dir=E.DIR[m]||1, pos=dir>0?x.lo>0:x.hi<0, neg=dir>0?x.hi<0:x.lo>0; hit[m]=pos?1:neg?-1:0; }
  const plan=E.decide(A,{weeks:P.maxWeeks, stats:adj}), fam=Object.values(plan.metrics).some(x=>x.status==='эффект есть'||x.status==='хуже контроля');
  return {d, hit, plan, fam, n:{on:st.filter(s=>s.arm==='on').length, ctl:st.filter(s=>s.arm==='ctl').length}}; }

/* доли по повторам: pos / neg / any — по 95 % ДИ каждой метрики; plan[m] — доля «эффект есть» по плану; fam — доля симуляций, где план нашёл хоть что-то */
function power(o,reps){ const acc={}, pl={}; let fam=0; for(const m of METRICS) acc[m]={pos:0, neg:0, n:0}; for(const m of E.PLAN.primary) pl[m]={yes:0, bad:0, ready:0};
  for(let r=0;r<reps;r++){ const t=trial(Object.assign({},o,{seed:(o.seed||1)*1000+r})); if(t.fam) fam++;
    for(const m of METRICS){ const h=t.hit[m]; if(h==null) continue; acc[m].n++; if(h>0) acc[m].pos++; if(h<0) acc[m].neg++; }
    for(const m of E.PLAN.primary){ const x=t.plan.metrics[m]; if(x.ready) pl[m].ready++; if(x.status==='эффект есть') pl[m].yes++; if(x.status==='хуже контроля') pl[m].bad++; } }
  const f=x=>+(x/reps).toFixed(3), out={reps, fam:f(fam), plan:{}};
  for(const m of METRICS){ const a=acc[m]; out[m]=a.n?{pos:+(a.pos/a.n).toFixed(3), neg:+(a.neg/a.n).toFixed(3), any:+((a.pos+a.neg)/a.n).toFixed(3), reps:a.n}:null; }
  for(const m of E.PLAN.primary) out.plan[m]={yes:f(pl[m].yes), bad:f(pl[m].bad), ready:f(pl[m].ready)};
  return out; }

module.exports={klass, trial, power, METRICS, TOPICS};
