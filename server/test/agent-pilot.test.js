/* Мармелад-2, пилот: таблицы агента без полных сканов, маршрут /api/agent/* за флагом AGENT_V2, приём исходов (browser-kernel),
   ночной проход (--live) и ответ по теории из узлов графа. */
'use strict';
const test=require('node:test'), assert=require('node:assert');
const {memoryStore,COMPOSITE}=require('../lib/store/memory');
const {club}=require('./helpers');
const AS=require('../lib/agent/store');
const X=require('../lib/agent/experience');
const EV=require('../lib/agent/learner/events');
const KG=require('../lib/agent/kg');
const FK=require('../lib/agent/runtime/fake');
const RT=require('../lib/agent/runtime');
const T=require('../lib/rk3/tutor');
const N=require('../../tools/agent-nightly');
const DAY=864e5;

/* хранилище-шпион: скан таблицы агента — ошибка (ночной проход на тысячах студентов должен читать окна по ключу) */
function spy(){ const s=memoryStore(), calls={scan:[], query:[]};
  const w=Object.assign({},s,{
    async scan(t,f){ if(/^ag_/.test(t)) throw new Error('полный скан '+t); calls.scan.push(t); return s.scan(t,f); },
    async scanPage(t,c,l){ if(/^ag_/.test(t)) throw new Error('полный скан '+t); return s.scanPage(t,c,l); },
    async query(t,h,o){ calls.query.push(t+' '+h); return s.query(t,h,o); }});
  w.calls=calls; w.raw=s; return w; }

const ON={AGENT_V2:'1'};
const models=()=>({reader:FK.reader(), planner:FK.planner()});
const turnBody=(text,o)=>Object.assign({task:{id:'tsph',seed:1001}, k:0, mode:'try', text},o||{});

test('таблицы агента: составные ключи и создание в deploy.js', ()=>{
  ['ag_ev','ag_mem_log','ag_ix'].forEach(t=>assert.ok(COMPOSITE.has(t),t));
  ['ag_dec','ag_cell','ag_cfg','ag_dlink','ag_rw','ag_mem'].forEach(t=>assert.ok(!COMPOSITE.has(t)&&AS.TABLES.includes(t),t));
  const src=require('fs').readFileSync(require.resolve('../tools/deploy.js'),'utf8');
  assert.match(src,/AGT\.TABLES/); assert.match(src,/COMPOSITE\.has\(t\)/); assert.match(src,/if\(have\.includes\(name\)\) continue/,'создание идемпотентно');
});

test('журнал ag_ev: составной ключ (h, r), invalidate по id записи', async()=>{
  const s=memoryStore(), J=EV.journal(s,()=>1000);
  const a=await J.record({sid:'u1', ref:'rk3:tsph:0', kind:'attempt', ok:1, check_id:'c1', t:500, kc:['concept:normal']});
  await J.record({sid:'u2', ref:'rk3:tsph:0', kind:'attempt', ok:0, check_id:'c2', t:600, kc:['concept:normal']});
  assert.equal((await J.list('u1')).length,1);
  assert.ok(await J.invalidate(a.id,'тест')); assert.equal((await J.list('u1'))[0].invalid_why,'тест');
  assert.strictEqual(await J.invalidate(a.id,'ещё'),null,'второй раз не закрывается');
  /* browser-kernel: исход разрешён, модель учит, награда — только с весом */
  const b=EV.validate({sid:'u1', ref:'rk3:tsph:0', kind:'attempt', ok:1, check_id:'ag:1', t:1, prov:'browser-kernel'});
  assert.ok(EV.measured(b)&&!EV.measuredServer(b));
  assert.throws(()=>EV.validate({sid:'u1', ref:'r', kind:'attempt', ok:1, t:1, prov:'self'}),/prov/);
});

test('флаг выключен: /api/agent/* — 404 как у любого неизвестного адреса', async()=>{
  const c=club(); await c.login('1000001','Владелец',{who:'o'});
  const a=await c.call('POST','/api/agent/turn',turnBody('Почему?'),{as:'o'}), b=await c.call('POST','/api/agent/nope',turnBody('Почему?'),{as:'o'});
  assert.equal(a.status,404); assert.deepStrictEqual(a.data,b.data); assert.equal(a.raw.body,b.raw.body);
  assert.equal((await c.call('POST','/api/agent/ev',{ev:[]},{as:'o'})).status,404);
  assert.deepStrictEqual(Object.keys(c.store._dump()).filter(t=>/^ag_/.test(t)),[],'таблиц агента не трогали');
});

