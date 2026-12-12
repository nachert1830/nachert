/* Лаборатория обучения (docs/LAB.md): ветви, предрегистрация под защитой проверки, статистика, слепота до набора, API и сводка. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const crypto=require('crypto');
const LAB=require('../../lk/lib/lab.js');
const LOCK=require('../lib/lab/prereg.lock.json');
const {club}=require('./helpers');

const lidOf=i=>crypto.createHash('sha256').update('s'+i).digest('hex').replace(/[^a-z0-9]/g,'').slice(0,16);
const E1=LAB.byId('e1-nudge'), T1=Date.parse(E1.start+'T12:00:00Z');
/* волна 2 отложена решением владельца 08.12 (hold, stop = start): механизмы проверяем, временно «снимая» отсрочку в тесте */
async function unhold(ids,f){ const keep=ids.map(id=>{ const x=LAB.byId(id); const k={x,stop:x.stop,hold:x.hold,go:x.go}; x.stop='2026-12-12'; x.go='2026-12-08T00:00:00Z'; delete x.hold; return k; });
  try{ return await f(); } finally{ keep.forEach(k=>{ k.x.stop=k.stop; k.x.hold=k.hold; k.x.go=k.go; }); } }
/* ставки BETS: до выпуска (go пусто) не идут — в тесте «выпускаем» на время */
async function released(ids,f){ const keep=ids.map(id=>{ const x=LAB.byId(id); const k={x,go:x.go,hold:x.hold}; x.go='2026-12-08T12:00:00Z'; delete x.hold; return k; }); try{ return await f(); } finally{ keep.forEach(k=>{ k.x.go=k.go; k.x.hold=k.hold; }); } }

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
  /* e7-next и e10-aar волны 1 исключены до старта 08.12; с 09.12 под теми же id идут записи волны 2 (их отпечатки — новые, старых не было) */
  for(const id of ['e7-next','e10-aar']){ assert.equal(LAB.arms(lid,Date.parse('2026-12-07T10:00:00Z'))[id],undefined,id+' 07.12 не назначается'); assert.equal(r.data.arms[id],undefined,id+' — волна 2 отложена (08.12)'); }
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

