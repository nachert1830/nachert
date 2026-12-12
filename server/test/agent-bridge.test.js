/* Мармелад-2: мост лаборатория → ученик (server/lib/agent/bridge) — согласие, связь только вперёд, идемпотентность, отзыв;
   маршруты за флагом AGENT_BRIDGE; исходы ядра (/api/agent/ev) собираются без согласия и отзыв их не трогает. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const {club}=require('./helpers');
const BR=require('../lib/agent/bridge'), FE=require('../lib/agent/features'), FK=require('../lib/agent/runtime/fake');
const MIN=6e4, SEC=1e3;
const LID='abcdefgh12345678', LID2='zzzzzzzz12345678';
const C=BR.CONSENT;
const mk=()=>{ let t=Date.UTC(2026,11,12,10); const store=memoryStore(); const now=()=>t; return {store, now, tick:ms=>{ t+=ms; }, br:BR.create({store, now})}; };
const stp=(k,s)=>({e:'stp', t:'perp', sd:'1001', k, n:6, m:'try', s});

test('мост: без согласия ничего не пишет; согласие только на текущий текст и scope behavior', async()=>{
  const {store,br}=mk();
  const r=await br.ingest('u1',{lid:LID, bid:'b000001', ev:[stp(1,30)]});
  assert.deepEqual(r,{ok:true, consent:false, n:0, dup:0, skip:0});
  assert.equal((await store.scan('ag_ix')).length,0,'ни событий, ни ключей, ни связи');
  assert.equal((await br.sync('u1',[{id:'x#1', lid:LID, ts:Date.now(), e:'stp', t:'perp', sd:'1001', k:1, n:6, m:'try'}])).n,0);
  await assert.rejects(br.consent('u1',{ver:'old', scope:'behavior'}),{code:'consent_ver'});
  await assert.rejects(br.consent('u1',{ver:C.ver, scope:'all'}),{code:'consent_scope'});
  await assert.rejects(br.link('u1',LID),{code:'no_consent'});
  assert.equal((await br.status('u1')).on,false);
  const c=await br.consent('u1',{ver:C.ver, scope:'behavior'});
  assert.deepEqual(Object.keys(c).sort(),['at','scope','sid','ver']); assert.equal(c.scope,'behavior');
  const again=await br.consent('u1',{ver:C.ver, scope:'behavior'}); assert.equal(again.at,c.at,'повтор согласия — та же запись');
  assert.equal((await br.status('u1')).on,true);
  /* согласие без связи браузера — ingest отказывает (связь только явная) */
  await assert.rejects(br.ingest('u1',{lid:LID, bid:'b000001', ev:[stp(1,30)]}),{code:'not_linked'});
  assert.ok(typeof C.text==='string'&&C.text.length>50);
});

