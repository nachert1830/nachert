'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { units } = require('../lib/mm/kb.json');
const aliases = require('../lib/mm/aliases.json');

test('Словарь охватывает ровно 160 тем из базы знаний', () => {
  const kinds = new Set(['term', 'theory', 'method', 'construct']);
  const ids = units.filter(unit => kinds.has(unit.kind)).map(unit => unit.id);
  assert.equal(ids.length, 160);
  assert.deepEqual(Object.keys(aliases).sort(), ids.sort());
});

test('Варианты названий заполнены и однозначны между темами', () => {
  const owners = new Map();
  const limits = { say: [6, 10], typo: [3, 5], not: [2, 3] };
  for (const [id, entry] of Object.entries(aliases)) {
    assert.deepEqual(Object.keys(entry).sort(), ['not', 'say', 'typo'], id);
    const local = new Set();
    for (const [key, [min, max]] of Object.entries(limits)) {
      const list = entry[key];
      assert.ok(Array.isArray(list) && list.length >= min && list.length <= max, id + ' ' + key);
      for (const value of list) {
        assert.equal(typeof value, 'string', id);
        const phrase = value.toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9]+/g, ' ').trim();
        assert.ok(phrase && !local.has(phrase), id + ' пустая фраза или повтор «' + value + '»');
        local.add(phrase);
        // Пример путаницы может быть верным названием другой темы.
        if (key === 'not') continue;
        assert.ok(!['нормально', 'прямо', 'точно'].includes(phrase), id);
        assert.ok(!owners.has(phrase), id + ' и ' + owners.get(phrase) + ' «' + value + '»');
        owners.set(phrase, id);
      }
    }
  }
});