/* ── волна 2 (08.12; docs/lab/WAVE2-SPEC.md, PREREG §8) ── */
test('волна 2: записи — старт 08.12, отложены решением владельца 08.12 (stop = start, hold — не запускаются), fmix, правило вреда; единицы шаг и аккаунт не входят в ветви студента', ()=>{
  const W=['e11-fade','e12-explain','e7-next','e10-aar','e13-conf','e14-first'];
  for(const id of W){ const x=LAB.byId(id); assert.ok(x,id); assert.equal(x.start,'2026-12-08'); assert.equal(x.stop,x.start,id+': stop = start'); assert.equal(x.hold,'2026-12-08');
    for(let t=Date.parse('2026-12-08T00:00:00Z');t<Date.parse('2026-12-21T00:00:00Z');t+=3600e3) assert.equal(LAB.active(x,t),false,id+': не запускается '+new Date(t).toISOString()); assert.ok('go' in x,id+': поле go — фактический старт'); assert.equal(x.hash,'fmix');
    assert.ok(x.arms.indexOf(x.was)>=0,id+': was — одна из ветвей'); assert.match(x.decision,/≥ 30/); assert.match(x.decision,/\+10 п\. п\./,id+': правило вреда');
    assert.match(x.analysis,/WAVE3/,id+': семейство Холма WAVE3'); assert.ok(LOCK[id]&&LOCK[id].locked<='2026-12-08',id+': замок не позже дня старта (и до выпуска — go)'); }
  assert.deepEqual(W.map(id=>LAB.byId(id).was),['off','off','engine','off','off','off'],'was — как сайт сейчас');
  assert.equal(LAB.byId('e12-explain').unit,'step'); assert.equal(LAB.byId('e14-first').unit,'account');
  const a=LAB.arms(lidOf(3),Date.parse('2026-12-10T10:00:00Z')); assert.ok(!a['e11-fade']&&!a['e7-next']&&!a['e10-aar']&&!a['e13-conf'],'отложены — ветвей нет');
  assert.equal(a['e12-explain'],undefined,'шаг — не ветвь студента'); assert.equal(a['e14-first'],undefined,'аккаунт — не ветвь студента');
  assert.ok(a['e5-stuck']&&a['e2-socratic'],'волна 1 и H1–H3 идут как шли');
  /* ветвь шага: детерминирована, ≈ поровну, независима от ветвей студента */
  let on=0, same=0; const N=6000; for(let i=0;i<N;i++){ const l=lidOf(i), s=LAB.stepArm(l,'e12-explain','perp',(i*13).toString(36),i%4);
    assert.equal(LAB.stepArm(l,'e12-explain','perp',(i*13).toString(36),i%4),s); on+=s==='on'?1:0; same+=(s==='on')===(LAB.arm(l,'e11-fade')==='on')?1:0; }
  assert.ok(Math.abs(on/N-0.5)<0.03,'шаг: '+on/N); assert.ok(Math.abs(same/N-0.5)<0.03,'независимость от e11: '+same/N);
  assert.equal(LAB.stepArm('плохой','e12-explain','perp','a',1),'off'); assert.notEqual(LAB.stepArm(lidOf(1),'e12-explain','perp','a',1)+LAB.stepArm(lidOf(1),'e12-explain','perp','a',2)+LAB.stepArm(lidOf(1),'e12-explain','perp','b',1)+LAB.stepArm(lidOf(1),'e12-explain','fig','a',1),'');
  let acc=0; for(let i=0;i<4000;i++) acc+=LAB.accArm('u'+i,'e14-first')==='on'?1:0; assert.ok(Math.abs(acc/4000-0.5)<0.03,'аккаунт: '+acc/4000);
  assert.equal(LAB.accArm('','e14-first'),'off'); assert.match(LAB.accAlias('u1'),/^[0-9a-f]{8}$/); assert.notEqual(LAB.accAlias('u1'),LAB.accAlias('u2'));
});

test('волна 2: события W0, F1, V5, F2, V1, V6–V7 — сервер принимает, проверяет, лишнее режет', ()=>{
  const {clean}=require('../lib/lab');
  /* W0 */
  assert.deepEqual(clean({e:'rk3res',r:'va',n:2,g:'э3-12',d:'2026-12-11',fio:'Иванов'}),{e:'rk3res',r:'av',n:2,g:'Э3-12',d:'2026-12-11'});
  assert.deepEqual(clean({e:'rk3res',r:'',n:0,g:'',d:''}),{e:'rk3res',r:'',n:0,g:'',d:''});
  assert.equal(clean({e:'rk3res',r:'ab',n:3,g:'',d:''}),null,'n ≠ длине r'); assert.equal(clean({e:'rk3res',r:'abx',n:3}),null);
  assert.equal(clean({e:'rk3res',r:'a',n:1,g:'Иванов Иван Иванович',d:''}),null,'группа — не ФИО'); assert.equal(clean({e:'rk3res',r:'a',n:1,g:'',d:'2027-01-10'}),null);
  /* F1 */
  assert.deepEqual(clean({e:'fade',t:'perp',sd:'a1',k:3,a:'go',x:1}),{e:'fade',t:'perp',a:'go',sd:'a1',k:3}); assert.deepEqual(clean({e:'fade',t:'perp'}),{e:'fade',t:'perp',a:'show'});
  assert.equal(clean({e:'fade',t:'нет'}),null);
  /* V5 */
  assert.deepEqual(clean({e:'stp',t:'perp',sd:'a1',k:2,h:5,ks:1,sa:'on'}),{e:'stp',t:'perp',sd:'a1',k:2,h:2,ks:1},'sa из браузера не принимается');
  assert.deepEqual(clean({e:'stp',t:'perp',sd:'a1',k:0}),{e:'stp',t:'perp',sd:'a1',k:0,h:0}); assert.equal(clean({e:'stp',t:'perp',k:1}),null,'без варианта — нет');
  assert.deepEqual(clean({e:'chk',t:'perp',sd:'a1',m:'1101',ok:0}),{e:'chk',t:'perp',sd:'a1',m:'1101',ok:0}); assert.deepEqual(clean({e:'chk',t:'perp',sd:'a1',ok:1}),{e:'chk',t:'perp',sd:'a1',m:'',ok:1});
  assert.equal(clean({e:'chk',t:'perp',sd:'a1',m:'12'}),null); assert.deepEqual(clean({e:'expl',t:'perp',sd:'a1',k:1,ok:true,txt:'x'}),{e:'expl',t:'perp',sd:'a1',k:1,ok:1});
  /* F2 */
  assert.deepEqual(clean({e:'conf',t:'perp',L:'b',c:3}),{e:'conf',t:'perp',L:'b',c:3}); assert.equal(clean({e:'conf',t:'perp',L:'g',c:2}),null); assert.equal(clean({e:'conf',t:'perp',L:'a'}),null);
  /* V1 */
  assert.deepEqual(clean({e:'rkg_start',mode:'mix'}),{e:'rkg_start',mode:'mix'}); assert.deepEqual(clean({e:'rkg_done',mode:'ig',pc:140}),{e:'rkg_done',mode:'ig',pc:100});
  assert.equal(clean({e:'rkg_done',mode:'zz',pc:1}),null); assert.deepEqual(clean({e:'ig_nk',type:'frame_1',ok:1}),{e:'ig_nk',type:'frame_1',ok:1});
  assert.deepEqual(clean({e:'dzc',d:'ng4',n:17}),{e:'dzc',d:'ng4',n:17}); assert.equal(clean({e:'dzc',d:'x4'}),null); assert.equal(clean({e:'igpt',t:'perp'}),null,'igpt — «Защита точек» удалена');
  /* V6–V7 */
  assert.deepEqual(clean({e:'use',f:'space'}),{e:'use',f:'space'}); assert.equal(clean({e:'use',f:'чужое'}),null);
  assert.deepEqual(clean({e:'svy',r:9,h:'none',x:'текст'}),{e:'svy',r:5,h:'none'},'текст в событии не принимается'); assert.equal(clean({e:'svy',r:3,h:'zz'}),null);
});

