/* Аудит п.1: «проверено ядром» — только для выданного сервером варианта; повтор исхода не задваивается (cid — хеш содержимого). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {serve}=require('./agent-e2e-harness');
const T=require('../lib/rk3/tutor');
const ANS=+T.taskOf({id:'perp', seed:1001, k:0, mode:'try'}).q.ans;
const res=(o)=>Object.assign({e:'res', t:'perp', seed:1001, k:2, v:ANS, h:0, src:1},o||{});
const evs=async(H,s)=>(await H.c.store.query('ag_ev',s.uid)).filter(e=>/^(sv|ag):/.test(String(e.check_id)));

test('повтор того же исхода (другое серверное время) — одна запись, тот же cid',async()=>{
  const H=await serve({cfg:{agent:{on:true, out:true, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6}}}); try{
    const [s]=await H.enroll(1);
    await H.http(s,'POST','/api/agent/ev',{ev:[res()]}); H.c.clock.t+=3600e3; await H.http(s,'POST','/api/agent/ev',{ev:[res()]});
    assert.equal((await evs(H,s)).length,1,'повтор не задваивается');
    H.c.clock.t+=3600e3; await H.http(s,'POST','/api/agent/ev',{ev:[res({q:'a2'})]});
    assert.equal((await evs(H,s)).length,2,'новая попытка (свой q) — отдельная запись');
    assert.ok((await evs(H,s)).every(e=>!/\d{9}/.test(e.check_id)),'в cid нет серверного времени'); }finally{ await H.close(); } });

test('строгий режим: kernel только для выданного seed',async()=>{
  const H=await serve({cfg:{agent:{on:true, out:true, issue:true, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6}}}); try{
    const [s]=await H.enroll(1);
    await H.http(s,'POST','/api/agent/ev',{ev:[res({ok:true})]});
    let r=await evs(H,s); assert.equal(r.length,1); assert.equal(r[0].prov,'browser-kernel','вариант не выдан — не «проверено ядром»');
    const i=await H.http(s,'POST','/api/agent/iss',{t:'perp', seed:1001}); assert.equal(i.status,200);
    await H.http(s,'POST','/api/agent/ev',{ev:[res({q:'b'})]});
    r=await evs(H,s); assert.deepEqual(r.map(e=>e.prov).sort(),['browser-kernel','kernel'],'после выдачи — kernel'); }finally{ await H.close(); } });
