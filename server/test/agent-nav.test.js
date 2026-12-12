/* Мармелад-2, навигация к РК (server/lib/agent/coach/nav.js): навигатор, регулятор сложности, периодизация, чередование, экстернат.
   Быстрые, без сети. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const LR=require('../lib/agent/learner'), EV=LR.events, CO=require('../lib/agent/coach'), NAV=require('../lib/agent/coach/nav');
const U=require('../lib/agent/ui/contract'), X=require('../lib/agent/experience');
const DAY=864e5, T0=Date.parse('2026-10-01T10:00:00Z');

/* фиктивный граф: KC a → b (b требует a), c, d, e; темы x (a, b), y (c, d), z (e) */
const Q={'x:s1':['a'],'x:s2':['b'],'x:s5':['a','b'],'y:s3':['c'],'y:s4':['c','d'],'y:s6':['d'],'z:s7':['e'],'z:s8':['e']}, PRE={b:['a']};
const kg={qmatrix:r=>Q[r]||[], kcPrerequisites:k=>PRE[k]||[], kcs:()=>['a','b','c','d','e'], refs:()=>Object.keys(Q),
  node:id=>['a','b','c','d','e'].includes(id)?{id, title:'KC '+id, kc:true}:null};
const ITEMS=Object.keys(Q).map(ref=>({ref, kc:Q[ref], topic:ref.split(':')[0]}));
function mk(o){ const clock={t:T0}, store=memoryStore();
  const L=LR.create({qmatrix:kg.qmatrix, prerequisites:kg.kcPrerequisites, kcs:kg.kcs, store, now:()=>clock.t});
  return {L, C:CO.create(Object.assign({learner:L, kg, store},o||{})), clock, store}; }
let ck=0; const att=(ref,ok,t,x)=>Object.assign({sid:'s', ref, kind:'attempt', ok, t, check_id:'c'+(++ck), prov:'kernel'},x||{});
async function history(L,n,ok,t1){ for(let i=0;i<n;i++){ const ref=['x:s1','y:s3'][i%2]; await L.record(att(ref,ok,(t1||T0)-(n-i)*DAY/2)); } }

/* ── чистые части ── */
test('периодизация: за 3 суток до РК — тейпер (новых нет), последняя неделя цикла — разгрузка (новых ≤ ½), иначе нагрузка',()=>{
  const ex=T0+40*DAY;
  assert.equal(NAV.phaseOf(ex-2*DAY,ex).phase,'taper'); assert.equal(NAV.phaseOf(ex-2*DAY,ex).newCap(5),0);
  assert.equal(NAV.phaseOf(ex+DAY,ex).phase,'exam');
  assert.equal(NAV.phaseOf(ex-5*DAY,ex).phase,'load'); assert.equal(NAV.phaseOf(ex-5*DAY,ex).newCap(5),5);
  const dl=NAV.phaseOf(ex-(3+3*7+2)*DAY,ex); assert.equal(dl.phase,'deload'); assert.equal(dl.newCap(5),2); assert.equal(dl.newCap(1),1);
  assert.equal(NAV.phaseOf(ex-(3+4*7+2)*DAY,ex).phase,'load');
});

test('регулятор: уставка = цель − смещение калибровки (EWMA), с насыщением; вес задачи падает с удалением от уставки',()=>{
  assert.equal(NAV.setpoint([]).u,0.85);
  const under=Array.from({length:30},()=>({p:0.6, y:1}));          /* модель недооценивает: ученик решает чаще прогноза */
  const s1=NAV.setpoint(under); assert.ok(s1.bias>0); assert.equal(+s1.u.toFixed(3),0.7);   /* насыщение снизу: 0,85 − 0,15 */
  const over=Array.from({length:30},(_,i)=>({p:0.9, y:i%10<8?1:0}));
  const s2=NAV.setpoint(over); assert.ok(s2.u>0.85&&s2.u<=0.95+1e-9);
  const cal=Array.from({length:30},(_,i)=>({p:0.85, y:i%20<17?1:0})); assert.ok(Math.abs(NAV.setpoint(cal).u-0.85)<0.12);
  assert.ok(NAV.regWeight(0.85,0.85)>NAV.regWeight(0.6,0.85)); assert.ok(NAV.regWeight(0,0.85)>=0.5-1e-9);
  assert.ok(Math.abs(NAV.setpoint(under,{target:0.7}).u-0.55)<1e-9);
});