test('волна 2: ветвь ключевого шага пишет сервер; события измерения принимаются и после стопа — до 20.12; текст опроса — без lid, только владельцу', ()=>unhold(['e11-fade','e12-explain','e7-next','e10-aar','e13-conf','e14-first'],async()=>{
  const c=club(), lid=lidOf(91); c.clock.t=Date.parse('2026-12-10T10:00:00Z');
  const r=await c.call('POST','/api/lab/ev',{lid,ev:[{e:'stp',t:'perp',sd:'q1',k:1,h:0,ks:1,sa:'чужое'},{e:'stp',t:'perp',sd:'q1',k:2,h:0},{e:'rk3res',r:'ab',n:2,g:'',d:'2026-12-10'}]});
  assert.equal(r.status,200); await c.owner(); let X=(await c.call('GET','/api/admin/lab/export',undefined,{as:'owner'})).data;
  const ks=X.find(x=>x.e==='stp'&&x.k===1); assert.equal(ks.sa,LAB.stepArm(lid,'e12-explain','perp','q1',1),'ветвь шага — по формуле сервера');
  assert.equal(X.find(x=>x.e==='stp'&&x.k===2).sa,undefined,'не ключевой шаг — без ветви'); assert.equal(X.find(x=>x.e==='rk3res').arms['e11-fade'],LAB.arm(lid,'e11-fade'));
  c.clock.t=Date.parse('2026-12-15T10:00:00Z');
  const r2=await c.call('POST','/api/lab/ev',{lid,ev:[{e:'rk3res',r:'v',n:1,g:'СМ1-11',d:'2026-12-14'},{e:'svy',r:4,h:'tutor'},{e:'stp',t:'perp',sd:'q2',k:1}]});
  assert.equal(r2.status,200); for(const id of ['e11-fade','e7-next','e10-aar','e13-conf','e5-stuck']) assert.equal(r2.data.arms[id],undefined,id+': после стопа ветви нет');
  X=(await c.call('GET','/api/admin/lab/export',undefined,{as:'owner'})).data; const late=X.filter(x=>x.ts===Date.parse('2026-12-15T10:00:00Z'));
  assert.ok(['rk3res','svy'].every(e=>late.some(x=>x.e===e)),'ответ W0 и опрос после стопа записаны');
  /* e1-nudge идёт без стопа — пока он идёт, сервер хранит события как раньше; когда экспериментов нет — только события измерения до 20.12 */
  const t15=Date.parse('2026-12-15T10:00:00Z'), t21=Date.parse('2026-12-21T10:00:00Z');
  assert.equal(LAB.measuring('rk3res',t15),true); assert.equal(LAB.measuring('svy',t15),true); assert.equal(LAB.measuring('use',t15),true);
  assert.equal(LAB.measuring('res',t15),false,'учебные события — только в окне'); assert.equal(LAB.measuring('stp',t15),true,'поведение по шагам (решение владельца 08.12) — с выпуска до 20.12'); assert.equal(LAB.measuring('rk3res',t21),false,'после 20.12 — нет');
  assert.equal(LAB.measuring('rk3res',Date.parse('2026-12-01T10:00:00Z')),false,'до первого эксперимента — нет');
  c.clock.t=Date.parse('2026-12-15T11:00:00Z');
  assert.equal((await c.call('POST','/api/lab/svytext',{x:'Мешало, что мало времени. Пишите на ivan@mail.ru',lid})).status,200);
  assert.ok((await c.call('GET','/api/admin/lab/svytext')).status>=401,'текст — только владельцу');
  const T=(await c.call('GET','/api/admin/lab/svytext',undefined,{as:'owner'})).data; assert.equal(T.length,1); assert.deepEqual(Object.keys(T[0]).sort(),['ts','x'],'без lid');
  assert.ok(!/ivan@mail/.test(T[0].x),'почта вычищена: '+T[0].x);
  X=(await c.call('GET','/api/admin/lab/export',undefined,{as:'owner'})).data; assert.ok(!X.some(x=>/Мешало/.test(JSON.stringify(x))),'текст не в выгрузке lab');
}));

