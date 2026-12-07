/* Лаборатория обучения (docs/LAB.md): ветви, предрегистрация под защитой проверки, статистика, слепота до набора, API и сводка. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const crypto=require('crypto');
const LAB=require('../../lk/lib/lab.js');
const LOCK=require('../lib/lab/prereg.lock.json');
const {club}=require('./helpers');

const lidOf=i=>crypto.createHash('sha256').update('s'+i).digest('hex').replace(/[^a-z0-9]/g,'').slice(0,16);
const E1=LAB.byId('e1-nudge'), T1=Date.parse(E1.start+'T12:00:00Z');

test('предрегистрация: у каждого эксперимента есть отпечаток, у начавшихся он не изменился', ()=>{
  for(const x of LAB.EXPS){ const L=LOCK[x.id]; assert.ok(L,'нет отпечатка «'+x.id+'»: node tools/lab/lock.js до даты старта');
    assert.equal(L.start,x.start,x.id+': дата старта не совпадает с записанной');
    assert.ok(L.locked<=x.start,x.id+': отпечаток записан после старта — это не предрегистрация');
    assert.equal(crypto.createHash('sha256').update(LAB.frozen(x)).digest('hex'),L.sha,
      x.id+': изменены гипотеза, метрики или правило решения. Идущий эксперимент менять нельзя — заведите новый id.'); }
  const ids=LAB.EXPS.map(x=>x.id); assert.equal(new Set(ids).size,ids.length,'id не повторяются');
  for(const x of LAB.EXPS){ assert.ok(x.arms.includes(x.control)); assert.ok(LAB.METRICS[x.primary]); x.secondary.forEach(m=>assert.ok(LAB.METRICS[m],m)); }
});

test('ветвь: одна и та же для студента, у сервера и сайта; ветви поровну; плохой id — контроль', ()=>{
  const n={wait:0,nudge:0}; for(let i=0;i<20000;i++){ const a=LAB.arm(lidOf(i),'e1-nudge'); n[a]++; assert.equal(LAB.arm(lidOf(i),'e1-nudge'),a); }
  assert.ok(Math.abs(n.wait-n.nudge)<600,'перекос ветвей: '+JSON.stringify(n));
  assert.equal(LAB.arm('плохой','e1-nudge'),'wait');
  assert.deepEqual(LAB.arms(lidOf(1),Date.parse('2026-12-01T00:00:00Z')),{},'до старта — ни в каком эксперименте');
  assert.ok(LAB.arms(lidOf(1),T1)['e1-nudge']);
});

test('ветви параллельных экспериментов: старая формула скоррелирована, hash:fmix — независима (07.12)', ()=>{
  /* FNV-1a mod 2 — чётность символов: у любых двух экспериментов ветви совпадают или противоположны у всех студентов */
  const par=(a,b,f)=>{ let s=0; for(let i=0;i<4000;i++){ const l=lidOf(i); s+=(f(LAB.hash(l+'|'+a))%2)===(f(LAB.hash(l+'|'+b))%2)?1:0; } return s/4000; };
  const raw=par('e1-nudge','e2-socratic',h=>h); assert.ok(raw===0||raw===1,'старая формула: '+raw);
  const mix=par('e2-socratic','e3-plan',LAB.fmix); assert.ok(Math.abs(mix-0.5)<0.04,'fmix: совпадение '+mix);
  const mix1=(()=>{ let s=0; for(let i=0;i<4000;i++){ const l=lidOf(i); s+=(LAB.hash(l+'|e1-nudge')%2)===(LAB.fmix(LAB.hash(l+'|e2-socratic'))%2)?1:0; } return s/4000; })();
  assert.ok(Math.abs(mix1-0.5)<0.04,'e1-nudge (старая) и новый с fmix — независимы: '+mix1);
});

