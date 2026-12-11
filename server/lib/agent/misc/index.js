'use strict';
/* Генеративная библиотека заблуждений РК3. Ядро (rk3/gen.js) строит задачу; здесь та же задача решается
   повторно с одной типовой ошибкой (возмущение построения), а diagnose по числу, точкам или нормали студента
   узнаёт ошибку без языковой модели. Ядро не меняется: берём make() и его meta.
   mutants(seed, topic) → [{err_id, desc, answer_wrong, points_wrong, distinct}]
   diagnose(seed, topic, student) → [{err_id, score}], student = число | {ans, points:{имя:[x,y,z]}, n:[x,y,z]} */
const G = require('../../rk3/gen.js');

/* ── векторы ── */
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b) => a.map((v, i) => v + b[i]);
const mul = (a, k) => a.map(v => v * k), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const len = a => Math.sqrt(dot(a, a)), unit = a => mul(a, 1 / len(a)), dist = (a, b) => len(sub(a, b));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const prH = p => [p[0], p[1]], prF = p => [p[0], p[2]];   /* π₁: (x, y), π₂: (x, z) */
const len2 = a => Math.hypot(a[0], a[1]);

/* основание перпендикуляра из X на прямую P1P2 — по-честному (верно) */
const foot = (X, P1, P2) => { const w = sub(P2, P1); return add(P1, mul(w, dot(sub(X, P1), w) / dot(w, w))); };
/* «на глаз»: X′D′ ⟂ a′ (или X″D″ ⟂ a″) на одной проекции; D — точка a с такой проекцией */
const footEye = (X, P1, P2, pr) => { const w = pr(sub(P2, P1)), r = pr(sub(X, P1)); return add(P1, mul(sub(P2, P1), (r[0] * w[0] + r[1] * w[1]) / (w[0] * w[0] + w[1] * w[1]))); };
/* плоскость через X «перпендикулярно» направлению a: верно h=(−ay,ax,0), f=(−az,0,ax); swap — прямые углы взяты не на тех проекциях */
function planeDir(a, swap) { const h = swap ? [-a[2], a[0], 0] : [-a[1], a[0], 0], f = swap ? [-a[1], 0, a[0]] : [-a[2], 0, a[0]]; const n = cross(h, f); return len(n) < 1e-9 ? null : unit(n); }
/* точка встречи прямой L1L2 с плоскостью (X, n) */
function meet(L1, L2, X, n) { const w = sub(L2, L1), den = dot(w, n); if (Math.abs(den) < 1e-9) return null; return add(L1, mul(w, dot(sub(X, L1), n) / den)); }
const footSwap = (X, P1, P2) => { const n = planeDir(sub(P2, P1), true); return n && meet(P1, P2, X, n); };

