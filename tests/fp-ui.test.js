const test = require('node:test');
const assert = require('node:assert/strict');
const {parseMeasure, taskLink} = require('../new/fp-ui.js');

test('Замеры и границы', () => {
  for (const s of ['0','42','42,5',' 42.5 ','400'])
    assert.equal(parseMeasure(s), Number(s.replace(',', '.')));
  for (const s of ['','  ','-1','400,01','1e2','0xff','42мм','1,2.3'])
    assert.equal(typeof parseMeasure(s), 'string');
});

test('Ссылка на задачу', () => {
  const base = 'https://example.org/';
  assert.equal(taskLink('/task', base), base + 'task');
  for (const s of [undefined, '', 'javascript:void(0)', 'data:text/html,x'])
    assert.equal(taskLink(s, base), null);
});