test('ETA: гамма-апостериор темпа — p90 позже p50; больше истории — уже интервал; нечего учить — сейчас',()=>{
  const a=NAV.eta(10,2,4), b=NAV.eta(10,40,80);
  assert.ok(a.days90>a.days50&&b.days90>b.days50);
  assert.ok(a.days90/a.days50>b.days90/b.days50);
  assert.deepEqual([NAV.eta(0,3,3).days50,NAV.eta(0,3,3).days90],[0,0]);
  assert.ok(Math.abs(NAV.gammaQ(400,100,0)-4)<0.05);   /* медиана ≈ среднее при большой форме */
});

test('экстернат, SPRT: 5 верных подряд — сдал; ошибка — нужно больше; угадыватель (p 0,5) сдаёт редко, знающий (p 0,9) — часто',()=>{
  assert.equal(NAV.sprt([1,1,1,1]).decision,null); assert.equal(NAV.sprt([1,1,1,1,1]).decision,'pass');
  assert.equal(NAV.sprt([0,0]).decision,'fail'); assert.equal(NAV.sprt([1,1,1,1,1,1,0]).decision,'fail');   /* усечение: maxN */
  assert.equal(NAV.sprt([1,1]).decision,null);
  const R=require('../lib/agent/policy').ts.rng(7), pass=p=>{ let k=0; for(let r=0;r<4000;r++){ const outs=[]; let d=null; while(!d){ outs.push(R()<p?1:0); d=NAV.sprt(outs).decision; } if(d==='pass') k++; } return k/4000; };
  assert.ok(pass(0.5)<0.08,'угадыватель '+pass(0.5)); assert.ok(pass(0.05)<0.001); assert.ok(pass(0.95)>0.7,'знающий');
});

/* ── план с навигацией ── */
test('план: без флагов навигации — прежний (бит-в-бит); флаги выключены явно — то же',async()=>{
  const {L,C}=mk(); await history(L,6,1);
  const a=await C.plan('s',{exam_at:T0+20*DAY, now:T0, min_per_day:24, items:ITEMS});
  const b=await C.plan('s',{exam_at:T0+20*DAY, now:T0, min_per_day:24, items:ITEMS, periodize:false, interleave:false, target:0});
  assert.deepEqual(a,b); assert.equal(a.phases,undefined); assert.equal(a.reg,undefined);
});

test('план: периодизация — в тейпер новых узлов нет; в разгрузку новых в день ≤ ½ слотов',async()=>{
  const {L,C}=mk(); await L.record(att('x:s1',1,T0-DAY));
  const ex=T0+2*DAY+3600e3;   /* весь план — тейпер */
  const p=await C.plan('s',{exam_at:ex, now:T0, min_per_day:30, items:ITEMS, periodize:true});
  assert.ok(p.phases.every(f=>f==='taper'));
  p.days.forEach(d=>d.items.forEach(e=>assert.notEqual(e.why,'new')));
  const p0=await C.plan('s',{exam_at:ex, now:T0, min_per_day:30, items:ITEMS});
  assert.ok(p0.days.some(d=>d.items.some(e=>e.why==='new')),'без периодизации новое в плане есть');
  const ex2=T0+(3+3*7+3)*DAY;   /* первые дни — разгрузка */
  const q=await C.plan('s',{exam_at:ex2, now:T0, min_per_day:30, items:ITEMS, periodize:true, horizon:3});
  assert.equal(q.phases[0],'deload');
  q.days.forEach(d=>{ assert.ok(d.items.filter(e=>e.why==='new'||e.why==='mixed').length<=2); });
});