test('мост: отображение и серверная проверка — чужие поля и подделки отбрасываются, время серверное', async()=>{
  const {store,now,tick,br}=mk();
  await br.consent('u1',{ver:C.ver, scope:'behavior', lid:LID});
  const r=await br.ingest('u1',{lid:LID, bid:'b000001', ev:[
    stp(0), stp(1,40), stp(0,25),                                        /* шаг 0 → 1 (40 с на 0) → назад на 0 (25 с на 1) */
    {e:'gs', sec:'tasks', id:'n12', k:1, ok:true, ms:3000, evil:1},      /* угадывание: время до ответа + Δ ядра */
    {e:'res', t:'perp', sd:'1001', ok:true, h:2},
    {e:'stuck', t:'perp', sd:'1001', k:1, sig:'back'}, {e:'stuck', t:'perp', sd:'1001', k:1, a:'off'},
    {e:'dzstk', t:'ng1:perp', sd:'1001', k:2, sig:'idle'}, {e:'fade', t:'perp', sd:'1001', a:'go'},
    {e:'dzout', t:'ng1:perp', sd:'1001', k:2},
    {e:'nope'}, {e:'stp', t:'<script>', sd:'1', k:1, n:2, m:'try'}, {e:'stp', t:'perp', sd:'1001', k:9, n:3, m:'try'}]});
  assert.equal(r.consent,true); assert.equal(r.n,10); assert.equal(r.skip,3);
  const L=await br.list('u1'); assert.ok(L.every(u=>u.prov==='bridge'&&u.src==='site'&&u.at===now()&&u.h==='ui|u1'));
  assert.ok(L.every(u=>u.evil==null&&u.lid==null),'ни лишних полей, ни lid в событиях ученика');
  const leave=L.filter(u=>u.e==='ag_vis'&&u.why==='leave');
  assert.deepEqual(leave.map(u=>[u.k,u.ms]),[[0,40e3],[1,25e3]],'время — на ПРЕДЫДУЩЕМ шаге варианта');
  const steps=L.filter(u=>u.e==='ag_step'); assert.ok(steps.some(u=>u.k===0&&u.from===1),'откат назад');
  assert.ok(steps.some(u=>u.k===0&&u.from===1&&u.pos==='perp:1001:0'));
  assert.ok(L.some(u=>u.e==='ag_vis'&&u.why==='try'&&u.ms===3000&&u.pos==='tasks:n12:1'));
  assert.deepEqual(L.filter(u=>u.e==='ag_core').map(u=>[u.kind,u.ok,u.hn]),[['gs',1,undefined],['res',1,2]]);
  assert.deepEqual(L.filter(u=>u.e==='ag_offer').map(u=>u.a),['show','no'],'a: show / go / no (off → no)');
  assert.ok(L.some(u=>u.e==='ag_idle'&&u.ms===150e3)); assert.ok(L.some(u=>u.e==='ag_act'&&u.act==='lab_fade'&&u.a==='go'));
  assert.ok(L.some(u=>u.e==='ag_vis'&&u.why==='hide'));
  /* признаки видят события моста: два отката и скрытие → «уходит» */
  tick(MIN); await br.ingest('u1',{lid:LID, bid:'b000002', ev:[stp(1,10), stp(0,8)]});
  const F=FE.compute({ev:[], ui:await br.list('u1'), now:now(), cur:{pos:'perp:1001:0', ref:'x', kcs:[]}});
  assert.equal(F.leaving.back>=2,true); assert.equal(F.struggle,'leaving');
  assert.equal((await store.scan('ag_ev')).length,0,'мост не пишет исходы в модель ученика');
});

test('мост: идемпотентность — повтор пачки и строки не удваивает', async()=>{
  const {store,br,tick}=mk();
  await br.consent('u1',{ver:C.ver, scope:'behavior', lid:LID});
  const b={lid:LID, bid:'b000001', ev:[stp(0), stp(1,40)]};
  const a=await br.ingest('u1',b); tick(5*SEC); const a2=await br.ingest('u1',b);
  assert.equal(a.n,2); assert.equal(a2.n,0); assert.equal(a2.dup,2);
  const n=(await br.list('u1')).length; assert.equal(n,3);
  /* та же строка через sync дважды */
  const rows=[{id:'2026-12-12T10:00:10.000Z#aa0', lid:LID, ts:Date.UTC(2026,11,12,10,0,10), e:'stp', t:'perp', sd:'1001', k:2, n:6, m:'try', s:12}];
  assert.equal((await br.sync('u1',rows)).n,1); assert.equal((await br.sync('u1',rows)).dup,1);
  assert.equal((await br.list('u1')).length,n+2);
  /* новая пачка с теми же событиями — это новые события (другой bid) */
  assert.equal((await br.ingest('u1',Object.assign({},b,{bid:'b000003'}))).n,2);
});

