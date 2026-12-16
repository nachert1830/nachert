/* ═══════════ Чертёжная доска · задачи ═══════════
   Задача — {title, text, P: {A: [x, y, z]…} (мм), segs: [['A','B']…] — отрезки в обеих проекциях,
             extra: [{seg|circ|arc|ax…}] — готовые линии на эпюре (поверхности ДЗ №5), ask: [{q, a, u}] — ответы для проверки}.
   1) Олимпиадные шаблоны: числа по умолчанию — от постоянного зерна (задача у всех одна и та же), «Другие числа» — новое зерно.
      Ответ считается в пространстве (DG.V3), независимо от чертежа: студент строит, меряет и сверяет.
   2) ДЗ №1, 2, 3, 5 — данные вариантов из реестра сайта (DZR, файлы dz/ng/N/variants.js). */
(function (root) {
'use strict';
const DG = root.DG || (typeof require !== 'undefined' ? require('./geom.js') : null);
const V = DG.V3;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R5 = (r, lo, hi) => lo + 5 * Math.floor(r() * ((hi - lo) / 5 + 1));
const pt = (r, x = [5, 165], y = [5, 115], z = [5, 115]) => [R5(r, x[0], x[1]), R5(r, y[0], y[1]), R5(r, z[0], z[1])];
const inTri = (K, A, B, C, m) => {   // K в треугольнике ABC (на его плоскости) с запасом m мм от сторон
  const n = V.normal(A, B, C), N = V.len(n);
  return [[A, B], [B, C], [C, A]].every(([P, Q]) => V.dot(V.crs(V.sub(Q, P), V.sub(K, P)), n) / N / V.dist(P, Q) > m);
};
const minEdge = (...P) => { let m = Infinity; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) m = Math.min(m, V.dist(P[i], P[j])); return m; };
/* двугранный угол при ребре AB между гранями ABC и ABD (0…180°) */
function dihedral(A, B, C, D) {
  const u = V.sub(B, A), L = V.len(u), e = u.map(x => x / L);
  const perp = P => { const w = V.sub(P, A), t = V.dot(w, e); return [w[0] - e[0] * t, w[1] - e[1] * t, w[2] - e[2] * t]; };
  const a = perp(C), b = perp(D);
  return Math.acos(Math.max(-1, Math.min(1, V.dot(a, b) / V.len(a) / V.len(b)))) * 180 / Math.PI;
}
const angAt = (A, B, C) => { const u = V.sub(B, A), v = V.sub(C, A); return Math.acos(Math.max(-1, Math.min(1, V.dot(u, v) / V.len(u) / V.len(v)))) * 180 / Math.PI; };
/* центр описанной сферы тетраэдра */
function circumsphere(A, B, C, D) {
  const r = [B, C, D].map(P => V.sub(P, A)), q = r.map(v => V.dot(v, v) / 2);
  const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D0 = det(r); if (Math.abs(D0) < 1e-6) return null;
  const col = i => r.map((row, k) => row.map((v, j) => j === i ? q[k] : v));
  const O = [0, 1, 2].map(i => det(col(i)) / D0);
  return { O: [A[0] + O[0], A[1] + O[1], A[2] + O[2]], R: V.len(O) };
}
/* отрезок пересечения плоских треугольников (для ответа «длина линии пересечения») */
function triTri(T1, T2) {
  const cut = (T, P) => {   // точки, где стороны T пересекают плоскость P
    const n = V.normal(P[0], P[1], P[2]), s = T.map(X => V.dot(V.sub(X, P[0]), n)), out = [];
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if ((s[i] > 0) !== (s[j] > 0)) { const t = s[i] / (s[i] - s[j]); out.push(T[i].map((v, k) => v + (T[j][k] - v) * t)); } }
    return out.length === 2 ? out : null;
  };
  const a = cut(T1, T2), b = cut(T2, T1); if (!a || !b) return 0;
  const d = V.sub(a[1], a[0]), L = V.len(d), e = d.map(x => x / L), t = X => V.dot(V.sub(X, a[0]), e);
  const lo = Math.max(0, Math.min(t(b[0]), t(b[1]))), hi = Math.min(L, Math.max(t(b[0]), t(b[1])));
  return Math.max(0, hi - lo);
}