test('статистика: интервал Уилсона и разница долей Ньюкомба совпадают с опубликованным примером', ()=>{
  /* Newcombe 1998, Stat Med 17:873, табл. II, пример (a): 56/70 против 48/80 → 0,2000 [0,0524; 0,3339] */
  const d=LAB.newcombe(56,70,48,80); assert.ok(Math.abs(d.d-0.2)<1e-9); assert.ok(Math.abs(d.lo-0.0524)<5e-4,d.lo); assert.ok(Math.abs(d.hi-0.3339)<5e-4,d.hi);
  const w=LAB.wilson(0,10); assert.equal(w.lo,0); assert.ok(w.hi>0.25&&w.hi<0.32,'0 из 10: верхняя граница ≈ 0,28');
  assert.equal(LAB.wilson(0,0).p,null);
});

/* студенты: «Решу сам» по теме дважды; вторая попытка — сошлось без подсказок с вероятностью pT */
function cohort(N,pT,pF,seed){ const ev=[]; let r=seed||1; const rnd=()=>((r=Math.imul(r,1103515245)+12345>>>0)/4294967296);
  for(let i=0;i<N;i++){ const lid=lidOf(seed*100000+i), arms=LAB.arms(lid,T1), ts=T1+i*1000;
    ev.push({lid,e:'start',t:'perp',ts,arms}); if(rnd()>pF(arms['e1-nudge'])) continue;
    ev.push({lid,e:'res',t:'perp',ok:1,h:1,ts:ts+1,arms});
    const ok=rnd()<pT(arms['e1-nudge']); ev.push({lid,e:'start',t:'perp',ts:ts+2,arms},{lid,e:'res',t:'perp',ok:ok?1:0,h:0,ts:ts+3,arms}); }
  return ev; }

test('разбор: до набора minN разница скрыта; после — решение по правилу из предрегистрации', ()=>{
  const few=LAB.analyze('e1-nudge',cohort(200,()=>0.5,()=>0.9,3));
  assert.equal(few.ready,false); assert.match(few.verdict,/Идёт набор/); assert.deepEqual(few.effects,{});
  assert.equal(few.arms.nudge.transfer.p,undefined,'доли до набора не отдаются');
  const help=LAB.analyze('e1-nudge',cohort(3000,a=>a==='nudge'?0.7:0.5,()=>0.9,5));
  assert.equal(help.ready,true); assert.equal(help.verdict,'учит лучше'); assert.ok(help.effects.nudge.transfer.lo>0);
  const harm=LAB.analyze('e1-nudge',cohort(3000,a=>a==='nudge'?0.3:0.5,()=>0.9,7)); assert.equal(harm.verdict,'вредит самостоятельности — выключить');
  const eng=LAB.analyze('e1-nudge',cohort(3000,()=>0.5,a=>a==='nudge'?0.95:0.7,9)); assert.equal(eng.verdict,'не вредит и вовлекает — включить всем');
  const none=LAB.analyze('e1-nudge',cohort(3000,()=>0.5,()=>0.9,11)); assert.equal(none.verdict,'разницы не видно — оставить как было');
  assert.match(LAB.report(help),/Итог: \*\*учит лучше\*\*/);
});

test('исходы: одно наблюдение на студента; первая попытка темы — не перенос; опрос через неделю — отдельно', ()=>{
  const o=LAB.outcomes([{e:'start',t:'a',ts:1},{e:'res',t:'a',ok:1,h:0,ts:2},{e:'res',t:'b',ok:1,h:0,ts:3},{e:'res',t:'a',ok:1,h:2,ts:4},{e:'res',t:'b',ok:1,h:0,ts:5},{e:'osr',t:'a',ok:0,ts:6}]);
  assert.deepEqual(o,{finish:1,transfer:0,osr:0},'перенос — первая повторная попытка темы (a, с подсказками), а не лучшая');
  assert.deepEqual(LAB.outcomes([{e:'start',t:'a',ts:1}]),{finish:0});
});

