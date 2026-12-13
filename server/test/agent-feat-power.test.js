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

/* выключатель частей признаков (features/ → OFF; AGENT_FEAT_OFF; sim featOff) — для поиска вредящего признака без смены критерия */
test('выключатель признаков: маски, «По памяти» и дробление ячеек выключаются по отдельности', ()=>{
  const FE=require('../lib/agent/features'), A=require('../lib/agent/policy/actions'), T=require('../lib/agent/policy/ts');
  const F={feat:1, struggle:'leaving', gaming:{on:true}, fatigue:{on:false}, calib:{over:null}, kc_n:5, gap_days:2, pace:null, last_action:null, hint_open:false, size:{pref:null}};
  assert.equal(FE.ctxOf(F).feat_off,undefined,'по умолчанию ничего не выключено');
  assert.deepEqual(FE.ctxOf(F,['gaming','zzz']).feat_off,['gaming'],'неизвестное отбрасывается');
  const ctx=Object.assign({mode:'coach', attempted:true, allowed_depth:3, level:'high', p_mastery:0.8}, FE.ctxOf(F));
  const full=A.get('hint_full'), long=A.ids().map(A.get).find(a=>a.long);
  assert.equal(A.featWhy(full,ctx),'прокликивает'); assert.ok(A.featWhy(long,ctx));
  const off=Object.assign({},ctx,{feat_off:['gaming','leave']}); assert.equal(A.featWhy(full,off),null); assert.equal(A.featWhy(long,off),null);
  const rc=Object.assign({},ctx,{struggle:'progress', gaming:false});
  assert.equal(A.why('recall',rc),null); assert.equal(A.why('recall',Object.assign({},rc,{feat_off:['recall']})),'выключен');
  assert.notEqual(T.cellId('none',3,ctx),T.cellId('none',3,Object.assign({},ctx,{feat_off:['cell']})));
  assert.equal(T.cellId('none',3,Object.assign({},ctx,{feat_off:['cell']})),T.cellId('none',3,Object.assign({},ctx,{struggle:'progress', gaming:false})));
  assert.deepEqual(FE.create({store:require('../lib/store/memory').memoryStore(), off:['recall','x']}).off,['recall']);
});
