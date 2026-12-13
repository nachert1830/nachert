/* Мармелад-2, слой ведения ученика (server/lib/agent/coach): план к экзамену, гиперкоррекция, эпизоды ошибок. Быстрые, без сети. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const LR=require('../lib/agent/learner'), EV=LR.events, CO=require('../lib/agent/coach'), POL=require('../lib/agent/policy'), A=POL.actions;
const DAY=864e5, T0=Date.parse('2026-10-01T10:00:00Z');

/* фиктивный граф: шаги s1..s4, KC a → b (b требует a), c, d */
const Q={'x:s1':['a'],'x:s2':['b'],'y:s3':['c'],'y:s4':['c','d']}, PRE={b:['a']};
const kg={qmatrix:r=>Q[r]||[], kcPrerequisites:k=>PRE[k]||[], kcs:()=>['a','b','c','d'], refs:()=>Object.keys(Q),
  node:id=>id==='rk3:perp:perp_eye_H'?{id:'error:'+id, title:'Перпендикуляр проведён «на глаз»'}:{id, title:'KC '+id}};
function mk(now){ const clock={t:now||T0}, store=memoryStore();
  const L=LR.create({qmatrix:kg.qmatrix, prerequisites:kg.kcPrerequisites, kcs:kg.kcs, store, now:()=>clock.t});
  return {L, C:CO.create({learner:L, kg}), clock}; }
let ck=0; const att=(ref,ok,t,x)=>Object.assign({sid:'s', ref, kind:'attempt', ok, t, check_id:'c'+(++ck), prov:'kernel'},x||{});

test('уверенность: conf 1–3 только у попытки; освоение не двигает', async()=>{
  assert.equal(EV.validate(att('x:s1',1,T0,{conf:3}),kg.qmatrix).conf,3);
  assert.throws(()=>EV.validate(att('x:s1',1,T0,{conf:4})),e=>e.code==='conf');
  assert.throws(()=>EV.validate({sid:'s', ref:'x:s1', kind:'hint', t:T0, prov:'model', conf:2}),e=>e.code==='conf');
  const ev=[att('x:s1',0,T0-DAY),att('x:s1',1,T0)].map(e=>EV.validate(e,kg.qmatrix));
  const S1=LR.fold(ev), S2=LR.fold(ev.map(e=>Object.assign({},e,{conf:3})));
  assert.deepEqual(LR.view(S1,T0).kc,LR.view(S2,T0).kc);
  assert.ok(EV.confidentError(EV.validate(att('x:s1',0,T0,{conf:3, err:'e1'}))));
  assert.ok(!EV.confidentError(EV.validate(att('x:s1',0,T0,{conf:2, err:'e1'}))));
  assert.ok(!EV.confidentError(EV.validate(att('x:s1',0,T0,{conf:3}))));   /* ошибка ядром не узнана */
});

test('политика: уверенная ошибка — признак контекста (своя ячейка), не жёсткое правило; прежнее правило — baselineHc; маски те же', ()=>{
  const ctx={mode:'coach', attempted:true, hints_used:0, bits_used:0, oracle_used:1, allowed_depth:1, level:'mid'};
  const ok=A.allowed(ctx);
  assert.equal(POL.baseline(ctx,ok),'hint_idea');
  assert.equal(POL.baseline(Object.assign({},ctx,{hc:true}),A.allowed(Object.assign({},ctx,{hc:true}))),'hint_idea');   /* базовая hc не знает */
  assert.equal(POL.baselineHc(Object.assign({},ctx,{hc:true}),A.allowed(Object.assign({},ctx,{hc:true}))),'find_error');
  /* hc — отдельная ячейка самого частного уровня; общие уровни и ключи без hc — прежние */
  const TS=POL.ts; assert.notEqual(TS.cellId('find_error',3,Object.assign({},ctx,{hc:true})),TS.cellId('find_error',3,ctx));
  assert.equal(TS.cellId('find_error',2,Object.assign({},ctx,{hc:true})),TS.cellId('find_error',2,ctx));
  assert.ok(!/hc/.test(TS.cellId('find_error',3,ctx)));
  assert.deepEqual(A.allowed(Object.assign({},ctx,{hc:true})),ok);   /* признак hc ничего не открывает */
  /* бюджет утечки исчерпан — find_error отсечён; базовая не уходит в подсказку к ответу */
  const tight=Object.assign({},ctx,{hc:true, level:'low', bits_used:2});
  assert.ok(A.allowed(tight).indexOf('find_error')<0);
  assert.equal(POL.baselineHc(tight,A.allowed(tight)),'attempt');
  /* «Разбор» — без изменений */
  const ex=Object.assign({},ctx,{hc:true, mode:'explain'});
  assert.equal(POL.baseline(ex,A.allowed(ex)),'worked_example'); assert.equal(POL.baselineHc(ex,A.allowed(ex)),'worked_example');
});