/* ── олимпиадные шаблоны: gen(r) → {P, ask} или null (не подошло — следующая попытка) ── */
const OLY = [
  { id: 'dpl', title: 'Расстояние от точки до плоскости', lvl: 1,
    text: 'Определить расстояние от точки D до плоскости треугольника ABC. Построить проекции перпендикуляра DK и его основания K.',
    segs: [['A', 'B'], ['B', 'C'], ['C', 'A']],
    gen(r) { const A = pt(r), B = pt(r), C = pt(r), D = pt(r); if (V.area(A, B, C) < 2500 || minEdge(A, B, C, D) < 40) return null;
      const d = V.distPlane(D, A, B, C); if (d < 25 || d > 80) return null;
      return { P: { A, B, C, D }, ask: [{ q: 'DK', a: d, u: 'мм' }] }; } },
  { id: 'dl', title: 'Расстояние от точки до прямой', lvl: 1,
    text: 'Определить расстояние от точки C до прямой AB. Построить проекции перпендикуляра CK к прямой AB.',
    segs: [['A', 'B']],
    gen(r) { const A = pt(r), B = pt(r), C = pt(r); if (V.dist(A, B) < 90) return null; const d = V.distLine(C, A, B); if (d < 25 || d > 80) return null;
      return { P: { A, B, C }, ask: [{ q: 'CK', a: d, u: 'мм' }] }; } },
  { id: 'lp', title: 'Прямая и плоскость: точка встречи, видимость', lvl: 1,
    text: 'Найти точку K пересечения прямой MN с плоскостью треугольника ABC. Определить видимость прямой на π₁ и π₂. Ответ — высота точки K над π₁ (координата z).',
    segs: [['A', 'B'], ['B', 'C'], ['C', 'A'], ['M', 'N']],
    gen(r) { const A = pt(r), B = pt(r), C = pt(r), M = pt(r), N = pt(r); if (V.area(A, B, C) < 3000 || minEdge(A, B, C) < 50 || V.dist(M, N) < 90) return null;
      const n = V.normal(A, B, C), sM = V.dot(V.sub(M, A), n), sN = V.dot(V.sub(N, A), n); if (sM * sN >= 0) return null;
      const t = sM / (sM - sN); if (t < 0.25 || t > 0.75) return null;
      const K = M.map((v, i) => v + (N[i] - v) * t); if (!inTri(K, A, B, C, 8)) return null;
      return { P: { A, B, C, M, N }, ask: [{ q: 'z точки K', a: K[2], u: 'мм' }] }; } },
  { id: 'tt', title: 'Пересечение двух треугольников', lvl: 2,
    text: 'Построить линию пересечения треугольников ABC и DEF, определить видимость. Ответ — длина линии пересечения (натуральная величина).',
    segs: [['A', 'B'], ['B', 'C'], ['C', 'A'], ['D', 'E'], ['E', 'F'], ['F', 'D']],
    gen(r) { const A = pt(r), B = pt(r), C = pt(r), D = pt(r), E = pt(r), F = pt(r);
      if (V.area(A, B, C) < 3000 || V.area(D, E, F) < 3000 || minEdge(A, B, C, D, E, F) < 30) return null;
      const L = triTri([A, B, C], [D, E, F]); if (L < 30) return null;
      return { P: { A, B, C, D, E, F }, ask: [{ q: 'длина линии пересечения', a: L, u: 'мм' }] }; } },
  { id: 'nv', title: 'Натуральная величина треугольника', lvl: 2,
    text: 'Определить натуральную величину треугольника ABC (замена плоскостей проекций или вращение вокруг прямой уровня). Ответ — угол при вершине A.',
    segs: [['A', 'B'], ['B', 'C'], ['C', 'A']],
    gen(r) { const A = pt(r), B = pt(r), C = pt(r); if (V.area(A, B, C) < 2500 || minEdge(A, B, C) < 50) return null;
      const a = angAt(A, B, C); if (a < 35 || a > 115) return null;
      return { P: { A, B, C }, ask: [{ q: '∠BAC', a, u: '°' }] }; } },
  { id: 'apl', title: 'Углы наклона плоскости', lvl: 2,
    text: 'Определить углы наклона плоскости треугольника ABC к плоскостям проекций π₁ и π₂ (линии ската по горизонтали и фронтали).',
    segs: [['A', 'B'], ['B', 'C'], ['C', 'A']],
    gen(r) { const A = pt(r), B = pt(r), C = pt(r); if (V.area(A, B, C) < 2500 || minEdge(A, B, C) < 50) return null;
      const n = V.normal(A, B, C), a1 = V.angPlaneH(n), a2 = V.angPlaneV(n); if (a1 < 15 || a1 > 75 || a2 < 15 || a2 > 75) return null;
      return { P: { A, B, C }, ask: [{ q: 'угол с π₁', a: a1, u: '°' }, { q: 'угол с π₂', a: a2, u: '°' }] }; } },
  { id: 'alp', title: 'Угол между прямой и плоскостью', lvl: 2,
    text: 'Определить угол между прямой DE и плоскостью треугольника ABC.',
    segs: [['A', 'B'], ['B', 'C'], ['C', 'A'], ['D', 'E']],
    gen(r) { const A = pt(r), B = pt(r), C = pt(r), D = pt(r), E = pt(r); if (V.area(A, B, C) < 2500 || minEdge(A, B, C, D, E) < 40) return null;
      const a = V.angLinePlane(V.sub(E, D), V.normal(A, B, C)); if (a < 20 || a > 70) return null;
      return { P: { A, B, C, D, E }, ask: [{ q: 'угол φ', a, u: '°' }] }; } },
  { id: 'skew', title: 'Расстояние между скрещивающимися прямыми', lvl: 3,
    text: 'Определить расстояние между скрещивающимися прямыми AB и CD и построить проекции их общего перпендикуляра.',
    segs: [['A', 'B'], ['C', 'D']],
    gen(r) { const A = pt(r), B = pt(r), C = pt(r), D = pt(r); if (V.dist(A, B) < 90 || V.dist(C, D) < 90) return null;
      if (V.angLines(V.sub(B, A), V.sub(D, C)) < 25) return null; const d = V.distSkew(A, B, C, D); if (d < 20 || d > 70) return null;
      return { P: { A, B, C, D }, ask: [{ q: 'расстояние', a: d, u: 'мм' }] }; } },
  { id: 'par', title: 'Расстояние между параллельными прямыми', lvl: 2,
    text: 'Прямые AB и CD параллельны. Определить расстояние между ними.',
    segs: [['A', 'B'], ['C', 'D']],
    gen(r) { const A = pt(r), B = pt(r), C = pt(r); if (V.dist(A, B) < 80) return null; const k = 0.6 + 0.1 * Math.floor(r() * 5);
      const D = C.map((v, i) => Math.round(v + (B[i] - A[i]) * k)); if (D.some((v, i) => v < 0 || v > (i ? 125 : 175))) return null;
      if (V.len(V.crs(V.sub(D, C), V.sub(B, A))) / V.dist(D, C) / V.dist(B, A) > 1e-3) return null;
      const d = V.distLine(C, A, B); if (d < 20 || d > 70) return null;
      return { P: { A, B, C, D }, ask: [{ q: 'расстояние', a: d, u: 'мм' }] }; } },
  { id: 'dih', title: 'Двугранный угол тетраэдра', lvl: 3,
    text: 'Определить двугранный угол при ребре AB тетраэдра ABCD (угол между гранями ABC и ABD). Определить видимость рёбер.',
    segs: [['A', 'B'], ['B', 'C'], ['C', 'A'], ['A', 'D'], ['B', 'D'], ['C', 'D']],
    gen(r) { const A = pt(r), B = pt(r), C = pt(r), D = pt(r); if (minEdge(A, B, C, D) < 50 || V.area(A, B, C) < 2500 || V.area(A, B, D) < 2500) return null;
      const a = dihedral(A, B, C, D); if (a < 35 || a > 140) return null;
      return { P: { A, B, C, D }, ask: [{ q: 'угол при ребре AB', a, u: '°' }] }; } },
  { id: 'sph', title: 'Сфера, описанная около тетраэдра', lvl: 3,
    text: 'Построить проекции центра O сферы, описанной около тетраэдра SABC (точка, равноудалённая от четырёх вершин), и определить радиус сферы.',
    segs: [['A', 'B'], ['B', 'C'], ['C', 'A'], ['S', 'A'], ['S', 'B'], ['S', 'C']],
    gen(r) { const A = pt(r), B = pt(r), C = pt(r), S = pt(r); if (minEdge(A, B, C, S) < 50 || V.area(A, B, C) < 3000 || V.distPlane(S, A, B, C) < 40) return null;
      const s = circumsphere(A, B, C, S); if (!s || s.R < 45 || s.R > 85) return null;
      return { P: { S, A, B, C }, ask: [{ q: 'радиус R', a: s.R, u: 'мм' }] }; } },
];
const SEED0 = { dpl: 11, dl: 7, lp: 23, tt: 5, nv: 3, apl: 17, alp: 9, skew: 4, par: 2, dih: 6, sph: 8 };