test('план: чередование — одна тема не больше ½ слотов дня, пока есть другие темы с пользой',async()=>{
  const {L,C}=mk(); for(const r of ['x:s1','x:s2','x:s5','y:s3','z:s7']) await L.record(att(r,1,T0-9*DAY));
  const p=await C.plan('s',{exam_at:T0+10*DAY, now:T0, min_per_day:24, items:ITEMS, interleave:true});
  for(const d of p.days){ const by={}; d.items.forEach(e=>{ by[e.topic]=(by[e.topic]||0)+1; });
    if(Object.keys(by).length>1) Object.values(by).forEach(n=>assert.ok(n<=2,JSON.stringify(by))); }
});

test('план: регулятор — уставка в отчёте плана, в границах; приём и маски не трогает (только выбор задачи)',async()=>{
  const {L,C}=mk(); await history(L,10,1);
  const p=await C.plan('s',{exam_at:T0+10*DAY, now:T0, min_per_day:24, items:ITEMS, target:0.85});
  assert.ok(p.reg&&p.reg.u>=0.7-1e-9&&p.reg.u<=0.95+1e-9); assert.ok(p.reg.n>0);
  p.days.forEach(d=>d.items.forEach(e=>assert.deepEqual(Object.keys(e).filter(k=>/act|hint|assist/.test(k)),[])));
  const n=await C.next('s',{exam_at:T0+10*DAY, now:T0, items:ITEMS}); assert.ok(n&&n.ref);
});

/* ── навигатор ── */
test('маршрут: вы здесь (освоено / кромка / впереди по пререквизитам), путь, ETA с интервалом, в графике',async()=>{
  const {L,C,clock}=mk(); for(let i=0;i<6;i++) await L.record(att('x:s1',1,T0-(6-i)*DAY));
  const r=await C.route('s',{exam_at:T0+30*DAY, now:T0, items:ITEMS});
  const ids=k=>r.here[k].map(x=>x.kc);
  assert.ok(ids('done').includes('a')||r.here.current.some(x=>x.kc==='a'&&x.why==='review'),'a освоено (или забудется к РК — повтор)');
  assert.ok(ids('current').includes('b'),'опора a освоена — b на кромке');
  assert.ok(!ids('ahead').includes('b'));
  assert.equal(r.path.length,r.here.current.length+r.here.ahead.length);
  assert.ok(r.eta.p90>=r.eta.p50&&r.eta.p50>=T0); assert.ok(r.eta.remain>0);
  assert.equal(typeof r.onTrack,'boolean'); assert.equal(r.onTrack,r.eta.p50<=r.exam_at); assert.equal(r.risk,r.eta.p90>r.exam_at);
  assert.equal(r.reroute,undefined,'первый маршрут — без перестройки');
  /* без опоры — b впереди */
  const {L:L2,C:C2}=mk(); await L2.record(att('y:s3',1,T0-DAY));
  const r2=await C2.route('s',{exam_at:T0+30*DAY, now:T0, items:ITEMS});
  assert.ok(r2.here.ahead.map(x=>x.kc).includes('b')); assert.ok(r2.here.current.map(x=>x.kc).includes('a'));
  /* путь: пререквизит раньше */
  const pa=r2.path.map(x=>x.kc); assert.ok(pa.indexOf('a')<pa.indexOf('b'));
  /* мало времени до РК — не в графике */
  const r3=await C2.route('s',{exam_at:T0+DAY/2, now:T0, items:ITEMS}); assert.equal(r3.onTrack,false);
});

test('маршрут перестраивается как GPS: после пропуска (missed), после занятия (session/ahead)',async()=>{
  const {L,C,clock}=mk(); await history(L,4,1);
  const ex=T0+20*DAY;
  await C.route('s',{exam_at:ex, now:T0, items:ITEMS});
  const r1=await C.route('s',{exam_at:ex, now:T0+3*DAY, items:ITEMS});   /* трое суток без занятий */
  assert.ok(r1.reroute,'перестроен'); assert.equal(r1.reroute.why,'missed'); assert.ok(r1.reroute.was.head.length>0);
  for(const r of ['x:s2','x:s5','y:s4','y:s6','z:s7']) await L.record(att(r,1,T0+3*DAY+3600e3));
  const r2=await C.route('s',{exam_at:ex, now:T0+3*DAY+2*3600e3, items:ITEMS});
  assert.ok(r2.reroute); assert.ok(['session','ahead'].includes(r2.reroute.why));
  const r3=await C.route('s',{exam_at:ex, now:T0+3*DAY+2*3600e3, items:ITEMS}); assert.equal(r3.reroute,undefined,'ничего не изменилось — без перестройки');
});

