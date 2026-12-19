/* Мармелад-2, слой 3: политика (маски, ε-пол, propensity, Thompson, консервативность) и офлайн-оценка (IPS, SNIPS, DR, SWITCH). Синтетика. */
'use strict';
const test=require('node:test'), assert=require('node:assert');
const {memoryStore}=require('../lib/store/memory');
const {createPolicy, actions:A, ts:T}=require('../lib/agent/policy');
const {evaluate}=require('../lib/agent/ope');
const {labToOPE}=require('../lib/agent/ope/lab');

const pickOf=(R,a)=>a[Math.floor(R()*a.length)];
function randCtx(R){ return {kc:'kc'+Math.floor(R()*5), step_type:pickOf(R,['proj','sect','tang']), err_type:pickOf(R,['axis','scale',null]),
  mode:R()<0.15?'explain':'coach', attempted:R()<0.6, allowed_depth:Math.floor(R()*4), level:pickOf(R,['low','mid','high']),
  bits_used:Math.floor(R()*8), oracle_used:Math.floor(R()*4), hints_used:Math.floor(R()*4), due:R()<0.3, prereq:R()<0.3, theta:R()*2-1}; }

test('маски не нарушаются, propensity > 0, сумма = 1, ε-пол (10⁵ решений)',async()=>{
  const pol=createPolicy({store:memoryStore(), seed:11, mc:4}), R=T.rng(5); let viol=0, minFloor=1;
  for(let i=0;i<1e5;i++){ const c=randCtx(R), d=await pol.decide(c), ok=A.allowed(c);
    if(A.why(d.action,c)) viol++;
    assert.ok(d.propensity>0);
    const S=d.candidates.reduce((s,x)=>s+x.p,0); assert.ok(Math.abs(S-1)<1e-9);
    assert.deepStrictEqual(d.candidates.map(x=>x.action),ok);
    const e=Math.min(pol.opts.eps,0.5/ok.length); d.candidates.forEach(x=>{ minFloor=Math.min(minFloor,x.p-e); });
    const a=A.get(d.action);
    if(a.hint&&c.mode!=='explain') assert.ok(c.attempted,'подсказка без попытки');
    if(c.mode!=='explain'){ assert.ok(a.depth<=c.allowed_depth); assert.ok(c.bits_used+a.bits<=A.BUDGET[c.level]||d.action==='none'); }
    if(a.oracle) assert.ok(c.oracle_used+a.oracle<=A.ORACLE_MAX); }
  assert.strictEqual(viol,0); assert.ok(minFloor>=-1e-12);
});

test('воспроизводимость: тот же seed — те же решения',async()=>{
  const run=async()=>{ const p=createPolicy({store:memoryStore(), seed:'x', mc:16}), R=T.rng(3), out=[]; for(let i=0;i<200;i++) out.push((await p.decide(randCtx(R))).action); return out.join(); };
  assert.strictEqual(await run(),await run());
});

/* синтетическая задача: в «Разборе» допустимо всё, истинные вероятности успеха известны; лучшее — faded_example */
const TRUE={none:0.1, attempt:0.3, predict:0.45, self_explain_menu:0.4, find_error:0.35, spatial_warmup:0.2, hint_idea:0.3, hint_short:0.3, hint_full:0.25, faded_example:0.6, worked_example:0.4, retrieval:0.3, prerequisite:0.2};
const CTX={kc:'k', step_type:'proj', err_type:'axis', mode:'explain', due:true, prereq:true, theta:-0.5};

test('Thompson находит лучшее действие (консервативность выключена)',async()=>{
  const pol=createPolicy({store:memoryStore(), seed:2, mc:64, rho0:1, epsSafe:0}), R=T.rng(9), last={};
  for(let i=0;i<3000;i++){ const d=await pol.decide(CTX); await pol.reward(d.decision_id,R()<TRUE[d.action]?1:0); if(i>=2500) last[d.action]=(last[d.action]||0)+1; }
  const top=Object.keys(last).reduce((a,b)=>last[b]>last[a]?b:a);
  console.log('# TS: последние 500 —',JSON.stringify(last));
  assert.strictEqual(top,'faded_example'); assert.ok(last.faded_example>=300);
});