/* ── тетради и ДЗ (08.12; docs/lab/WAVE2-SPEC.md «Тетради и ДЗ»): инструмент без ветвей ── */
test('тетради и ДЗ: события wbs, wbr, dzs, dzchk — сервер принимает, проверяет, лишнее режет; ветвей у них нет', async ()=>{
  const {clean}=require('../lib/lab');
  assert.deepEqual(clean({e:'wbs',c:'ng',n:85,m:'try',fio:'x'}),{e:'wbs',c:'ng',n:85,m:'try'}); assert.deepEqual(clean({e:'wbs',c:'ig',n:10}),{e:'wbs',c:'ig',n:10,m:'watch'});
  assert.equal(clean({e:'wbs',c:'xx',n:5}),null); assert.equal(clean({e:'wbs',c:'ng'}),null,'без номера — нет'); assert.deepEqual(clean({e:'wbs',c:'ng',n:500}),{e:'wbs',c:'ng',n:99,m:'watch'});
  assert.deepEqual(clean({e:'wbr',c:'ng',n:88,r:2,h:0}),{e:'wbr',c:'ng',n:88,r:2,h:0}); assert.deepEqual(clean({e:'wbr',c:'ng',n:88,r:7,h:99}),{e:'wbr',c:'ng',n:88,r:2,h:40});
  assert.equal(clean({e:'wbr',c:'ng',n:88}),null,'без итога — нет');
  assert.deepEqual(clean({e:'dzs',d:'ng4',n:13,m:'watch'}),{e:'dzs',d:'ng4',n:13,m:'watch'}); assert.deepEqual(clean({e:'dzs',d:'ig6',n:7,m:'zz'}),{e:'dzs',d:'ig6',n:7,m:'watch'});
  assert.equal(clean({e:'dzs',d:'x6',n:7}),null); assert.equal(clean({e:'dzs',d:'ng5'}),null,'без варианта — нет');
  assert.deepEqual(clean({e:'dzchk',d:'ng2',n:4,ok:0,m:'1101',txt:'x'}),{e:'dzchk',d:'ng2',n:4,ok:0,m:'1101'}); assert.deepEqual(clean({e:'dzchk',d:'ng3',n:1,ok:true}),{e:'dzchk',d:'ng3',n:1,ok:1,m:''});
  assert.equal(clean({e:'dzchk',d:'ng3',n:1,m:'12'}),null); assert.deepEqual(clean({e:'dzchk',d:'ng2',ok:1,m:'111'}),{e:'dzchk',d:'ng2',ok:1,m:'111'},'без варианта — можно');
  const c=club(), lid=lidOf(93); c.clock.t=Date.parse('2026-12-10T10:00:00Z');
  const r=await c.call('POST','/api/lab/ev',{lid,ev:[{e:'wbs',c:'ng',n:85,m:'watch'},{e:'dzs',d:'ng4',n:13}]}); assert.equal(r.status,200);
  await c.owner(); const X=(await c.call('GET','/api/admin/lab/export',undefined,{as:'owner'})).data.filter(x=>x.lid===lid);
  assert.deepEqual(X.map(x=>x.e).sort(),['dzs','wbs']); assert.ok(X.every(x=>!Object.keys(x.arms).some(k=>/^e19|^e2\d/.test(k))),'новых ветвей нет (кроме ставок BETS e15–e17 и выпущенных 08.12 i2-guess, e18-think)');
});

