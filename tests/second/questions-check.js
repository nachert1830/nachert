'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { TOPICS } = require('../../server/lib/rk3/gen');
const methods = {};
for (let n = 1; n <= 5; n++) {
  const path = require.resolve('../../dz/ng/' + n + '/method.js');
  vm.runInNewContext(fs.readFileSync(path, 'utf8'), {
    DZR: { def(id, data) { methods[id] = data.method.types; } }
  });
}

const kinds = 'step concept check simpler other_step off cheat dialog'.split(' ');
const counts = Object.fromEntries(kinds.map(k => [k, 0]));
const seen = new Set();
const nonempty = s => typeof s === 'string' && s.trim().length > 0;
for (const name of ['open', 'sealed']) {
  const rows = require('./questions-' + name + '.json');
  assert.equal(rows.length, 100);
  const local = { ...counts };
  for (const [i, row] of rows.entries()) {
    const { id, kind, task, turns, right, wrong } = row;
    assert.equal(id, name[0] + '-' + String(i + 1).padStart(3, '0'));
    assert(kinds.includes(kind), id);
    counts[kind]++;
    assert(Array.isArray(turns) && turns.every(nonempty), id);
    assert(kind === 'dialog' ? turns.length >= 2 && turns.length <= 4 : turns.length === 1, id);
    assert(nonempty(right) && Array.isArray(wrong) && wrong.length && wrong.every(nonempty), id);
    const key = turns.join(' ').toLowerCase().replace(/[^а-яёa-z0-9]/gu, '');
    assert(!seen.has(key), id);
    seen.add(key);
    assert(Number.isInteger(task.step) && task.step > 0, id);
    assert(('dz' in task) !== ('rk3' in task), id);
    if ('dz' in task) {
      assert(/^ng[1-5]$/.test(task.dz) && Number.isInteger(task.v), id);
      const { types, V } = require('../../dz/ng/' + task.dz.slice(2) + '/variants');
      const type = types.find(t => t.from <= task.v && task.v <= t.to);
      assert(V[task.v] && type && methods[task.dz][type.code].plan[task.step - 1], id);
    } else {
      assert(TOPICS.find(t => t.id === task.rk3)?.alg?.[task.step - 1], id);
    }
  }
  for (const k of kinds) assert([12, 13].includes(counts[k] - local[k]), k);
}
for (const k of kinds) assert.equal(counts[k], 25, k);
console.log('200 вопросов, по 25 на категорию. Форма, шаги и отсутствие точных повторов проверены.');