/* ── экстернат ── */
test('экстернат: сдал (ядро, без подсказок) — узел засчитан в маршруте, исходы в модели с prov challenge, в награду не идут',async()=>{
  const {L,C}=mk(); await history(L,4,1);
  const ex=T0+20*DAY;
  const st=await C.challenge.start('s',{node:'e', now:T0, items:ITEMS});
  assert.ok(st.id&&st.item&&st.kcs[0]==='e'); assert.equal(st.hints,false);
  assert.ok((await C.challenge.start('s',{node:'e', now:T0, items:ITEMS})).error==='active','второй тест параллельно нельзя');
  assert.equal((await C.challenge.answer('s',{id:st.id, ref:st.item.ref, ok:1, now:T0+1})).error,'check_id','исход — только от ядра');
  let r, it=st.item, n=0;
  for(;;){ r=await C.challenge.answer('s',{id:st.id, ref:it.ref, ok:1, check_id:'k'+(++n), now:T0+n*60e3}); if(r.state!=='active') break; it=r.item; }
  assert.equal(r.state,'passed'); assert.ok(r.n>=3&&r.n<=7);
  const evs=(await L.events('s',Infinity,Infinity)).filter(e=>e.prov==='challenge');
  assert.ok(evs.length>=r.n); assert.ok(evs.every(e=>EV.measured(e)&&!EV.measuredServer(e)&&!e.assist));
  const rt=await C.route('s',{exam_at:ex, now:T0+DAY, items:ITEMS});
  assert.ok(rt.here.done.map(x=>x.kc).includes('e')); assert.ok(!rt.path.map(x=>x.kc).includes('e'));
  assert.ok((await C.challenge.state('s')).credit.e!=null);
  /* награда политики: решение по KC e, единственные исходы — экстернат → исхода нет (и с браузерным запасным путём) */
  const d={id:'d1', ts:T0-60e3, ctx:{kc:'e'}}, l={sid:'s', ref:'z:s7', kc:['e']};
  const j=X.reward.judge(d,l,await L.events('s',Infinity,Infinity),{qmatrix:kg.qmatrix, minDelay:0, browserW:0.5});
  assert.equal(j.skip,true);
});

test('экстернат: не сдал — маршрут через узел, повтор не раньше суток; подсказка во время теста — не засчитан; assist с challenge отвергается',async()=>{
  const {L,C}=mk(); await history(L,4,1);
  const st=await C.challenge.start('s',{node:'e', now:T0, items:ITEMS});
  let r=await C.challenge.answer('s',{id:st.id, ref:st.item.ref, ok:0, err:'e1', check_id:'k1', now:T0+60e3});
  if(r.state==='active') r=await C.challenge.answer('s',{id:st.id, ref:r.item.ref, ok:0, check_id:'k2', now:T0+120e3});
  assert.equal(r.state,'failed');
  assert.equal((await C.challenge.start('s',{node:'e', now:T0+3600e3, items:ITEMS})).error,'cooldown');
  const rt=await C.route('s',{exam_at:T0+20*DAY, now:T0+3600e3, items:ITEMS});
  assert.ok(rt.path.map(x=>x.kc).includes('e'),'маршрут через узел');
  /* подсказка во время теста */
  const s2=await C.challenge.start('s',{node:'e', now:T0+2*DAY, items:ITEMS});
  await L.record({sid:'s', ref:s2.item.ref, kind:'hint', assist:2, t:T0+2*DAY+1000, prov:'model'});
  const r2=await C.challenge.answer('s',{id:s2.id, ref:s2.item.ref, ok:1, check_id:'k3', now:T0+2*DAY+2000});
  assert.equal(r2.state,'failed'); assert.equal(r2.why,'hint');
  assert.throws(()=>EV.validate({sid:'s', ref:'z:s7', kind:'attempt', ok:1, assist:1, t:T0, check_id:'q', prov:'challenge'}),e=>e.code==='challenge_assist');
  assert.throws(()=>EV.validate({sid:'s', ref:'z:s7', kind:'attempt', ok:1, t:T0, prov:'challenge'}),e=>e.code==='check_id');
  assert.equal((await C.challenge.start('s',{node:'нет', now:T0+5*DAY, items:ITEMS})).error,'node');
});

