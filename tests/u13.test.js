/* U1 «Сначала подумай» (e18-think) и U3 «Объясни себе» (e19-explain) — весь сайт, ветвь по студенту (решение владельца 08.12, вечер).
   node --test tests/u13.test.js */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), crypto=require('crypto');
const LAB=require('../lk/lib/lab.js'), AB=require('../lk/lib/ab.js'), LOCK=require('../server/lib/lab/prereg.lock.json');
const IDS=['e18-think','e19-explain'], HOUR=3600e3;
const lidOf=i=>crypto.createHash('sha256').update('u'+i).digest('hex').replace(/[^a-z0-9]/g,'').slice(0,16);
test('записи: старт 09.12, go пусто, по студенту (без unit), fmix, back48, семьи U1 и U3 (m = 1), правило вреда, замок; ветви независимы', ()=>{
  for(const id of IDS){ const x=LAB.byId(id); assert.equal(x.start,'2026-12-09'); assert.ok('go' in x&&!x.go); assert.equal(x.unit,undefined); assert.equal(x.hash,'fmix');
    assert.equal(x.primary,'back48'); assert.ok(x.forecast); assert.match(x.decision,/next_s/); assert.match(x.analysis,/m = 1/);
    assert.ok(LOCK[id]&&LOCK[id].locked<=x.start); assert.equal(crypto.createHash('sha256').update(LAB.frozen(x)).digest('hex'),LOCK[id].sha);
    assert.equal(LAB.active(x,Date.parse('2026-12-10T10:00:00Z')),false,'до выпуска (go пусто) — не идёт'); }
  assert.deepEqual(AB.U1,[['e18-think','back48']]); assert.deepEqual(AB.U3,[['e19-explain','back48']]);
  let same=0; const N=4000; for(let i=0;i<N;i++){ const l=lidOf(i); same+=(LAB.arm(l,'e18-think')===LAB.arm(l,'e19-explain'))?1:0; } assert.ok(Math.abs(same/N-0.5)<0.03,'независимость: '+same/N);
});
test('разбор по событиям B0: back48 находит эффект, next_s — ограничитель; --blind — без исходов', ()=>{
  const rows=[], T0=Date.parse('2026-12-10T08:00:00Z'), asof=Date.parse('2026-12-16T00:00:00Z');
  for(let i=0;i<2000;i++){ const lid=lidOf(i), arms={'e18-think':LAB.arm(lid,'e18-think'),'e19-explain':LAB.arm(lid,'e19-explain')}, ts=T0+i*60e3, r=((i*7919)%1000)/1000;
    const put=(e,t,o)=>rows.push(Object.assign({lid,e,ts:t,arms},o)); put('open',ts,{sec:'tasks',id:String(i%40)}); if(r<0.5) put('next',ts+5*60e3,{sec:'tasks',id:String(i%40+1)});
    if(r<(arms['e18-think']==='on'?0.25:0.15)) put('open',ts+30*HOUR,{sec:'tasks',id:String(i%40)}); }
  const go=IDS.map(id=>{ const x=AB.EXPS.find(y=>y.id===id); const g=x.go; x.go='2026-12-10T00:00:00Z'; return [x,g]; });
  try{ const R=AB.analyzeAll(rows,{asof}), e18=R.exps.find(x=>x.id==='e18-think'), b=e18.metrics.find(m=>m.metric==='back48');
    assert.ok(b.diff.lo>0,'+10 п. п. находится'); assert.equal(b.pHolm,b.p,'семья из одной проверки'); assert.equal(b.role,'первичная');
    const e19=R.exps.find(x=>x.id==='e19-explain').metrics.find(m=>m.metric==='back48'); assert.ok(e19.p>0.01,'у U3 эффекта нет');
    assert.deepEqual(AB.analyzeAll(rows,{asof,guard:true}).exps.find(x=>x.id==='e18-think').metrics.map(m=>m.metric),['next_s']);
    assert.equal(AB.analyzeAll(rows,{asof,blind:true}).exps.find(x=>x.id==='e18-think').metrics.length,0);
  } finally{ go.forEach(([x,g])=>{ x.go=g; }); }
});
