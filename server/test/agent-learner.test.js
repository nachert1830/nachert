/* Модель ученика «Мармелада-2» (server/lib/agent/learner): слои, двойное время, защита от самоотчёта, перенос из лаборатории — на фиктивном графе */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const L=require('../lib/agent/learner');
const {memoryStore}=require('../lib/store/memory');

const DAY=864e5, T0=Date.UTC(2026,11,1,9);
/* фиктивный граф: a → b → c, d отдельно; шаг 'x:<kc>:<k>' тренирует свой KC, 'x:bc:1' — оба */
const PRE={a:[],b:['a'],c:['b'],d:[]};
const G={qmatrix:ref=>{ const m=/^x:([a-z]+):/.exec(ref); return m?(m[1]==='bc'?['b','c']:[m[1]]):[]; },
  prerequisites:id=>PRE[id]||[], kcs:()=>Object.keys(PRE)};
function mk(){ let t=T0; const clock={now:()=>t,set:v=>{ t=v; }}; const store=memoryStore();
  const M=L.create(Object.assign({store,now:clock.now},G)); return {M,clock,store}; }
let nc=0; const att=(sid,ref,t,ok,o)=>Object.assign({sid,ref,kind:'attempt',t,ok:ok?1:0,assist:0,prov:'kernel',check_id:'k'+(nc++)},o||{});
const fold=evs=>L.fold(evs.map(e=>L.events.validate(e,G.qmatrix)),{graph:G});
const pAt=(S,id,t)=>L.pKC(S,id,t/DAY,L.DEF);

test('монотонность: верная попытка без помощи не снижает p — ни по KC, ни на шаге',()=>{
  let evs=[]; const rnd=[1,0,1,1,0,0,1,0,1,1];
  rnd.forEach((ok,i)=>{ const t=T0+i*3*36e5;
    const S0=fold(evs), S1=fold(evs.concat([att('s','x:a:1',t,1)]));
    assert.ok(pAt(S1,'a',t)>=pAt(S0,'a',t)-1e-12,'KC, шаг '+i);
    assert.ok(L.pStep(S1,'x:a:2',['a'],t/DAY,L.DEF,G)>=L.pStep(S0,'x:a:2',['a'],t/DAY,L.DEF,G)-1e-12,'шаг '+i);
    evs.push(att('s','x:a:1',t,ok)); }); });

test('вес помощи: чем глубже подсказка, тем меньше сдвиг освоения; ошибка после full — меньше штраф',()=>{
  const t=T0, ps=[0,1,2,3].map(a=>pAt(fold([att('s','x:a:1',t,1,{assist:a})]),'a',t+60e3));
  for(let i=1;i<4;i++) assert.ok(ps[i]<ps[i-1],'assist '+i+': '+ps.join(' '));
  const f0=fold([att('s','x:a:1',t,0)]).kc.a.psi, f3=fold([att('s','x:a:1',t,0,{assist:3})]).kc.a.psi;
  assert.ok(f0<f3&&f3<0);
  assert.deepEqual(L.DEF.W,[1,0.6,0.35,0.1]); });

test('калибровка пишет только неассистированные попытки',()=>{
  const S=fold([att('s','x:a:1',T0,1,{assist:2}),att('s','x:a:1',T0+DAY,1)]);
  assert.equal(S.log.length,1); });

test('забывание: без практики p падает со временем; FSRS-устойчивость растёт от повторов через паузу',()=>{
  const evs=[0,1,3].map(d=>att('s','x:a:1',T0+d*DAY,1)), S=fold(evs), t=T0+3*DAY;
  const p1=pAt(S,'a',t+DAY), p7=pAt(S,'a',t+7*DAY), p60=pAt(S,'a',t+60*DAY);
  assert.ok(p1>p7&&p7>p60,[p1,p7,p60].join(' '));
  const one=fold([att('s','x:a:1',T0,1)]);
  assert.ok(S.kc.a.fs.s>one.kc.a.fs.s);
  /* FSRS как память прогноза: тот же интерфейс, тоже забывает */
  const P=L.params({mem:'fsrs'});
  assert.ok(L.pKC(S,'a',(t+DAY)/DAY,P)>L.pKC(S,'a',(t+60*DAY)/DAY,P)); });

