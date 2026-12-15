/* Аудит п.14: выключатель вреда — единица анализа ученик (не «ученик-день»), поправка на повторные ночные проверки. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const R=require('../lib/agent/route'), SF=require('../lib/agent/safety'), AS=require('../lib/agent/store'), LR=require('../lib/agent/learner'), KG=require('../lib/agent/kg');
const N=require('../../tools/agent-nightly');
const {memoryStore}=require('../lib/store/memory');
const BK=SF.breaker, DAY=864e5;

test('поправка на повторные проверки: слабый эффект не срабатывает на 1,645, но порог растёт с числом взглядов',()=>{
  assert.ok(Math.abs(BK.normInv(0.975)-1.95996)<1e-4); assert.ok(Math.abs(BK.zSeq({alpha:0.05,looks:30},1)-BK.normInv(1-0.05/30))<1e-9);
  assert.ok(BK.zSeq({alpha:0.05,looks:30},1)>2.9,'на 30 взглядов z ≈ 2,94'); assert.ok(BK.zSeq({alpha:0.05,looks:30},60)>BK.zSeq({alpha:0.05,looks:30},30),'после 30 взглядов — строже'); });
test('K.window: эффект, проходящий одиночный Уэлч (z = 1,645), при последовательных проверках не срабатывает; сильный — срабатывает',async()=>{
  const mk=m=>({n:200,s:200*m,q:200*(m*m+0.25)});
  const st=memoryStore(null), K=BK.create({store:st,P:{minN:60}}); await K.on('a'); await K.window('a',mk(0.48),mk(0.60)); const r=await K.check('a');
  assert.equal(r.tripped,false,'Δ=−0,12 при n=200: не вред с поправкой на 30 проверок: '+JSON.stringify(r));
  const L=BK.create({store:memoryStore(null),P:{minN:60}}); await L.on('b'); await L.window('b',mk(0.30),mk(0.60)); assert.equal((await L.check('b')).tripped,true,'Δ=−0,30 — вред'); });

test('ночной проход: ученик с исходами в нескольких днях — одно наблюдение (кластер), а не по числу дней',async()=>{
  const st=memoryStore(null), cfg=Object.assign(R.fromEnv({AGENT_V2:'1',AGENT_SHARE:'100',AGENT_HOLD:'30',AGENT_SAFETY:'blackbox'}),{perHour:1e6}), t0=Date.UTC(2026,11,1), now=t0+10*DAY+2*3600e3;
  const L=LR.create({store:st, now:()=>now, qmatrix:KG.qmatrix, prerequisites:KG.kcPrerequisites, kcs:KG.kcs(), errorsOf:KG.errorsOf, activity:false});
  const sids=[]; for(let i=0;sids.length<8&&i<400;i++){ const s='u'+i; sids.push(s); }
  for(const sid of sids){ for(let d=0;d<6;d++){ const t=t0+d*DAY+3600e3;
      await L.record({sid, ref:'rk3:perp:ans', kind:'attempt', ok:d%2, assist:0, t, check_id:'sv:'+sid+d, prov:'kernel'});
      await st.put(AS.IX,{h:'lact|'+new Date(t).toISOString().slice(0,10).replace(/-/g,''), r:sid, t}); } }
  const r=await N.breakerNight({store:st, now, cfg, P:{minN:2}});
  assert.equal(r.obs.on+r.obs.hold,sids.length,'наблюдений ровно по числу учеников, а не ученико-дней: '+JSON.stringify(r.obs)); });