/* ── подача через наставника (решение владельца 08.12, до старта волны 2): свечение / нажатие / отказ ── */
test('подача через наставника: a = show | go | no у fade, expl, conf, rk3res, aar; без a — ответ, как раньше', ()=>{
  const {clean}=require('../lib/lab');
  assert.deepEqual(clean({e:'fade',t:'perp',sd:'a1',a:'no'}),{e:'fade',t:'perp',a:'no',sd:'a1'});
  assert.deepEqual(clean({e:'expl',t:'perp',sd:'a1',k:2,a:'show',ok:1}),{e:'expl',t:'perp',sd:'a1',k:2,a:'show'},'свечение — без ответа');
  assert.deepEqual(clean({e:'expl',t:'perp',sd:'a1',k:2,ok:1}),{e:'expl',t:'perp',sd:'a1',k:2,ok:1},'ответ — прежний');
  assert.deepEqual(clean({e:'conf',a:'show'}),{e:'conf',a:'show'},'свечение — раз на билет, без задачи'); assert.deepEqual(clean({e:'conf',a:'go',t:'perp',L:'b'}),{e:'conf',a:'go',t:'perp',L:'b'});
  assert.deepEqual(clean({e:'conf',t:'perp',L:'b',c:3}),{e:'conf',t:'perp',L:'b',c:3});
  assert.deepEqual(clean({e:'rk3res',a:'no'}),{e:'rk3res',a:'no'}); assert.equal(clean({e:'rk3res',a:'zz'}),null,'без ответа и без свечения — нет');
  assert.deepEqual(clean({e:'aar',a:'go'}),{e:'aar',a:'go'}); assert.deepEqual(clean({e:'aar',a:'no',n:2}),{e:'aar',a:'no',n:2});
});