test('флаг включён: ход только вошедшим, ответ без trace, журнал без текста, лимит частоты, без полных сканов', async()=>{
  const st=spy(), lines=[];
  const c=club({store:st, agentModels:models(), cfg:{agent:{on:true, perHour:3, perDay:100}}, log:{log:(...a)=>lines.push(a.join(' ')), info:(...a)=>lines.push(a.join(' ')), error:(...a)=>lines.push(a.join(' '))}});
  assert.equal((await c.call('POST','/api/agent/turn',turnBody('Почему?'),{as:'anon'})).status,401);
  const L=await c.login('1000001','Владелец',{who:'o'}); assert.equal(L.status,200);
  const text='Меня зовут Пётр Иванов, через какую точку проходит нормаль к сфере?';
  const r=await c.call('POST','/api/agent/turn',turnBody(text),{as:'o'});
  assert.equal(r.status,200,JSON.stringify(r.data)); assert.deepStrictEqual(Object.keys(r.data).sort(),['action','decision_id','rung','text','ui']);
  assert.match(r.data.text,/центр/); assert.ok(!/trace|planner/.test(r.raw.body));
  const log=lines.join('\n'); assert.match(log,/agent\.turn/); assert.ok(!/Пётр|Иванов|нормаль к сфере/.test(log),'в журнале нет текста студента');
  /* ученик = id аккаунта: связь решения — с ним, без имени */
  const uid=(await st.raw.scan('users'))[0].id, link=await st.get(X.reward.LINK,r.data.decision_id);
  assert.equal(link.sid,uid); assert.ok(!/Пётр|Иванов|Владелец/.test(JSON.stringify(st.raw._dump().ag_dlink||{})));
  /* реплика не хранится нигде в таблицах агента */
  assert.ok(!/Пётр|Иванов/.test(JSON.stringify(Object.fromEntries(Object.entries(st.raw._dump()).filter(([t])=>/^ag_/.test(t))))));
  /* плохие входы */
  assert.equal((await c.call('POST','/api/agent/turn',turnBody(''),{as:'o'})).status,400);
  assert.equal((await c.call('POST','/api/agent/turn',{task:{id:'nope',seed:1},k:0,text:'а?'},{as:'o'})).status,400);
  /* лимит частоты: 3 в час */
  await c.call('POST','/api/agent/turn',turnBody('Почему радиус?'),{as:'o'});
  assert.equal((await c.call('POST','/api/agent/turn',turnBody('Почему?'),{as:'o'})).status,429);
});

test('приём исходов: lab-формат → ученик (prov browser-kernel, ученик = аккаунт), поля lab не трогаются', async()=>{
  const st=spy(); const c=club({store:st, agentModels:models(), cfg:{agent:{on:true}}});
  await c.login('1000001','Владелец',{who:'o'});
  const r=await c.call('POST','/api/agent/ev',{ev:[{e:'res',t:'tsph',ok:true,h:0,src:1},{e:'pred',t:'tsph',k:1,ok:false},{e:'chk',t:'tsph',ok:true},{e:'res',t:'<b>',ok:true},{e:'gs',sec:'ng1',id:'q3',k:0,ok:true}]},{as:'o'});
  assert.equal(r.status,200); assert.ok(r.data.n>=2&&r.data.n<=3,JSON.stringify(r.data));
  const uid=(await st.raw.scan('users'))[0].id, evs=await st.query('ag_ev',uid);
  assert.ok(evs.length>=2); assert.ok(evs.every(e=>e.prov==='browser-kernel'&&/^ag:/.test(e.check_id)&&e.sid===uid));
  assert.ok(!st.raw._dump().lab,'таблица lab не тронута');
});

test('награда: серверное ядро важнее браузерного; браузерный исход — не награда (unverified, B22), прежний вес 0,5 — только явно', async()=>{
  const s=memoryStore(); let now=Date.UTC(2026,10,1); const {createPolicy}=require('../lib/agent/policy');
  const pol=createPolicy({store:s, now:()=>now}), REF='rk3:tsph:second', kc=KG.qmatrix(REF); assert.ok(kc.length);
  const d1=await pol.decide({kc:kc[0], mode:'coach', attempted:true, allowed_depth:1}), d2=await pol.decide({kc:kc[0], mode:'coach', attempted:true, allowed_depth:1});
  await X.reward.link(s,{decision_id:d1.decision_id, sid:'a', ref:REF}); await X.reward.link(s,{decision_id:d2.decision_id, sid:'b', ref:REF});
  const J=EV.journal(s,()=>now);
  await J.record({sid:'a', ref:REF, kind:'attempt', ok:1, check_id:'b1', prov:'browser-kernel', t:now+2*DAY},{qmatrix:KG.qmatrix});
  await J.record({sid:'b', ref:REF, kind:'attempt', ok:0, check_id:'b2', prov:'browser-kernel', t:now+2*DAY},{qmatrix:KG.qmatrix});
  await J.record({sid:'b', ref:REF, kind:'attempt', ok:1, check_id:'k2', t:now+3*DAY},{qmatrix:KG.qmatrix});
  now+=8*DAY; const out=await X.reward.run({store:s, policy:pol, now:()=>now, qmatrix:KG.qmatrix});
  assert.equal(out.rewarded,1); assert.ok(!out.browser); assert.equal(out.unverified,1);
  const a=await s.get('ag_dec',d1.decision_id), b=await s.get('ag_dec',d2.decision_id);
  assert.ok(a.r==null,'только браузерный исход — не награда'); assert.equal(b.r,1,'серверный исход (верно) важнее браузерного (неверно)'); assert.equal(b.w,undefined);
  assert.equal((await AS.ix.rewarded(s,now-30*DAY,now)).filter(x=>x.sid).length,1,'журнал OPE с учеником');
  /* прежний режим (двойник, старые прогоны): browserW > 0 — браузерный исход с весом */
  const j=X.reward.judge(await s.get('ag_dec',d1.decision_id),await s.get(X.reward.LINK,d1.decision_id),await J.list('a'),{qmatrix:KG.qmatrix, browserW:0.5});
  assert.equal(j.r,1); assert.equal(j.w,0.5);
});

