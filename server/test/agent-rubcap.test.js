/* Потолок ₽ в сутки на всё ИИ агента (runtime/rubcap.js, AGENT_RUB_DAY): счёт, сутки по Москве, уровни normal → cheap (80 %) → off (100 %),
   и по HTTP: от 80 % ход зовёт только дешёвые модели, от 100 % — ни одной модели (шаблон); AGENT_TURNS_ALL не выше 6000. */
'use strict';
const test=require('node:test'), assert=require('node:assert');
const CAP=require('../lib/agent/runtime/rubcap'), ROUTE=require('../lib/agent/route');
const FK=require('../lib/agent/runtime/fake');
const {memoryStore}=require('../lib/store/memory');
const E=require('./agent-e2e-harness');

test('счёт ₽ и уровни: < 80 % normal, от 80 % cheap, от 100 % off; новые сутки по Москве — снова normal', async()=>{
  const store=memoryStore(null); let t=Date.UTC(2026,11,14,10);   /* 13:00 МСК */
  const c=CAP.create({store, now:()=>t, cap:700});
  assert.strictEqual(await c.mode(),'normal');
  await c.charge(500); assert.strictEqual(await c.mode(),'normal');
  await c.charge(60); assert.strictEqual(await c.mode(),'cheap');   /* 560 = 80 % */
  await c.charge(140); assert.strictEqual(await c.mode(),'off');
  t=Date.UTC(2026,11,14,20,59); assert.strictEqual(await c.mode(),'off','23:59 МСК — те же сутки');
  t=Date.UTC(2026,11,14,21,1); assert.strictEqual(await c.mode(),'normal','00:01 МСК — новые сутки');
  /* другой процесс видит тот же счётчик (хранилище, не память) */
  const c2=CAP.create({store, now:()=>t, cap:700}); await c2.charge(699.99); assert.strictEqual(await CAP.create({store, now:()=>t, cap:700}).mode(),'cheap');
  assert.strictEqual(CAP.rubOf({rub:0.1, model:{rub:0.2}, sw:{rub:0.3}}).toFixed(2),'0.60');
});

test('настройки: AGENT_RUB_DAY по умолчанию 700; AGENT_TURNS_ALL не выше 6000', ()=>{
  assert.strictEqual(ROUTE.fromEnv({}).rubDay,700); assert.strictEqual(ROUTE.fromEnv({AGENT_RUB_DAY:'900'}).rubDay,900);
  assert.strictEqual(ROUTE.fromEnv({AGENT_TURNS_ALL:'30000'}).perAll,6000); assert.strictEqual(ROUTE.fromEnv({AGENT_TURNS_ALL:'5000'}).perAll,5000);
});

test('по HTTP: normal — настроенные модели; от 80 % — только дешёвые; от 100 % — без модели, ответ шаблоном', {timeout:120e3}, async()=>{
  const called=[]; const rd=FK.reader('rules'), pl=FK.planner('tools');
  const mk=name=>async(msgs,tools,q)=>{ called.push(name); const r=await (/Список kcs:/.test(msgs[0]&&msgs[0].content||'')?rd:pl)(msgs,tools,q); return Object.assign({},r,{rub:0.5}); };
  const H=await E.serve({keep:false, mk, cfg:{agent:{on:true, bridge:true, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6, rubDay:10, cheapPlanner:'дешёвый-п', cheapReader:'дешёвый-ч'}}});
  try{ const [s]=await H.enroll(1,7.3e6), turn=()=>H.http(s,'POST','/api/agent/turn',{task:{id:'perp', seed:1001}, k:0, text:'объясни, почему здесь перпендикуляр'});
    const key='agrubm|'+CAP.dayMsk(H.c.clock.t), put=async rub=>H.c.store.incr('ratelimit',key,'n',Math.round(rub*1e4),{exp:H.c.clock.t+2*864e5});
    let r=await turn(); assert.strictEqual(r.status,200); assert.ok(!called.some(n=>/дешёвый/.test(n)),'normal: обычные модели');
    await put(8); called.length=0; r=await turn(); assert.strictEqual(r.status,200);
    assert.ok(called.every(n=>/дешёвый/.test(n)),'cheap: только дешёвые '+called.join(','));
    await put(10); await new Promise(ok=>setTimeout(ok,10)); H.c.clock.t+=6e3;   /* память счётчика — 5 с */
    called.length=0; const n0=H.planner.calls+H.reader.calls; r=await turn(); assert.strictEqual(r.status,200); assert.ok(r.data.text.length>0);
    assert.strictEqual(called.length,0,'off: ни одной модели'); assert.strictEqual(H.planner.calls+H.reader.calls,n0);
  } finally { await H.close(); }
});

test('AGENT_RUB_DAY по умолчанию одно и то же в route.js и chain.js; соль без секретов на проде — предупреждение, не падение', ()=>{
  const RC=require('../lib/agent/runtime/rubcap'), CH=require('../lib/agent/runtime/chain');
  assert.strictEqual(ROUTE.fromEnv({}).rubDay,RC.RUB_DAY_DEF);
  const src=require('fs').readFileSync(require('path').join(__dirname,'../lib/agent/runtime/chain.js'),'utf8');
  assert.match(src,/day:num\(env\.AGENT_RUB_DAY,require\('\.\/rubcap'\)\.RUB_DAY_DEF\)/);
  const log=[]; assert.strictEqual(ROUTE.saltOf({},m=>log.push(m)),undefined); assert.strictEqual(log.length,0,'вне прода молчит');
  assert.strictEqual(ROUTE.saltOf({NODE_ENV:'production'},m=>log.push(m)),undefined); assert.match(log[0]||'',/ВНИМАНИЕ.*AGENT_HASH_SALT/);
  assert.strictEqual(typeof ROUTE.saltOf({NODE_ENV:'production',YDB_SECRET:'x'}),'string');
  assert.ok(CH);
});