test('мост: связь lid ↔ sid только вперёд и только одна', async()=>{
  const {br,tick,now}=mk(); const T0=now();
  const old={id:'old#1', lid:LID, ts:T0-MIN, e:'stp', t:'perp', sd:'1001', k:1, n:6, m:'try', s:30};
  await br.consent('u1',{ver:C.ver, scope:'behavior'}); tick(MIN); const l=await br.link('u1',LID); assert.equal(l.from,now());
  const fresh={id:'new#1', lid:LID, ts:now()+SEC, e:'stp', t:'perp', sd:'1001', k:2, n:6, m:'try', s:30};
  const mid={id:'mid#1', lid:LID, ts:T0+SEC, e:'stp', t:'perp', sd:'1001', k:3, n:6, m:'try', s:30};   /* после согласия, но до связи */
  const r=await br.sync('u1',[old,mid,fresh,{id:'o#2', lid:LID2, ts:now()+SEC, e:'stp', t:'perp', sd:'1', k:1, n:6, m:'try'}]);
  assert.equal(r.old,2,'анонимные записи до связи не связываются'); assert.equal(r.n,1);
  await br.consent('u2',{ver:C.ver, scope:'behavior'});
  await assert.rejects(br.link('u2',LID),{code:'lid_taken'});
  await assert.rejects(br.ingest('u2',{lid:LID, bid:'b000001', ev:[stp(1)]}),{code:'not_linked'});
});

test('мост: отзыв удаляет все поведенческие записи (события моста и шторки), связи и ключи; исходы ядра остаются; новое согласие — снова только вперёд', async()=>{
  const {store,br,tick,now}=mk(); const fe=FE.create({store, now});
  await br.consent('u1',{ver:C.ver, scope:'behavior', lid:LID});
  await br.ingest('u1',{lid:LID, bid:'b000001', ev:[stp(0), stp(1,40), {e:'res', t:'perp', sd:'1001', ok:true, h:0}]});
  await fe.record('u1',{e:'ag_open', t:'perp', seed:1001, k:1, src:'self'});            /* шторка агента — не мост */
  await store.put('ag_ev',{id:'u1|x', h:'u1', r:'x', sid:'u1', ref:'r', kind:'attempt', ok:1, prov:'browser-kernel', t:now()});
  const before=await br.list('u1'); assert.ok(before.length>0);
  tick(MIN); const rv=await br.revoke('u1'); assert.equal(rv.deleted,before.length+1,'и события моста, и событие шторки');
  assert.equal((await br.list('u1')).length,0);
  const ix=await store.scan('ag_ix');
  assert.equal(ix.filter(x=>/^(bkey|bpos|blid|bsid)\|/.test(x.h)).length,0,'ни связи, ни ключей повтора');
  assert.equal(ix.filter(x=>x.h==='ui|u1').length,0,'поведение без согласия не хранится: событие шторки тоже удалено');
  assert.equal((await store.scan('ag_ev')).length,1,'исход ядра остался');
  const c=ix.find(x=>x.h==='cons|u1'); assert.ok(c.revoked_at,'согласие помечено отозванным');
  assert.deepEqual(ix.filter(x=>x.h==='consl|u1').map(x=>x.what),['consent','revoke']);
  assert.equal((await br.status('u1')).on,false);
  assert.equal((await br.ingest('u1',{lid:LID, bid:'b000009', ev:[stp(2,5)]})).consent,false);
  /* повтор старой пачки после нового согласия — снова пишется (ключи удалены), но только с новым временем */
  tick(MIN); await br.consent('u1',{ver:C.ver, scope:'behavior', lid:LID});
  const r=await br.sync('u1',[{id:'a#1', lid:LID, ts:now()-30*SEC, e:'stp', t:'perp', sd:'1001', k:2, n:6, m:'try'}]);
  assert.equal(r.old,1,'записи между отзывом и новым согласием не связываются');
});

test('мост: map — чистое отображение (как tools/agent/features-offline.js)', ()=>{
  const m=BR.map({e:'stp', t:'perp', sd:'1001', k:2, n:5, m:'try', s:12},()=>1);
  assert.deepEqual(m.ev,[{t:'perp', seed:1001, k:1, e:'ag_vis', why:'leave', ms:12e3},{t:'perp', seed:1001, k:2, e:'ag_step', from:1}]);
  assert.deepEqual(m.pos,{key:'perp|1001', k:2});
  assert.equal(BR.seedOf('x7'),'x7'); assert.equal(BR.seedOf('99999999999'),'99999999999');
  assert.deepEqual(BR.map({e:'visit', pg:'rk3'}).ev,[]);
  assert.deepEqual(BR.map({e:'dzq', t:'ng1:perp', sd:'1', k:1, q:'why', a:'pick', ok:1}).ev,[]);
});