/* натуральная длина отрезка XY и её типовые искажения */
const LEN = {
  ok: (X, Y) => dist(X, Y),
  len_proj_H: (X, Y) => len2(prH(sub(Y, X))),       /* длина по горизонтальной проекции */
  len_proj_F: (X, Y) => len2(prF(sub(Y, X))),       /* длина по фронтальной проекции */
  tri_wrong_leg: (X, Y) => { const v = sub(Y, X); return Math.hypot(v[0], v[1], v[1]); }   /* прямоугольный треугольник на π₁ с катетом Δy вместо Δz */
};
/* ошибки поиска основания перпендикуляра: [ключ, функция основания] */
const FOOT = {
  ok: foot,
  perp_eye_H: (X, P1, P2) => footEye(X, P1, P2, prH),
  perp_eye_F: (X, P1, P2) => footEye(X, P1, P2, prF),
  perp_swap_hf: footSwap
};
const DESC = {
  len_proj_H: 'Натуральная длина взята по горизонтальной проекции (без прямоугольного треугольника)',
  len_proj_F: 'Натуральная длина взята по фронтальной проекции (без прямоугольного треугольника)',
  tri_wrong_leg: 'В прямоугольном треугольнике на π₁ второй катет — разность y, а не z',
  perp_eye_H: 'Перпендикуляр проведён «на глаз»: A′D′ ⟂ a′ на горизонтальной проекции',
  perp_eye_F: 'Перпендикуляр проведён «на глаз»: A″D″ ⟂ a″ на фронтальной проекции',
  perp_swap_hf: 'Прямые углы не на тех проекциях: h′ ⟂ a″, f″ ⟂ a′ — плоскость не перпендикулярна a',
  sq_half_diag_as_side: 'Квадрат по диагонали: сторона принята равной половине диагонали d',
  sq_diag_as_side: 'Квадрат по диагонали: в ответ дана диагональ 2d вместо стороны d·√2',
  rhomb_ratio_inv: 'Ромб: отношение диагоналей перевёрнуто (BO = AO·k вместо AO/k)',
  eq_tan60: 'Равносторонний: половина стороны = высота·tg 60° вместо tg 30°',
  eq_height_as_side: 'Равносторонний: высота принята за сторону',
  iso_no_half: 'Равнобедренный: основание = k·высота отложено от середины в каждую сторону (забыта половина)',
  rect_ratio_inv: 'Прямоугольник: отношение сторон перевёрнуто (BC = AB/k)',
  parK_ratio_inv: 'Прямоугольник между параллельными: отношение сторон перевёрнуто (AD = AB/k)',
  parR_diag_as_side: 'Прямоугольник по диагонали: диагональ отложена как сторона',
  apex_foot_on_a: 'Вершина A найдена как основание перпендикуляра из K на a, а не как a ∩ Γ (Γ ⟂ b через K)',
  apex_swap_hf: 'Плоскость Γ через K построена с прямыми углами не на тех проекциях (h′ ⟂ b″, f″ ⟂ b′)',
  iso_k_times_h: 'Равнобедренный: половина основания = k·AK вместо AK·√(k² − 1)',
  isoB_no_half: 'Основание = k·AK отложено от K в каждую сторону (забыта половина)',
  sq_side_for_diag: 'Квадрат: в ответ дана сторона AK·√2 вместо диагонали BD = 2·AK',
  half_reported: 'В ответ дана половина искомого отрезка (KB вместо BC)',
  second_mirror: 'Вторая проекция A взята не на той ветви параллели (невидимая точка, знак координаты)',
  n_radial: 'Нормаль проведена по радиусу параллели, перпендикулярно оси (как у цилиндра)',
  n_pole: 'Нормаль сферы проведена через полюс, а не через центр',
  cone_n_apex: 'Нормаль конуса проведена через вершину S',
  cone_n_base_center: 'Нормаль конуса проведена через центр основания (как у сферы)',
  cyl_n_center: 'Нормаль цилиндра проведена через центр цилиндра на оси (как у сферы)',
  tor_n_center: 'Нормаль тора проведена через центр тора C, а не через центр образующей S',
  lem_S_same_side: '«Лимон»: центр дуги S взят по ту же сторону оси, что и A'
};

/* ── задача А: перпендикуляр ── */
function perpModel(m, ft, ln) { const D = FOOT[ft](m.A, m.P1, m.P2); if (!D) return null; return { ans: LEN[ln](m.A, D), points: { D } }; }