test('консервативность (прежние ворота, ε-пол): в начале отход от базовой мал',async()=>{
  const pol=createPolicy({store:memoryStore(), seed:4, mc:64, gain:'ips', seq:false, epsSafe:0, nMin:50}), R=T.rng(13); let dev0=0, devEnd=0;   /* прежние ворота: механика роста ρ */
  for(let i=0;i<4000;i++){ const d=await pol.decide(CTX); if(d.action!=='worked_example'){ if(i<200) dev0++; if(i>=3800) devEnd++; }
    await pol.reward(d.decision_id,R()<TRUE[d.action]?1:0); }
  const st=await pol.state();
  console.log('# консерв.: отход в первых 200 =',dev0/200,'; в последних 200 =',devEnd/200,'; ρ =',st.rho.toFixed(2),'; LB =',T.lowerBound(st,1.96).toFixed(3));
  assert.ok(dev0/200<=0.25); assert.ok(st.rho>=0.05);   /* рост ρ при настоящем выигрыше — тест ворот по умолчанию ниже */
});

test('консервативность: без выигрыша TS ρ не выше ступени не-уступки (rhoNI), потеря к базовой — в пределах margin',async()=>{
  const tru=Object.assign({},TRUE,{worked_example:0.9});
  const run=async opt=>{ const pol=createPolicy(Object.assign({store:memoryStore(), seed:6, mc:32},opt)), R=T.rng(17); let s=0;
    for(let i=0;i<2000;i++){ const d=await pol.decide(CTX), y=R()<tru[d.action]?1:0; s+=y; await pol.reward(d.decision_id,y); } return {st:await pol.state(), mean:s/2000}; };
  const ag=await run({}), old=await run({margin:0}), base=await run({rho0:0, rhoMax:0, epsSafe:0});
  console.log('# консерв. (базовая лучше): ρ =',ag.st.rho.toFixed(3),'(прежнее правило',old.st.rho.toFixed(3)+'); награда',ag.mean.toFixed(3),'прежнее',old.mean.toFixed(3),'базовая без пола',base.mean.toFixed(3));
  assert.ok(ag.st.rho<=T.DEF.rhoNI+1e-9,'ρ '+ag.st.rho); assert.ok(old.st.rho<=0.15,'прежнее правило (margin=0) — как раньше');
  /* граница не-уступки: ожидаемая потеря к прежней консервативной политике (тот же пол исследования epsSafe) ≤ margin·V(base) (≈ 0,045) + шум (~0,03).
     Разрыв с чистой базовой (без пола) — цена пола исследования, он был и до 19.12 */
  assert.ok(ag.mean>=old.mean-0.075,'потеря к прежнему правилу '+(old.mean-ag.mean).toFixed(3));
});

/* ворота ρ по умолчанию: DR-оценка выигрыша, пол исследования 0.06 в безопасных действиях, всегда-валидная граница, прогрев 200.
   Цель ворот — жадная политика по апостериорному среднему; режим (coach/explain) — уровень иерархии ячеек.
   Синтетика (40 повторов × 4000 решений): прежние ворота — ложных открытий 8/40, открылось 12/40; новые — 1/40 и 34/40 (медиана 2192 решения). */
const GC={kc:'k', step_type:'st', mode:'coach', attempted:true, hints_used:0, allowed_depth:1, level:'mid'};
async function gate(seed,tru,N,opt){ const pol=createPolicy(Object.assign({store:memoryStore(), seed, mc:32},opt||{})), R=T.rng(seed*7+1); let open=null;
  for(let i=0;i<N;i++){ const d=await pol.decide(GC), r=await pol.reward(d.decision_id,R()<(tru[d.action]==null?0.6:tru[d.action])?1:0); if(open==null&&r.rho>=0.5) open=i; }
  return open; }
test('ворота ρ: при нулевом выигрыше не открываются (повторные просмотры не раздувают ложные открытия)',async()=>{
  let f=0; for(let s=1;s<=20;s++) if(await gate(s,{},1500)!=null) f++;
  console.log('# ворота, нулевой выигрыш: ложных открытий',f,'из 20'); assert.ok(f<=1,'ложных открытий '+f+'/20'); });