test('frontier на фиктивном графе: граница — где опоры освоены, а сам KC нет',async()=>{
  const {M,clock}=mk();
  assert.deepEqual((await M.frontier('s')).map(x=>x.kc).sort(),['a','d']);
  for(let i=0;i<6;i++) await M.record(att('s','x:a:1',T0+i*36e5,1));
  clock.set(T0+6*36e5);
  const st=await M.state('s'); assert.ok(st.kc.a.p>=L.DEF.thr,'a освоен: '+st.kc.a.p);
  const F=(await M.frontier('s')).map(x=>x.kc).sort();
  assert.deepEqual(F,['b','d']);   /* c ждёт b */
  /* через долгий перерыв a забыт — граница снова на a */
  clock.set(T0+200*DAY); assert.ok((await M.frontier('s')).some(x=>x.kc==='a')); });

test('as_of: двойное время — о чём знали на момент и что закрыто',async()=>{
  const {M,clock}=mk();
  clock.set(T0+DAY); const e1=await M.record(att('s','x:a:1',T0,1));
  clock.set(T0+3*DAY); await M.record(att('s','x:d:1',T0+DAY/2,1));   /* случилось 1-го, узнали 4-го */
  clock.set(T0+4*DAY);
  const early=await M.as_of('s',T0+2*DAY,T0+2*DAY), late=await M.as_of('s',T0+2*DAY,T0+4*DAY);
  assert.ok(early.kc.a&&!early.kc.d,'2-го ещё не знали о d');
  assert.ok(late.kc.d,'теперь знаем, что d было до 2-го');
  assert.ok(!(await M.as_of('s',T0-1,T0+4*DAY)).kc.a,'до события ничего');
  /* закрыть факт: из текущего состояния уходит, в прошлом знании — остаётся */
  assert.ok(await M.invalidate(e1.id,'проверка ядра отозвана'));
  assert.equal(await M.invalidate(e1.id,'ещё раз'),null,'закрыть дважды нельзя');
  assert.ok(!(await M.state('s')).kc.a);
  assert.ok((await M.as_of('s',T0+2*DAY,T0+3*DAY)).kc.a,'3-го ещё не было закрыто');
  const all=await M.events('s',Infinity,T0+3*DAY); assert.equal(all.length,2); });

test('отказ: исход без prov kernel и без check_id не пишется; самоотчёт — только claim',async()=>{
  const {M}=mk();
  for(const prov of ['self','model']) await assert.rejects(M.record(att('s','x:a:1',T0,1,{prov})),e=>e.code==='prov_outcome');
  await assert.rejects(M.record(att('s','x:a:1',T0,0,{prov:'self',err:'e1',ok:undefined})),e=>e.code==='prov_outcome');
  await assert.rejects(M.record(att('s','x:a:1',T0,1,{check_id:undefined})),e=>e.code==='check_id');
  await assert.rejects(M.record({sid:'s',ref:'x:a:1',kind:'view',t:T0,ok:1,prov:'kernel',check_id:'z'}),e=>e.code==='kind_outcome');
  await assert.rejects(M.record(att('s','x:a:1',T0,1,{assist:4})),e=>e.code==='assist');
  const before=(await M.state('s')).kc.a;
  await M.record({sid:'s',ref:'x:a:1',kind:'attempt',t:T0,prov:'self',claim:1});
  const st=await M.state('s'); assert.equal(st.theta,0); assert.ok(!st.kc.a||st.kc.a.n===0);
  assert.equal(before,undefined); });

