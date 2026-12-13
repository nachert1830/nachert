/* Библиотека заблуждений РК3 (server/lib/agent/misc): верная модель совпадает с ядром, каждый мутант отличим или честно помечен,
   diagnose восстанавливает подсаженную ошибку и не ругает верный ответ. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const G = require('../lib/rk3/gen.js'), M = require('../lib/agent/misc');

const SEEDS = 200;
let rs = 7; const R = () => { rs = (rs * 1103515245 + 12345) % 2147483648; return rs / 2147483648 - .5; };   /* шум ± половина допуска */
const nz = v => v.map(x => x + R());
function asStudent(sol) { const o = {}; if (sol.ans != null) o.ans = sol.ans + R(); if (sol.points) { o.points = {}; for (const k in sol.points) o.points[k] = nz(sol.points[k]); } if (sol.n) o.n = sol.n.map(x => x + R() * .02); return o; }
const RUNS = [['perp'], ['fig'], ['fig', 'parK'], ['apex'], ['apex', 'isoB'], ['tsph'], ['tcone'], ['ttor']];
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('верная модель библиотеки совпадает с ответом и вершинами ядра', () => {
  for (const t of ['perp', 'fig', 'apex']) for (let s = 1; s <= SEEDS; s++) {
    const q = G.make(t, s, false), c = M.correct(s, t); assert.ok(q && c);
    assert.ok(Math.abs(c.ans - q.ans) < 1e-6, t + ' ' + s + ': ответ');
    const ref = t === 'perp' ? { D: q.meta.D } : t === 'apex' ? Object.assign({ A: q.meta.A }, q.meta.V) : q.meta.V;
    for (const k of Object.keys(c.points)) if (ref[k]) assert.ok(d3(c.points[k], ref[k]) < 1e-6, t + ' ' + s + ': точка ' + k);
  }
});

/* сколько распознано (подсаженная ошибка — среди лучших по score) из различимых, на 200 сидах; числа фиксируют нижнюю границу */
const FLOOR = {   /* доля распознанных из различимых (сиды 1–200, шум ±0,5 мм / ±0,6°) */
  'rk3:perp:perp_eye_H': 0.97, 'rk3:perp:perp_eye_F': 1, 'rk3:perp:perp_swap_hf': 1, 'rk3:perp:len_proj_H': 1, 'rk3:perp:len_proj_F': 0.99, 'rk3:perp:tri_wrong_leg': 0.99,
  'rk3:fig:perp_eye_H': 0.99, 'rk3:fig:perp_eye_F': 0.99, 'rk3:fig:perp_swap_hf': 0.98, 'rk3:fig:len_proj_H': 0.98, 'rk3:fig:len_proj_F': 1, 'rk3:fig:tri_wrong_leg': 0.99, 'rk3:fig:iso_no_half': 1, 'rk3:fig:parR_diag_as_side': 1, 'rk3:fig:rhomb_ratio_inv': 1, 'rk3:fig:rect_ratio_inv': 1, 'rk3:fig:sq_half_diag_as_side': 1, 'rk3:fig:sq_diag_as_side': 1, 'rk3:fig:eq_tan60': 1, 'rk3:fig:eq_height_as_side': 0.92, 'rk3:fig:parK_ratio_inv': 1,
  'rk3:apex:apex_foot_on_a': 1, 'rk3:apex:apex_swap_hf': 0.99, 'rk3:apex:len_proj_H': 0.98, 'rk3:apex:len_proj_F': 0.99, 'rk3:apex:tri_wrong_leg': 0.97, 'rk3:apex:eq_tan60': 1, 'rk3:apex:half_reported': 1, 'rk3:apex:sq_side_for_diag': 1, 'rk3:apex:iso_k_times_h': 1, 'rk3:apex:isoB_no_half': 1,
  'rk3:tsph:second_mirror': 1, 'rk3:tsph:n_radial': 1, 'rk3:tsph:n_pole': 1,
  'rk3:tcone:n_radial': 1, 'rk3:tcone:cone_n_apex': 1, 'rk3:tcone:cone_n_base_center': 1, 'rk3:tcone:second_mirror': 1, 'rk3:tcone:cyl_n_center': 1,
  'rk3:ttor:second_mirror': 1, 'rk3:ttor:n_radial': 1, 'rk3:ttor:tor_n_center': 1, 'rk3:ttor:lem_S_same_side': 1
};