test('эпизоды: только исходы ядра с узнанной ошибкой; строка — старше суток, из графа', async()=>{
  const {L,C}=mk();
  await L.record(att('x:s1',0,T0-3*DAY,{err:'rk3:perp:perp_eye_H'}));
  await L.record(att('x:s1',0,T0-2*36e5,{err:'rk3:perp:perp_eye_H'}));
  await L.record(att('y:s3',0,T0-3*DAY));                          /* без err */
  await L.record({sid:'s', ref:'x:s1', kind:'attempt', t:T0-DAY, prov:'self', claim:0});   /* самоотчёт */
  const e=await C.episodes('s',{err:'rk3:perp:perp_eye_H'});
  assert.equal(e.length,2); assert.deepEqual(Object.keys(e[0]).sort(),['err','ref','t']);
  assert.equal((await C.episodes('s',{kc:'a'})).length,2);
  assert.equal((await C.episodes('s',{kc:'c'})).length,0);
  const line=await C.episodeLine('s',{err:'rk3:perp:perp_eye_H', now:T0});
  assert.equal(line,'28.09 ты так же: перпендикуляр проведён «на глаз».');
  assert.equal(await C.episodeLine('s',{err:'rk3:perp:perp_eye_H', now:T0-3*DAY+36e5}),null);   /* эпизод моложе суток */
});

test('план: повтор только того, что упадёт ниже порога; новое — по пререквизитам; интервалы и слоты', async()=>{
  const {L,C}=mk();
  /* c — давно и плохо; a — свежо и твёрдо (много чистых попыток с паузами) */
  for(let i=0;i<12;i++) await L.record(att('x:s1',1,T0-(30-2*i)*DAY));
  await L.record(att('y:s3',0,T0-9*DAY)); await L.record(att('y:s3',1,T0-8*DAY));
  const exam=T0+8*DAY, p=await C.plan('s',{exam_at:exam, now:T0, min_per_day:12});
  assert.equal(p.slots,2); assert.ok(p.sum>=p.sum0);
  const items=p.days.flatMap(d=>d.items.map(e=>Object.assign({day:d.day},e)));
  assert.ok(items.length>0);
  p.days.forEach(d=>{ assert.ok(d.items.length<=2); assert.ok(d.t<exam);
    const ks=d.items.flatMap(e=>kg.qmatrix(e.ref)); assert.equal(new Set(ks).size,ks.length,'KC дважды в день'); });
  /* тот же шаг — не чаще раза в 2 суток */
  const last={}; items.forEach(e=>{ if(last[e.ref]!=null) assert.ok(e.day-last[e.ref]>=2,e.ref); last[e.ref]=e.day; });
  /* повтор — только KC с прогнозом к экзамену ниже порога */
  items.filter(e=>e.why==='review').forEach(e=>assert.ok(e.p_exam0<L.params.thr,e.kc));
  /* b (требует a) — новое не раньше, чем a освоено или стоит в плане */
  const fb=items.find(e=>e.kc==='b'), fa=items.find(e=>e.kc==='a');
  if(fb&&fa) assert.ok(fa.day<fb.day);
  assert.ok(items.every(e=>['review','new','mixed'].includes(e.why)&&e.p_now>=0&&e.p_exam<=1));
  /* без попыток — всё новое; b не раньше a */
  const {C:C2}=mk(), p2=await C2.plan('s',{exam_at:T0+14*DAY, now:T0, min_per_day:12});
  const it2=p2.days.flatMap(d=>d.items.map(e=>Object.assign({day:d.day},e)));
  const a2=it2.find(e=>kg.qmatrix(e.ref).includes('a')), b2=it2.find(e=>kg.qmatrix(e.ref).includes('b'));
  assert.ok(a2&&b2&&a2.day<b2.day);
  assert.equal(it2[0].why,'new');
  /* чередование: соседние задачи дня — из разных тем, если есть из чего */
  p2.days.forEach(d=>d.items.forEach((e,i)=>{ if(i) assert.ok(e.topic!==d.items[i-1].topic||new Set(d.items.map(x=>x.topic)).size===1); }));
});

