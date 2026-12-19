/* Угадывание шага как способ навигации (решение владельца 08.12, поздний вечер): i2-guess (90/10, защитная проверка),
   e18-think U1 — ГЛАВНОЕ, e20-why — ЗАПАСНОЕ; e19-explain — hold. Разбор — tools/lab/guess-ab.js.   node --test tests/u13.test.js */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), crypto=require('crypto');
const LAB=require('../lk/lib/lab.js'), LOCK=require('../server/lib/lab/prereg.lock.json'), GA=require('../tools/lab/guess-ab.js');
const IDS=['i2-guess','e18-think','e20-why'], asof=Date.parse('2026-12-16T00:00:00Z');
const lidOf=i=>crypto.createHash('sha256').update('g'+i).digest('hex').replace(/[^a-z0-9]/g,'').slice(0,16);
test('записи: старт 09.12, стоп 12.12, go — выпуск 08.12 (e20 — hold, пусто), по студенту, fmix, замок; i2 — 90/10; e19 — hold; ветви независимы', ()=>{
  for(const id of IDS){ const x=LAB.byId(id); assert.equal(x.start,'2026-12-09'); assert.equal(x.stop,'2026-12-12'); assert.ok('go' in x); assert.equal(x.go,id==='e20-why'?null:'2026-12-08T17:32:00Z','go — выпуск 08.12 17:32 UTC (PREREG §8); e20 — hold, go пусто'); assert.equal(x.unit,id==='e20-why'?'step':undefined,'e20 — монета на каждую ошибку');
    assert.equal(x.hash,'fmix'); assert.equal(x.ext,'tools/lab/guess-ab.js'); assert.ok(x.forecast); assert.ok(LOCK[id]&&LOCK[id].locked<=x.start);
    assert.equal(crypto.createHash('sha256').update(LAB.frozen(x)).digest('hex'),LOCK[id].sha); assert.equal(LAB.active(x,Date.parse('2026-12-10T10:00:00Z')),id!=='e20-why','10.12: i2 и e18 идут (go 08.12), e20 — hold');
    assert.equal(LAB.active(x,Date.parse('2026-12-13T10:00:00Z')),false,'после stop — не идёт'); }
  assert.deepEqual(LAB.byId('i2-guess').w,[1,9]); assert.ok(LAB.FROZEN.indexOf('w')>=0); assert.equal(LAB.byId('e19-explain').hold,'2026-12-08');
  assert.equal(LAB.byId('e18-think').primary,'gacc72'); assert.equal(LAB.byId('e20-why').primary,'gnext');
  let on=0, same=0, eon=0; const N=6000; for(let i=0;i<N;i++){ const l=lidOf(i), s20=LAB.stepArm(l,'e20-why','tasks',String(i%37),i%4); on+=LAB.arm(l,'i2-guess')==='on'?1:0;
    eon+=s20==='on'?1:0; same+=(LAB.arm(l,'e18-think')===s20)?1:0; }
  assert.ok(Math.abs(on/N-0.9)<0.02,'i2 on ≈ 90 %: '+on/N); assert.ok(Math.abs(eon/N-0.5)<0.03,'e20 по ошибке ≈ поровну'); assert.ok(Math.abs(same/N-0.5)<0.03,'e18 и e20 независимы: '+same/N);
  assert.equal(LAB.arms(lidOf(1),Date.parse('2026-12-10T10:00:00Z'))['e20-why'],undefined,'по моменту ошибки — не ветвь студента');
  assert.equal(require('../lk/lib/ab.js').armOf(lidOf(5),LAB.byId('i2-guess')),LAB.arm(lidOf(5),'i2-guess'),'разбор — та же формула с весами');
});
test('разбор: e18 и e20 находят эффект, без эффекта — нет; защитная проверка i2 и правило отката; --blind и --guard', ()=>{
  const go=IDS.map(id=>{ const x=LAB.byId(id), g=x.go; x.go='2026-12-09T00:00:00Z'; return [x,g]; });
  try{ const R=GA.analyze(GA.synth({students:1500,seed:2}),{asof,B:500});
    assert.ok(R.e18.lo>0,'e18 +7 п. п.'); assert.ok(R.e20.lo>0,'e20 +8 п. п. (по ошибке)'); assert.equal(R.e18.pHolm,R.e18.p); assert.equal(R.i2rollback,false);
    assert.ok(Math.abs(R.students.i2.on/(R.students.i2.on+R.students.i2.off)-0.9)<0.03);
    const Z=GA.analyze(GA.synth({students:600,seed:3,eff:{fin:[.6,.6],acc:[.55,.55],why:[.5,.5]}}),{asof,B:400}); assert.ok(Z.e18.p>0.01||Z.e20.p>0.01);
    const H=GA.analyze(GA.synth({students:1500,seed:4,eff:{fin:[.7,.4],acc:[.55,.55],why:[.5,.5]}}),{asof,guard:true}); assert.equal(H.i2rollback,true,'дошедших у on на 30 п. п. меньше — откат');
    assert.equal(H.e18,null,'--guard — без главных'); const B=GA.analyze(GA.synth({students:200,seed:5}),{asof,blind:true}); assert.equal(B.i2.length,0); assert.match(GA.markdown(B),/Слепой срез/);
  } finally{ go.forEach(([x,g])=>{ x.go=g; }); }
});
test('сервер: gs и stp/fin с m = sol принимаются; окно gs — до 12.12', ()=>{
  const {clean}=require('../server/lib/lab');
  assert.deepEqual(clean({e:'gs',sec:'tasks',id:'12',k:2,ok:true,ms:3400,sk:'hf',txt:'x'}),{e:'gs',sec:'tasks',id:'12',k:2,ok:1,ms:3400,sk:'hf'});
  assert.equal(clean({e:'gs',sec:'rk3',id:'perp',k:1,ok:1}),null,'не в РК3'); assert.equal(clean({e:'gs',sec:'tasks',id:'12'}),null,'без шага');
  assert.deepEqual(clean({e:'stp',t:'tasks:12',sd:'a',k:1,n:4,m:'sol'}),{e:'stp',t:'tasks:12',sd:'a',k:1,n:4,m:'sol',h:0}); assert.deepEqual(clean({e:'fin',t:'rk2:p/x',sd:'a',n:4,m:'sol'}),{e:'fin',t:'rk2:p/x',sd:'a',n:4,m:'sol'});
  assert.equal(clean({e:'stp',t:'perp',sd:'a',k:1,n:4,m:'sol'}),null);
  /* сервер пишет ветвь ошибки e20 (sa) — только у неверного угадывания и только пока e20 идёт */
  assert.ok(require('fs').readFileSync(require('path').join(__dirname,'..','server','lib','lab','index.js'),'utf8').includes("x.e==='gs'&&!x.ok&&on20) x.sa=LAB.stepArm(lid,X20.id,x.sec,x.id,x.k)"));
  assert.ok(LAB.measuring('gs',Date.parse('2026-12-12T20:00:00Z'))); assert.ok(!LAB.measuring('gs',Date.parse('2026-12-13T01:00:00Z')),'после 12.12 — нет');
});

test('19.12: e20 на hold — разбор помечает сравнение как A/A; e18 ниже minN — «мало данных», без вывода', ()=>{
  const R=GA.analyze(GA.synth({students:300,seed:5}),{asof,B:200});
  assert.equal(R.e20.hold,!!LAB.byId('e20-why').hold); assert.ok(LAB.byId('e20-why').hold,'e20 — hold с 08.12');
  assert.match(GA.markdown(R),/A\/A/);
  assert.ok(R.e18.students.off<LAB.byId('e18-think').minN&&R.e18.few===true,'300 студентов: в ветви e18 < 150 с угадываниями');
  assert.match(GA.markdown(R),/мало данных/);
  const Big=GA.analyze(GA.synth({students:900,seed:1}),{asof,B:200}); assert.equal(Big.e18.few,Math.min(Big.e18.students.off,Big.e18.students.on)<150);
});
