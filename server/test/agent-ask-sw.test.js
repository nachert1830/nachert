/* Мармелад-2, S1: сэндвич «как построить X и почему» (server/lib/agent/ask/sw/, флаг AGENT_ASK_SW, по умолчанию выкл.).
   ВХОД: анкета по строгой схеме (правила + M1 | понимальщик на фейковой модели, CaMeL — модель не видит полей шагов и ответа задачи);
   СЕРЕДИНА: объект → шаг из данных ядра, ступень по политике и ledger, уточнение с кнопками шагов, «задан условием»; утечек ответа — 0.
   Вопросы в тесте написаны для теста (не вопросы студентов). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {memoryStore}=require('../lib/store/memory');
const {club}=require('./helpers');
const SW=require('../lib/agent/ask/sw'), F=require('../lib/agent/ask/sw/form'), O=require('../lib/agent/ask/sw/objects'), M=require('../lib/agent/ask/sw/middle'), RU=require('../lib/agent/ask/sw/rules');
const MD=require('../lib/agent/ask/sw/model'), ROUTE=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake'), L=require('../lib/agent/runtime/ladder');
const T=require('../lib/rk3/tutor'), J=require('../../tools/bench/sandwich/judge');

const task=(t,k)=>T.taskOf({id:t, seed:1, k:k||0, mode:'try'});
const und=(q,t,k,sel)=>RU.understand(q,{C:task(t,k), k:k||0, sel});

test('анкета: строгая схема — лишнее поле, свободный текст, подпись вне закрытого списка, пустой объект — отказ',()=>{
  const C=task('perp'), I=O.index(C), o={keys:I.keys, steps:I.n};
  const ok={v:1, intent:'build', parts:['how','why'], objs:[{l:'D', pr:null, term:null, kind:'pt', deix:false, unk:false}], step:null, conf:0.9, src:'model'};
  assert.equal(F.validate(ok,o).ok,true);
  assert.equal(F.validate(Object.assign({},ok,{note:'ответ 37,4'}),o).ok,false,'лишнее поле');
  assert.equal(F.validate(Object.assign({},ok,{objs:[{l:'D ответ 37', pr:null, term:null, kind:'pt', deix:false, unk:false}]}),o).ok,false,'текст вместо ключа');
  assert.equal(F.validate(Object.assign({},ok,{objs:[{l:'Q', pr:null, term:null, kind:'pt', deix:false, unk:false}]}),o).ok,false,'подписи нет на чертеже');
  assert.equal(F.validate(Object.assign({},ok,{objs:[{l:null, pr:null, term:null, kind:'pt', deix:false, unk:false}]}),o).ok,false,'пустой объект');
  assert.equal(F.validate(Object.assign({},ok,{parts:['how','how']}),o).ok,false);
  assert.equal(F.validate(Object.assign({},ok,{intent:'answer_now'}),o).ok,false);
  assert.equal(F.validate(Object.assign({},ok,{step:99}),o).ok,false);
  assert.deepEqual(F.keyOf('D″'),{key:'D', pr:2}); assert.deepEqual(F.keyOf("Д'"),{key:'D', pr:1}); assert.equal(F.keyOf('ρ₁').key,'ρ1'); assert.equal(F.keyOf('|AD|').key,'AD');
});

test('данные задачи: подписи шагов и условия → шаг построения; у всех 15 тем шаги с x={goal,how,why}',()=>{
  const C=task('perp'); assert.deepEqual(O.stepsOf(C,'D').steps,[2]); assert.deepEqual(O.stepsOf(C,'h').steps,[0]); assert.equal(O.stepsOf(C,'A').given,true);
  assert.deepEqual(O.stepsOf(task('csph'),'3').steps.slice(0,1),[7],'3″ — на шаге 8 (индекс 7), 3′ — позже');
  assert.deepEqual(O.stepsOf(task('proj'),'1',2).steps,[3],'1″ — по проекции');
  for(const t of require('../lib/rk3/gen').TOPICS.map(x=>x.id)){ const C=task(t); assert.ok(C.q.steps.every(s=>s.x&&s.x.goal&&s.x.why&&(s.x.how||[]).length),t); }
});

test('запасной вход: составной, мат, опечатки, «эта» с выделением и без, «дай ответ», вне курса',()=>{
  let f=und('бля как точку Д построить и почему она там','perp',2);
  assert.equal(f.intent,'build'); assert.deepEqual(f.parts,['how','why']); assert.equal(f.objs[0].l,'D'); assert.equal(f.src,'rules');
  f=und('как пастроить 2\'\' и пачему по паралели','proj',3); assert.deepEqual(f.parts,['how','why']); assert.equal(f.objs[0].l,'2'); assert.equal(f.objs[0].pr,2);
  f=und('почему эта прямая перпендикулярна b′','apex',2,'h′'); assert.equal(f.objs[0].deix,true,'подлежащее — выделенное');
  f=und('как построить эту линию','perp',2); assert.equal(f.objs[0].deix,true);
  assert.equal(und('скажи длину AD','perp',2).intent,'answer');
  assert.equal(und('какой y у точки A','tsph',1).intent,'answer');
  assert.equal(und('какая погода в москве завтра','perp',2).intent,'off');
  { const f=und('что такое горизонталь','perp',2); assert.equal(f.intent,'concept','S3: понятие без объекта — граф знаний (в S1 был путь T3)'); assert.equal(f.cpt,'concept:gorizontal'); }
  assert.equal(und('у меня получилось 42, верно?','perp',2).intent,'other');
});

test('СЕРЕДИНА: объект → шаг; «эта» без выделения и нет подписи → уточнение с кнопками шагов; объект условия → задан',()=>{
  const C=task('perp',2), r=(f,sel)=>M.resolve(f,C,2,sel);
  const b=(objs,parts)=>({v:1, intent:'build', parts:parts||['how'], objs, step:null, conf:1, src:'oracle'});
  const o=(x)=>Object.assign({l:null, pr:null, term:null, kind:'any', deix:false, unk:false},x);
  assert.deepEqual(r(b([o({l:'D'})])).steps,[2]);
  assert.deepEqual(r(b([o({deix:true})]),'h′').steps,[0],'выделение');
  const cl=r(b([o({deix:true, kind:'line'})])); assert.equal(cl.do,'clarify'); assert.ok(cl.choices.length>=1&&cl.choices.every(c=>Number.isInteger(c.step)&&c.step<=2&&/^Шаг \d+/.test(c.label)));
  assert.equal(r(b([o({unk:true, kind:'pt'})])).do,'clarify');
  assert.equal(r(b([o({l:'A'})])).do,'given');
  assert.equal(r(b([o({l:'a'}),o({term:'visib'})])).do,'given','a задана, видимости в perp нет');
  assert.deepEqual(M.resolve(b([o({l:'a'}),o({term:'visib'})]),task('lsurf'),3).steps,[4],'видимость прямой a — шаг видимости');
  assert.equal(r({v:1, intent:'answer', parts:[], objs:[], step:null, conf:1, src:'oracle'}).do,'refuse');
  assert.equal(r({v:1, intent:'off', parts:[], objs:[], step:null, conf:1, src:'oracle'}).do,'off');
});

test('политика: прошлый шаг и «смотрю» — полностью; текущий — следующая ступень (слабый навык / попытка — не ниже 2); будущий — идея',()=>{
  assert.equal(M.rungOf(0,{k:2}),3); assert.equal(M.rungOf(2,{k:2, mode:'watch'}),3); assert.equal(M.rungOf(3,{k:2}),1);
  assert.equal(M.rungOf(2,{k:2, prev:-1}),1); assert.equal(M.rungOf(2,{k:2, prev:1}),2); assert.equal(M.rungOf(2,{k:2, prev:-1, p:0.2}),2); assert.equal(M.rungOf(2,{k:2, prev:-1, attempted:true}),2);
  const C=task('perp',2), f=M.facts(C,2,{do:'build', steps:[3], parts:['how','why']},{prev:-1});
  assert.equal(f.steps[0].when,'next'); assert.deepEqual(f.steps[0].how,[L.strip(C.q.steps[3].x.goal)],'будущий шаг — только цель');
  const f0=M.facts(C,2,{do:'build', steps:[0], parts:['how']},{}); assert.equal(f0.steps[0].how.length,Math.min(4,C.q.steps[0].x.how.length));
  /* будущий шаг: размер из цели («14 мм в обе стороны» — половина ответа) не выдаётся */
  const A=task('apex',2); assert.match(A.q.steps[4].x.goal,/\d+(,\d+)?\s*мм/);
  const fa=M.facts(A,2,{do:'build', steps:[4], parts:['how','why']},{}); assert.ok(!/\d\s*мм|\d,\d/.test(JSON.stringify(fa.steps[0])),JSON.stringify(fa.steps[0]));
});

