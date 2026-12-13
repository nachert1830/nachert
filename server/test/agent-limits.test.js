/* Мармелад-2: лимиты и учёт — сверки на вариант, квоты строк /ev и /out, общий лимит ходов, доля ученика в награде, забвение отметок нормы. Быстрые. */
'use strict';
const test=require('node:test'), assert=require('node:assert');
const {memoryStore}=require('../lib/store/memory');
const RT=require('../lib/agent/runtime'), FK=require('../lib/agent/runtime/fake'), LG=require('../lib/agent/runtime/ledger'), TT=require('../lib/rk3/tutor');
const R=require('../lib/agent/route'), E=require('./agent-e2e-harness');
const {createPolicy}=require('../lib/agent/policy'), EV=require('../lib/agent/learner/events'), KG=require('../lib/agent/kg'), X=require('../lib/agent/experience');
const EN=require('../lib/agent/coach/engage'), PV=require('../lib/agent/privacy');
const T0=Date.parse('2026-10-01T10:00:00Z'), DAY=864e5, TASK={id:'perp', seed:1001};
const cfgOf=o=>Object.assign(R.fromEnv({AGENT_V2:'1', AGENT_BREAKER:'off'}),{perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6},o||{});

test('сверки ответа считаются на вариант целиком, а не на шаг', async()=>{
  const store=memoryStore(), rt=RT.create({env:{}, route:'template', models:{reader:FK.reader('rules'), planner:FK.planner('tools')}, store, now:()=>T0});
  const C=TT.taskOf(TASK), seen=new Set();
  for(let k=0;k<C.q.steps.length;k++) for(let d=0;d<4;d++){ const r=await rt.turn({task:TASK, C, k, mode:'try', text:'Проверь, правильно ли ответ '+(200+k*10+d), sid:'g1', attempted:true});
    if(r.trace.guess!=null&&!r.trace.oracle_blocked) seen.add(r.trace.guess); }
  assert.ok(C.q.steps.length>1);
  assert.ok(seen.size<=LG.DEF.GUESS,'разных сверок у одного ученика: '+seen.size);
});

test('/out и /ev: одинаковые строки в пачке — одна; строк в час — не больше квоты', async()=>{
  const H=await E.serve({cfg:{agent:cfgOf({evHour:60})}});
  try{ const [s]=await H.enroll(1), ans=+TT.taskOf(TASK).q.ans, row={e:'res', t:'perp', seed:1001, v:ans, h:0, src:1};
    const r1=await H.http(s,'POST','/api/agent/out',{ev:Array(50).fill(row)}); assert.equal(r1.status,200); assert.equal(r1.data.n,1);
    const rows=n=>Array.from({length:n},(_,i)=>({e:'res', t:'perp', seed:1001+i, ok:false, h:0, src:1}));
    assert.equal((await H.http(s,'POST','/api/agent/out',{ev:rows(50)})).status,200);
    assert.equal((await H.http(s,'POST','/api/agent/ev',{ev:rows(20)})).status,429,'квота строк общая для /out и /ev');
  } finally{ await H.close(); }
});

test('/turn: общий суточный лимит ходов на всех', async()=>{
  const H=await E.serve({cfg:{agent:cfgOf({perAll:2})}});
  try{ const [a,b]=await H.enroll(2), q={task:TASK, k:0, mode:'try', text:'Дай подсказку'};
    assert.equal((await H.http(a,'POST','/api/agent/turn',q)).status,200);
    assert.equal((await H.http(b,'POST','/api/agent/turn',q)).status,200);
    assert.equal((await H.http(a,'POST','/api/agent/turn',q)).status,429);
  } finally{ await H.close(); }
});

test('награда: один ученик за проход даёт политике не больше perSid наград', async()=>{
  let clock=T0; const now=()=>clock, store=memoryStore(), pol=createPolicy({store, seed:3, now}), J=EV.journal(store,now), REF='rk3:perp:2';
  for(const sid of ['big','small']) for(let i=0;i<(sid==='big'?8:2);i++){ const d=await pol.decide({kc:'concept:frontal', mode:'coach', attempted:true, allowed_depth:1, level:'mid'});
    await X.reward.link(store,{decision_id:d.decision_id, sid, ref:REF}); }
  for(const sid of ['big','small']){ clock=T0+2*DAY; await J.record({sid, ref:REF, kind:'attempt', t:clock, ok:1, check_id:'c'+sid},{qmatrix:KG.qmatrix}); }
  clock=T0+8*DAY; const out=await X.reward.run({store, policy:pol, now, qmatrix:KG.qmatrix, perSid:3});
  assert.equal(out.rewarded,5,'3 от big + 2 от small'); assert.equal(out.skipped.per_sid,5);
});

test('забвение снимает отметки ученика в статистике ошибок', async()=>{
  const store=memoryStore(), N=EN.createNorm({store, salt:'s1'});
  await N.record('u_forget',{kc:['a'], err:'e1'}); await N.record('u_keep',{kc:['a'], err:'e1'});
  await PV.forget(store,'u_forget',{now:T0, salt:'s1'});
  const rows=(await store.query('ag_ix','nrm|a')).map(x=>x.r).filter(r=>/^u\|/.test(r));
  const mine=EN.hash('s1|u_forget').toString(36), other=EN.hash('s1|u_keep').toString(36);
  assert.ok(!rows.some(r=>r.split('|')[1]===mine),'отметки забытого остались'); assert.ok(rows.some(r=>r.split('|')[1]===other));
});
