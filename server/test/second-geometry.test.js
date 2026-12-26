'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const help = require('../lib/agent/help');

// Проверяем первую подсказку на реальной задаче РК3, без сети и модели.
test('РК3 csph: наименьшая сфера не обязана касаться сразу обеих поверхностей', { todo: true }, () => {
  const C = help.cOf('csph', 1);
  const [cyl, sphere] = C.q.surfs;
  const d = Math.hypot(...sphere.O.map((x,i) => x-cyl.Q[i]));
  // При радиусе цилиндра секущая сфера пересекает данную по окружности.
  assert.ok(Math.abs(sphere.R-cyl.r) < d && d < sphere.R+cyl.r);
  const hint = help.hint(C, 2, 1, true);
  assert.doesNotMatch(hint.text, /каждой из них только касается/i);
});

test('РК3 esph: отрезки проекций окружностей кольцевого тора не имеют общей точки', { todo: true }, () => {
  const C = help.cOf('esph', 1);
  const tor = C.q.surfs.find(s => s.k === 'tor');
  // Между центром тора и началом каждого отрезка остаётся зазор R − r.
  assert.ok(tor.R > tor.r);
  for (const k of [1,6]) {
    const hint = help.hint(C, k, 1, true);
    assert.doesNotMatch(hint.text, /через какую точку проходят все эти отрезки/i);
  }
});

test('РК3 pl: точка пересечения принадлежит обеим поверхностям', { todo: true }, () => {
  const C = help.cOf('pl', 1);
  const hint = help.hint(C, 8, 1, true);
  assert.doesNotMatch(hint.text, /ближе к наблюдателю, чем обе поверхности/i);
});