test('API: события пишутся с ветвями сервера, без имени и IP; мусор отклоняется; до старта ничего не хранится', async()=>{
  const c=club(), lid=lidOf(42);
  c.clock.t=Date.parse('2026-12-01T10:00:00Z');
  assert.equal((await c.call('POST','/api/lab/ev',{lid,ev:[{e:'start',t:'perp'}]})).status,200);
  assert.equal((await c.store.scan('lab')).length,0,'до старта эксперимента события не хранятся');
  c.clock.t=T1;
  assert.equal((await c.call('POST','/api/lab/ev',{lid:'x',ev:[{e:'start',t:'perp'}]})).status,400);
  assert.equal((await c.call('POST','/api/lab/ev',{lid,ev:[{e:'взлом',t:'perp'},{e:'start',t:'нет-такой'}]})).status,400);
  const r=await c.call('POST','/api/lab/ev',{lid,arms:{'e1-nudge':'nudge'},ev:[{e:'start',t:'perp',name:'Аня'},{e:'res',t:'perp',ok:true,h:2}]});
  assert.equal(r.status,200); assert.equal(r.data.arms['e1-nudge'],LAB.arm(lid,'e1-nudge'),'ветвь считает сервер');
  const rows=await c.store.scan('lab'); assert.equal(rows.length,2);
  rows.forEach(x=>{ assert.equal(x.arms['e1-nudge'],LAB.arm(lid,'e1-nudge')); assert.equal(x.name,undefined); assert.equal(x.ip,undefined); });
  assert.deepEqual(rows.find(x=>x.e==='res').h,2);
  assert.equal((await c.call('GET','/api/admin/lab')).status>=401,true,'разбор — только владельцу');
  await c.owner(); const A=(await c.call('GET','/api/admin/lab',undefined,{as:'owner'})).data;
  assert.equal(A.exps[0].id,'e1-nudge'); assert.equal(A.exps[0].ready,false);
});

test('сводка «обращения»: 👎 наставнику — заготовка теста замера; итог эксперимента — даже без обращений', async()=>{
  const sent=[]; const net=async(url,o)=>{ if(url.startsWith('https://api.github.com/')){ sent.push(JSON.parse(o.body)); return {status:201,json:{number:1}}; } return null; };
  const c=club({cfg:{hq:{ghToken:'gh-t',ghRepo:'o/r'}},net}); c.clock.t=T1;
  await c.app.remind(); assert.equal(sent.length,0,'ничего нового — задачи нет');
  await c.store.put('mmlog',{id:'2026-12-07T12:30:00.000Z#abcdef',ts:c.clock.t+1,src:'rk3',q:'Почему на шаге 2 горизонталь, а не фронталь?',tid:'perp',k:1,mode:'try',via:'model',good:0,why:'не понял'});
  c.clock.t+=864e5+5; await c.app.remind(); assert.equal(sent.length,1);
  const b=sent[0].body; assert.match(b,/👎 ответам наставника \(1\)/); assert.match(b,/"t":"perp","k":1,"q":"Почему на шаге 2 горизонталь, а не фронталь\?","must":\[\],"not":\[\],"mode":"try"/);
  assert.match(b,/Лаборатория обучения/); assert.match(b,/Идёт набор/);
  /* набор закончен — итог эксперимента сам приходит задачей, даже если обращений нет */
  for(const e of cohort(1200,a=>a==='nudge'?0.75:0.5,()=>0.9,13)) await c.store.put('lab',Object.assign({id:'L'+Math.random()},e,{ts:c.clock.t-1000}));
  c.clock.t+=864e5+5; await c.app.remind(); assert.equal(sent.length,2,'итог эксперимента — задачей');
  assert.match(sent[1].body,/Итог: \*\*учит лучше\*\*/);
});