test('ворота ρ: при настоящем выигрыше открываются; безопасный пол даёт поддержку',async()=>{
  const eff={attempt:0.55, predict:0.72}, op=[]; for(let s=1;s<=8;s++) op.push(await gate(1000+s,eff,4000));
  const n=op.filter(x=>x!=null).length; console.log('# ворота, predict +0.12: открылось',n,'из 8; решений до открытия',JSON.stringify(op));
  assert.ok(n>=4,'открылось '+n+'/8');
  const d=await createPolicy({store:memoryStore(), seed:1}).decide(GC), p=Object.fromEntries(d.candidates.map(c=>[c.action,c.p]));
  ['attempt','predict','self_explain_menu','find_error','hint_idea'].forEach(a=>assert.ok(p[a]>=0.05,a+': '+p[a])); });

test('награда: повтор по тому же decision_id не засчитывается',async()=>{
  const pol=createPolicy({store:memoryStore(), seed:1, mc:8}), d=await pol.decide(CTX);
  assert.ok((await pol.reward(d.decision_id,1)).ok); assert.strictEqual((await pol.reward(d.decision_id,1)).ok,false);
  assert.strictEqual((await pol.reward('нет',1)).ok,false);
});

/* OPE: контекст x ∈ {0,1,2}, 3 действия; журнальная политика μ скошена, целевая π известна → истинное V(π) */
const RW=[[0.2,0.5,0.8],[0.6,0.3,0.1],[0.4,0.4,0.9]], MU=[[0.7,0.25,0.05],[0.1,0.2,0.7],[0.6,0.3,0.1]], PI=[[0.1,0.1,0.8],[0.8,0.1,0.1],[0.05,0.05,0.9]];
const ACTS=['a','b','c'], piF=(a,c)=>PI[c.x][ACTS.indexOf(a)], TRUEV=[0,1,2].reduce((s,x)=>s+[0,1,2].reduce((t,a)=>t+PI[x][a]*RW[x][a],0),0)/3;
function synth(n,seed,mu){ mu=mu||MU; const R=T.rng(seed), L=[]; for(let i=0;i<n;i++){ const x=Math.floor(R()*3); let u=R(), a=0; while(a<2&&u>=mu[x][a]){ u-=mu[x][a]; a++; }
  L.push({ctx:{x}, action:ACTS[a], propensity:mu[x][a], reward:R()<RW[x][a]?1:0, cands:ACTS.map((id,j)=>({action:id, p:mu[x][j]}))}); } return L; }

test('OPE: DR и SNIPS попадают в интервал, IPS разбросан сильнее',()=>{
  const opt={actions:ACTS, key:c=>c.x, B:300};
  const r=evaluate(synth(3000,21),piF,opt);
  console.log('# истина',TRUEV.toFixed(4),'| IPS',r.ips.v.toFixed(4),'±',r.ips.se.toFixed(4),'| SNIPS',r.snips.v.toFixed(4),'±',r.snips.se.toFixed(4),
    '| DR',r.dr.v.toFixed(4),'±',r.dr.se.toFixed(4),'| SWITCH',r.switch.v.toFixed(4),'±',r.switch.se.toFixed(4),'| ESS',r.ess.toFixed(0),'/',r.n);
  for(const k of ['dr','snips']) assert.ok(r[k].lo<=TRUEV&&TRUEV<=r[k].hi,k+' вне интервала');
  /* несмещённость и дисперсия — по 200 повторам */
  const reps={ips:[],snips:[],dr:[],switch:[]}; for(let s=0;s<200;s++){ const q=evaluate(synth(500,100+s),piF,Object.assign({},opt,{B:1})); for(const k in reps) reps[k].push(q[k].v); }
  const m=a=>a.reduce((x,y)=>x+y,0)/a.length, v=a=>{ const mm=m(a); return a.reduce((x,y)=>x+(y-mm)**2,0)/(a.length-1); };
  console.log('# 200 повторов n=500: смещение IPS',(m(reps.ips)-TRUEV).toFixed(4),'SNIPS',(m(reps.snips)-TRUEV).toFixed(4),'DR',(m(reps.dr)-TRUEV).toFixed(4),'SWITCH',(m(reps.switch)-TRUEV).toFixed(4),
    '| дисперсия IPS',v(reps.ips).toFixed(5),'SNIPS',v(reps.snips).toFixed(5),'DR',v(reps.dr).toFixed(5),'SWITCH',v(reps.switch).toFixed(5));
  assert.ok(Math.abs(m(reps.dr)-TRUEV)<3*Math.sqrt(v(reps.dr)/200)+0.005);
  assert.ok(Math.abs(m(reps.snips)-TRUEV)<0.02); assert.ok(Math.abs(m(reps.switch)-TRUEV)<0.02);
  assert.ok(v(reps.ips)>1.5*v(reps.dr)); assert.ok(v(reps.ips)>v(reps.snips));
});