test('поведение по шагам (08.12): stp с m — переход на шаг, fin — конец варианта; старый stp V5 не меняется; пишется у всех до MEASURE.until', async()=>{
  const {clean}=require('../lib/lab');
  /* старый формат — как был */
  assert.deepEqual(clean({e:'stp',t:'perp',sd:'a1',k:2,h:5,ks:1}),{e:'stp',t:'perp',sd:'a1',k:2,h:2,ks:1});
  /* новый: РК3 «Смотрю» / «Решу сам» и подготовка к ДЗ */
  assert.deepEqual(clean({e:'stp',t:'perp',sd:'a1',k:2,n:6,m:'watch',h:0,s:31.4,name:'Аня'}),{e:'stp',t:'perp',sd:'a1',k:2,n:6,m:'watch',h:0,s:31});
  assert.deepEqual(clean({e:'stp',t:'perp',sd:'a1',k:0,n:6,m:'try',h:3,s:99999}),{e:'stp',t:'perp',sd:'a1',k:0,n:6,m:'try',h:3,s:900},'потолок секунд');
  assert.deepEqual(clean({e:'stp',t:'ng3:x9',sd:'zz1',k:1,n:4,m:'dz'}),{e:'stp',t:'ng3:x9',sd:'zz1',k:1,n:4,m:'dz',h:0});
  assert.deepEqual(clean({e:'stp',t:'ig4:view',sd:'q',k:0,n:3,m:'dz'}),{e:'stp',t:'ig4:view',sd:'q',k:0,n:3,m:'dz',h:0});
  assert.equal(clean({e:'stp',t:'ng9:x9',sd:'a',k:0,n:3,m:'dz'}),null,'нет такого ДЗ');
  assert.equal(clean({e:'stp',t:'ng3:x9',sd:'a',k:0,n:3,m:'watch'}),null,'тема подготовки — только в режиме dz');
  assert.equal(clean({e:'stp',t:'perp',sd:'a',k:0,n:3,m:'dz'}),null,'тема РК3 — не в режиме dz');
  assert.equal(clean({e:'stp',t:'perp',sd:'a',k:3,n:3,m:'try'}),null,'k < n');
  assert.equal(clean({e:'stp',t:'perp',sd:'a',k:1,m:'try'}),null,'без n');
  assert.deepEqual(clean({e:'fin',t:'perp',sd:'a1',n:6,m:'watch',k:5}),{e:'fin',t:'perp',sd:'a1',n:6,m:'watch'});
  assert.deepEqual(clean({e:'fin',t:'ng1:l5',sd:'b',n:4,m:'dz'}),{e:'fin',t:'ng1:l5',sd:'b',n:4,m:'dz'});
  assert.equal(clean({e:'fin',t:'perp',sd:'a1',n:6}),null,'без режима');
  assert.ok(LAB.EVENTS.includes('fin')&&LAB.EVENTS.includes('stp'));
  assert.ok(LAB.measuring('stp',Date.parse('2026-12-16T10:00:00Z'))&&LAB.measuring('fin',Date.parse('2026-12-08T12:00:00Z')),'окно — с выпуска записи');
  assert.ok(!LAB.measuring('stp',Date.parse('2026-12-21T10:00:00Z')),'после MEASURE.until — нет');
  /* после стопа волн (16.12) — пишется (окно измерения; e1-nudge без стопа тоже держит запись) */
  const c=club(), lid=lidOf(301); c.clock.t=Date.parse('2026-12-16T10:00:00Z');
  const r=await c.call('POST','/api/lab/ev',{lid,ev:[{e:'stp',t:'ng2:x4',sd:'v1',k:0,n:3,m:'dz'},{e:'stp',t:'ng2:x4',sd:'v1',k:2,n:3,m:'dz',s:40},{e:'fin',t:'ng2:x4',sd:'v1',n:3,m:'dz'},{e:'res',t:'perp',ok:1}]});
  assert.equal(r.status,200); await c.owner(); const X=(await c.call('GET','/api/admin/lab/export',undefined,{as:'owner'})).data;
  assert.deepEqual(X.filter(x=>x.e!=='res').map(x=>x.e),['stp','stp','fin']); assert.equal(X[1].s,40); assert.equal(X[0].t,'ng2:x4');
});

