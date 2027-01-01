'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { score } = require('./fp-score.js');

test('Судья видит только копию замеров, задачу и вариант, в выводе лишь итоги', t => {
  const print = t.mock.method(console,'table',() => {});
  const log = t.mock.method(console,'log',() => {});
  const answers = [
    ['ok', 'ok'], ['ok', 'guess', 'a_z'], ['ok', 'ask'],
    ['a_flip', 'unknown'], ['a_flip', 'guess', 'a_flip'], ['a_flip', 'ok'],
    ['a_y', 'ok'], ['a_y', 'guess', 'a_flip'],
    ['other', 'guess', 'a_flip'], ['other', 'ok'], ['other', 'unknown'],
    ['a_flip+a_vertex', 'guess', 'a_vertex'], ['a_flip+a_vertex', 'guess', 'a_z']
  ];
  const cases = answers.map(([truth],i) => ({
    id:'test-'+i, task:'a', variant:1, values:{H:12345}, truth
  }));
  let i = 0;
  const rows = score(cases, input => {
    assert.deepEqual(input,{task:'a',variant:1,values:{H:12345}});
    input.values.H = 0;
    const [,kind,code] = answers[i++];
    return {kind,code};
  });
  assert.equal(i,cases.length);
  assert(cases.every(r => r.values.H === 12345));
  assert.equal(log.mock.callCount(),0);
  assert.equal(print.mock.callCount(),1);
  assert.doesNotMatch(JSON.stringify(print.mock.calls[0].arguments),/test-|12345|a_flip|a_vertex/);
  assert.deepEqual(rows, {
    ok:     {correct:1, unsure:1, wrong:1, missed:0, total:3},
    single: {correct:1, unsure:1, wrong:1, missed:1, total:4},
    other:  {correct:0, unsure:1, wrong:1, missed:1, total:3},
    double: {correct:1, unsure:0, wrong:1, missed:0, total:2},
    near:   {correct:1, unsure:0, wrong:0, missed:0, total:1}
  });
});

test('Две непересекающиеся выборки с заданными долями и охватом вариантов', t => {
  t.mock.method(console,'table',() => {});
  const seen = new Set(), ids = new Set();
  const tasks = {a:'H SA4 alpha',b:'dih CA5 SA5',c:'AB BC CA',d:'phi AS0'};
  const all = [];
  for (const name of ['open','sealed']) {
    const cases = require('./fp-'+name+'.json');
    assert.equal(cases.length,100);
    for (const row of cases) {
      assert(Object.keys(row).sort().join(' ') === 'id task truth values variant');
      const {id,task,variant,values,truth} = row;
      assert(Number.isInteger(variant) && variant >= 1 && variant <= 30);
      assert(Object.keys(values).join(' ') === tasks[task]);
      assert(Object.values(values).every(x => Number.isFinite(x) && x >= 0));
      const parts = truth.split('+');
      assert(truth === 'ok' || truth === 'other' ||
        (parts.length <= 2 && parts.every(code => code.startsWith(task+'_'))));
      seen.add([task,variant,truth].join('/'));
      ids.add(id);
    }
    for (const task of Object.keys(tasks)) assert.equal(cases.filter(r => r.task === task).length,25);
    const rows = score(cases, () => ({kind:'unknown'}));
    assert.deepEqual(Object.values(rows).map(r => r.unsure),[20,50,15,15,0]);
    const baseline = score(cases, () => ({kind:'ok'}));
    assert(baseline.near.total > 0);
    assert.equal(Object.values(baseline).reduce((n,r) => n+r.total,0),100);
    all.push(...cases);
  }
  assert.equal(ids.size,200);
  assert.equal(seen.size,200);
  for (const key of Object.keys(tasks)) {
    const task = all.filter(row => row.task === key);
    assert.equal(new Set(task.map(r => r.variant)).size,30);
    assert.equal(task.filter(row => row.truth === 'ok').length,10);
    assert.equal(task.filter(row => row.truth.startsWith(key+'_') && !row.truth.includes('+')).length,25);
  }
});
