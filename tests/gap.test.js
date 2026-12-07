/* «Почему так? Подробнее» (lk/lib/gap.js): цепочка элементарных действий для точек шага РК3, каждое звено проверено ядром.
   node --test tests/gap.test.js — покрытие на 11 темах × 20 вариантов, мутации (сдвиг точки → цепочка не подтверждается), без «заглядывания вперёд». */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const GAP=require('../lk/lib/gap.js'), SAP=require('../lk/lib/sap.js'), GEN=require('../server/lib/rk3/gen');
const tasks=()=>{ const L=[]; for(const T of GEN.TOPICS) for(let s=1;s<=20;s++){ try{ L.push(GEN.make(T.id,s,s%2===0)); }catch(e){} } return L; };
test('GAP: perp — D′ = a′ ∩ 1′2′, D″ — по линии связи; всё проверено ядром', ()=>{
  const q=GEN.make('perp',3,false), R=GAP.plan(q,2), t=GAP.text(R);
  assert.match(t,/Проводим прямую через 1′ и 2′/); assert.match(t,/D′ — на пересечении: a′ и прямая 1′2′/); assert.match(t,/Из D′ проводим линию связи/); assert.match(t,/✓ проверено ядром/);
});
test('GAP: покрытие и честность — сертифицированных ≥ 50 %, у остальных причина; показ — только объекты шагов ≤ k', ()=>{
  let tot=0, cert=0; for(const q of tasks()){ const reg=SAP.registryRk3(q);
    for(let k=0;k<q.steps.length;k++){ const R=GAP.plan(q,k);
      for(const o of R.points){ tot++; if(o.certified){ cert++; assert.ok(o.plan.length&&o.plan.every(x=>x.ok)); } else assert.ok(['on','by_table','check'].includes(o.reason),o.reason); }
      const v=SAP.validate(R.seq,reg,k); assert.equal(v.dropped.filter(d=>/закрыт/.test(d.why)).length,0,'план заглянул вперёд: '+JSON.stringify(v.dropped)); } }
  assert.ok(tot>1000,tot); assert.ok(cert/tot>=0.5,'покрытие '+cert+'/'+tot);
});
test('GAP: мутации — точка сдвинута на 1 единицу чертежа → цепочка не подтверждается (100 %)', ()=>{
  let n=0, caught=0; for(const q of tasks().slice(0,60)){ for(let k=0;k<q.steps.length;k++){ const R=GAP.plan(q,k);
    for(const o of R.points.filter(o=>o.certified)){ const m=JSON.parse(JSON.stringify(q)); let hit=false;
      m.steps[k].it.forEach(it=>{ if(!hit&&it.t==='pt'&&String(it.l).trim()===o.name){ it.at=[it.at[0]+0.7,it.at[1]+0.7]; hit=true; } }); if(!hit) continue;
      n++; const R2=GAP.plan(m,k); if(!R2.points.some(x=>x.certified&&(x.name===o.name||x.plan.some(z=>z.out===o.name)))) caught++; } } }
  assert.ok(n>100,n); assert.equal(caught,n,'пойманы не все мутации: '+caught+'/'+n);
});