test('ставки BETS (08.12): dzstk, dzq, dzpl, dzout — только подготовка к ДЗ; ветвь шага e16 (sa) пишет сервер; e15, e17 — в ветвях студента (после выпуска go)', ()=>released(['e15-dzstuck','e16-dzq','e17-dzplan'],async()=>{
  assert.deepEqual(Object.keys(LAB.arms(lidOf(1),Date.parse('2026-12-08T11:00:00Z'))).filter(k=>/^e1[5-7]/.test(k)),[],'до момента go — не идут');
  const {clean}=require('../lib/lab');
  assert.deepEqual(clean({e:'dzstk',t:'ng3:x9',sd:'a1',k:1,sig:'idle',a:'show',txt:'x'}),{e:'dzstk',t:'ng3:x9',sd:'a1',k:1,sig:'idle',a:'show'});
  assert.deepEqual(clean({e:'dzstk',t:'ng3:x9',sd:'a1',k:1,sig:'back'}),{e:'dzstk',t:'ng3:x9',sd:'a1',k:1,sig:'back',a:'sig'});
  assert.equal(clean({e:'dzstk',t:'perp',sd:'a1',k:1,sig:'idle'}),null,'тема РК3 — не подготовка к ДЗ'); assert.equal(clean({e:'dzstk',t:'ng3:x9',sd:'a1',k:1,sig:'??'}),null);
  assert.deepEqual(clean({e:'dzq',t:'ng1:l7',sd:'b',k:0,q:'next',a:'pick',ok:true}),{e:'dzq',t:'ng1:l7',sd:'b',k:0,q:'next',a:'pick',ok:1});
  assert.deepEqual(clean({e:'dzq',t:'ng1:l7',sd:'b',k:0,q:'none'}),{e:'dzq',t:'ng1:l7',sd:'b',k:0,q:'none',a:'show'}); assert.equal(clean({e:'dzq',t:'ng1:l7',sd:'b',k:0,q:'x'}),null);
  assert.deepEqual(clean({e:'dzpl',t:'ng2:m4',a:'go',when:'завтра'}),{e:'dzpl',t:'ng2:m4',a:'go'}); assert.deepEqual(clean({e:'dzout',t:'ng2:m4',sd:'z',k:2,url:'x'}),{e:'dzout',t:'ng2:m4',sd:'z',k:2});
  const c=club(), lid=lidOf(402); c.clock.t=Date.parse('2026-12-10T10:00:00Z');
  const r=await c.call('POST','/api/lab/ev',{lid,ev:[{e:'dzq',t:'ng1:l7',sd:'b',k:0,q:'why',sa:'чужое'},{e:'dzstk',t:'ng1:l7',sd:'b',k:0,sig:'idle'},{e:'dzpl',t:'ng1:l7'}]});
  assert.equal(r.status,200); assert.equal(r.data.arms['e15-dzstuck'],LAB.arm(lid,'e15-dzstuck')); assert.equal(r.data.arms['e17-dzplan'],LAB.arm(lid,'e17-dzplan')); assert.equal(r.data.arms['e16-dzq'],undefined);
  await c.owner(); const X=(await c.call('GET','/api/admin/lab/export',undefined,{as:'owner'})).data;
  assert.equal(X.find(x=>x.e==='dzq').sa,LAB.stepArm(lid,'e16-dzq','ng1:l7','b',0),'ветвь шага — по формуле сервера'); assert.equal(X.find(x=>x.e==='dzstk').sa,undefined);
  /* тест-проба e16: ветвь первого знакомства (srca) — по формуле сервера; принимается и после стопа 13.12 (окно измерения) */
  assert.deepEqual(clean({e:'dzt',t:'ng2:m4',sd:'c',k:1,sk:'hf',kind:'meet',ok:1,src_t:'ng1:l7',src_sd:'b',src_k:0,srca:'next'}),{e:'dzt',t:'ng2:m4',sd:'c',k:1,sk:'hf',kind:'meet',ok:1,src_t:'ng1:l7',src_sd:'b',src_k:0});
  assert.equal(clean({e:'dzt',t:'ng2:m4',sd:'c',k:1,sk:'s:x7:0',kind:'meet',ok:1}),null,'свой приём шага — не проба');
  assert.deepEqual(clean({e:'dzt',t:'ng2:m4',sd:'c',k:1,kind:'end',ok:1,src_t:'ng1:l7'}),{e:'dzt',t:'ng2:m4',sd:'c',k:1,kind:'end',ok:1,src_t:'ng2:m4',src_sd:'c',src_k:1},'end — шаг этого варианта'); assert.equal(clean({e:'dzt',t:'ng2:m4',sd:'c',k:1,sk:'hf',kind:'zz'}),null);
  c.clock.t=Date.parse('2026-12-14T10:00:00Z');
  assert.equal((await c.call('POST','/api/lab/ev',{lid,ev:[{e:'dzt',t:'ng2:m4',sd:'c',k:1,sk:'hf',kind:'delay',ok:0,src_t:'ng1:l7',src_sd:'b',src_k:0,srca:'чужое'}]})).status,200);
  const T=(await c.call('GET','/api/admin/lab/export',undefined,{as:'owner'})).data.find(x=>x.e==='dzt'); assert.ok(T,'проба после стопа записана'); assert.equal(T.srca,LAB.stepArm(lid,'e16-dzq','ng1:l7','b',0));
}));