function olympiad(id, seed) {
  const T = OLY.find(t => t.id === id); if (!T) return null;
  let s = seed == null ? (SEED0[id] || 1) * 1009 : seed;
  for (let tries = 0; tries < 4000; tries++, s++) {
    const g = T.gen(rng(s)); if (!g) continue;
    return { kind: 'oly', id, seed: s, title: T.title, text: T.text, P: g.P, segs: T.segs, ask: g.ask.map(q => ({ q: q.q, a: Math.round(q.a * 10) / 10, u: q.u })) };
  }
  return null;
}

/* ── ДЗ сайта ── */
const DZ_OK = ['ng1', 'ng2', 'ng3', 'ng5'];
function dzList() {
  const R = root.DZR; if (!R) return [];
  return DZ_OK.map(id => R.get(id)).filter(d => d && d.V).map(d => ({ id: d.id, num: d.num, title: d.title, count: Object.keys(d.V).length }));
}
/* поверхности ДЗ №5 — линии эпюра в координатах мира (мм): front (−x; z), top (−x; −y) */
function surf5(p) {
  const F = P => DG.front(P), T = P => DG.top(P), X = [];
  if (p.t === 'cone') {
    const O = p.O, S = p.S, R = p.R;
    X.push({ seg: [F([O[0] - R, O[1], O[2]]), F([O[0] + R, O[1], O[2]])] }, { seg: [F([O[0] - R, O[1], O[2]]), F(S)] }, { seg: [F([O[0] + R, O[1], O[2]]), F(S)] });
    X.push({ circ: [T(O), R] });
    X.push({ ax: [F([O[0], O[1], O[2] - 8]), F([O[0], O[1], S[2] + 8])] }, { ax: [T([O[0] - R - 8, O[1], 0]), T([O[0] + R + 8, O[1], 0])] }, { ax: [T([O[0], O[1] - R - 8, 0]), T([O[0], O[1] + R + 8, 0])] });
  } else if (p.t === 'cyl') {
    const A = p.O1, B = p.O2, R = p.R;
    const a1 = F([A[0] - R, A[1], A[2]]), a2 = F([A[0] + R, A[1], A[2]]), b1 = F([B[0] - R, B[1], B[2]]), b2 = F([B[0] + R, B[1], B[2]]);
    X.push({ seg: [a1, a2] }, { seg: [b1, b2] }, { seg: [a1, b1] }, { seg: [a2, b2] }, { ax: [F(A), F(B)] });
    const ta = T(A), tb = T(B), d = DG.unit(DG.sub(tb, ta)), n = [-d[1] * R, d[0] * R];
    X.push({ circ: [ta, R] }, { circ: [tb, R] }, { seg: [DG.add(ta, n), DG.add(tb, n)] }, { seg: [DG.sub(ta, n), DG.sub(tb, n)] }, { ax: [ta, tb] });
  } else if (p.t === 'ogive') {
    const O = p.O, R = p.R, a = p.a, h = Math.sqrt(R * R - a * a);
    const L = F([O[0] - a, O[1], O[2]]), Rr = F([O[0] + a, O[1], O[2]]), top = F([O[0], O[1], O[2] + h]);
    // дуга с центром в одном конце диаметра проходит через другой конец и вершину
    X.push({ seg: [L, Rr] }, { arc: [Rr, L, top] }, { arc: [L, top, Rr] });
    X.push({ circ: [T(O), a] }, { ax: [F([O[0], O[1], O[2] - 8]), F([O[0], O[1], O[2] + h + 8])] },
      { ax: [T([O[0] - a - 8, O[1], 0]), T([O[0] + a + 8, O[1], 0])] }, { ax: [T([O[0], O[1] - a - 8, 0]), T([O[0], O[1] + a + 8, 0])] });
  }
  return X;
}
function dzTask(id, n) {
  const R = root.DZR, d = R && R.get(id); if (!d || !d.V || !d.V[n]) return null;
  const D = d.V[n], src = d.variants, ty = R.typeOf(id, n) || {};
  const names = src.points(n).filter(k => D[k]);
  const P = {}; names.forEach(k => { P[k] = D[k]; });
  const t = { kind: 'dz', id, n, title: d.label + ' · вариант ' + n, sub: ty.name || d.title, text: src.text(n), P, segs: [], extra: [], ask: [] };
  if (id === 'ng1') t.segs = [['M', 'N']];
  if (id === 'ng2') { t.segs = [['E', 'F']]; if (ty.code === '2a') t.segs.push(['A', 'B'], ['B', 'C'], ['C', 'A']); if (ty.code === '2b') t.segs.push(['B', 'C']); if (ty.code === '2c') t.segs.push(['A', 'K']);
    const pr = src.params(n); if (pr && pr.h) t.text += ' (высота ' + pr.h + ' мм)'; }
  if (id === 'ng3') {
    const { A, B, C, S } = D; t.segs = [['S', 'A'], ['S', 'B'], ['S', 'C'], ['A', 'B'], ['B', 'C'], ['C', 'A']];
    const r1 = x => Math.round(x * 10) / 10;
    t.ask = [{ q: '1) высота пирамиды', a: r1(V.distPlane(S, A, B, C)), u: 'мм' }, { q: '2) угол SAB с ABC', a: r1(dihedral(A, B, C, S)), u: '°' },
      { q: '3) ∠BAC в истинном виде', a: r1(angAt(A, B, C)), u: '°' }, { q: '4) угол SA с ABC', a: r1(V.angLinePlane(V.sub(S, A), V.normal(A, B, C))), u: '°' }];
  }
  if (id === 'ng5') { t.segs = [['A', 'B']]; t.extra = surf5(src.params(n)); t.sub = ty.name; }
  return t;
}