test('волна 07.12: новые события чистятся до известных полей; выгрузка — только владельцу, без имени и IP', async()=>{
  const {clean}=require('../lib/lab');
  assert.deepEqual(clean({e:'visit',pg:'rk3',name:'Аня',url:'https://x'}),{e:'visit',pg:'rk3'});
  assert.deepEqual(clean({e:'visit',pg:'<script>'}),{e:'visit',pg:'x'});
  assert.deepEqual(clean({e:'fail',t:'perp',sd:'a1b2',kind:'num',fb:'socratic',src:'llm',k:3,text:'ответ 34'}),{e:'fail',t:'perp',sd:'a1b2',kind:'num',fb:'socratic',src:'llm',k:3});
  assert.equal(clean({e:'fail',t:'perp',kind:'other'}),null,'вид ошибки — только num | self');
  assert.deepEqual(clean({e:'retry',t:'perp',sd:'a1',ok:true,n:40}),{e:'retry',t:'perp',sd:'a1',ok:1,n:9});
  assert.deepEqual(clean({e:'res',t:'perp',sd:'Плохой!',ok:1,h:0}),{e:'res',t:'perp',ok:1,h:0},'чужой формат номера варианта — без sd');
  assert.deepEqual(clean({e:'pred',t:'perp',sd:'q1',k:2,ok:0}),{e:'pred',t:'perp',sd:'q1',k:2,ok:0});
  assert.deepEqual(clean({e:'plan_ok',t:'perp',w:7}),{e:'plan_ok',t:'perp',w:3});
  const c=club(), lid=lidOf(77); c.clock.t=Date.parse('2026-12-09T10:00:00Z');
  const r=await c.call('POST','/api/lab/ev',{lid,ev:[{e:'visit',pg:'rk3'},{e:'fail',t:'perp',sd:'s1',kind:'self',fb:'plain'}]});
  assert.equal(r.status,200); assert.ok(r.data.arms['e2-socratic']&&r.data.arms['e3-plan']&&r.data.arms['e4-predict'],'волна активна 09.12');
  assert.equal(r.data.arms['e2-socratic'],LAB.arm(lid,'e2-socratic'));
  assert.ok((await c.call('GET','/api/admin/lab/export')).status>=401,'выгрузка — только владельцу');
  await c.owner(); const X=(await c.call('GET','/api/admin/lab/export',undefined,{as:'owner'})).data;
  await c.store.put('mmlog',{id:'t1',ts:1,src:'rk3',q:'меня зовут Иван',mk:'rk3mem:u1',via:'model',cut:2,hid:1,hon:1,good:0});
  const AL=(await c.call('GET','/api/admin/rk3/asklog',undefined,{as:'owner'})).data; assert.ok(Array.isArray(AL)&&AL.length>=1);
  assert.ok(AL.every(r=>!('q' in r)&&!('mk' in r)),'без текста вопроса и ключа ученика'); assert.equal(AL.find(r=>r.ts===1).hid,1);
  assert.equal(X.length,2); X.forEach(x=>{ assert.equal(x.lid,lid); assert.equal(x.ip,undefined); assert.equal(x.id,undefined); });
  const A=(await c.call('GET','/api/admin/lab',undefined,{as:'owner'})).data; const e2=A.exps.find(x=>x.id==='e2-socratic');
  assert.match(e2.verdict,/^Идёт набор \(слепо\)/,'внешний разбор: в сводке только набор');
});

