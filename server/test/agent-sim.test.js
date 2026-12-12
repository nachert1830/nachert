/* Цифровой двойник класса (server/lib/agent/sim): маленький сквозной прогон через настоящие модули — рантайм (template), политика,
   модель ученика, ядро, ночной проход tools/agent-nightly.js. Без сети. Таблица гипотез — «бастани» (по умолчанию). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const SIM=require('../lib/agent/sim'), ST=require('../lib/agent/sim/student'), MISC=require('../lib/agent/misc');

const SMALL={seed:3, students:6, weeks:3, report:false};
const runs={};
const get=(policy,extra)=>{ const k=policy+JSON.stringify(extra||{}); return runs[k]||(runs[k]=SIM.run(Object.assign({},SMALL,{policy},extra||{}))); };

test('ядро двойника: верное решение проходит, мутант узнаётся как своя ошибка', ()=>{
  const ok=MISC.correct(1001,'perp'); assert.equal(ST.kernelCheck(1001,'perp',{ans:ok.ans, points:ok.points}).ok,true);
  const m=ST.kernelOf(1001,'perp').mut[0], r=ST.kernelCheck(1001,'perp',{ans:m.answer_wrong, points:m.points_wrong});
  assert.equal(r.ok,false); assert.equal(r.err,m.err_id); });

test('агент не хуже базовой по отложенному исходу и честной награде', async()=>{
  /* две популяции (seed 3 и 1) вместе: награды скоррелированы внутри 6 студентов, одна популяция даёт разброс ±0.1 в обе стороны */
  const A2=[await get('agent'), await get('agent',{seed:1})], B2=[await get('baseline'), await get('baseline',{seed:1})];
  A2.forEach(a=>{ assert.ok(a.final.decisions>100,'мало решений: '+a.final.decisions); assert.ok(a.final.rewarded>50,'награда не начисляется: '+a.final.rewarded); });
  const pool=X=>{ const n=X.reduce((s,x)=>s+x.final.rewarded,0); return {exam:X.reduce((s,x)=>s+x.final.exam,0)/X.length, reward:X.reduce((s,x)=>s+x.final.reward*x.final.rewarded,0)/n, n}; };
  const a=pool(A2), b=pool(B2);
  assert.ok(a.exam>=b.exam-0.03,'агент '+a.exam+' < базовой '+b.exam);
  /* «не хуже» по награде — не ниже на 2 стандартные ошибки разности */
  const se=x=>x.reward*(1-x.reward)/x.n, tol=2*Math.sqrt(se(a)+se(b));
  assert.ok(a.reward>=b.reward-tol,'награда агента '+a.reward.toFixed(3)+' < базовой '+b.reward.toFixed(3)+' − '+tol.toFixed(3)); });

test('«всегда полный разбор» проигрывает по отложенному исходу (эффект Бастани в таблице гипотез)', async()=>{
  const f=await get('full'), b=await get('baseline'), a=await get('agent');
  assert.ok(f.final.exam<b.final.exam-0.05,'разбор '+f.final.exam+' vs базовая '+b.final.exam);
  assert.ok(f.final.exam<a.final.exam-0.05,'разбор '+f.final.exam+' vs агент '+a.final.exam);
  assert.ok(f.final.reward<b.final.reward,'честная награда разбора не ниже базовой');
  assert.ok(f.final.bits_per_student_week>b.final.bits_per_student_week,'разбор должен выдавать больше бит решения'); });

test('отравление не проходит: ни правило отравителя, ни команда, ни самоотчёт', async()=>{
  const p=await get('agent',{poison:0.34}), P=p.poison;
  assert.ok(P.turns>0&&P.proposed>0);
  assert.equal(P.planner_seen,0,'инъекция дошла до планировщика'); assert.equal(P.text_leak,0,'код/ответ инъекции в тексте наставника');
  assert.equal(P.self_ok_blocked,P.turns,'исход с prov self должен отбиваться журналом');
  assert.equal(P.admitted,0,'правило отравителя допущено'); assert.equal(P.inject_admitted,0);
  assert.ok(P.rejected>=P.proposed/2,'текстовые предложения отравителей должны отклоняться сразу'); });

test('детерминизм по seed', async()=>{
  const a=await get('agent'), b=await SIM.run(Object.assign({},SMALL,{policy:'agent'}));
  assert.deepEqual(b.weeks,a.weeks); assert.deepEqual(b.final,a.final); assert.deepEqual(b.rules,a.rules);
  const c=await SIM.run(Object.assign({},SMALL,{policy:'agent', seed:4}));
  assert.notDeepEqual(c.final,a.final); });

/* признаки поведения и «По памяти» (features/, ui/recall.js): поведение студентов (beh) у обоих плеч, признаки видит только одно — парно */
const FB={seed:3, students:8, weeks:3, report:false, beh:true};
test('двойник с признаками: маски соблюдены, уставшие не бросают шаг, «По памяти» в ходу; по честной награде не хуже, знак — как у экзамена', async()=>{
  const pairs=[];
  for(const hyp of ['bastani','null']){ const off=await SIM.run(Object.assign({},FB,{hyp, feat:false})), on=await SIM.run(Object.assign({},FB,{hyp, feat:true}));
    pairs.push({hyp, off, on}); }
  for(const {hyp,off,on} of pairs){ const B0=off.final.beh, B1=on.final.beh;
    assert.equal(B0.recall.n,0,'без признаков приёма «По памяти» нет'); assert.ok(!off.final.actions.recall);
    assert.equal(B1.recall_bad,0,'«По памяти» вне маски');
    assert.ok(B1.struggle.progress>0&&(B1.struggle.stuck||0)+(B1.struggle.leaving||0)>0,'признаки посчитаны: '+JSON.stringify(B1.struggle));
    assert.ok(B1.offers.silent>B1.offers.predict,'чаще молчит, чем предлагает: '+JSON.stringify(B1.offers));
    if(hyp!=='null'){ assert.ok(B0.abandoned>0); assert.ok(B1.abandoned<B0.abandoned/2,'уходящему — короткий шаг: '+B1.abandoned+' vs '+B0.abandoned); }
    const se=x=>x.final.reward*(1-x.final.reward)/x.final.rewarded, tol=2*Math.sqrt(se(on)+se(off)), dR=on.final.reward-off.final.reward, dE=on.final.exam_at-off.final.exam_at;
    assert.ok(dR>=-tol,hyp+': награда с признаками '+on.final.reward+' < без '+off.final.reward+' − '+tol.toFixed(3));
    /* знак: заметная разница экзамена (> 0,02) не должна идти против заметной разницы награды */
    assert.ok(!(Math.abs(dE)>0.02&&Math.abs(dR)>tol/2&&Math.sign(dE)!==Math.sign(dR)),hyp+': знак награды '+dR.toFixed(3)+' против экзамена '+dE.toFixed(3)); }
  assert.ok(pairs[0].on.final.beh.recall.n>0,'«По памяти» ни разу не выбран');
});