/* ── контракт UI ── */
test('контракт UI: поле route — сводка маршрута без вёрстки; reroute — строка; экстернат — без подсказок',async()=>{
  const {L,C}=mk(); await history(L,4,1);
  const r=await C.route('s',{exam_at:T0+20*DAY, now:T0, items:ITEMS});
  const st=await C.challenge.start('s',{node:'e', now:T0, items:ITEMS});
  const u=U.route(Object.assign({},r,{reroute:{why:'missed'}}),await C.challenge.state('s'));
  assert.deepEqual(Object.keys(u).sort(),['challenge','eta','exam_at','here','next','now','onTrack','phase','reroute','risk']);
  assert.equal(u.here.done+u.here.current+u.here.ahead,r.here.done.length+r.here.current.length+r.here.ahead.length);
  assert.ok(u.now.length<=3); assert.equal(u.reroute.text,U.REROUTE_TEXT.missed);
  assert.equal(u.challenge.id,st.id); assert.equal(u.challenge.hints,false);
  const rep=U.reply({decision:{action:'attempt', candidates:[]}, text:'x', route:r});
  assert.ok(rep.route&&rep.route.eta.p50===r.eta.p50); assert.equal(rep.route.challenge,null);
  assert.equal(U.reply({decision:{action:'attempt'}, text:'x'}).route,null);
});

/* ── двойник: предрегистрация ── */
test('двойник: предрегистрация навигации — ≥ 200 студентов, ≥ 20 seed, 4 гипотезы, «не хуже» −0,01, «лучше» 0; плечи по частям',()=>{
  const NP=require('../../tools/agent/nav-power.js'), P=NP.PREREG;
  assert.ok(Object.isFrozen(P)); assert.equal(P.noWorse,-0.01); assert.equal(P.better,0); assert.equal(P.alpha,0.05); assert.equal(P.B,4000);
  assert.ok(P.seeds>=20&&P.students>=200); assert.deepEqual([...P.hyps],['bastani','flat','worked','null']); assert.equal(P.target,0.85);
  assert.ok(P.pilotSeeds.every(s=>s>P.seeds),'пилот — вне seed разбора');
  assert.deepEqual(Object.keys(NP.ARMS).sort(),['all','il','off','per','reg']); assert.equal(NP.ARMS.off,null);
  const pair=(hyp,seed,dx)=>({hyp, seed, off:{exam_at:0.5, reward:0.5}, on:{exam_at:0.5+dx, reward:0.5, nav:{routes:10, onTrack:5}}});
  const A=NP.analyze([0,1,2,3,4,5].map(i=>pair('bastani',i+1,0.01+0.001*i)).concat([0,1,2,3,4,5].map(i=>pair('flat',i+1,-0.001*(i%3)+0.001))));
  assert.equal(A.bastani.verdict.verdict,'лучше'); assert.equal(A.flat.verdict.noWorse,true); assert.equal(A.bastani.onTrack,0.5);
  assert.deepEqual(NP.decide(A),{noWorse:true, better:false, harm:false});
});

test('двойник: навигация в плане — фазы, маршруты и перестройки считаются; экзамен считается',async()=>{
  const SIM=require('../lib/agent/sim');
  const r=await SIM.run({seed:3, hyp:'flat', students:4, weeks:2, plan:true, nav:{periodize:1, interleave:1, target:0.85, route:1}, report:false});
  const n=r.final.nav; assert.ok(n.routes>0); assert.ok(n.onTrack<=n.routes); assert.ok(Object.keys(n.phases).length>0);
  assert.ok(r.final.exam_at>0&&r.final.exam_at<1); assert.ok(r.cfg.nav);
  const off=await SIM.run({seed:3, hyp:'flat', students:4, weeks:2, plan:true, report:false}); assert.equal(off.final.nav,undefined);
});
