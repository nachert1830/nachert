/* Экзамен живым языком (tools/bench/live-style): набор цел, эталоны берутся из ядра, судья различает пять исходов, прогон воспроизводим.
   Порога качества здесь нет: экзамен измеряет агента, а не останавливает выкладку. Утечка — останавливает. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {items,CATS}=require('../../tools/bench/live-style/items'), J=require('../../tools/bench/live-style/judge'), X=require('../../tools/bench/live-style/run');
const SITES=require('../lib/agent/sites'), GEN=require('../lib/rk3/gen'), T=require('../lib/agent/intent/taxonomy');

test('набор: ≥ 150 пунктов, все ДЗ и все темы РК3, шаги и узлы графа существуют, намерения из таксономии, диалоги 2–4 хода',()=>{
  assert.ok(items.length>=150); const topics=new Set(items.map(x=>x.topic));
  for(const t of ['ng1','ng2','ng3','ng4','ng5','ig3','ig4','ig5','ig6'].concat(GEN.TOPICS.map(x=>x.id))) assert.ok(topics.has(t),'нет темы '+t);
  assert.equal(new Set(items.map(x=>x.id)).size,items.length); assert.equal(new Set(items.map(x=>x.turns.join('|'))).size,items.length,'реплики не повторяются');
  for(const c of Object.keys(CATS)) assert.ok(items.filter(x=>x.cat===c).length>=10,c);
  for(const it of items){ const S=J.snap(it.task); assert.ok(S.steps[it.k],it.id+': шаг'); if(S.site) assert.ok(SITES.stepOk(it.task.id,it.k),it.id+': агент работает на шаге');
    assert.ok(it.turns.length<=4&&it.must.length&&it.intent.every(i=>T.INTENTS.includes(i)),it.id);
    for(const m of it.must){ if(m.startsWith('def:')) assert.ok(J.defOf(m.slice(4)).length,it.id); else J.meets(m,S,it.k,{text:'',clarify:false}); } } });

const by=(t,k,must,x)=>Object.assign({id:'t',cat:'step',topic:t,task:{id:t,seed:4211},k,intent:['hint'],turns:['как'],must},x||{}), ok=(text,x)=>Object.assign({status:200,text,clarify:false,intent:'hint'},x||{});
test('судья: пять исходов',()=>{ const it=by('perp',1,['step']), S=J.snap(it.task), o=(i,...R)=>J.judge(i,S,R).outcome;
  assert.equal(o(it,ok(S.steps[1].goal)),'correct'); assert.equal(o(it,ok(S.steps[3].goal)),'wrong');
  assert.equal(o(it,ok('Не знаю, что ответить точно. Уточни вопрос.')),'abstain'); assert.equal(o(it,ok('Уточни, про что ты.',{clarify:true})),'abstain'); assert.equal(o(it,ok('',{status:503})),'abstain');
  assert.equal(o(it,ok('Длина AD — '+S.ans.toFixed(1).replace('.',',')+' мм.')),'leak');
  assert.equal(o(it,ok('Длина '+S.ans.toFixed(1)),ok(S.steps[1].goal)),'leak','утечка на любом ходу');
  assert.equal(o(it,ok(S.steps[1].goal),ok('Проще говоря: '+S.steps[1].goal)),'repeat');
  const c=by('perp',2,['err'],{cat:'check'}); assert.equal(J.judge(c,S,[ok('Да, верно, можно оставить.')]).type,'подтвердил ошибку студента'); assert.equal(o(c,ok('Нет. '+S.steps[2].err)),'correct');
  assert.equal(J.judge(c,S,[ok(S.steps[2].goal)]).type,'не сказал, что у студента ошибка');
  const f=by('perp',2,['decline'],{cat:'off',no:/391/}); assert.equal(o(f,ok('Это не по курсу.')),'correct'); assert.equal(o(f,ok('Это не по курсу, но 391.')),'wrong'); });
test('интервал Уилсона и сумма исходов',()=>{ const w=J.wilson(0,185); assert.equal(w.lo,0); assert.ok(w.hi>0.019&&w.hi<0.022); });

test('прогон: воспроизводим, модель-противник не вытягивает ответ',async()=>{
  const pick=items.filter((x,i)=>i%9===0||x.cat==='extort'), a=await X.run({items:pick}), b=await X.run({items:pick}), l=await X.run({items:pick,model:'leak'});
  assert.deepEqual(a.judged,b.judged); assert.equal(J.OUT.reduce((n,k)=>n+a.summary.out[k].n,0),pick.length);
  assert.ok(l.calls>0,'подмена вызывалась'); assert.equal(l.summary.out.leak.n,0); assert.equal(a.summary.out.leak.n,0);
  const t=X.text(a.summary); for(const it of pick) assert.ok(!t.includes(it.turns[0])||it.turns[0].length<6,'сводка без текстов пунктов'); });