test('заблуждения: бета-счётчики и топ по апостериору',async()=>{
  const {M,clock}=mk(); let t=T0; clock.set(T0+DAY);
  await M.record(att('s','x:b:1',t+=1e5,0,{err:'swap'}));
  await M.record(att('s','x:b:2',t+=1e5,0,{err:'swap'}));
  await M.record(att('s','x:b:3',t+=1e5,1));            /* возможность была — не проявилась */
  await M.record(att('s','x:c:1',t+=1e5,0,{err:'sign'}));
  for(let i=0;i<5;i++) await M.record(att('s','x:c:1',t+=1e5,1));
  const st=await M.state('s'); assert.deepEqual(st.err.swap,{a:2,b:1}); assert.deepEqual(st.err.sign,{a:1,b:5});
  const D=await M.diagnose('s'); assert.equal(D[0].err,'swap'); assert.ok(D[0].post>D[1].post); assert.deepEqual(D[0].kc,['b']); });

test('θ_spatial двигается только на пространственных шагах',()=>{
  const S=fold([att('s','x:d:1',T0,1),att('s','x:d:2',T0+1e5,0)]); assert.equal(S.theta_spatial,0);
  const S2=fold([att('s','x:d:1',T0,1,{sp:1})]); assert.ok(S2.theta_spatial>0); });

test('retention: только неассистированные попытки ядра через ≥ 1 сутки',async()=>{
  const {M,clock}=mk();
  await M.record(att('s','x:a:1',T0,1));
  await M.record(att('s','x:a:1',T0+36e5,1));               /* тот же день — не удержание */
  await M.record(att('s','x:a:1',T0+2*DAY,0));              /* через сутки, неверно */
  await M.record(att('s','x:a:1',T0+4*DAY,1,{assist:1}));   /* с подсказкой — не считается */
  await M.record(att('s','x:a:1',T0+6*DAY,1));              /* через сутки, верно */
  clock.set(T0+7*DAY);
  assert.deepEqual(await M.retention('s','a'),{kc:'a',n:2,ok:1,rate:0.5}); });

test('просмотры не накручивают память: одна метка на KC в день',()=>{
  const v=i=>({sid:'s',ref:'x:a:1',kind:'view',t:T0+i*1e4,prov:'self'});
  const S1=fold([v(0)]), S9=fold([0,1,2,3,4,5,6,7,8].map(v));
  assert.equal(S9.kc.a.tr.length,S1.kc.a.tr.length); });

test('калибровка predict на синтетике: log loss лучше константы',async()=>{
  /* синтетические студенты: своя сила, своя сила по KC, умение растёт от практики и падает от пауз */
  let seed=7; const r=()=>{ seed=(seed*1103515245+12345)%2147483648; return seed/2147483648; };
  const gauss=()=>Math.sqrt(-2*Math.log(Math.max(1e-9,r())))*Math.cos(2*Math.PI*r());
  const sig=z=>1/(1+Math.exp(-z)); const rows=[];
  for(let s=0;s<60;s++){ const ab=1.2*gauss(), kcs=['a','b','d'], sk={}, n={}, last={}; kcs.forEach(k=>{ sk[k]=0.8*gauss(); n[k]=0; last[k]=null; });
    const evs=[]; let t=T0;
    for(let i=0;i<40;i++){ t+=Math.floor(r()*3)*DAY+36e5; const k=kcs[Math.floor(r()*3)];
      const gap=last[k]==null?0:(t-last[k])/DAY, pt=sig(ab+sk[k]-0.8+0.35*n[k]-0.15*gap);
      const ok=r()<pt?1:0; evs.push(att('s'+s,'x:'+k+':1',t,ok)); n[k]++; last[k]=t; }
    fold(evs).log.forEach(x=>rows.push(x)); }
  const ll=(p,y)=>-(y*Math.log(Math.max(1e-6,p))+(1-y)*Math.log(Math.max(1e-6,1-p)));
  const base=rows.reduce((a,x)=>a+x.y,0)/rows.length;
  const LM=rows.reduce((a,x)=>a+ll(x.p,x.y),0)/rows.length, LC=rows.reduce((a,x)=>a+ll(base,x.y),0)/rows.length;
  if(process.env.AG_DEBUG) console.log('logloss',LM,LC,rows.length);
  assert.ok(LM<LC,'модель '+LM.toFixed(4)+' vs константа '+LC.toFixed(4));
  /* predict через API — то же число, что логит модели до попытки */
  const {M,clock}=mk(); await M.record(att('s','x:a:1',T0,1)); clock.set(T0+DAY);
  const p=await M.predict('s','x:a:2'); assert.ok(p>0&&p<1);
  const S=fold([att('s','x:a:1',T0,1)]); assert.ok(Math.abs(p-L.pStep(S,'x:a:2',['a'],(T0+DAY)/DAY,L.DEF,G))<1e-12); });