test('волна W1–W6: показы приёмов stuck, gap, back, bank, aar — сервер принимает и чистит до известных полей', async()=>{
  const {clean}=require('../lib/lab');
  assert.deepEqual(clean({e:'stuck',t:'perp',sd:'a1',k:3,sig:'errors',a:'show',text:'x'}),{e:'stuck',t:'perp',sd:'a1',k:3,a:'show',sig:'errors'});
  assert.deepEqual(clean({e:'stuck',t:'perp',k:99,sig:'<b>',a:'go'}),{e:'stuck',t:'perp',k:40,a:'go'},'чужой сигнал — без sig');
  for(const a of ['no','off']) assert.deepEqual(clean({e:'stuck',t:'perp',sig:'gaming',a}),{e:'stuck',t:'perp',a,sig:'gaming'},'нажатие студента '+a);
  assert.deepEqual(clean({e:'back',t:'perp',a:'off'}),{e:'back',t:'perp',a:'off'}); assert.deepEqual(clean({e:'aar',a:'no'}),{e:'aar',a:'no'});
  assert.deepEqual(clean({e:'stuck',t:'perp',a:'<x>'}),{e:'stuck',t:'perp',a:'show'},'чужое a — показ');
  assert.equal(clean({e:'stuck',sd:'a1'}),null,'stuck без темы РК3 — не принимается');
  assert.deepEqual(clean({e:'gap',t:'perp',sd:'a1',k:2,a:'go'}),{e:'gap',t:'perp',sd:'a1',k:2});
  assert.deepEqual(clean({e:'back',t:'perp',sd:'a1'}),{e:'back',t:'perp',sd:'a1',a:'show'});
  assert.deepEqual(clean({e:'bank',n:4}),{e:'bank',a:'show',n:4},'копилка на странице РК3 — без темы');
  assert.deepEqual(clean({e:'bank',n:500,a:'go',t:'perp',name:'Аня'}),{e:'bank',a:'go',n:99,t:'perp'});
  assert.deepEqual(clean({e:'aar',n:3,t:'не тема'}),{e:'aar',a:'show',n:3},'чужая тема — без t');
  const c=club(), lid=lidOf(78); c.clock.t=Date.parse('2026-12-10T10:00:00Z');
  const r=await c.call('POST','/api/lab/ev',{lid,ev:[{e:'stuck',t:'perp',sd:'s1',k:1,sig:'back'},{e:'gap',t:'perp',sd:'s1',k:1},{e:'back',t:'perp',sd:'s1'},{e:'bank',n:2},{e:'aar',n:1,a:'go',t:'perp'}]});
  assert.equal(r.status,200); for(const id of ['e5-stuck','e6-gap','e8-back','e9-bank']) assert.equal(r.data.arms[id],LAB.arm(lid,id),id+' активен 10.12');
  await c.owner(); const X=(await c.call('GET','/api/admin/lab/export',undefined,{as:'owner'})).data;
  assert.deepEqual(X.map(x=>x.e).sort(),['aar','back','bank','gap','stuck']);
  for(const id of ['e7-next','e10-aar']) assert.equal(r.data.arms[id],undefined,id+' исключён из волны до старта');
  c.clock.t=Date.parse('2026-12-13T10:00:00Z'); const r2=await c.call('POST','/api/lab/ev',{lid,ev:[{e:'bank',n:1}]});
  assert.equal(r2.data.arms['e5-stuck'],undefined,'после стопа 12.12 волна W1–W6 не пишется');
});

test('лимит /api/lab/ev (07.12): 600 в час на анонимный id, 3000 в час на IP — общежитие за одним NAT не упирается', async()=>{
  const {LIM_IP,LIM_LID}=require('../lib/lab'); assert.equal(LIM_IP,3000); assert.equal(LIM_LID,600);
  const c=club(), lid=lidOf(5); c.clock.t=Date.parse('2026-12-09T10:00:00Z');
  for(let i=0;i<LIM_LID;i++) assert.equal((await c.call('POST','/api/lab/ev',{lid,ev:[{e:'visit',pg:'rk3'}]})).status,200);
  assert.equal((await c.call('POST','/api/lab/ev',{lid,ev:[{e:'visit',pg:'rk3'}]})).status,429,'один id — не больше 600 в час');
  /* другие студенты с того же IP: прежний лимит 600 на IP уже был бы исчерпан */
  for(let i=0;i<5;i++) assert.equal((await c.call('POST','/api/lab/ev',{lid:lidOf(100+i),ev:[{e:'visit',pg:'rk3'}]})).status,200,'другой id с того же IP проходит');
});
