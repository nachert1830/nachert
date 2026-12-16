/* ═══════════ Чертёжная доска · геометрия ═══════════
   Мир — миллиметры, ось Y вверх. Эпюр Монжа: ось x — прямая Y = 0, O — начало координат,
   координата x откладывается ВЛЕВО от O: A″ = (−x; z), A′ = (−x; −y), A‴ = (y; z).
   Чертёж — список объектов в порядке построения; каждый ссылается только на более ранние (по id),
   поэтому пересчёт — один проход: подвинул данную точку — всё построенное от неё перестроилось.
   Объект: {id, t, …ссылки, st — тип линии, c — цвет, name — подпись, lab — сдвиг подписи [px], hid, lock}.
   Типы: pt (свободная x,y) · ix (пересечение a,b, ветвь k) · on (на объекте o, параметр u) · mid (середина p,q)
         seg / line / ray (p,q) · perp / par (p — точка, l — прямая) · vl / hl (линия связи через p)
         circ (центр c, через p) · circr (c, радиус r) · circd (c, радиус = |p1 p2| — циркуль) · arc (c, p — начало, q — конец, ccw)
         txt (x,y,s) · ink (pts [[x,y,w]…]) */
(function (root) {
'use strict';
const EPS = 1e-9;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const crs = (a, b) => a[0] * b[1] - a[1] * b[0], len = a => Math.hypot(a[0], a[1]);
const unit = a => { const l = len(a); return l < EPS ? null : [a[0] / l, a[1] / l]; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const TAU = Math.PI * 2;
const normA = a => ((a % TAU) + TAU) % TAU;

const POINT = new Set(['pt', 'ix', 'on', 'mid']);
const LINE = new Set(['seg', 'line', 'ray', 'perp', 'par', 'vl', 'hl']);
const CIRC = new Set(['circ', 'circr', 'circd', 'arc']);
const kindOf = t => POINT.has(t) ? 'P' : LINE.has(t) ? 'L' : CIRC.has(t) ? 'C' : t === 'txt' ? 'T' : t === 'ink' ? 'I' : '?';

/* ── вычисленная форма: P {p}, L {p, d, k: seg|line|ray, b (конец отрезка), n (длина)}, C {c, r, a0, a1, ccw} ── */
function lineThrough(p, q, k) { const v = sub(q, p), n = len(v), d = unit(v); if (!d) return null; return { K: 'L', p, d, k, b: q, n }; }

function inArc(g, ang) {
  if (g.a0 == null) return true;
  const s = g.ccw ? normA(ang - g.a0) : normA(g.a0 - ang), e = g.ccw ? normA(g.a1 - g.a0) : normA(g.a0 - g.a1);
  return s <= e + 1e-7;
}
/* параметр точки X на линии: t — мм от p вдоль d; лежит ли X на конечной части */
function onLinePart(g, X, tol) {
  const t = dot(sub(X, g.p), g.d);
  if (g.k === 'seg') return t >= -tol && t <= g.n + tol;
  if (g.k === 'ray') return t >= -tol;
  return true;
}
function onPart(g, X, tol) {
  if (g.K === 'L') return onLinePart(g, X, tol);
  if (g.K === 'C') { if (g.a0 == null) return true; const a = Math.atan2(X[1] - g.c[1], X[0] - g.c[0]); return inArc(g, a) || dist(X, arcEnd(g, 0)) < tol || dist(X, arcEnd(g, 1)) < tol; }
  return false;
}
const arcEnd = (g, i) => { const a = i ? g.a1 : g.a0; return [g.c[0] + g.r * Math.cos(a), g.c[1] + g.r * Math.sin(a)]; };

/* ── пересечения: массив из 0–2 точек в устойчивом порядке (ветвь k не скачет при малых сдвигах) ── */
function interLL(a, b) {
  const c = crs(a.d, b.d); if (Math.abs(c) < 1e-10) return [];
  const t = crs(sub(b.p, a.p), b.d) / c; return [add(a.p, mul(a.d, t))];
}
function interLC(l, c) {
  const f = add(l.p, mul(l.d, dot(sub(c.c, l.p), l.d))), h2 = c.r * c.r - dot(sub(c.c, f), sub(c.c, f));
  if (h2 < -1e-7) return []; const h = Math.sqrt(Math.max(0, h2));
  return [sub(f, mul(l.d, h)), add(f, mul(l.d, h))];
}
function interCC(a, b) {
  const v = sub(b.c, a.c), d = len(v); if (d < EPS) return [];
  if (d > a.r + b.r + 1e-7 || d < Math.abs(a.r - b.r) - 1e-7) return [];
  const x = (d * d + a.r * a.r - b.r * b.r) / (2 * d), h = Math.sqrt(Math.max(0, a.r * a.r - x * x));
  const u = mul(v, 1 / d), m = add(a.c, mul(u, x)), n = [-u[1], u[0]];
  return [sub(m, mul(n, h)), add(m, mul(n, h))];
}
function inter(ga, gb) {
  if (!ga || !gb) return [];
  if (ga.K === 'L' && gb.K === 'L') return interLL(ga, gb);
  if (ga.K === 'L' && gb.K === 'C') return interLC(ga, gb);
  if (ga.K === 'C' && gb.K === 'L') return interLC(gb, ga);
  if (ga.K === 'C' && gb.K === 'C') return interCC(ga, gb);
  return [];
}

/* ── вычисление одного объекта по уже вычисленным родителям ── */
function compute(o, M) {
  const P = id => { const x = M.get(id); return x && x._g && x._g.K === 'P' ? x._g.p : null; };
  const G = id => { const x = M.get(id); return x && x._g ? x._g : null; };
  switch (o.t) {
    case 'pt': return { K: 'P', p: [o.x, o.y] };
    case 'mid': { const a = P(o.p), b = P(o.q); return a && b ? { K: 'P', p: mul(add(a, b), 0.5) } : null; }
    case 'ix': { const r = inter(G(o.a), G(o.b)); const p = r[Math.min(o.k || 0, r.length - 1)]; return p ? { K: 'P', p } : null; }
    case 'on': { const g = G(o.o); if (!g) return null;
      if (g.K === 'L') return { K: 'P', p: add(g.p, mul(g.d, o.u)) };
      if (g.K === 'C') return { K: 'P', p: [g.c[0] + g.r * Math.cos(o.u), g.c[1] + g.r * Math.sin(o.u)] };
      return null; }
    case 'seg': case 'line': case 'ray': { const a = P(o.p), b = P(o.q); return a && b ? lineThrough(a, b, o.t === 'line' ? 'line' : o.t) : null; }
    case 'perp': case 'par': { const a = P(o.p), l = G(o.l); if (!a || !l || l.K !== 'L') return null;
      const d = o.t === 'par' ? l.d : [-l.d[1], l.d[0]]; return { K: 'L', p: a, d, k: 'line' }; }
    case 'vl': { const a = P(o.p); return a ? { K: 'L', p: a, d: [0, 1], k: 'line' } : null; }
    case 'hl': { const a = P(o.p); return a ? { K: 'L', p: a, d: [1, 0], k: 'line' } : null; }
    case 'circ': { const c = P(o.c), p = P(o.p); if (!c || !p) return null; const r = dist(c, p); return r > EPS ? { K: 'C', c, r } : null; }
    case 'circr': { const c = P(o.c); return c && o.r > EPS ? { K: 'C', c, r: o.r } : null; }
    case 'circd': { const c = P(o.c), a = P(o.p1), b = P(o.p2); if (!c || !a || !b) return null; const r = dist(a, b); return r > EPS ? { K: 'C', c, r } : null; }
    case 'arc': { const c = P(o.c), a = P(o.p), b = P(o.q); if (!c || !a || !b) return null; const r = dist(c, a); if (r < EPS) return null;
      return { K: 'C', c, r, a0: Math.atan2(a[1] - c[1], a[0] - c[0]), a1: Math.atan2(b[1] - c[1], b[0] - c[0]), ccw: o.ccw !== false }; }
    case 'txt': return { K: 'T', p: [o.x, o.y] };
    case 'ink': return o.pts && o.pts.length ? { K: 'I', pts: o.pts } : null;
  }
  return null;
}

function recompute(objs) {
  const M = new Map();
  for (const o of objs) { o._g = compute(o, M); M.set(o.id, o); }
  return M;
}

/* ── родители и потомки (для удаления: убрал точку — уходит и всё, что от неё построено) ── */
const REFS = ['p', 'q', 'a', 'b', 'o', 'l', 'c', 'p1', 'p2'];
function parents(o) {
  const r = [];
  for (const k of REFS) if (typeof o[k] === 'number' && !(o.t === 'pt' || o.t === 'txt' || o.t === 'ink')) r.push(o[k]);
  return r;
}
function dependents(objs, ids) {
  const out = new Set(ids);
  for (const o of objs) if (parents(o).some(id => out.has(id))) out.add(o.id);
  return out;
}

/* ── расстояние от точки мира X до объекта (для выбора касанием) ── */
function distTo(g, X) {
  if (!g) return Infinity;
  if (g.K === 'P' || g.K === 'T') return dist(g.p, X);
  if (g.K === 'L') {
    let t = dot(sub(X, g.p), g.d);
    if (g.k === 'seg') t = Math.max(0, Math.min(g.n, t)); else if (g.k === 'ray') t = Math.max(0, t);
    return dist(add(g.p, mul(g.d, t)), X);
  }
  if (g.K === 'C') {
    const a = Math.atan2(X[1] - g.c[1], X[0] - g.c[0]);
    if (inArc(g, a)) return Math.abs(dist(g.c, X) - g.r);
    return Math.min(dist(arcEnd(g, 0), X), dist(arcEnd(g, 1), X));
  }
  if (g.K === 'I') {
    let m = Infinity; const p = g.pts;
    for (let i = 0; i < p.length; i++) {
      if (i === 0) { m = Math.min(m, dist(p[0], X)); continue; }
      const a = p[i - 1], b = p[i], v = sub(b, a), L = dot(v, v);
      const t = L < EPS ? 0 : Math.max(0, Math.min(1, dot(sub(X, a), v) / L));
      m = Math.min(m, dist(add(a, mul(v, t)), X));
    }
    return m;
  }
  return Infinity;
}
/* проекция точки на объект: положение и параметр u для точки «на объекте» */
function project(g, X) {
  if (g.K === 'L') {
    let t = dot(sub(X, g.p), g.d);
    if (g.k === 'seg') t = Math.max(0, Math.min(g.n, t)); else if (g.k === 'ray') t = Math.max(0, t);
    return { p: add(g.p, mul(g.d, t)), u: t };
  }
  if (g.K === 'C') {
    let a = Math.atan2(X[1] - g.c[1], X[0] - g.c[0]);
    if (!inArc(g, a)) a = dist(arcEnd(g, 0), X) < dist(arcEnd(g, 1), X) ? g.a0 : g.a1;
    return { p: [g.c[0] + g.r * Math.cos(a), g.c[1] + g.r * Math.sin(a)], u: a };
  }
  return null;
}

/* угол между прямыми, градусы 0…90 */
function angleLL(a, b) { const c = Math.abs(dot(a.d, b.d)); return Math.acos(Math.min(1, c)) * 180 / Math.PI; }

/* ── Монж: 3D-точка → проекции на эпюре ── */
const front = P => [-P[0], P[2]], top = P => [-P[0], -P[1]], side = P => [P[1], P[2]];

/* ── 3D — для ответов задач ── */
const V3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  crs: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
};
V3.dist = (a, b) => V3.len(V3.sub(a, b));
V3.normal = (A, B, C) => V3.crs(V3.sub(B, A), V3.sub(C, A));
V3.distPlane = (P, A, B, C) => { const n = V3.normal(A, B, C); return Math.abs(V3.dot(V3.sub(P, A), n)) / V3.len(n); };
V3.distLine = (P, A, B) => V3.len(V3.crs(V3.sub(P, A), V3.sub(B, A))) / V3.dist(A, B);
V3.distSkew = (A, B, C, D) => { const n = V3.crs(V3.sub(B, A), V3.sub(D, C)); const l = V3.len(n); return l < 1e-9 ? V3.distLine(C, A, B) : Math.abs(V3.dot(V3.sub(C, A), n)) / l; };
const deg = r => r * 180 / Math.PI;
V3.angLines = (a, b) => deg(Math.acos(Math.min(1, Math.abs(V3.dot(a, b)) / V3.len(a) / V3.len(b))));
V3.angLinePlane = (v, n) => 90 - V3.angLines(v, n);
V3.angPlanes = (n1, n2) => V3.angLines(n1, n2);
V3.angPlaneH = n => V3.angLines(n, [0, 0, 1]);   // угол плоскости с π₁
V3.angPlaneV = n => V3.angLines(n, [0, 1, 0]);   // с π₂
V3.area = (A, B, C) => V3.len(V3.normal(A, B, C)) / 2;

const API = { EPS, sub, add, mul, dot, crs, len, unit, dist, kindOf, POINT, LINE, CIRC, compute, recompute, parents, dependents,
  inter, onPart, inArc, distTo, project, angleLL, arcEnd, front, top, side, V3 };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DG = API;
})(typeof self !== 'undefined' ? self : this);
