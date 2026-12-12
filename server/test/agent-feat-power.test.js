/* Мармелад-2: предрегистрированный критерий мощной проверки признаков (tools/agent/feat-power.js → PREREG, verdict).
   Критерий записан до прогона и не подкручивается: тест держит пороги и правило вердикта. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const path=require('path');
const FP=require(path.join(__dirname,'..','..','tools','agent','feat-power.js'));

test('предрегистрация: размер и пороги не меньше заданных и не сдвинуты', ()=>{
  const P=FP.PREREG;
  assert.ok(P.students>=200&&P.weeks>=8&&P.seeds>=20);
  assert.deepEqual([...P.hyps],['bastani','flat','worked','null']);
  assert.equal(P.noWorse,-0.01); assert.equal(P.better,0); assert.equal(P.alpha,0.05);
  assert.ok(Object.isFrozen(P));
});

test('критерий: «не хуже» = нижняя граница Δ экзамена > −0,01; «лучше» = > 0; иначе неясно или вредит', ()=>{
  const v=(lo,hi,sd)=>FP.verdict({lo, hi, sd:sd==null?0.01:sd, n:20});
  assert.equal(v(0.001,0.02).verdict,'лучше'); assert.ok(v(0.001,0.02).noWorse);
  assert.equal(v(-0.009,0.01).verdict,'не хуже'); assert.equal(v(-0.009,0.01).better,false);
  assert.equal(v(-0.01,0.01).verdict,'неясно','граница строгая');
  assert.equal(v(-0.05,-0.011).verdict,'вредит');
  assert.equal(v(-0.03,0.02).verdict,'неясно');
  /* сколько seed нужно для полуширины ±0,01: (1,96·sd/0,01)² */
  assert.equal(v(-0.03,0.02,0.02).needSeeds,Math.ceil(Math.pow(1.96*2,2)));
});

test('бутстрэп по seed: детерминирован, покрывает среднее, парные Δ', ()=>{
  const d=[0.01,0.02,-0.005,0.015,0.0,0.012,0.008,0.003,0.02,0.011];
  const a=FP.boot(d), b=FP.boot(d); assert.deepEqual(a,b);
  assert.ok(a.lo<a.mean&&a.mean<a.hi); assert.ok(Math.abs(a.mean-0.0094)<1e-9);
  const pairs=d.map((x,i)=>({hyp:'flat', seed:i+1, off:{exam_at:0.5, reward:0.5, exam_at_weak:0.4, exam_at_strong:0.6}, on:{exam_at:0.5+x, reward:0.5, exam_at_weak:0.4, exam_at_strong:0.6}}));
  const A=FP.analyze(pairs); assert.equal(A.flat.seeds,10); assert.ok(Math.abs(A.flat.dExam.mean-a.mean)<1e-12);
  assert.equal(A.flat.dReward.mean,0); assert.equal(A.flat.verdict.verdict,a.lo>0?'лучше':'не хуже');
  assert.match(FP.print(A),/flat \| 10 \|/);
});