test('выгрузка lab по страницам (?page): все строки ровно один раз, без id; без page — как раньше', async ()=>{
  const c=club(); c.clock.t=Date.parse('2026-12-09T10:00:00Z');
  for(let i=0;i<7;i++){ const r=await c.call('POST','/api/lab/ev',{lid:lidOf(300+i),ev:[{e:'visit',pg:'rk3'},{e:'watch',t:'perp',sd:'s'+i}]}); assert.equal(r.status,200); }
  assert.ok((await c.call('GET','/api/admin/lab/export?page=1')).status>=401,'страницы — тоже только владельцу');
  await c.owner(); const all=(await c.call('GET','/api/admin/lab/export',undefined,{as:'owner'})).data; assert.equal(all.length,14);
  let got=[], cur='1', n=0;
  while(cur){ const r=(await c.call('GET','/api/admin/lab/export?page='+encodeURIComponent(cur)+'&limit=3',undefined,{as:'owner'})).data;
    assert.ok(Array.isArray(r.rows)); got=got.concat(r.rows); cur=r.next; assert.ok(++n<20,'страницы кончаются'); }
  assert.equal(got.length,14); got.forEach(x=>assert.equal(x.id,undefined));
  const key=x=>x.lid+x.e+x.ts+(x.sd||''); assert.deepEqual(got.map(key).sort(),all.map(key).sort());
});

test('11.12: события B0 и gs одной задачи от разных студентов не затирают друг друга; id задачи — в tid выгрузки', async ()=>{
  const c=club(); c.clock.t=Date.parse('2026-12-10T10:00:00Z');
  for(let i=0;i<5;i++){ const r=await c.call('POST','/api/lab/ev',{lid:lidOf(500+i),ev:[{e:'open',sec:'tasks',id:'47'},{e:'gs',sec:'tasks',id:'47',k:2,ok:1}]}); assert.equal(r.status,200); }
  await c.owner(); const all=(await c.call('GET','/api/admin/lab/export',undefined,{as:'owner'})).data;
  const open=all.filter(x=>x.e==='open'&&x.tid==='47'), gs=all.filter(x=>x.e==='gs'&&x.tid==='47');
  assert.equal(open.length,5,'open: строка каждого студента (до 11.12 оставалась одна на задачу)'); assert.equal(new Set(open.map(x=>x.lid)).size,5);
  assert.equal(gs.length,5); all.forEach(x=>assert.equal(x.id,undefined));
});

test('12.12: разбор читает id задачи из tid — ab.normalize (back48/next_s) и guess-ab', async ()=>{
  const c=club(); c.clock.t=Date.parse('2026-12-10T10:00:00Z');
  for(let i=0;i<4;i++){ const r=await c.call('POST','/api/lab/ev',{lid:lidOf(600+i),ev:[{e:'open',sec:'tasks',id:'47'},{e:'gs',sec:'tasks',id:'47',k:2,ok:0},{e:'gs',sec:'tasks',id:'47',k:3,ok:1}]}); assert.equal(r.status,200); }
  await c.owner(); const all=(await c.call('GET','/api/admin/lab/export',undefined,{as:'owner'})).data;
  const AB=require('../../lk/lib/ab.js'), N=AB.normalize(all);
  assert.ok(N.filter(x=>x.e==='open').every(x=>x.id==='47'),'open: id задачи для sameTask');
  const G=require('../../tools/lab/guess-ab.js').analyze(all,{asof:Date.parse('2026-12-14T12:00:00Z')});
  assert.equal(G.armMismatch.e20,0,'e20 (на паузе, go:null): ветвь по tid, без ложных расхождений');
});