/* ── своя задача: «A(60; 105; 70)», «B 25 45 40», отрезки — «AB BC CA» ── */
function parseOwn(title, text, ptsText, segText) {
  const P = {}, bad = [];
  String(ptsText || '').split(/\n+|(?<=\))\s*[,;]?\s*/).map(s => s.trim()).filter(Boolean).forEach(s => {
    const m = s.match(/^([A-Za-zА-Яа-я][0-9₀-₉]*)\s*[(:=]?\s*(-?\d+(?:[.,]\d+)?)[\s,;]+(-?\d+(?:[.,]\d+)?)[\s,;]+(-?\d+(?:[.,]\d+)?)\s*\)?$/);
    if (m) P[m[1]] = [m[2], m[3], m[4]].map(v => +v.replace(',', '.')); else bad.push(s);
  });
  const names = Object.keys(P).sort((a, b) => b.length - a.length), segs = [];
  String(segText || '').split(/[\s,;]+/).filter(Boolean).forEach(w => {
    const parts = []; let s = w;
    while (s) { const k = names.find(n => s.startsWith(n)); if (!k) { parts.length = 0; break; } parts.push(k); s = s.slice(k.length); }
    if (parts.length >= 2) for (let i = 1; i < parts.length; i++) segs.push([parts[i - 1], parts[i]]); else bad.push(w);
  });
  return { task: { kind: 'own', title: title || 'Своя задача', text: text || '', P, segs, ask: [] }, bad };
}

const API = { OLY, olympiad, dzList, dzTask, surf5, parseOwn, dihedral, angAt, circumsphere, triTri, rng };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DTASK = API;
})(typeof self !== 'undefined' ? self : this);
