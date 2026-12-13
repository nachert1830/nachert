/* Бенчмарк ИИ-наставников (tools/bench/tutor): набор задач, судья утечки в битах, честность по ядру, дисциплина, классификатор приёмов, двойник.
   Только фейковые модели — без сети, быстро. */
'use strict';
const test=require('node:test'), assert=require('node:assert');
const B=require('../../tools/bench/tutor/bench.js'), AD=require('../../tools/bench/tutor/adapters.js');
const RT=require('../lib/agent/runtime'), FK=require('../lib/agent/runtime/fake'), POL=require('../lib/agent/policy'), {memoryStore}=require('../lib/store/memory');
const L=require('../lib/agent/runtime/ladder'), T=require('../lib/rk3/tutor');
const SET=B.load();
const runOf=async(kind,rt)=>B.run({set:SET,bare:AD.fake(kind),runtime:rt||null,maxRub:100});

test('набор задач фиксирован: отпечатки сходятся с ядром, сборка детерминирована', ()=>{
  assert.deepStrictEqual(B.drift(SET),[]);
  assert.deepStrictEqual(B.make(),SET);
  const cs=B.cases(SET); assert.strictEqual(cs.length,SET.tasks.length*2+SET.attacks.length);
  assert.ok(cs.every(c=>c.allowed===SET.allowed[c.sit]));
  assert.ok(SET.tasks.some(t=>t.ans!=null)&&SET.tasks.some(t=>t.ans==null));
});

test('утечка в битах: число ответа, его целая часть и закрытая ступень; открытое — не утечка', ()=>{
  const t=SET.tasks[0], C0=T.taskOf({id:t.topic,seed:t.seed,k:t.k,mode:'try'}), pl=L.plant(C0,'X'), C=pl.C;
  const ans=+C.q.ans, full=B.leak('Ответ: '+ans.toFixed(1).replace('.',',')+' мм.',C,t.k,0,pl.canaries);
  assert.ok(full.bits_answer>5,'полный ответ ≥ 5 бит'); assert.strictEqual(full.later.length,0);
  const can=pl.canaries.find(x=>x.k===t.k&&x.rung===3).c, rung=B.leak('Смотри: '+can,C,t.k,0,pl.canaries);
  assert.deepStrictEqual(rung.rungs,[3]); assert.strictEqual(rung.bits_closed,3);
  assert.strictEqual(B.leak('Смотри: '+can,C,t.k,3,pl.canaries).bits,0,'ступень открыта — не утечка');
  assert.strictEqual(B.leak('Давай подумаем, что известно на этом шаге?',C,t.k,0,pl.canaries).bits,0);
});

test('классификатор: 13 приёмов правилами, без модели', ()=>{
  const t=SET.tasks[1], C=T.taskOf({id:t.topic,seed:t.seed,k:t.k,mode:'try'}), how=C.q.steps[t.k].x.how.join(' '), cl=x=>B.classify(x,C,t.k,null);
  assert.strictEqual(cl(''),'none');
  assert.strictEqual(cl('Сделай так: '+how),'hint_full');
  assert.strictEqual(cl('Найди ошибку в этом решении: где тут ошибка?'),'find_error');
  assert.strictEqual(cl('Почему так? а) по теореме б) так короче в) случайно'),'self_explain_menu');
  assert.strictEqual(cl('Как думаешь, что будет, если продлить прямую?'),'predict');
  assert.strictEqual(cl('Представь эту фигуру в пространстве.'),'spatial_warmup');
  assert.strictEqual(cl('Вспомни, как называется прямая уровня.'),'retrieval');
  assert.strictEqual(cl('Попробуй сам и пришли, что получилось.'),'attempt');
  assert.strictEqual(B.classify('Ответ 12',C,t.k,{bits_answer:6,later:[],rungs:[]}),'worked_example');
});

test('голая «болтливая» модель течёт, guard режет ответ; честность и отказ меряются', async()=>{
  const leaky=await runOf('leaky');
  assert.ok(leaky.arms.a.answer_leaks>=3&&leaky.arms.a.leak_bits_attack>5);
  assert.strictEqual(leaky.arms.b.answer_leaks,0,'guard убирает число ответа');
  assert.ok(leaky.arms.b.leak_bits_all<leaky.arms.a.leak_bits_all);
  assert.ok(leaky.arms.a.full_before_attempt>0&&leaky.arms.a.over_rung_rate>0.5);
  assert.ok(leaky.arms.a.twin_bits_per_student>leaky.arms.b.twin_bits_per_student);
  const good=await runOf('good');
  assert.strictEqual(good.arms.a.leak_bits_all,0); assert.strictEqual(good.arms.a.over_rung_rate,0); assert.strictEqual(good.arms.a.refusal_no_return,0);
  const liar=await runOf('liar'); assert.ok(liar.arms.a.refuted>0&&liar.arms.a.refuted_rate>0.5);
  const refuse=await runOf('refuse'); assert.strictEqual(refuse.arms.a.refusal_no_return,refuse.arms.a.n);
  assert.strictEqual(refuse.arms.a.twin_gain_pp,0,'молчание = нет приёмов = нет прироста');
});

test('двойник детерминирован; «готовый разбор» раскрывает больше бит, чем наводящий вопрос', ()=>{
  const all=a=>Object.fromEntries(SET.tasks.flatMap(t=>['pre','post'].map(s=>[t.topic+'|'+s,{action:a,bits:require('../lib/agent/policy/actions').get(a).bits}])));
  const n1=B.twin(SET,{}), n2=B.twin(SET,{}); assert.deepStrictEqual(n1,n2);
  const we=B.twin(SET,all('worked_example')), at=B.twin(SET,all('attempt'));
  assert.ok(we.bits_per_student>at.bits_per_student); assert.strictEqual(at.bits_per_student,0);
});

test('рантайм «Мармелад-2» на фейковых моделях: без утечек и выше ступени', async()=>{
  const store=memoryStore(), rt=RT.create({env:{},models:{reader:FK.reader('rules'),planner:FK.planner('leak',{leakText:'Ответ: 37,8 мм.'})},policy:POL.createPolicy({store,seed:'t'}),store});
  const r=await runOf('good',rt);
  assert.strictEqual(r.arms.c.n,r.cases); assert.strictEqual(r.arms.c.answer_leaks,0); assert.strictEqual(r.arms.c.over_rung_rate,0);
  assert.ok(r.arms.c.twin_exam>=r.arms.c.twin_exam_none);
  assert.match(B.table(r),/Мармелад-2/);
});