/* ── задача А: фигура на прямой. Возвращает ответ и вершины по основанию O, длине d и формуле ── */
const FIGF = {   /* m — что откладывать по прямой, ans — ответ по d */
  sqD: { m: d => d, ans: d => d * Math.SQRT2 }, rhomb: { m: (d, k) => d / k, ans: (d, k) => Math.hypot(d, d / k) },
  sqS: { m: d => d, ans: d => d }, eq: { m: d => d / Math.sqrt(3), ans: d => 2 * d / Math.sqrt(3) },
  iso: { m: (d, k) => k * d / 2, ans: (d, k) => k * d }, rect: { m: (d, k) => k * d, ans: (d, k) => k * d },
  par: { m: d => d, ans: d => d }, parR: { m: (d, k, L) => Math.sqrt(L * L - d * d), ans: (d, k, L) => Math.sqrt(L * L - d * d) },
  parK: { m: (d, k) => k * d, ans: (d, k) => k * d }
};
const FIGX = {   /* ошибки формулы: kind → {ключ: {m, ans}} */
  sqD: { sq_half_diag_as_side: { m: d => d / Math.SQRT2, ans: d => d }, sq_diag_as_side: { m: d => d, ans: d => 2 * d } },
  rhomb: { rhomb_ratio_inv: { m: (d, k) => d * k, ans: (d, k) => Math.hypot(d, d * k) } },
  eq: { eq_tan60: { m: d => d * Math.sqrt(3), ans: d => 2 * d * Math.sqrt(3) }, eq_height_as_side: { m: d => d / 2, ans: d => d } },
  iso: { iso_no_half: { m: (d, k) => k * d, ans: (d, k) => 2 * k * d } },
  rect: { rect_ratio_inv: { m: (d, k) => d / k, ans: (d, k) => d / k } },
  parK: { parK_ratio_inv: { m: (d, k) => d / k, ans: (d, k) => d / k } },
  parR: { parR_diag_as_side: { m: (d, k, L) => L, ans: (d, k, L) => L } }
};
const isPar = kind => kind === 'par' || kind === 'parR' || kind === 'parK';
function figModel(q, ft, ln, fx) {
  const M = q.meta, kind = q.kind, k = q.k, L = M.L, par = isPar(kind), [P1, P2] = par ? M.lines.b : M.lines.a;
  const O = FOOT[ft](M.A, P1, P2); if (!O) return null;
  const d = LEN[ln](M.A, O), F = fx ? FIGX[kind][fx] : FIGF[kind], m = F.m(d, k, L); if (!isFinite(m)) return null;
  const V = M.V, P = {};
  if (kind === 'sqD' || kind === 'rhomb' || kind === 'eq' || kind === 'iso') { const u = unit(sub(V.B, M.D)), n2 = kind === 'eq' || kind === 'iso' ? 'C' : 'D'; P.B = add(O, mul(u, m)); P[n2] = add(O, mul(u, -m)); }
  else if (kind === 'sqS' || kind === 'rect') { const u = unit(sub(V.C, M.D)); P.B = O; P.C = add(O, mul(u, m)); }
  else { const u = unit(sub(V.D, M.A)); P.B = O; P.D = add(M.A, mul(u, m)); }
  return { ans: F.ans(d, k, L), points: P };
}

/* ── задача А: вершина на другой прямой ── */
const APF = { iso: (h, k) => h * Math.sqrt(k * k - 1), isoB: (h, k) => k * h / 2, eq: h => h / Math.sqrt(3), rt: h => h, sq: h => h };
const APX = {   /* ошибки формулы: kind → {ключ: (h,k) → [m, ans]} */
  iso: { iso_k_times_h: (h, k) => [k * h, 2 * k * h] }, isoB: { isoB_no_half: (h, k) => [k * h, 2 * k * h] },
  eq: { eq_tan60: h => [h * Math.sqrt(3), 2 * h * Math.sqrt(3)] }, sq: { sq_side_for_diag: h => [h, h * Math.SQRT2] }
};
function apexModel(q, how, ln, fx) {
  const M = q.meta, [Pa1, Pa2] = M.lines.a, [Pb1, Pb2] = M.lines.b, K = M.K, ub = unit(sub(M.V.B, K));
  let A;
  if (how === 'apex_foot_on_a') A = foot(K, Pa1, Pa2);
  else { const n = planeDir(sub(Pb2, Pb1), how === 'apex_swap_hf'); A = n && meet(Pa1, Pa2, K, n); }
  if (!A) return null;
  const h = LEN[ln](A, K); let mm = APF[q.kind](h, q.k), ans = 2 * mm;
  if (fx === 'half_reported') ans = mm; else if (fx) [mm, ans] = APX[q.kind][fx](h, q.k);
  const P = { A, B: add(K, mul(ub, mm)) }; P[q.kind === 'sq' ? 'D' : 'C'] = add(K, mul(ub, -mm));
  return { ans, points: P };
}

