/* Ставки BETS (08.12, решение владельца): e15-dzstuck, e16-dzq, e17-dzplan — записи (lk/lib/lab.js) и разбор tools/lab/bets-ab.js.
   node --test tests/bets.test.js */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), crypto=require('crypto');
const LAB=require('../lk/lib/lab.js'), LOCK=require('../server/lib/lab/prereg.lock.json'), BA=require('../tools/lab/bets-ab.js');
const IDS=['e15-dzstuck','e16-dzq','e17-dzplan'], asof=Date.parse('2026-12-16T00:00:00Z');
test('записи: старт 08.12, стоп 13.12, go пусто до выпуска, fmix, прогноз, Холм BETS, правило вреда, замок до старта', ()=>{
  for(const id of IDS){ const x=LAB.byId(id); assert.ok(x,id); assert.equal(x.start,'2026-12-08'); assert.equal(x.stop,'2026-12-13'); assert.ok('go' in x&&!x.go,id+': go ставит руководитель');
    assert.equal(x.hash,'fmix'); assert.equal(x.ext,'tools/lab/bets-ab.js'); assert.ok(x.forecast&&/контроль|none/.test(x.forecast),id+': прогноз');
    assert.match(x.analysis,id==='e16-dzq'?/GUESS \(m = 1\)[\s\S]*EXPLAIN \(m = 1\)/:/BETS \(m = 2/); assert.match(x.decision,/≥ 30/); assert.match(x.decision,/10 п\. п\./);
    assert.ok(LAB.FROZEN.indexOf('forecast')>=0); assert.ok(LOCK[id]&&LOCK[id].locked<=x.start);
    assert.equal(crypto.createHash('sha256').update(LAB.frozen(x)).digest('hex'),LOCK[id].sha);
    assert.ok([x.primary].concat(x.secondary,x.backup||[]).every(m=>LAB.METRICS[m]),id+': метрики описаны'); }
  assert.deepEqual(BA.BETS.map(f=>f.join('.')),['e15-dzstuck.adv10','e17-dzplan.ret2']); assert.deepEqual(BA.SOLO,{GUESS:['e16-dzq','probe_next'],EXPLAIN:['e16-dzq','probe_why']});
  const X16=LAB.byId('e16-dzq'); assert.equal(X16.primary,'probe_next'); assert.equal(X16.backup,'probe_why'); assert.ok(LAB.FROZEN.indexOf('backup')>=0);
  assert.deepEqual(Object.keys(LAB.arms('abcdefghij012345',Date.parse('2026-12-10T10:00:00Z'))).filter(k=>/^e1[5-7]/.test(k)),[],'до выпуска (go пусто) — не идут');
  for(const id of IDS){ const x=LAB.byId(id); assert.equal(x.hold,'2026-12-08',id+': hold (решение владельца 08.12, вечер)'); assert.equal(LAB.active(x,Date.parse('2026-12-10T10:00:00Z')),false); }
  const X=IDS.map(id=>LAB.byId(id)), H=X.map(x=>x.hold); X.forEach(x=>{ x.go='2026-12-08T12:00:00Z'; delete x.hold; });
  try{ const a=LAB.arms('abcdefghij012345',Date.parse('2026-12-10T10:00:00Z')); assert.ok(a['e15-dzstuck']&&a['e17-dzplan']); assert.equal(a['e16-dzq'],undefined,'по шагу — не ветвь студента');
    assert.equal(LAB.arms('abcdefghij012345',Date.parse('2026-12-08T11:00:00Z'))['e15-dzstuck'],undefined,'до момента go — нет'); } finally{ X.forEach((x,i)=>{ x.go=null; x.hold=H[i]; }); }
  assert.equal(LAB.arms('abcdefghij012345',Date.parse('2026-12-14T10:00:00Z'))['e15-dzstuck'],undefined,'после 13.12 — нет');
  assert.deepEqual(LAB.byId('e16-dzq').arms,['none','next','why']); assert.equal(LAB.byId('e16-dzq').unit,'step');
  for(const e of ['dzstk','dzq','dzpl','dzout','dzt']) assert.ok(LAB.EVENTS.indexOf(e)>=0,e);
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
  const pn=R.exps[1].metrics.find(m=>m.metric==='probe_next'), pw=R.exps[1].metrics.find(m=>m.metric==='probe_why');
  assert.ok(pn.d>0.03,'главное: заложено +12 п. п. — '+pn.d); assert.equal(pn.pHolm,pn.p,'семья из одной проверки'); assert.equal(pn.family,'GUESS, m = 1'); assert.equal(pw.family,'EXPLAIN, m = 1');
  assert.ok(R.exps[1].probes.none>0&&R.exps[1].within.next.n1>0,'внутри варианта');
  assert.ok(R.exps[1].metrics.some(m=>m.metric==='probe_next_meet'&&m.role.startsWith('вторичная')),'перенос — вторичная');
  assert.ok(LAB.byId('e16-dzq').analysis.includes('delay (свечение наставника в начале следующего захода) НЕ делается'));
  assert.ok(R.exps[2].metrics.find(m=>m.metric==='ret2').pHolm!=null);
  const B=BA.analyze(rows,{asof,blind:true}); assert.ok(B.exps.every(r=>!r.metrics.length)); assert.ok(B.exps[1].units.none>0); assert.match(BA.markdown(B),/Слепой срез/);
  const G=BA.analyze(rows,{asof,guard:true,B:200}); assert.deepEqual(G.exps.map(r=>[...new Set(r.metrics.map(m=>m.metric))].join()),['leave2','quit30','ret2any']);
  const bad=rows.map(x=>Object.assign({},x)), q=bad.find(x=>x.e==='dzq'); q.sa=q.sa==='none'?'why':'none';
  assert.equal(BA.analyze(bad,{asof,blind:true}).exps[1].armMismatch,1);
  const bp=rows.map(x=>Object.assign({},x)), pr=bp.find(x=>x.e==='dzt'); pr.srca=pr.srca==='none'?'next':'none'; const pr2=bp.filter(x=>x.e==='dzt')[1]; delete pr2.src_t;
  const D=BA.analyze(bp,{asof,blind:true}).exps[1].probesDropped; assert.equal(D.mism,1,'чужая ветвь знакомства'); assert.equal(D.nosrc,1,'без шага знакомства');
  let fp=0; for(let s=1;s<=20;s++){ const r=BA.analyze(BA.synth({students:300,seed:100+s,eff:{adv:[.6,.6],fin:[.7,.7],ret:[.2,.2],probe:{none:.5,next:.5,why:.5},end:{none:.7,next:.7,why:.7}}}),{asof,B:300}); if(r.exps[0].metrics[0].p<0.05) fp++; }
  assert.ok(fp<=4,'без эффекта — ложных находок '+fp+' из 20');
});

test('метка приёма (lk/lib/priyom.js): по подписи шага, правило по порядку; варианты «Что здесь строим?» собираются; качество данных — без исходов', ()=>{
  const P=require('../lk/lib/priyom.js'), caps=require('./prep-caps.json');
  assert.equal(P.label('Горизонталь плоскости: h″ ∥ x, затем h′','t4',0),'hf'); assert.equal(P.label('K″ — по линии связи на h″','l7',1),'svz');
  assert.equal(P.label('Новая ось x₁ ⟂ h′ — плоскость станет проецирующей','t4',1),'zam'); assert.equal(P.label('Сфера с центром O соосна обеим поверхностям','x5',1),'sph');
  assert.equal(P.label('Точки линии найдены — соединяем по порядку','x7',0),'s:x7:0','без метки — свой приём шага'); assert.ok(P.own('s:x7:0'));
  const L=caps.map(c=>({cap:c.cap,sk:P.label(c.cap,c.topic,c.i)})); assert.ok(L.filter(x=>!P.own(x.sk)).length>=80,'метки у ≥ 80 из 100 шагов');
  const o=P.options(caps[0].cap,L[0].sk,L,'s1'); assert.equal(o.o.length,3); assert.equal(new Set(o.o).size,3); assert.equal(o.o[o.c],P.brief(caps[0].cap));
  assert.deepEqual(P.options(caps[0].cap,L[0].sk,L,'s1'),o,'детерминировано');
  /* инжа ig2–ig6: правила инжи по подписи, иначе по названию навыка */
  assert.equal(P.label('Половина вида и половина разреза','ig4:wb8',0),'ighalf'); assert.equal(P.label('Строим разрез А-А','ig3:wb6',1),'igcut');
  assert.equal(P.label('Шаг 2','ig2:wb1',1,'Построить вид слева по двум видам'),'igview'); assert.equal(P.label('Шаг 2','ig6:wb7',1,'Шар с отверстием-призмой'),'igcutout'); assert.equal(P.options('x','hf',[{cap:'y',sk:'hf'}],'s'),null);
  const Q=require('../tools/lab/quality.js'), rows=BA.synth({students:200,seed:3});
  const bot=Array.from({length:80},(_,i)=>({lid:'zzzzzzzzzzzzzzzz',e:'stp',t:'ng1:l7',sd:'b',k:i%3,n:3,m:'dz',ts:Date.parse('2026-12-10T10:00:00Z')+i*100}));
  const R=Q.check(rows.concat(bot,[rows[5]]));
  assert.deepEqual(R.bots,['zzzzzzzzzzzzzzzz']); assert.equal(R.botRows,80); assert.equal(R.dup,1); assert.equal(R.noStp,0); assert.ok(R.srm['e16-dzq (шаги)'].p>0.001);
  assert.ok(!/ok|верн/.test(JSON.stringify(Object.keys(R))),'без исходов'); assert.match(Q.markdown(R),/SRM/);
});
