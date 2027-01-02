'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const M=require('../lib/agent/fp/find'), B=require('../lib/agent/fp/book'), IG=require('../lib/agent/fp/book-ig');
const NG_TOPICS=Object.keys(B.TOPICS).filter(t=>!(t in IG)), SEEDS=200;

test('Есть все темы начерта, темы инженерной графики — null',()=>{
  assert.deepEqual(M.topics().sort(),NG_TOPICS.slice().sort());
  for(const t of Object.keys(IG).concat('нет такой','__proto__','constructor')){ assert.equal(M.make(t,1),null); assert.equal(M.show(t,1),null); assert.equal(M.check(t,1,0),null); }
  for(const t of M.topics()) assert.ok(Object.keys(M._errs(t)).length>=2,t);
});

test('До ответа не отдаём, где ошибка; check отвечает по шагу',()=>{
  for(const t of M.topics()){ const q=M.make(t,7), s=M.show(t,7);
    assert.deepEqual(Object.keys(s).sort(),['steps','title']);
    assert.deepEqual(s.steps,q.steps); assert.equal(s.title,B.TOPICS[t].title);
    for(const x of s.steps) assert.deepEqual(Object.keys(x).sort(),['d','svg','t']);
    for(let i=0;i<q.steps.length;i++) assert.deepEqual(M.check(t,7,i),{ok:i===q.wrong,wrong:q.wrong,why:q.why,rule:q.rule});
    for(const i of [-1,q.steps.length,1.5,'1',null]) assert.equal(M.check(t,7,i),null);
    for(const x of [q.why,q.rule]) assert.ok(x&&x.length<=130,t+': '+x);
  }
});

for(const topic of M.topics()) test('Геометрия, '+SEEDS+' зёрен: '+topic,()=>{
  const pos={}, codes=new Set(), drawings=new Set();
  for(let seed=0;seed<SEEDS;seed++){ const b=M._build(topic,seed), at=topic+' seed '+seed+' '+b.code;
    assert.ok(b.steps.length>=3&&b.steps.length<=5,at);
    assert.ok(b.wrong>0&&b.wrong<b.steps.length,at);
    for(let i=0;i<b.steps.length;i++){ const rules=b.bad.chk.filter(c=>c.s===i), s=b.steps[i];
      /* верные шаги проходят свои правила (⟂, связь, равенство), неверный — нет */
      if(i===b.wrong){ assert.ok(rules.length,at+': нечем проверить неверный шаг'); assert.ok(!rules.every(M._holds),at+': неверный шаг '+i+' проходит проверку'); }
      else for(const c of rules) assert.ok(M._holds(c),at+': шаг '+i+' '+c.type);
      for(const c of b.good.chk) assert.ok(M._holds(c),at+': верное решение, '+c.type);
      assert.doesNotMatch(s.svg,/NaN|Infinity|undefined/,at);
      if(i) assert.notEqual(s.svg,b.steps[i-1].svg,at+': шаг без рисунка');
    }
    assert.ok(M._gap(b.bad.it,b.good.it,b.wrong)*b.k*320/328>=8,at+': ошибку не видно');
    pos[b.wrong]=(pos[b.wrong]||0)+1; codes.add(b.code); drawings.add(b.steps[b.steps.length-1].svg);
  }
  for(const [i,n] of Object.entries(pos)) assert.ok(n<=SEEDS*.45,topic+': шаг '+i+' — '+n);
  assert.ok(codes.size>=2,topic); assert.ok(drawings.size>=SEEDS*.97,topic+': разных чертежей '+drawings.size);
});

test('Текст шагов не выдаёт ошибку',()=>{
  const seen={};   /* заголовок и пояснение шага одни и те же при любой ошибке */
  for(const t of M.topics()) for(let seed=0;seed<40;seed++){ const q=M.make(t,seed);
    for(const s of q.steps){ const k=t+'|'+s.t; if(seen[k]!=null) assert.equal(s.d,seen[k],k); seen[k]=s.d; assert.doesNotMatch(s.t+' '+s.d,/ошиб|неверн/i); } }
});

test('Одно зерно — одно и то же задание',()=>{
  const a=M.make('nat-vel',3), again=M.make('nat-vel',3);
  assert.deepEqual(a,again);
});
