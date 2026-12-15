/* Аудит п.1: «проверено ядром» — только для выданного сервером варианта; повтор исхода не задваивается (cid — хеш содержимого). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {serve}=require('./agent-e2e-harness');
const T=require('../lib/rk3/tutor');
const ANS=+T.taskOf({id:'perp', seed:1001, k:0, mode:'try'}).q.ans;
const res=(o)=>Object.assign({e:'res', t:'perp', seed:1001, k:2, v:ANS, h:0, src:1, q:'a1'},o||{});
const evs=async(H,s)=>(await H.c.store.query('ag_ev',s.uid)).filter(e=>/^(sv|ag):/.test(String(e.check_id)));

test('повтор того же исхода (другое серверное время) — одна запись, тот же cid',async()=>{
  const H=await serve({cfg:{agent:{on:true, out:true, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6}}}); try{
    const [s]=await H.enroll(1);
    await H.http(s,'POST','/api/agent/ev',{ev:[res()]}); H.c.clock.t+=3600e3; await H.http(s,'POST','/api/agent/ev',{ev:[res()]});
    assert.equal((await evs(H,s)).length,1,'повтор не задваивается');
    H.c.clock.t+=3600e3; await H.http(s,'POST','/api/agent/ev',{ev:[res({q:'a2'})]});
    assert.equal((await evs(H,s)).length,2,'новая попытка (свой q) — отдельная запись');
    /* cid — хеш (hex), в нём случайно бывают 9 цифр подряд: проверяем именно отсутствие серверных времён этого теста (мс, с, base36) */
    const T=[H.c.clock.t, H.c.clock.t-3600e3, H.c.clock.t-7200e3].flatMap(x=>[String(x), String(Math.floor(x/1000)), x.toString(36)]);
    assert.ok((await evs(H,s)).every(e=>T.every(v=>String(e.check_id).indexOf(v)<0)),'в cid нет серверного времени'); }finally{ await H.close(); } });

test('строгий режим: kernel только для выданного seed',async()=>{
  const H=await serve({cfg:{agent:{on:true, out:true, issue:true, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6}}}); try{
    const [s]=await H.enroll(1);
    await H.http(s,'POST','/api/agent/ev',{ev:[res({ok:true})]});
    let r=await evs(H,s); assert.equal(r.length,1); assert.equal(r[0].prov,'browser-kernel','вариант не выдан — не «проверено ядром»');
    const i=await H.http(s,'POST','/api/agent/iss',{t:'perp', seed:1001}); assert.equal(i.status,200);
    await H.http(s,'POST','/api/agent/ev',{ev:[res({q:'b'})]});
    r=await evs(H,s); assert.deepEqual(r.map(e=>e.prov).sort(),['browser-kernel','kernel'],'после выдачи — kernel'); }finally{ await H.close(); } });

test('п.7: ход, упавший с 503, пишет сводку tday и списывает оценку в потолок ₽ (rubcap)',async()=>{
  const {memoryStore}=require('../lib/store/memory'), st=memoryStore(null); let boom=false; const o=Object.assign({},st);
  o.put=async(t,it,op)=>{ if(boom&&t==='ag_dec') throw new Error('сбой хранилища'); return st.put(t,it,op); };
  const H=await serve({store:o, cfg:{agent:{on:true, out:true, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6, errRub:0.07}}}); try{
    const [s]=await H.enroll(1); boom=true;
    const r=await H.http(s,'POST','/api/agent/turn',{task:{id:'perp',seed:1001}, k:2, text:'Как начать?'}); assert.equal(r.status,503,r.raw);
    const rl=(await st.scan('ratelimit',x=>/^agrubm\|/.test(x.id))); assert.ok(rl.length&&rl[0].n>0,'₽ списаны в потолок');
    const td=(await st.query('ag_ix','tday|'+new Date(H.c.clock.t).toISOString().slice(0,10).replace(/-/g,''))); assert.ok(td.some(x=>x.err===1&&x.rub>0),'в сводке дня ошибка с ₽'); }finally{ await H.close(); } });
