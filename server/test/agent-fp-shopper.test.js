/* «Тайный покупатель» (server/lib/agent/fp/shopper.js): при каждом прогоне тестов — новые случайные листы; ворота: верный лист не обвиняем, чужую ошибку почти не называем */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), S=require('../lib/agent/fp/shopper'), {memoryStore}=require('../lib/store/memory');
test('случайные листы: ничего не падает, качество не ниже ворот',()=>{ const seed=Number(process.env.SHOP_SEED)||Date.now()%1e9, r=S.run({seed,n:900}), m='зерно '+seed+': '+S.text(r);
  assert.deepEqual(r.broken,[],m); assert.ok(r.good.n>150&&r.bad.n>350,m); assert.ok(r.good.ok/r.good.n>=.93,m); assert.ok(r.bad.hit/r.bad.n>=.8,m); assert.ok(r.bad.wrong/r.bad.n<=.06,m); });
test('ночь: запись, краткий вид без подробностей, одно зерно — один итог',async()=>{ const store=memoryStore(), now=Date.parse('2027-01-05T00:30:00Z'), a=await S.night({store,now,n:120}), b=S.run({seed:20270105,n:120}); assert.deepEqual(a.bad,b.bad);
  const q=S.brief(await store.get('ag_cfg','fpq|last')); assert.equal(q.sheets,120); assert.equal(q.broken,0); assert.ok(q.by.ng3&&q.ok<=100); assert.equal(S.brief(null),null); assert.ok((await store.query('ag_ix','fpq')).length===1); });