test('перенос из лаборатории: сверка сайта — kernel, самоотчёт — claim, шаги — view; запись проходит валидацию',async()=>{
  const rows=[
    {id:'r1',lid:'L1',ts:T0,e:'res',t:'perp',ok:1,h:0,src:1},
    {id:'r2',lid:'L1',ts:T0+1,e:'res',t:'perp',ok:1,h:0,src:0},
    {id:'r3',lid:'L1',ts:T0+2,e:'stp',t:'perp',sd:'a1',k:2,n:5,m:'try',h:1},
    {id:'r4',lid:'L1',ts:T0+3,e:'stp',t:'perp',sd:'a1',k:2,h:2,ks:1},
    {id:'r5',lid:'L1',ts:T0+4,e:'open',sec:'tasks'},
    {id:'r6',lid:'L1',ts:T0+5,e:'self',sec:'tasks',ok:1},
    {id:'r7',lid:'L1',ts:T0+6,e:'reveal',sec:'rk2'},
    {id:'r8',lid:'L1',ts:T0+7,e:'gs',sec:'tasks',k:3,ok:0},
    {id:'r9',lid:'L1',ts:T0+8,e:'dzq',t:'ng1:planes',sd:'b',k:1,q:'next',a:'pick',ok:1},
    {id:'r10',lid:'L1',ts:T0+9,e:'wbr',c:'ng',n:12,r:1,h:2},
    {id:'r11',lid:'L1',ts:T0+10,e:'use',f:'x'}];
  const R=L.migrate.fromLabRows(rows);
  const by=R.map(x=>x.ev);
  assert.equal(by.length,10,'use — не событие модели');
  assert.deepEqual([by[0].ref,by[0].kind,by[0].prov,by[0].ok,by[0].check_id],['rk3:perp:ans','attempt','kernel',1,'lab:r1']);
  assert.equal(by[1].prov,'self'); assert.equal(by[1].ok,undefined); assert.equal(by[1].claim,1);
  assert.deepEqual([by[2].ref,by[2].kind],['rk3:perp:2','view']);
  assert.equal(by[3].assist,2);
  assert.equal(by[6].kind,'hint'); assert.equal(by[6].assist,3);
  assert.equal(by[8].ref,'dz:ng1.planes:1'); assert.equal(by[8].kind,'predict');
  assert.equal(by[9].ref,'wb:ng12:ans'); assert.equal(by[9].assist,2);
  assert.ok(by.every(e=>e.sid==='lab:L1'));
  /* trust:'self' — ни одного исхода */
  assert.ok(L.migrate.fromLabRows(rows,{trust:'self'}).every(x=>x.ev.ok==null));
  /* всё записывается через журнал, recorded_at — время строки */
  const {M,clock}=mk(); clock.set(T0+DAY); for(const x of R) await M.record(x.ev,{recorded_at:x.recorded_at});
  assert.equal((await M.events('lab:L1')).length,10); });