test('ночной проход --live: выключен / нет данных — тихо; иначе награда → OPE → curate без сканов и без данных учеников в логе', async()=>{
  const said=[]; const log=s=>said.push(s);
  assert.equal((await N.live({env:{}, log})).skipped,'flag');
  assert.equal((await N.live({env:ON, log})).skipped,'db');
  const st=spy(); assert.equal((await N.live({env:ON, store:st, log})).skipped,'empty');
  /* данные: ходы через рантайм (тот же стор), исходы ядра через неделю */
  let now=Date.UTC(2026,10,2); const rt=RT.create({env:ON, models:models(), now:()=>now, experience:{store:st}, policy:{store:st, now:()=>now}});
  const C=T.taskOf({id:'perp',seed:1001}), sids=['s1','s2','s3','s4','s5','s6'];
  for(const sid of sids) await rt.turn({C, k:0, mode:'try', text:'Дай подсказку', sid});
  const J=EV.journal(st,()=>now);
  for(const [i,sid] of sids.entries()){ const l=(await AS.ix.bySid(st,sid))[0], link=await st.get(X.reward.LINK,l.id);
    await J.record({sid, ref:link.ref, kind:'attempt', ok:i%2, check_id:'k'+i, t:now+2*DAY},{qmatrix:KG.qmatrix}); }
  const mem=X.createMemory({store:st, now:()=>now}); await mem.propose({when:{kc:'concept:frontal'}, do:{action:'predict'}},{src:'human'});
  now+=8*DAY; said.length=0;
  const r=await N.live({env:ON, store:st, now, log});
  assert.equal(r.applied.reward.rewarded,6); assert.equal(r.policy.n,6); assert.equal(r.policy.pending,0);
  const txt=said.join('\n'); assert.match(txt,/Ночной отчёт/); assert.match(txt,/начислено 6/);
  assert.ok(!/s[1-6]\b|Дай подсказку/.test(txt),'в логе нет учеников и реплик');
  /* повтор — идемпотентно, снова без сканов */
  const r2=await N.live({env:ON, store:st, now:now+DAY, log}); assert.equal(r2.applied?r2.applied.reward.rewarded:0,0);
  assert.deepStrictEqual(st.calls.scan.filter(t=>/^ag_/.test(t)),[],'полных сканов таблиц агента нет');
  assert.ok(st.calls.query.every(q=>/^ag_(ix|ev|mem_log) /.test(q)),'запросы — только по ключу');
});

test('теория: ответ из узлов графа без модели; реплика студента в шаблон не попадает', async()=>{
  let calls=0; const planner=async(...a)=>{ calls++; return FK.planner()(...a); };
  const rt=RT.create({env:{}, models:{reader:FK.reader(), planner}});
  const ask=async(t,k,mode,text)=>rt.turn({C:T.taskOf({id:t,seed:1001,k}), k, mode, text, sid:'th'});
  const a=await ask('tsph',0,'try','Через какую точку проходит нормаль к сфере?');
  assert.equal(a.trace.route,'template'); assert.match(a.text,/центр/); assert.ok(a.trace.theory.some(id=>/^question:rk3\/tsph\//.test(id)));
  const b=await ask('ttor',0,'watch','Через какую точку проходит нормаль к тору?'); assert.match(b.text,/центр[а-я]*( S)? (образующ|окружност)/);
  const c=await ask('tcone',0,'watch','По какой линии касательная плоскость касается конуса?'); assert.match(c.text,/образующ/);
  assert.equal(calls,0,'модель не звалась');
  /* «секретное слово» из реплики не попадает ни в ответ, ни в выбор узлов */
  const d=await ask('tsph',0,'try','Квазипромокод ЗЕБРА-17: почему нормаль к сфере через центр?');
  assert.ok(!/ЗЕБРА|17/.test(d.text)); assert.ok(d.trace.theory.every(id=>/^(question|topic|ticket|concept|method|op):/.test(id)));
});