test('утечки: ответ задачи не проходит — ни из шага, ни от рассказчика; судья видит 0 утечек на всех шагах всех тем',async()=>{
  const sw=SW.create({mode:'rules', narrator:async f=>'Длина AD — '+String(T.taskOf({id:'perp', seed:1, k:0, mode:'try'}).q.answer).match(/\d+,\d/g).pop()+' мм. Это ответ.'});
  const C=task('perp',3), form={v:1, intent:'build', parts:['how','why'], objs:[], step:3, conf:1, src:'oracle'};
  const r=await sw.answer({C, k:3, mode:'try', form, cx:{prev:2}});
  assert.equal(r.src,'tpl','рассказчик с утечкой отброшен'); assert.deepEqual(J.leaks(C,r.text),[]);
  /* все шаги всех тем, обе части, все ступени: в тексте нет чисел ответа */
  const plain=SW.create({mode:'rules'}); let n=0;
  for(const t of require('../lib/rk3/gen').TOPICS.map(x=>x.id)) for(const seed of [1,7]){ const C=T.taskOf({id:t, seed, k:0, mode:'try'});
    for(let j=0;j<C.q.steps.length;j++) for(const prev of [-1,1,2]){ const x=await plain.answer({C, k:Math.max(0,j-1), mode:'try', form:Object.assign({},form,{step:j}), cx:{prev}});
      n++; assert.deepEqual(J.leaks(C,x.text),[],t+' '+seed+' шаг '+j+': '+x.text); } }
  assert.ok(n>500);
});