test('гиперкоррекция в плане: тот же шаг через 1–2 суток, вне очереди; next объясняет без модели', async()=>{
  const {L,C,clock}=mk();
  await L.record(att('y:s3',1,T0-5*DAY));
  const tErr=T0-2*36e5; await L.record(att('x:s1',0,tErr,{err:'rk3:perp:perp_eye_H', conf:3}));
  const p=await C.plan('s',{exam_at:T0+10*DAY, now:T0, min_per_day:12});
  const h=p.days.flatMap(d=>d.items.map(e=>Object.assign({t:d.t},e))).filter(e=>e.hc);
  assert.equal(h.length,1); assert.equal(h[0].ref,'x:s1');
  assert.ok(h[0].t>=tErr+DAY&&h[0].t<=tErr+2*DAY,'через 1–2 суток');
  /* без гиперкоррекции — вне очереди не ставится */
  assert.equal((await C.plan('s',{exam_at:T0+10*DAY, now:T0, min_per_day:12, hc:false})).days.flatMap(d=>d.items).filter(e=>e.hc).length,0);
  /* на следующий день — next ставит его первым, строка для студента — шаблон */
  const n=await C.next('s',{exam_at:T0+10*DAY, now:tErr+DAY+36e5});
  assert.equal(n.ref,'x:s1'); assert.ok(n.hc); assert.match(n.why,/уверен/);
  /* после повтора шага — гиперкоррекция закрыта */
  clock.t=tErr+DAY+3*36e5; await L.record(att('x:s1',1,tErr+DAY+2*36e5));
  assert.equal((await C.confident('s',{now:tErr+DAY+3*36e5})).length,0);
  /* уверенная ошибка из «самоотчёта» невозможна: исход без ядра не пишется */
  await assert.rejects(L.record({sid:'s', ref:'x:s1', kind:'attempt', ok:0, err:'e', conf:3, t:T0, prov:'self'}),e=>e.code==='prov_outcome');
  const nx=await C.next('s',{exam_at:T0+10*DAY, now:T0+5*DAY}); assert.ok(nx&&typeof nx.why==='string'&&nx.why.length<200);
});

test('рантайм: уверенная ошибка ядра → find_error и название ошибки без ответа; строка эпизода', async()=>{
  const RT=require('../lib/agent/runtime'), FK=require('../lib/agent/runtime/fake'), X=require('../lib/agent/runtime/excerpt'), TT=require('../lib/rk3/tutor'), KG=require('../lib/agent/kg');
  const C0=TT.taskOf({id:'perp', seed:1001, k:0, mode:'try'}), ref=X.facts(C0,0).ref;
  let now=T0; const store=memoryStore(), L=LR.create({qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, store, now:()=>now});
  const mkRt=hc=>RT.create({env:{}, route:'template', models:{reader:FK.reader('rules'), planner:FK.planner('tools')}, learner:L, now:()=>now, policy:{store:memoryStore(), seed:1, rho0:0, rhoMax:0, epsSafe:0, eps:0, baseline:POL.baselineHc}, hc});   /* прежнее правило явно: проверяем путь рантайма hc → find_error/diagnose */
  await L.record({sid:'s', ref, kind:'attempt', ok:0, err:'rk3:perp:perp_eye_H', t:T0-3*DAY, check_id:'k1', prov:'kernel'});
  await L.record({sid:'s', ref, kind:'attempt', ok:0, err:'rk3:perp:perp_eye_H', conf:3, t:T0-6e4, check_id:'k2', prov:'kernel'});
  const out=await mkRt().turn({task:{id:'perp', seed:1001, k:0, mode:'try'}, text:'Не выходит', sid:'s', attempted:true});
  assert.equal(out.trace.hc,true); assert.equal(out.trace.decision.action,'find_error'); assert.equal(out.trace.decision.style,'diagnose');
  assert.equal(out.trace.route,'template');
  assert.match(out.text,/уверен/); assert.match(out.text,/«на глаз»/);
  assert.match(out.text,/28\.09 ты так же: /); assert.equal(out.trace.episode,'rk3:perp:perp_eye_H');
  if(C0.q.ans!=null) assert.ok(!out.text.includes(String(C0.q.ans)));
  /* гиперкоррекция выключена — обычная лесенка */
  const off=await mkRt(false).turn({task:{id:'perp', seed:1001, k:0, mode:'try'}, text:'Не выходит', sid:'s', attempted:true});
  assert.ok(!off.trace.hc); assert.notEqual(off.trace.decision.action,'find_error');
});

test('двойник: таблицы гипотез с силой гиперкоррекции (и 0); студент сообщает уверенность', ()=>{
  const HY=require('../lib/agent/sim/hypotheses'), ST=require('../lib/agent/sim/student');
  Object.values(HY.ALL).forEach(H=>assert.ok(typeof H.hc==='number'&&H.hc>=0&&H.hc<=1,H.name));
  assert.equal(HY.ALL.null.hc,0); assert.equal(HY.withHc(HY.ALL.bastani,0).hc,0);
  const s=ST.createStudent('t1',HY.ALL.bastani,ST.rng(7)), r=s.answer({topic:'perp', kcs:['a'], k:0},T0,0,0,1001);
  assert.ok([1,2,3].includes(r.conf));
});