test('OPE: предупреждения о поддержке и малом ESS',()=>{
  const mu=[[0.5,0.5,0],[0.5,0.5,0],[0.5,0.5,0]], r=evaluate(synth(1000,5,mu),piF,{actions:ACTS, key:c=>c.x, B:50});
  assert.ok(r.warnings.some(w=>w.code==='support'),'нет предупреждения о поддержке');
  const mu2=[[0.98,0.01,0.01],[0.98,0.01,0.01],[0.98,0.01,0.01]], r2=evaluate(synth(400,6,mu2),piF,{actions:ACTS, key:c=>c.x, B:50});
  console.log('# малый ESS:',r2.ess.toFixed(1),'из',r2.n,'| поддержка: масса',r.unsupported.toFixed(3));
  assert.ok(r2.warnings.some(w=>w.code==='small_ess'));
  assert.ok(!evaluate(synth(1000,7),piF,{actions:ACTS, key:c=>c.x, B:20}).warnings.some(w=>w.code==='support'));
});

test('адаптер лаборатории: ветвь и propensity по замыслу, награда — верно без подсказок позже',()=>{
  const LAB=require('../../lk/lib/lab.js'), t0=Date.parse('2026-12-10T10:00:00Z'), rows=[];
  for(let i=0;i<400;i++){ const lid=('0000000000000000'+(i*7919).toString(36)).slice(-16), arm=LAB.arm(lid,'i2-guess');
    rows.push({lid, ts:t0+i, arms:{'i2-guess':arm}, e:'start', t:'proj', sd:'a1'});
    if(i%3===0) rows.push({lid, ts:t0+i+3600e3, arms:{'i2-guess':arm}, e:'res', t:'proj', sd:'b2', ok:1, h:0});
    if(i%5===0) rows.push({lid, ts:t0+i+7200e3, arms:{'i2-guess':arm}, e:'res', t:'proj', sd:'c3', ok:1, h:2}); }
  const out=labToOPE(rows,{exp:'i2-guess', now:t0+30*864e5});
  assert.strictEqual(out.logs.length,400);
  out.logs.forEach(l=>{ assert.strictEqual(l.propensity,l.action==='on'?0.9:0.1); });
  assert.strictEqual(out.logs.filter(l=>l.reward===1).length,134);
  const on=out.logs.filter(l=>l.action==='on').length; console.log('# адаптер i2-guess: on',on,'из 400');
  assert.ok(on>320&&on<390);
  const r=evaluate(out.logs,a=>a==='on'?1:0,{actions:['off','on'], B:50}); assert.ok(Math.abs(r.snips.v-134/400)<0.1);
  /* окно награды не закрыто — строки нет */
  assert.strictEqual(labToOPE(rows,{exp:'i2-guess', now:t0+864e5}).logs.length,0);
  /* шаг: ветвь в row.sa, propensity 1/K */
  const st=labToOPE([{lid:'a'.repeat(16), ts:t0, e:'dzq', t:'ng1:x', sd:'s', k:2, sa:'why'}],{exp:'e16-dzq', now:t0+30*864e5});
  assert.strictEqual(st.logs[0].propensity,1/3);
});