/* ── маршруты ── */
const models=()=>({reader:FK.reader(), planner:FK.planner()});
test('маршрут моста: без AGENT_BRIDGE маршрутов нет; с ним — согласие, приём, отзыв; исход ядра без согласия пишется как раньше', async()=>{
  const st0=memoryStore(); const c0=club({store:st0, agentModels:models(), cfg:{agent:{on:true}}});
  await c0.login('1000001','Владелец',{who:'o'});
  assert.equal((await c0.call('GET','/api/agent/consent',undefined,{as:'o'})).status,404);
  assert.equal((await c0.call('POST','/api/agent/bridge',{lid:LID, bid:'b000001', ev:[]},{as:'o'})).status,404);

  const st=memoryStore(); const c=club({store:st, agentModels:models(), cfg:{agent:{on:true, bridge:true}}});
  await c.login('1000001','Владелец',{who:'o'}); const uid=(await st.scan('users'))[0].id;
  assert.equal((await c.call('GET','/api/agent/consent',undefined,{anon:true,as:'anon'})).status>=400,true);
  const s0=await c.call('GET','/api/agent/consent',undefined,{as:'o'}); assert.equal(s0.status,200); assert.equal(s0.data.on,false); assert.equal(s0.data.cur,C.ver); assert.ok(s0.data.text);
  /* без согласия: мост — ничего; исход ядра через /api/agent/ev — пишется, как и раньше */
  const b0=await c.call('POST','/api/agent/bridge',{lid:LID, bid:'b000001', ev:[stp(0), stp(1,30)]},{as:'o'});
  assert.equal(b0.status,200); assert.equal(b0.data.consent,false); assert.equal(b0.data.n,0);
  const ev=await c.call('POST','/api/agent/ev',{ev:[{e:'res', t:'perp', ok:true, h:0}]},{as:'o'}); assert.equal(ev.data.n,1);
  const core0=(await st.scan('ag_ev')).filter(e=>e.sid===String(uid)); assert.equal(core0.length,1,'исход ядра без согласия');
  assert.equal((await c.call('POST','/api/agent/consent',{ver:'old', scope:'behavior'},{as:'o'})).status,400);
  const ok=await c.call('POST','/api/agent/consent',{ver:C.ver, scope:'behavior', lid:LID},{as:'o'}); assert.equal(ok.status,200); assert.equal(ok.data.consent.ver,C.ver);
  const b1=await c.call('POST','/api/agent/bridge',{lid:LID, bid:'b000001', ev:[stp(0), stp(1,30)]},{as:'o'}); assert.equal(b1.data.n,2);
  const b2=await c.call('POST','/api/agent/bridge',{lid:LID, bid:'b000001', ev:[stp(0), stp(1,30)]},{as:'o'}); assert.equal(b2.data.dup,2);
  const ui=(await st.scan('ag_ix')).filter(x=>x.h==='ui|'+uid&&x.prov==='bridge'); assert.equal(ui.length,3);
  assert.ok(ui.find(u=>u.e==='ag_vis').ref,'шаг графа найден (ref)');
  /* второй аккаунт не может забрать тот же браузер */
  const inv=await c.invite('o'); await c.login('1000002','Студент',{who:'s', invite:inv});
  assert.equal((await c.call('POST','/api/agent/consent',{ver:C.ver, scope:'behavior', lid:LID},{as:'s'})).status,409);
  const rv=await c.call('POST','/api/agent/consent/revoke',{},{as:'o'}); assert.equal(rv.status,200); assert.equal(rv.data.deleted,3);
  assert.equal((await st.scan('ag_ix')).filter(x=>x.prov==='bridge').length,0);
  assert.equal((await st.scan('ag_ev')).filter(e=>e.sid===String(uid)).length,1,'исход ядра после отзыва остался');
  assert.equal((await c.call('GET','/api/agent/consent',undefined,{as:'o'})).data.on,false);
});
