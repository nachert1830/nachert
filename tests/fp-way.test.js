'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), W=require('../new/fp-way');
test('текст: что осталось, время — только по своим замерам',()=>{
  assert.equal(W.line({left:0,due:0}),'На сегодня всё: лист сошёлся, повторять нечего.');
  assert.equal(W.line({left:3,due:1}),'Осталось на сегодня: проверить 3 задачи и повторить 1 тему.');
  assert.doesNotMatch(W.line({left:3,due:1,t:{sheet:[60,60]}}),/темпе/,'темы ещё не мерили');
  assert.match(W.line({left:3,due:1,t:{sheet:[60,120,90],task:[30,90]}}),/около 6 минут\.$/); assert.match(W.line({left:0,due:1,t:{task:[40,50]}}),/около 1 минуты\.$/);
  assert.match(W.line({left:1,due:2,was:1}),/^Маршрут чуть изменился\. Осталось/); assert.doesNotMatch(W.line({left:1,due:1,was:2}),/Маршрут/); });
test('память: замеры, отметки, битое хранилище',()=>{ const m={}, st={getItem:k=>m[k]??null,setItem:(k,v)=>{ m[k]=v; }}; let t=1e6; const w=W.open(st,()=>t);
  w.start('sheet'); t+=60e3; w.stop('sheet'); w.stop('sheet'); w.start('sheet'); t+=36e5; w.stop('sheet'); assert.deepEqual(JSON.parse(m.nch_fpr).t.sheet,[60],'час в стороне — не темп');
  w.ok('ng3|4','a',true); w.ok('ng3|4','a',true); w.ok('ng3|4','b',true); w.ok('ng3|4','a',false); assert.deepEqual(w.done('ng3|4'),['b']); assert.deepEqual(w.done('ng3|5'),[]);
  assert.doesNotMatch(w.text('k',1,0),/Маршрут/); assert.match(w.text('k',1,1),/Маршрут/); assert.match(w.text('k',1,1),/Маршрут/,'перерисовка не гасит строку сразу');
  m.nch_fpr='{битое'; assert.deepEqual(w.done('x'),[]); w.ok('x','a',true); assert.deepEqual(w.done('x'),['a']); });
