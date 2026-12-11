/* Мармелад-2, слой 3: адаптер журнала A/B-лаборатории → журнал офлайн-оценки. Только чтение; lk/lib/lab.js (FROZEN) не меняется.
   Как назначаются ветви (lk/lib/lab.js): студент — pickW(fmix(FNV-1a(lid|id))) по весам w (иначе поровну), это пишет сервер в row.arms;
   шаг (unit 'step') — fmix(FNV-1a(lid|id|t|sd|k)) % число ветвей, сервер пишет в row.sa (у dzt — srca); аккаунт (unit 'account') в таблицу lab не попадает.
   propensity = доля ветви по замыслу (w_i / Σw или 1/K): хеш анонимного id — та же монета, что и рандомизация.
   labToOPE(rows, {exp, trigger, reward, ctx, horizon, now}) → {logs:[{ctx, action, propensity, reward, cands}], skipped, warnings}. */
'use strict';
const LAB=require('../../../../lk/lib/lab.js');
const DAY=864e5;
/* на каком событии пишется ветвь шага */
const STEP_EV={'e12-explain':['stp'], 'e16-dzq':['dzq'], 'e20-why':['gs']};

function shares(x){ const S=x.w?x.w.reduce((a,b)=>a+b,0):x.arms.length; const o={}; x.arms.forEach((a,i)=>{ o[a]=(o[a]||0)+(x.w?x.w[i]:1)/S; }); return o; }
const topic=r=>r.t!=null?String(r.t):r.sec!=null?r.sec+':'+r.id:'';
const okFree=r=>r.ok===1&&!(r.h>0);
/* награда по умолчанию — верная попытка без подсказок той же темы (того же KC) позже: res/osr/chk/dzt/gs с ok=1 и h=0; у res — другой вариант */
function defReward(rows,tr){ const tp=topic(tr);
  return rows.some(r=>r.ts>tr.ts&&topic(r)===tp&&okFree(r)&&(r.e==='osr'||r.e==='dzt'||r.e==='gs'||r.e==='chk'||r.e==='res'&&r.sd!==tr.sd))?1:0; }

function labToOPE(rows,opt){ opt=opt||{}; const x=LAB.byId(opt.exp); if(!x) throw new Error('нет эксперимента '+opt.exp);
  const warnings=[], P=shares(x), cands=x.arms.map(a=>({action:a, p:P[a]})), now=opt.now||Date.now(), H=opt.horizon==null?7*DAY:opt.horizon;
  const reward=opt.reward||defReward, mkCtx=opt.ctx||((tr)=>({exp:x.id, e:tr.e, t:topic(tr), day:new Date(tr.ts).toISOString().slice(0,10)}));
  if(x.unit==='account') return {logs:[], skipped:0, warnings:[{code:'account', msg:'ветви по аккаунту в таблицу lab не пишутся (сервер наставника)'}]};
  if(x.hash!=='fmix') warnings.push({code:'corr', msg:'старая формула ветви (FNV-1a без fmix): ветвь скоррелирована с другими экспериментами без fmix'});
  const by={}; rows.forEach(r=>{ if(r&&r.lid) (by[r.lid]=by[r.lid]||[]).push(r); });
  Object.values(by).forEach(a=>a.sort((p,q)=>p.ts-q.ts));
  const logs=[]; let skipped=0;
  const add=(tr,arm,urows)=>{ if(!(arm in P)){ skipped++; return; } if(tr.ts+H>now){ skipped++; return; }   /* окно награды ещё не закрыто */
    const r=reward(urows.filter(q=>q.ts<=tr.ts+H),tr); if(r==null){ skipped++; return; }
    logs.push({ctx:mkCtx(tr,urows), action:arm, propensity:P[arm], reward:+r, cands, unit:x.unit||'student', lid:tr.lid}); };
  if(x.unit==='step'){ const evs=STEP_EV[x.id]||[];
    Object.values(by).forEach(u=>u.forEach(r=>{ if(evs.indexOf(r.e)>=0&&r.sa!=null&&(!opt.trigger||opt.trigger(r))) add(r,r.sa,u); })); }
  else { const trig=opt.trigger||(r=>r.arms&&r.arms[x.id]!=null);
    /* единица — студент: одна строка журнала на студента, по первому событию-триггеру */
    Object.values(by).forEach(u=>{ const tr=u.find(r=>r.arms&&r.arms[x.id]!=null&&trig(r)); if(tr) add(tr,tr.arms[x.id],u); }); }
  /* в событиях нет: вероятности ветви (восстанавливается по замыслу), контекста ученика (p освоения, θ, заблуждения), явного KC — только тема t */
  if(logs.length&&new Set(logs.map(l=>l.action)).size<x.arms.length) warnings.push({code:'arms', msg:'не все ветви встретились в журнале'});
  return {logs, skipped, warnings, shares:P}; }

module.exports={labToOPE, shares, defReward, STEP_EV};