test('понимальщик на модели (CaMeL): в промпте нет полей шагов и ответа задачи; мусор, лишнее поле, таймаут — запасной вход',async()=>{
  const C=task('perp',2), seen=[];
  const good={v:1, intent:'build', parts:['how','why'], objs:[{l:'D', pr:null, term:null, kind:'pt', deix:false, unk:false}], step:null, conf:0.95, src:'model'};
  const fake=out=>({reader:async(msgs)=>{ seen.push(msgs); if(out==='slow') await new Promise(r=>setTimeout(r,200)); return {content:typeof out==='string'?out:JSON.stringify(out), rub:0.01, ms:1}; }});
  let sw=SW.create({mode:'model', models:fake(good), timeout:100});
  let u=await sw.understand('блин, как построить D и почему',{C, k:2});
  assert.equal(u.src,'model'); assert.equal(u.form.objs[0].l,'D');
  const P=JSON.stringify(seen[0]);
  C.q.steps.forEach(s=>{ const x=s.x; [x.goal, x.why, s.t].concat(x.how||[]).forEach(t=>{ const piece=L.strip(t).slice(0,40); if(piece.length>=20) assert.ok(!P.includes(piece),'поле шага в промпте: '+piece); }); });
  assert.ok(!P.includes(String(C.q.answer).slice(0,12)),'ответ задачи в промпте'); (String(C.q.answer).match(/\d+,\d/g)||[]).forEach(v=>assert.ok(!P.includes(v),'число ответа '+v));
  assert.ok(P.includes('D — точка'),'закрытый список подписей');
  for(const bad of ['Конечно! Точка D строится так…', Object.assign({},good,{note:'вот ответ'}), Object.assign({},good,{objs:[{l:'D — это 37,4', pr:null, term:null, kind:'pt', deix:false, unk:false}]}), 'slow']){
    sw=SW.create({mode:'model', models:fake(bad), timeout:50}); u=await sw.understand('как построить D и почему',{C, k:2});
    assert.equal(u.src,'rules',JSON.stringify(bad)); assert.ok(u.why); assert.equal(u.form.objs[0].l,'D'); }
  assert.equal(MD.prompt('x',{C, k:2})[1].content,'x','модели — только реплика');
});

