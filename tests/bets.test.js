/* Ставки BETS (08.12, решение владельца): e15-dzstuck, e16-dzq, e17-dzplan — записи (lk/lib/lab.js) и разбор tools/lab/bets-ab.js.
   node --test tests/bets.test.js */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), crypto=require('crypto');
const LAB=require('../lk/lib/lab.js'), LOCK=require('../server/lib/lab/prereg.lock.json'), BA=require('../tools/lab/bets-ab.js');
const IDS=['e15-dzstuck','e16-dzq','e17-dzplan'], asof=Date.parse('2026-12-16T00:00:00Z');
test('записи: старт 08.12, стоп 13.12, go пусто до выпуска, fmix, прогноз, Холм BETS, правило вреда, замок до старта', ()=>{
  for(const id of IDS){ const x=LAB.byId(id); assert.ok(x,id); assert.equal(x.start,'2026-12-08'); assert.equal(x.stop,'2026-12-13'); assert.ok('go' in x&&!x.go,id+': go ставит руководитель');
    assert.equal(x.hash,'fmix'); assert.equal(x.ext,'tools/lab/bets-ab.js'); assert.ok(x.forecast&&/контроль|none/.test(x.forecast),id+': прогноз');
    assert.match(x.analysis,/BETS \(m = 3\)/); assert.match(x.decision,/≥ 30/); assert.match(x.decision,/10 п\. п\./);
    assert.ok(LAB.FROZEN.indexOf('forecast')>=0); assert.ok(LOCK[id]&&LOCK[id].locked<=x.start);
    assert.equal(crypto.createHash('sha256').update(LAB.frozen(x)).digest('hex'),LOCK[id].sha);
    assert.ok([x.primary].concat(x.secondary).every(m=>LAB.METRICS[m]),id+': метрики описаны'); }
  assert.deepEqual(BA.BETS.map(f=>f.join('.')),['e15-dzstuck.adv10','e16-dzq.fin','e17-dzplan.ret2']);
  assert.deepEqual(Object.keys(LAB.arms('abcdefghij012345',Date.parse('2026-12-10T10:00:00Z'))).filter(k=>/^e1[5-7]/.test(k)),[],'до выпуска (go пусто) — не идут');
  const X=IDS.map(id=>LAB.byId(id)); X.forEach(x=>{ x.go='2026-12-08T12:00:00Z'; });
  try{ const a=LAB.arms('abcdefghij012345',Date.parse('2026-12-10T10:00:00Z')); assert.ok(a['e15-dzstuck']&&a['e17-dzplan']); assert.equal(a['e16-dzq'],undefined,'по шагу — не ветвь студента');
    assert.equal(LAB.arms('abcdefghij012345',Date.parse('2026-12-08T11:00:00Z'))['e15-dzstuck'],undefined,'до момента go — нет'); } finally{ X.forEach(x=>{ x.go=null; }); }
  assert.equal(LAB.arms('abcdefghij012345',Date.parse('2026-12-14T10:00:00Z'))['e15-dzstuck'],undefined,'после 13.12 — нет');
  assert.deepEqual(LAB.byId('e16-dzq').arms,['none','next','why']); assert.equal(LAB.byId('e16-dzq').unit,'step');
  for(const e of ['dzstk','dzq','dzpl','dzout']) assert.ok(LAB.EVENTS.indexOf(e)>=0,e);
});
test('ветвь шага e16: детерминирована, три ветви ≈ поровну, независима от ветвей студента e15', ()=>{
  const n={none:0,next:0,why:0}; let same=0; const N=6000;
  for(let i=0;i<N;i++){ const l=crypto.createHash('sha256').update('b'+i).digest('hex').slice(0,16), s=LAB.stepArm(l,'e16-dzq','ng3:x9',(i*7).toString(36),i%3);
    n[s]++; same+=(s==='none')===(LAB.arm(l,'e15-dzstuck')==='off')?1:0; }
  for(const a in n) assert.ok(Math.abs(n[a]/N-1/3)<0.03,a+' '+n[a]/N); assert.ok(Math.abs(same/N-(1/3*1/2+2/3*1/2))<0.03,'независимость: '+same/N);
});
test('разбор: эффект находится, --blind — только объёмы, --guard — только ограничители, чужая ветвь шага отброшена', ()=>{
  const rows=BA.synth({students:1500,seed:2}), R=BA.analyze(rows,{asof,B:600});
  const m15=R.exps[0].metrics.find(m=>m.metric==='adv10'); assert.ok(m15.lo>0,'e15 adv10 +15 п. п.: '+m15.lo); assert.ok(m15.pHolm>=m15.p);
  const m16=R.exps[1].metrics.find(m=>m.metric==='fin'&&m.role==='главная'); assert.ok(m16.n1>m16.n0,'next ∪ why больше none');
  assert.ok(R.exps[2].metrics.find(m=>m.metric==='ret2').pHolm!=null);
  const B=BA.analyze(rows,{asof,blind:true}); assert.ok(B.exps.every(r=>!r.metrics.length)); assert.ok(B.exps[1].units.none>0); assert.match(BA.markdown(B),/Слепой срез/);
  const G=BA.analyze(rows,{asof,guard:true,B:200}); assert.deepEqual(G.exps.map(r=>[...new Set(r.metrics.map(m=>m.metric))].join()),['leave2','quit30','ret2any']);
  const bad=rows.map(x=>Object.assign({},x)), q=bad.find(x=>x.e==='dzq'); q.sa=q.sa==='none'?'why':'none';
  assert.equal(BA.analyze(bad,{asof,blind:true}).exps[1].armMismatch,1);
  let fp=0; for(let s=1;s<=20;s++){ const r=BA.analyze(BA.synth({students:300,seed:100+s,eff:{adv:[.6,.6],fin:[.7,.7],ret:[.2,.2]}}),{asof,B:300}); if(r.exps[0].metrics[0].p<0.05) fp++; }
  assert.ok(fp<=4,'без эффекта — ложных находок '+fp+' из 20');
});