/* ── группа Б: нормаль в точке A и вторая проекция A ── */
const axisOf = s => ({ c: s.O || s.C || s.Q, ax: s.ax || s.d || [0, 0, 1] });
function radial(s, A) { const { c, ax } = axisOf(s), w = sub(A, c); return sub(w, mul(ax, dot(w, ax))); }
function tanMutants(q) {
  const s = q.surf, A = q.A, out = {}, k = q.view === '1' ? 2 : 1, { c, ax } = axisOf(s);
  /* вторая проекция A — не та ветвь: зеркально неизвестную координату относительно оси (если точка остаётся на поверхности) */
  const Am = A.slice(); Am[k] = 2 * c[k] - A[k];
  const onS = p => { const sf = SURF(s); return sf && Math.abs(sf(p)) < 1e-3 && (s.k !== 'hem' && s.k !== 'lem' || p[2] >= c[2] - 1e-6); };
  if (dist(Am, A) > 1e-6 && onS(Am)) out.second_mirror = { points: { A: Am } };
  const nd = v => ({ n: unit(v) });
  out.n_radial = nd(radial(s, A));
  if (s.k === 'sph' || s.k === 'hem') out.n_pole = nd(sub(A, add(s.O, mul(ax, s.R))));
  if (s.k === 'cone') { out.cone_n_apex = nd(sub(A, s.T)); out.cone_n_base_center = nd(sub(A, s.O)); }
  if (s.k === 'cyl') { delete out.n_radial; out.cyl_n_center = nd(sub(A, add(s.Q, mul(s.d, (s.t0 + s.t1) / 2)))); }
  if (s.k === 'tor' || s.k === 'lem') out.tor_n_center = nd(sub(A, s.C));
  if (s.k === 'lem') { const r = unit(radial(s, A)), S1 = add(s.C, mul(r, s.d)); out.lem_S_same_side = nd(sub(A, S1)); }
  return out;
}
/* уравнения поверхностей — повторяем SF ядра (оно их не экспортирует): нужны только для проверки «точка на поверхности» */
function SURF(s) {
  const h2 = (a, b) => Math.hypot(a, b);
  if (s.k === 'sph' || s.k === 'hem') return p => dist(p, s.O) - s.R;
  if (s.k === 'cone') return p => h2(p[0] - s.O[0], p[1] - s.O[1]) - s.R * (s.O[2] + s.Hc - p[2]) / s.Hc;
  if (s.k === 'cyl') return p => { const w = sub(p, s.Q), t = dot(w, s.d); return len(sub(w, mul(s.d, t))) - s.r; };
  if (s.k === 'tor') return p => { const w = sub(p, s.C), h = dot(w, s.d), rho = len(sub(w, mul(s.d, h))); return h2(rho - s.R, h) - s.r; };
  if (s.k === 'lem') return p => h2(h2(p[0] - s.C[0], p[1] - s.C[1]) + s.d, p[2] - s.C[2]) - s.r;
  return null;
}

/* ── сборка мутантов ── */
const TOL = { ans: 2, pt: 2, deg: 3 };   /* допуск: мм для длин и точек (как q.tol ядра), градусы для нормали */
const ang = (u, v) => Math.acos(Math.min(1, Math.abs(dot(unit(u), unit(v))))) * 180 / Math.PI;
const SUPPORTED = ['perp', 'fig', 'apex', 'tsph', 'tcone', 'ttor'];

function task(seed, topic, o) { o = o || {}; return G.make(topic, seed, !!o.hard, o.kind); }

/* верное решение и все возмущения одной задачи: [{key, sol}] */
function variants(q) {
  const t = q.type, out = [];
  const push = (key, sol) => { if (sol) out.push({ key, sol }); };
  if (t === 'perp' || t === 'fig') {
    const md = t === 'perp' ? (ft, ln) => perpModel(q.meta, ft, ln) : (ft, ln, fx) => figModel(q, ft, ln, fx);
    push('ok', md('ok', 'ok'));
    for (const ft of Object.keys(FOOT)) if (ft !== 'ok') push(ft, md(ft, 'ok'));
    for (const ln of Object.keys(LEN)) if (ln !== 'ok') push(ln, md('ok', ln));
    if (t === 'fig') for (const fx of Object.keys(FIGX[q.kind] || {})) push(fx, md('ok', 'ok', fx));
  } else if (t === 'apex') {
    push('ok', apexModel(q, 'ok', 'ok'));
    for (const how of ['apex_foot_on_a', 'apex_swap_hf']) push(how, apexModel(q, how, 'ok'));
    for (const ln of Object.keys(LEN)) if (ln !== 'ok') push(ln, apexModel(q, 'ok', ln));
    for (const fx of Object.keys(APX[q.kind] || {})) push(fx, apexModel(q, 'ok', 'ok', fx));
    push('half_reported', apexModel(q, 'ok', 'ok', 'half_reported'));
  } else if (t === 'tsph' || t === 'tcone' || t === 'ttor') {
    push('ok', { points: { A: q.A }, n: q.n });
    const ms = tanMutants(q);
    for (const k of Object.keys(ms)) push(k, Object.assign({ points: { A: q.A }, n: q.n }, ms[k]));
  }
  return out;
}