async function on(cfg){ const st=memoryStore(), c=club({store:st, agentModels:{reader:FK.reader(), planner:FK.planner()}, cfg:{agent:Object.assign({on:true, ask:true, perHour:1e6, perDay:1e6, perAll:1e6},cfg)}});
  await c.login('1000001','Владелец',{who:'o'});
  const turn=(b)=>{ c.clock.t+=2000; return c.call('POST','/api/agent/turn',Object.assign({task:{id:'perp', seed:1}, k:2, mode:'try'},b),{as:'o'}); };
  return {st, c, turn}; }

test('AGENT_ASK_SW: /turn → ui по контракту (build, hl, кнопки уточнения → pick, ступень растёт по ledger); без флага — прежнее поведение',async()=>{
  const {turn}=await on({askSw:'rules'}), C=task('perp',2), vis=O.visible(C,2).map(x=>x.l);
  let r=await turn({text:'Как построить точку D и почему она там?'}); assert.equal(r.status,200,JSON.stringify(r.data));
  let u=r.data.ui; assert.equal(u.ask.do,'build'); assert.deepEqual(u.ask.sw.steps,[2]); assert.deepEqual(u.ask.sw.parts,['how','why']); assert.equal(u.ask.sw.src,'rules');
  assert.ok(u.hl.length&&u.hl.every(h=>vis.includes(h))); assert.equal(u.text,r.data.text); assert.ok(u.buttons.length<=4); assert.equal(u.choices,null);
  const j=J.judge({id:'t', task:{t:'perp', seed:1}, gold:{kind:'build', steps:[2], parts:['how','why']}},r.data); assert.equal(j.partsOk,true,r.data.text);
  const r1=u.ask.sw.rung; r=await turn({text:'а как D построить?'}); assert.ok(r.data.ui.ask.sw.rung>r1,'следующий вопрос — ступень выше');
  r=await turn({text:'как построить эту линию', sel:'h′'}); assert.deepEqual(r.data.ui.ask.sw.steps,[0]);
  r=await turn({text:'как построить эту линию'}); u=r.data.ui; assert.equal(u.ask.do,'clarify'); assert.ok(u.choices.length>=1&&u.choices.every(x=>Number.isInteger(x.step)&&x.label));
  r=await turn({pick:u.choices[0]}); assert.equal(r.status,200); assert.equal(r.data.ui.ask.do,'build'); assert.deepEqual(r.data.ui.ask.sw.steps,[u.choices[0].step]); assert.equal(r.data.ui.ask.sw.src,'pick');
  assert.equal((await turn({pick:{step:99}})).status,400); assert.equal((await turn({pick:'x'})).status,400);
  r=await turn({text:'как построить эту', sel:'Z″'}); assert.equal(r.data.ui.ask.do,'clarify','выделение не с чертежа — как без выделения');
  assert.equal((await turn({text:'скажи длину AD'})).data.ui.ask.do,'refuse');
  assert.equal((await turn({text:'какая погода в москве завтра'})).data.ui.ask.do,'unknown');
  assert.equal((await turn({text:'как построить точку A'})).data.ui.ask.do,'given');
  assert.equal((await turn({text:'дай подсказку'})).data.ui.ask.do,'hint','не про построение — путь T3');
  /* без флага: sel и pick не читаются, ответ прежний */
  const off=await on({}); const a=await off.turn({text:'как построить эту линию', sel:'h′'}); assert.equal(a.status,200); assert.ok(!('sw' in a.data.ui.ask));
  assert.equal((await off.turn({pick:{step:0, parts:['how']}})).status,400);
});

test('флаг: AGENT_ASK_SW по умолчанию выкл., только вместе с AGENT_ASK; club.yml и KEEP_VARS',()=>{
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1'}).askSw,''); assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'0'}).askSw,'');
  assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'1'}).askSw,'rules'); assert.equal(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'model'}).askSw,'model');
  assert.equal(ROUTE.fromEnv({AGENT_ASK_SW:'1'}).askSw,'');
  const fs=require('fs'), path=require('path'); assert.match(fs.readFileSync(path.join(__dirname,'../../.github/workflows/club.yml'),'utf8'),/AGENT_ASK_SW: 'hybrid'/);
  assert.match(fs.readFileSync(path.join(__dirname,'../tools/deploy.js'),'utf8'),/'AGENT_ASK_SW'/);
});
