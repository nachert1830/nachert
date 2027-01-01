const test = require('node:test');
const assert = require('node:assert/strict');
const {plan, review} = require('../new/fp-map.js');

test('Сначала уверенная ошибка, затем другие пробелы', () => {
  const items = Object.freeze(['ok','gap','work','gap'].map((state,i) =>
    ({state, title:String(i), sure:i===3, due:i})));
  const {topics,text} = plan(items);
  assert.deepEqual(topics.map(t => t.title), ['3','1','2','0']);
  assert.equal(text, 'Разбери «3»');
});

test('Пустой список, работа и повторение', () => {
  assert.match(plan([]).text, /Пока пусто/);
  assert.match(plan([{state:'work',title:'А'}]).text, /Продолжи/);
  assert.match(plan([{state:'ok',title:'А',due:0}]).text, /Повтори/);
  assert.match(plan([{state:'ok',title:'А',due:1}]).text, /закрыты/);
});

test('Срок повторения', () => {
  for (const [days,end] of [[0,'сегодня'],[1,'день'],[2,'дня'],[11,'дней'],[21,'день']])
    assert.ok(review(days).endsWith(end));
});