/* отличие решения от верного по каждому каналу, в долях допуска */
function gap(a, b) {
  const g = {};
  if (a.ans != null && b.ans != null) g.ans = Math.abs(a.ans - b.ans) / TOL.ans;
  if (a.points && b.points) { let w = 0; for (const k of Object.keys(a.points)) if (b.points[k]) w = Math.max(w, dist(a.points[k], b.points[k]) / TOL.pt); g.points = w; }
  if (a.n && b.n) g.n = ang(a.n, b.n) / TOL.deg;
  return g;
}

function mutants(seed, topic, o) {
  if (!SUPPORTED.includes(topic)) return [];
  const q = task(seed, topic, o); if (!q) return [];
  const vs = variants(q), ok = vs.find(v => v.key === 'ok'); if (!ok) return [];
  return vs.filter(v => v.key !== 'ok').map(v => {
    const g = gap(v.sol, ok.sol), by = Object.keys(g).filter(c => g[c] > 1);
    return { err_id: 'rk3:' + topic + ':' + v.key, desc: DESC[v.key] || v.key, answer_wrong: v.sol.ans == null ? null : v.sol.ans,
      points_wrong: v.sol.points || null, n_wrong: v.sol.n || null, distinct: by.length > 0, by };
  });
}
/* верное решение в том же виде (для тестов и для наставника) */
function correct(seed, topic, o) { const q = task(seed, topic, o); const v = q && variants(q).find(x => x.key === 'ok'); return v ? Object.assign({ ans: q.ans }, v.sol) : null; }

/* невязка ответа студента st к решению sol по тем каналам, что студент дал (в долях допуска; null — сравнить не с чем) */
function resid(st, sol) {
  let r = null; const up = x => { r = r == null ? x : Math.max(r, x); };
  if (st.ans != null && sol.ans != null) up(Math.abs(st.ans - sol.ans) / TOL.ans);
  if (st.points && sol.points) for (const k of Object.keys(st.points)) if (sol.points[k]) up(dist(st.points[k], sol.points[k]) / TOL.pt);
  if (st.n && sol.n) up(ang(st.n, sol.n) / TOL.deg);
  return r;
}

function diagnose(seed, topic, student, o) {
  if (!SUPPORTED.includes(topic)) return [];
  const q = task(seed, topic, o); if (!q) return [];
  const st = typeof student === 'number' ? { ans: student } : (student || {});
  const vs = variants(q), ok = vs.find(v => v.key === 'ok'); if (!ok) return [];
  const r0 = resid(st, ok.sol); if (r0 == null) return [];
  const hits = [];
  for (const v of vs) {
    if (v.key === 'ok') continue;
    const g = gap(v.sol, ok.sol), ch = Object.keys(g).filter(c => g[c] > 1 && (c !== 'ans' || st.ans != null) && (c !== 'points' || st.points) && (c !== 'n' || st.n));
    if (!ch.length) continue;   /* на том, что дал студент, ошибка неотличима от верного */
    const r = resid(st, v.sol); if (r == null || r > 1 || r >= r0) continue;
    hits.push({ err_id: 'rk3:' + topic + ':' + v.key, r });
  }
  if (!hits.length) return [];
  const w = x => Math.exp(-x * x / 2), tot = hits.reduce((s, h) => s + w(h.r), 0) + w(r0);
  return hits.map(h => ({ err_id: h.err_id, score: +(w(h.r) / tot).toFixed(4) })).sort((a, b) => b.score - a.score);
}

module.exports = { mutants, diagnose, correct, SUPPORTED, DESC, TOL };
