const test = require('node:test');
const assert = require('node:assert/strict');
const {attempt} = require('../new/fp-find.js');

test('Первый промах не указывает шаг', () => {
  assert.equal(attempt(0, 3, 5, 0).text, 'Не здесь, ищи дальше.');
});

test('После двух промахов видна только половина', () => {
  for (const [wrong, half] of [[2,'первой'],[3,'второй']]) {
    const result = attempt(0, wrong, 5, 1);
    assert.ok(result.hint.includes(half));
    assert.doesNotMatch(result.text, /\d/);
  }
  assert.match(attempt(0, 2, 4, 3).hint, /второй/);
});

test('Удачная попытка тоже учитывается', () => {
  assert.deepEqual(attempt(2, 2, 4, 2), {tries:3, found:true});
});
