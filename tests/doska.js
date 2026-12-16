/* ═══════════ Чертёжная доска (/doska/): геометрия и ответы задач ═══════════
   1. Пересечения прямая×прямая, прямая×окружность, окружность×окружность — точки лежат на обоих объектах.
   2. Пересчёт по зависимостям: подвинули точку — перпендикуляр, пересечение и окружность-циркуль перестроились верно.
   3. Удаление тянет за собой построенное от объекта.
   4. Олимпиадные шаблоны: числа по умолчанию постоянны, ответы совпадают с независимым счётом
      (расстояние точка–плоскость — через объём тетраэдра, угол — через синус), все координаты в пределах листа.
   5. Своя задача: разбор «A(60; 105; 70)», отрезков «ABCA».
   node tests/doska.js */
'use strict';
const path = require('path');
const DG = require(path.join(__dirname, '..', 'doska', 'geom.js'));
global.DG = DG;
const DT = require(path.join(__dirname, '..', 'doska', 'tasks.js'));
const bad = []; const ok = (c, m) => { if (!c) bad.push(m); };
const near = (a, b, e) => Math.abs(a - b) < (e || 1e-6);

/* 1 */
{
  const objs = [{ id: 1, t: 'pt', x: 0, y: 0 }, { id: 2, t: 'pt', x: 10, y: 5 }, { id: 3, t: 'pt', x: 0, y: 8 }, { id: 4, t: 'pt', x: 12, y: -3 },
    { id: 5, t: 'line', p: 1, q: 2 }, { id: 6, t: 'seg', p: 3, q: 4 }, { id: 7, t: 'circr', c: 3, r: 9 }, { id: 8, t: 'circ', c: 1, p: 4 },
    { id: 9, t: 'ix', a: 5, b: 6, k: 0 }, { id: 10, t: 'ix', a: 5, b: 7, k: 0 }, { id: 11, t: 'ix', a: 5, b: 7, k: 1 }, { id: 12, t: 'ix', a: 7, b: 8, k: 0 }, { id: 13, t: 'ix', a: 7, b: 8, k: 1 }];
  const M = DG.recompute(objs);
  for (const id of [9, 10, 11, 12, 13]) { const o = M.get(id), g = o._g; ok(g, 'пересечение ' + id + ' не найдено'); if (!g) continue;
    const lineA = { ...M.get(o.a)._g, k: 'line' }, lineB = { ...M.get(o.b)._g, k: 'line' };
    ok(DG.distTo(lineA, g.p) < 1e-6 && DG.distTo(lineB, g.p) < 1e-6, 'точка ' + id + ' не лежит на обоих объектах'); }
  ok(DG.dist(M.get(10)._g.p, M.get(11)._g.p) > 1, 'ветви пересечения прямой с окружностью совпали');
}
/* 2 */
{
  const objs = [{ id: 1, t: 'pt', x: 0, y: 0 }, { id: 2, t: 'pt', x: 50, y: 0 }, { id: 3, t: 'seg', p: 1, q: 2 }, { id: 4, t: 'pt', x: 20, y: 30 },
    { id: 5, t: 'perp', p: 4, l: 3 }, { id: 6, t: 'ix', a: 3, b: 5, k: 0 }, { id: 7, t: 'circd', c: 2, p1: 4, p2: 6 }, { id: 8, t: 'on', o: 3, u: 10 }, { id: 9, t: 'mid', p: 1, q: 2 }];
  let M = DG.recompute(objs);
  ok(near(M.get(6)._g.p[0], 20) && near(M.get(6)._g.p[1], 0), 'основание перпендикуляра');
  ok(near(M.get(7)._g.r, 30), 'циркуль: радиус = |K D|');
  objs[3].x = 35; objs[1].y = 50; M = DG.recompute(objs);
  const K = M.get(6)._g.p, P = M.get(4)._g.p, d = M.get(3)._g.d;
  ok(near(DG.dot(DG.sub(P, K), d), 0) && DG.distTo({ ...M.get(3)._g, k: 'line' }, K) < 1e-9, 'после сдвига перпендикуляр не перестроился');
  ok(near(M.get(7)._g.r, DG.dist(P, K)), 'после сдвига радиус циркуля не обновился');
  ok(near(M.get(9)._g.p[0], 25) && near(M.get(9)._g.p[1], 25), 'середина');
  ok(near(DG.dist(M.get(8)._g.p, M.get(1)._g.p), 10), 'точка на отрезке держит расстояние');
  /* 3 */
  const all = DG.dependents(objs, [4]);
  ok([4, 5, 6, 7].every(i => all.has(i)) && !all.has(3) && !all.has(9), 'удаление точки: зависимые ' + [...all]);
}
/* дуга: направление и попадание */
{
  const M = DG.recompute([{ id: 1, t: 'pt', x: 0, y: 0 }, { id: 2, t: 'pt', x: 10, y: 0 }, { id: 3, t: 'pt', x: 0, y: 10 }, { id: 4, t: 'arc', c: 1, p: 2, q: 3, ccw: true }, { id: 5, t: 'arc', c: 1, p: 2, q: 3, ccw: false }]);
  ok(DG.distTo(M.get(4)._g, [7.07, 7.07]) < 0.01 && DG.distTo(M.get(4)._g, [-7.07, -7.07]) > 5, 'дуга против часовой');
  ok(DG.distTo(M.get(5)._g, [-7.07, -7.07]) < 0.01 && DG.distTo(M.get(5)._g, [7.07, 7.07]) > 5, 'дуга по часовой');
}
/* 4 */
{
  const V = DG.V3;
  const vol = (A, B, C, D) => Math.abs(V.dot(V.sub(B, A), V.crs(V.sub(C, A), V.sub(D, A)))) / 6;
  for (const T of DT.OLY) {
    const t1 = DT.olympiad(T.id), t2 = DT.olympiad(T.id);
    ok(t1 && JSON.stringify(t1) === JSON.stringify(t2), T.id + ': вариант по умолчанию не постоянен');
    if (!t1) continue;
    for (const k in t1.P) { const [x, y, z] = t1.P[k]; ok(x >= 0 && x <= 180 && y >= 0 && y <= 130 && z >= 0 && z <= 130, T.id + ': точка ' + k + ' вне листа'); }
    for (const s of t1.segs) ok(t1.P[s[0]] && t1.P[s[1]], T.id + ': отрезок ' + s.join('') + ' без точки');
    for (let seed = 1; seed < 40; seed++) { const t = DT.olympiad(T.id, seed * 7919); ok(t && t.ask.every(a => isFinite(a.a)), T.id + ': вариант ' + seed); }
  }
  const t = DT.olympiad('dpl'), { A, B, C, D } = t.P;
  ok(near(t.ask[0].a, 3 * vol(A, B, C, D) / V.area(A, B, C), 0.06), 'dpl: расстояние не сходится с объёмом');
  const s = DT.olympiad('alp'), n = V.normal(s.P.A, s.P.B, s.P.C), v = V.sub(s.P.E, s.P.D);
  ok(near(s.ask[0].a, Math.asin(Math.abs(V.dot(n, v)) / V.len(n) / V.len(v)) * 180 / Math.PI, 0.06), 'alp: угол прямой с плоскостью');
  const sp = DT.olympiad('sph'), O = DT.circumsphere(sp.P.S, sp.P.A, sp.P.B, sp.P.C).O;
  const r = ['S', 'A', 'B', 'C'].map(k => V.dist(O, sp.P[k])); ok(r.every(x => near(x, r[0], 1e-6)) && near(sp.ask[0].a, r[0], 0.06), 'sph: центр не равноудалён');
  ok(near(DT.dihedral([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]), 90), 'двугранный угол 90°');
  ok(near(DT.triTri([[0, -50, 0], [100, -50, 0], [50, 80, 0]], [[50, 0, -40], [50, 0, 40], [50, 120, 0]]), 80, 1e-6), 'длина линии пересечения треугольников');
}
/* 5 */
{
  const r = DT.parseOwn('t', 'x', 'A(60; 105; 70)\nB 25 45 40\nC=10,20,30\nK1(5,5,5)', 'ABCA AK1');
  ok(JSON.stringify(r.task.P.A) === '[60,105,70]' && r.task.P.K1 && r.task.segs.length === 4 && !r.bad.length, 'разбор своей задачи: ' + JSON.stringify(r));
}
if (bad.length) { console.error('Доска — ошибки (' + bad.length + '):\n  ' + bad.join('\n  ')); process.exit(1); }
console.log('Доска: геометрия, пересчёт, задачи — ок');