test('мутанты: отличаются от верного или помечены неразличимыми; diagnose находит подсаженную ошибку', () => {
  const st = {};
  for (const [t, kind] of RUNS) for (let s = 1; s <= SEEDS; s++) {
    const o = kind ? { kind } : undefined, ms = M.mutants(s, t, o), c = M.correct(s, t, o); if (!c) continue;
    for (const m of ms) {
      assert.match(m.err_id, /^rk3:[a-z]+:[a-zA-Z0-9_]+$/);
      const e = st[m.err_id] || (st[m.err_id] = { n: 0, dist: 0, hit: 0 }); e.n++;
      const dAns = m.answer_wrong != null && Math.abs(m.answer_wrong - c.ans) > M.TOL.ans;
      const dPt = m.points_wrong && Object.keys(m.points_wrong).some(k => c.points[k] && d3(m.points_wrong[k], c.points[k]) > M.TOL.pt);
      const dN = m.n_wrong && Math.acos(Math.min(1, Math.abs(m.n_wrong.reduce((a, v, i) => a + v * c.n[i], 0)))) * 180 / Math.PI > M.TOL.deg;
      assert.equal(m.distinct, !!(dAns || dPt || dN), m.err_id + ' ' + s + ': метка различимости');
      if (!m.distinct) continue; e.dist++;
      const d = M.diagnose(s, t, asStudent({ ans: m.answer_wrong, points: m.points_wrong, n: m.n_wrong }), o);
      if (d.length && d.filter(x => x.score === d[0].score).some(x => x.err_id === m.err_id)) e.hit++;
    }
  }
  if (process.env.MISC_DUMP) console.log(JSON.stringify(Object.fromEntries(Object.entries(st).map(([k, e]) => [k, [e.hit, e.dist, e.n]]))));
  for (const id of Object.keys(FLOOR)) { const e = st[id]; assert.ok(e && e.dist > 0, id + ': ни разу не воспроизведена'); assert.ok(e.hit / e.dist >= FLOOR[id], id + ': точность ' + e.hit + '/' + e.dist); }
  for (const id of Object.keys(st)) assert.ok(id in FLOOR, id + ': нет в таблице точности');
});

test('верный ответ (с шумом в пределах допуска) не диагностируется как ошибка', () => {
  for (const [t, kind] of RUNS) for (let s = 1; s <= SEEDS; s++) {
    const o = kind ? { kind } : undefined, c = M.correct(s, t, o); if (!c) continue;
    assert.deepEqual(M.diagnose(s, t, asStudent(c), o), [], t + ' ' + s);
    if (c.ans != null) assert.deepEqual(M.diagnose(s, t, c.ans, o), [], t + ' ' + s + ': только число');
  }
});

test('два мутанта с одним ответом возвращаются оба с равным score', () => {
  /* ищем задачу, где у двух различимых мутантов одинаковый ответ (например, ошибка длины и ошибка формулы дают одно число) */
  let found = 0;
  for (const t of ['fig', 'apex']) for (let s = 1; s <= SEEDS && !found; s++) {
    const ms = M.mutants(s, t).filter(m => m.distinct && m.answer_wrong != null && Math.abs(m.answer_wrong - M.correct(s, t).ans) > M.TOL.ans);
    for (let i = 0; i < ms.length && !found; i++) for (let j = i + 1; j < ms.length; j++) if (Math.abs(ms[i].answer_wrong - ms[j].answer_wrong) < 1e-9) {
      const d = M.diagnose(s, t, ms[i].answer_wrong), a = d.find(x => x.err_id === ms[i].err_id), b = d.find(x => x.err_id === ms[j].err_id);
      assert.ok(a && b && a.score === b.score, s + ': ' + ms[i].err_id + ' и ' + ms[j].err_id); found++; break;
    }
  }
  assert.ok(found, 'совпадающих мутантов не нашлось');
});

test('неизвестная тема — пустой результат', () => {
  assert.deepEqual(M.mutants(1, 'monge'), []); assert.deepEqual(M.diagnose(1, 'monge', 10), []);
});
