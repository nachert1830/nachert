/* GET /api/agent/me (lib/agent/me.js): сводка модели ученика только о самом студенте.
   (а) без входа — 401; чужой ?id= — 403; свой — 200; (б) после исходов — освоение по KC и ошибки, у другого студента — пусто;
   (в) вне доли агента — {agent:0}; (г) чистая сводка: пороги освоено / в процессе / дыра, срок повтора. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const E=require('./agent-e2e-harness'), T=require('../lib/rk3/tutor'), ME=require('../lib/agent/me');
const ANS=seed=>+T.taskOf({id:'perp', seed, k:0, mode:'try'}).q.ans;

test('(а)(б) доступ: без входа 401, чужой id 403; видно только своё', async()=>{
  const H=await E.serve();
  try{ const [a,b]=await H.enroll(2,8.1e6);
    assert.equal((await H.http(null,'GET','/api/agent/me')).status,401,'без входа');
    assert.equal((await H.http(a,'POST','/api/agent/ev',{ev:[{e:'res', t:'perp', seed:1001, k:2, v:ANS(1001), h:0, src:1}]})).status,200);
    const r=await H.http(a,'GET','/api/agent/me'); assert.equal(r.status,200,JSON.stringify(r.data));
    assert.equal(r.data.agent,1); assert.ok(Array.isArray(r.data.kc)&&r.data.kc.length>0,'есть освоение по KC');
    assert.ok(r.data.kc.every(k=>k.id&&k.title&&['ok','mid','gap'].includes(k.state)));
    assert.equal((await H.http(a,'GET','/api/agent/me?id='+encodeURIComponent(b.uid))).status,403,'чужой id');
    assert.equal((await H.http(a,'GET','/api/agent/me?id='+encodeURIComponent(a.uid))).status,200,'свой id');
    const rb=await H.http(b,'GET','/api/agent/me'); assert.equal(rb.status,200); assert.equal(rb.data.kc.length,0,'у другого студента чужих данных нет');
    assert.ok(!JSON.stringify(rb.data).includes(String(a.uid)));
  } finally{ await H.close(); } });

test('(в) вне доли агента — {agent:0}', async()=>{
  const H=await E.serve({cfg:{agent:{on:true, bridge:true, share:0, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6}}});
  try{ const [a]=await H.enroll(1,8.2e6); const r=await H.http(a,'GET','/api/agent/me');
    assert.equal(r.status,200); assert.deepEqual(r.data,{agent:0}); } finally{ await H.close(); } });

test('(г) сводка: пороги и срок повтора', ()=>{
  assert.deepEqual([0.9,0.8,0.6,0.44].map(ME.stateOf),['ok','ok','mid','gap']);
  const t=1e12, v={kc:{a:{p:0.9,stab:3,n:2,last:t-2*864e5}, b:{p:0.3,stab:0,n:1,last:t}, c:{p:0.5,stab:1,n:0,last:null}}, theta_spatial:0.123};
  const s=ME.summary(v,[{err:'e1',a:3,post:0.7}],t,{node:id=>({title:'T '+id})});
  assert.deepEqual(s.kc.map(k=>k.id),['b','a'],'без попыток KC не показываем; сначала слабые');
  assert.equal(s.kc[1].due,1,'через 1 сутки начнёт забываться'); assert.equal(s.kc[0].due,null);
  assert.deepEqual(s.errors,[{id:'e1',title:'T e1',n:3,post:0.7}]); assert.equal(s.spatial,0.12); });
