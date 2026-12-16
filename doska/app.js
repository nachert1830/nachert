/* ═══════════ Чертёжная доска · приложение ═══════════
   Холст на весь экран, мир — мм (DG), эпюр Монжа. Перо или мышь — инструмент, пальцы — двигают и масштабируют лист
   (как только планшет увидел перо, один палец больше не рисует: ладонь на экране ничего не испортит).
   Каждый тап с инструментом ищет привязку: точка → пересечение → линия → выравнивание по точкам (линия связи) → сетка.
   Построенное зависит от данных: подвинул точку — перестроились прямые, окружности и пересечения.
   Листы — в памяти браузера (localStorage), перенос на ноутбук — ссылкой или файлом. */
(function () {
'use strict';
const DG = window.DG, DT = window.DTASK;
const $ = s => document.querySelector(s);
const cv = $('#cv'), ctx = cv.getContext('2d');
const PR = ['′', '″', '‴'];

/* ── оформление ── */
const COLORS = { ink: '#0e1c33', blue: '#1a66cc', red: '#d42b22', green: '#13804e', amber: '#b86000' };
const COLOR_NAMES = { ink: 'Чёрный', blue: 'Синий', red: 'Красный', green: 'Зелёный', amber: 'Оранжевый' };
const STYLES = {
  main: { w: 2.4, dash: [], name: 'Основная' },
  thin: { w: 1.1, dash: [], name: 'Тонкая' },
  dash: { w: 1.6, dash: [9, 5], name: 'Штриховая (невидимое)' },
  axis: { w: 1.1, dash: [18, 4, 2.5, 4], name: 'Штрихпунктирная (ось)' },
};
const SEL = '#1e6fd9';
const I = {
  select: '<path d="M6 3.5l12.5 7.2-5.6 1.4-2.9 5.4z"/><path d="M13 12.2l4.4 6.3"/>',
  point: '<circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3" opacity=".45"/>',
  seg: '<path d="M5.5 18.5L18.5 5.5"/><circle cx="5.5" cy="18.5" r="2" fill="currentColor"/><circle cx="18.5" cy="5.5" r="2" fill="currentColor"/>',
  line: '<path d="M2 21L22 3"/><circle cx="8" cy="15.6" r="1.9" fill="currentColor"/><circle cx="15.5" cy="8.9" r="1.9" fill="currentColor"/>',
  vl: '<path d="M3 13h18" opacity=".45"/><path d="M12 2.5v19" stroke-dasharray="0"/><circle cx="12" cy="6.5" r="2" fill="currentColor"/><circle cx="12" cy="18.5" r="2" fill="currentColor"/>',
  perp: '<path d="M3 19.5h18M11 19.5V3.5"/><path d="M11 15.5h4v4"/>',
  par: '<path d="M3 17L14 4M10 20L21 7"/>',
  circ: '<circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M12 12l5.8-5.8" opacity=".5"/>',
  arc: '<path d="M4.5 16.5a9 9 0 0 1 15-7.5"/><circle cx="13" cy="16.5" r="1.5" fill="currentColor"/><path d="M13 16.5l-8.5 0M13 16.5l6.5-7.5" opacity=".4"/>',
  compass: '<circle cx="12" cy="4.2" r="1.7"/><path d="M11 5.8L6 20.5M13 5.8L18 20.5M8.3 14h7.4"/>',
  measure: '<path d="M3.5 16.5L16.5 3.5l4 4-13 13z"/><path d="M7.5 12.5l2 2M10.5 9.5l2 2M13.5 6.5l2 2"/>',
  text: '<path d="M5 5.5h14M12 5.5v13.5M9 19h6"/>',
  ink: '<path d="M4 20l1-4.2L16.3 4.5a2.1 2.1 0 0 1 3 3L8 18.8z"/><path d="M14.5 6.3l3.2 3.2"/>',
  erase: '<path d="M8.5 20h11.5"/><path d="M4.2 15.4l9.5-9.6a2 2 0 0 1 2.8 0l3 3a2 2 0 0 1 0 2.8l-7.6 7.7a2 2 0 0 1-1.4.6H8.6a2 2 0 0 1-1.4-.6l-3-3a1.4 1.4 0 0 1 0-1.9z"/><path d="M9 10.5l5.5 5.5"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  xyz: '<path d="M12 3v9l-7.5 5M12 12l7.5 5"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
  tasks: '<path d="M5 4.5h10.5L19 8v11.5H5z"/><path d="M8.5 11h7M8.5 14.5h7M8.5 18h4"/>',
  cond: '<path d="M4 6.5h16M4 11.5h16M4 16.5h10"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
const svg = (k, vb) => `<svg viewBox="${vb || '0 0 24 24'}" aria-hidden="true">${I[k]}</svg>`;

const TOOLS = [
  { id: 'select', name: 'Выбор и перемещение', key: 'V' }, '|',
  { id: 'point', name: 'Точка', key: 'P' },
  { id: 'seg', name: 'Отрезок', key: 'S' },
  { id: 'line', name: 'Прямая через две точки', key: 'L' },
  { id: 'vl', name: 'Линия связи', key: 'K' },
  { id: 'perp', name: 'Перпендикуляр', key: 'N' },
  { id: 'par', name: 'Параллельная', key: 'B' }, '|',
  { id: 'circ', name: 'Окружность', key: 'C' },
  { id: 'arc', name: 'Дуга', key: 'A' },
  { id: 'compass', name: 'Циркуль: перенести расстояние', key: 'R' }, '|',
  { id: 'measure', name: 'Измерить', key: 'M' },
  { id: 'text', name: 'Надпись', key: 'T' },
  { id: 'ink', name: 'Карандаш (от руки)', key: 'D' },
  { id: 'erase', name: 'Ластик', key: 'E' },
];
const AUX_TOOLS = new Set(['line', 'vl', 'perp', 'par', 'arc', 'compass']);

/* ── состояние ── */
const LS = (() => { try { const k = '__t'; localStorage.setItem(k, 1); localStorage.removeItem(k); return localStorage; } catch (e) { return null; } })();
const pref = JSON.parse((LS && LS.getItem('doska:pref')) || '{}');
const S = {
  id: null, name: 'Лист', objs: [], nid: 1, M: new Map(), views: 2, task: null, bg: null,
  view: { s: 3, ox: 400, oy: 300 }, tool: 'select', picks: [], cur: null, hoverObj: null, sel: new Set(),
  st: { main: 'main', aux: 'thin', c: 'ink' }, vlDir: 'v', chain: false, segLen: '', circR: '', nextName: '',
  grid: pref.grid !== false, gsnap: !!pref.gsnap, clean: false, showHidden: false,
  penSeen: !!pref.penSeen, fingerDraw: pref.fingerDraw === true, meas: null, arcAcc: 0, arcLast: null, bgEdit: false, compR: null,
};
const savePref = () => { if (LS) LS.setItem('doska:pref', JSON.stringify({ grid: S.grid, gsnap: S.gsnap, penSeen: S.penSeen, fingerDraw: S.fingerDraw })); };

/* ── вид: мир (мм, Y вверх) ↔ экран (css px) ── */
const W2S = p => [S.view.ox + p[0] * S.view.s, S.view.oy - p[1] * S.view.s];
const S2W = (x, y) => [(x - S.view.ox) / S.view.s, (S.view.oy - y) / S.view.s];
let CW = 0, CH = 0, DPR = 1;
function resize() {
  const r = cv.getBoundingClientRect(), cx = CW / 2, cy = CH / 2, c = CW ? S2W(cx, cy) : null;
  DPR = Math.min(3, window.devicePixelRatio || 1); CW = r.width; CH = r.height;
  cv.width = Math.round(CW * DPR); cv.height = Math.round(CH * DPR);
  if (c) { S.view.ox = CW / 2 - c[0] * S.view.s; S.view.oy = CH / 2 + c[1] * S.view.s; }
  draw();
}
const REAL = 96 / 25.4;   // px на мм при 100 %
function zoomAt(f, sx, sy) {
  const s = Math.max(0.3, Math.min(60, S.view.s * f)), w = S2W(sx, sy);
  S.view.s = s; S.view.ox = sx - w[0] * s; S.view.oy = sy + w[1] * s; draw(); updZoom();
}
function updZoom() { $('#bFit').textContent = Math.round(S.view.s / REAL * 100) + '%'; }
function safeRect() {
  const tp = $('#task'), cb = $('#ctx').offsetHeight || 50, R = { l: CW < 640 ? 80 : 90, t: 84, r: CW - 24, b: CH - cb - 30 };
  if (!tp.hidden) { if (CH > CW * 1.1) R.t = Math.min(CH * 0.5, tp.offsetTop + tp.offsetHeight + 12); else R.r = CW - Math.min(CW * 0.45, tp.offsetWidth + 30); }
  return R;
}
function bbox(objs) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const ex = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const o of objs) { const g = o._g; if (!g || !vis(o)) continue;
    if (g.K === 'P' || g.K === 'T') ex(g.p[0], g.p[1]);
    else if (g.K === 'L') { ex(g.p[0], g.p[1]); if (g.b) ex(g.b[0], g.b[1]); }
    else if (g.K === 'C') { ex(g.c[0] - g.r, g.c[1] - g.r); ex(g.c[0] + g.r, g.c[1] + g.r); }
    else if (g.K === 'I') g.pts.forEach(p => ex(p[0], p[1])); }
  if (S.bg) { ex(S.bg.x, S.bg.y); ex(S.bg.x + S.bg.w, S.bg.y - S.bg.h); }
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}
function fit() {
  const b = bbox(S.objs) || { x0: -200, y0: -130, x1: 30, y1: 130 }, R = safeRect();
  const w = Math.max(40, b.x1 - b.x0), h = Math.max(40, b.y1 - b.y0);
  const s = Math.max(0.5, Math.min(25, Math.min((R.r - R.l) / (w * 1.1), (R.b - R.t) / (h * 1.1))));
  S.view.s = s; S.view.ox = (R.l + R.r) / 2 - (b.x0 + b.x1) / 2 * s; S.view.oy = (R.t + R.b) / 2 + (b.y0 + b.y1) / 2 * s;
  draw(); updZoom();
}

/* ── модель: правки, отмена ── */
const strip = o => { const r = {}; for (const k in o) if (k !== '_g') r[k] = o[k]; return r; };
const U = { stack: [], redo: [] };
const snapshot = () => JSON.stringify({ objs: S.objs.map(strip), nid: S.nid });
function begin() { U.stack.push(snapshot()); if (U.stack.length > 300) U.stack.shift(); U.redo.length = 0; updUndo(); }
function restore(js) { const d = JSON.parse(js); S.objs = d.objs; S.nid = d.nid; S.sel.clear(); S.picks = []; changed(); }
function undo() { if (!U.stack.length) return; U.redo.push(snapshot()); restore(U.stack.pop()); updUndo(); }
function redo() { if (!U.redo.length) return; U.stack.push(snapshot()); restore(U.redo.pop()); updUndo(); }
function updUndo() { $('#bUndo').disabled = !U.stack.length; $('#bRedo').disabled = !U.redo.length; }
function add(o) { o.id = S.nid++; S.objs.push(o); S.M = DG.recompute(S.objs); return o.id; }
function changed() { S.M = DG.recompute(S.objs); draw(); saveSoon(); renderCtx(); }
const obj = id => S.M.get(id);
function del(ids) {
  const all = DG.dependents(S.objs, ids); S.objs = S.objs.filter(o => !all.has(o.id));
  for (const id of all) S.sel.delete(id); S.picks = []; return all.size;
}
const vis = o => {
  if (o.hid && !(S.showHidden && !o.nosnap)) return false;
  if (o.gh) return false;
  if (S.clean) { const g = o._g; if (!g) return false;
    if (g.K === 'L' && g.k !== 'seg') return false;
    if (g.K === 'C' && o.st === 'thin') return false;
    if (g.K === 'P' && !o.name && !o.lock) return false; }
  return true;
};
const snappable = o => o._g && !o.nosnap && (vis(o) || o.gh);

/* ── привязка ── */
function tolPx(e) { return e && e.pointerType === 'touch' ? 22 : e && e.pointerType === 'pen' ? 13 : 10; }
function snapAt(w, tol, opt) {
  opt = opt || {}; const ex = opt.exclude || new Set(), T = tol / S.view.s;
  let best = null, bd = T;
  for (const o of S.objs) { if (ex.has(o.id) || !snappable(o) || o._g.K !== 'P') continue;
    const d = DG.dist(o._g.p, w); if (d < bd) { bd = d; best = { k: 'pt', id: o.id, p: o._g.p }; } }
  if (best) return best;
  const near = [];
  for (const o of S.objs) { if (ex.has(o.id) || !snappable(o)) continue; const g = o._g; if (g.K !== 'L' && g.K !== 'C') continue;
    const d = DG.distTo(g, w); if (d < T * 1.3) near.push({ o, d }); }
  near.sort((a, b) => a.d - b.d); near.length = Math.min(near.length, 8);
  let bi = null, bdi = T * 1.25;
  for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
    const A = near[i].o, B = near[j].o, r = DG.inter(A._g, B._g);
    r.forEach((p, k) => { const d = DG.dist(p, w); if (d < bdi && DG.onPart(A._g, p, T * 0.5) && DG.onPart(B._g, p, T * 0.5)) { bdi = d; bi = { k: 'ix', a: A.id, b: B.id, i: k, p }; } });
  }
  if (bi) return bi;
  if (near.length && near[0].d < T && !opt.noOn) { const o = near[0].o, pr = DG.project(o._g, w); return { k: 'on', o: o.id, u: pr.u, p: pr.p }; }
  /* выравнивание: та же x, что у точки (линия связи) или тот же уровень */
  let p = w.slice(), gx = null, gy = null, dx = T, dy = T;
  for (const o of S.objs) { if (ex.has(o.id) || !snappable(o) || o._g.K !== 'P' || !vis(o)) continue; const q = o._g.p;
    const ddx = Math.abs(q[0] - w[0]), ddy = Math.abs(q[1] - w[1]);
    if (ddx < dx) { dx = ddx; gx = q; } if (ddy < dy) { dy = ddy; gy = q; } }
  if (S.gsnap) { p = [Math.round(p[0] / 5) * 5, Math.round(p[1] / 5) * 5]; }
  if (gx) p[0] = gx[0]; if (gy) p[1] = gy[1];
  return { k: 'free', p, gx, gy };
}
/* привязка → id точки (создаёт пересечение, точку на линии или свободную точку) */
function ensurePoint(sn, extra) {
  if (sn.k === 'pt') return sn.id;
  let o;
  if (sn.k === 'ix') {
    const ex = S.objs.find(q => q.t === 'ix' && q._g && DG.dist(q._g.p, sn.p) < 1e-6 && ((q.a === sn.a && q.b === sn.b) || (q.a === sn.b && q.b === sn.a)));
    if (ex) { if (ex.hid) ex.hid = false; return ex.id; }
    o = { t: 'ix', a: sn.a, b: sn.b, k: sn.i };
  } else if (sn.k === 'on') o = { t: 'on', o: sn.o, u: sn.u };
  else o = { t: 'pt', x: r3(sn.p[0]), y: r3(sn.p[1]) };
  o.col = S.st.c; Object.assign(o, extra || {});
  if (S.tool === 'point' && S.nextName) { o.name = S.nextName; S.nextName = nextName(S.nextName); }
  return add(o);
}
const r3 = v => Math.round(v * 1000) / 1000;
function nextName(n) {
  const m = String(n).match(/^(.*?)(\d+|[A-Za-zА-Яа-яЁё])([′″‴₀-₉]*)$/); if (!m) return n;
  let c = m[2];
  if (/^\d+$/.test(c)) c = String(+c + 1);
  else { const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', l = L.toLowerCase(), R = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ', r = R.toLowerCase();
    for (const s of [L, l, R, r]) { const i = s.indexOf(c); if (i >= 0) { c = s[(i + 1) % s.length]; break; } } }
  return m[1] + c + m[3];
}
/* выбор объекта касанием: точки важнее линий */
function hit(w, tol, filter) {
  const T = tol / S.view.s; let best = null, bd = Infinity;
  for (const o of S.objs) { if (!o._g || !vis(o) || (filter && !filter(o))) continue;
    let d = DG.distTo(o._g, w); if (o._g.K === 'T') d = txtHit(o, w) ? 0 : Infinity;
    if (o._g.K === 'P') d -= T * 0.35;
    if (d < T && d < bd) { bd = d; best = o; } }
  return best;
}
function txtHit(o, w) { const sp = W2S(o._g.p), q = W2S(w); ctx.font = 'italic ' + (o.s || 20) + 'px NchSerif,serif'; const tw = ctx.measureText(o.text || '').width;
  return q[0] >= sp[0] - 4 && q[0] <= sp[0] + tw + 4 && q[1] >= sp[1] - (o.s || 20) && q[1] <= sp[1] + 6; }
function labelHit(sp) {
  ctx.font = 'bold 19px NchGost,serif';
  for (let i = S.objs.length - 1; i >= 0; i--) { const o = S.objs[i]; if (!o.name || !vis(o)) continue; const p = labelPosV(o, W2S, S.view, 1); if (!p) continue;
    const w = ctx.measureText(o.name).width; if (sp[0] >= p[0] - 6 && sp[0] <= p[0] + w + 6 && sp[1] >= p[1] - 20 && sp[1] <= p[1] + 6) return o; }
  return null;
}

/* ── рисование ── */
let raf = 0;
function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); }
function paint() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, CW, CH);
  const view = { s: S.view.s, ox: S.view.ox, oy: S.view.oy, w: CW, h: CH };
  if (S.bg) drawBg(ctx, view);
  if (S.grid) drawGrid(ctx, view);
  render(ctx, view, {});
  overlay();
}
const bgImg = new Image(); let bgSrc = '';
function drawBg(c, v) {
  if (bgSrc !== S.bg.src) { bgSrc = S.bg.src; bgImg.onload = draw; bgImg.src = S.bg.src; }
  if (!bgImg.complete || !bgImg.naturalWidth) return;
  c.save(); c.globalAlpha = S.bg.op == null ? 0.6 : S.bg.op;
  c.drawImage(bgImg, v.ox + S.bg.x * v.s, v.oy - S.bg.y * v.s, S.bg.w * v.s, S.bg.h * v.s);
  if (S.bgEdit) { c.globalAlpha = 1; c.strokeStyle = SEL; c.setLineDash([6, 4]); c.lineWidth = 1.5; c.strokeRect(v.ox + S.bg.x * v.s, v.oy - S.bg.y * v.s, S.bg.w * v.s, S.bg.h * v.s); }
  c.restore();
}
function drawGrid(c, v) {
  const a = [-v.ox / v.s, (v.oy - v.h) / v.s], b = [(v.w - v.ox) / v.s, v.oy / v.s];
  const lines = (st, col) => { c.beginPath(); c.strokeStyle = col; c.lineWidth = 1;
    for (let x = Math.ceil(a[0] / st) * st; x <= b[0]; x += st) { const X = Math.round(v.ox + x * v.s) + .5; c.moveTo(X, 0); c.lineTo(X, v.h); }
    for (let y = Math.ceil(a[1] / st) * st; y <= b[1]; y += st) { const Y = Math.round(v.oy - y * v.s) + .5; c.moveTo(0, Y); c.lineTo(v.w, Y); }
    c.stroke(); };
  [[1, 'rgba(26,102,204,.055)'], [5, 'rgba(26,102,204,.07)'], [10, 'rgba(26,102,204,.09)']].forEach(([st, col]) => { if (st * v.s >= 7) lines(st, col); });
  if (10 * v.s < 7) lines(50, 'rgba(26,102,204,.14)');
}
/* общий рисовальщик: экран и экспорт (v — масштаб и сдвиг; opt.k — множитель толщин для экспорта) */
function render(c, v, opt) {
  const k = opt.k || 1, w2s = p => [v.ox + p[0] * v.s, v.oy - p[1] * v.s];
  const ext = { x0: -v.ox / v.s, x1: (v.w - v.ox) / v.s, y0: (v.oy - v.h) / v.s, y1: v.oy / v.s };
  const R = Math.hypot(ext.x1 - ext.x0, ext.y1 - ext.y0), cx = (ext.x0 + ext.x1) / 2, cy = (ext.y0 + ext.y1) / 2;
  const pathOf = (g) => {
    c.beginPath();
    if (g.K === 'L') {
      let a, b;
      if (g.k === 'seg') { a = g.p; b = g.b; }
      else { const t0 = DG.dot(DG.sub([cx, cy], g.p), g.d); const lo = g.k === 'ray' ? Math.max(0, t0 - R) : t0 - R; a = DG.add(g.p, DG.mul(g.d, lo)); b = DG.add(g.p, DG.mul(g.d, t0 + R)); if (g.k === 'ray' && t0 + R < 0) return false; }
      const A = w2s(a), B = w2s(b); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); return true;
    }
    if (g.K === 'C') { const C = w2s(g.c);
      if (g.a0 == null) c.arc(C[0], C[1], g.r * v.s, 0, Math.PI * 2);
      else c.arc(C[0], C[1], g.r * v.s, -g.a0, -g.a1, g.ccw); return true; }
    return false;
  };
  const strokeObj = (o, col, wAdd, alpha) => {
    const g = o._g, st = STYLES[o.st] || STYLES.thin;
    if (g.K === 'I') { drawInk(c, o, w2s, v.s, col, wAdd); return; }
    if (!pathOf(g)) return;
    c.strokeStyle = col; c.lineWidth = (st.w + (wAdd || 0)) * k; c.setLineDash(wAdd ? [] : st.dash.map(x => x * k)); c.globalAlpha = alpha == null ? 1 : alpha;
    c.lineCap = 'round'; c.stroke(); c.globalAlpha = 1; c.setLineDash([]);
  };
  const objs = S.objs.filter(o => o._g && vis(o));
  if (!opt.export) {   // подсветка выбранного и наведённого — под линией
    for (const o of objs) if (S.sel.has(o.id) || S.picks.some(p => p.obj === o.id) || S.hoverObj === o.id) {
      const g = o._g; if (g.K === 'P' || g.K === 'T') continue; strokeObj(o, SEL, 6, S.sel.has(o.id) ? 0.28 : 0.18); }
  }
  for (const o of objs) { const g = o._g; if (g.K === 'L' || g.K === 'C' || g.K === 'I') strokeObj(o, COLORS[o.col] || COLORS.ink); }
  // надписи и точки
  c.textBaseline = 'alphabetic';
  for (const o of objs) { const g = o._g;
    if (g.K === 'T') { const p = w2s(g.p); c.font = 'italic ' + ((o.s || 20) * k) + 'px NchSerif,serif'; c.fillStyle = COLORS[o.col] || COLORS.ink; c.fillText(o.text || '', p[0], p[1]);
      if (!opt.export && S.sel.has(o.id)) { const tw = c.measureText(o.text || '').width; c.strokeStyle = SEL; c.lineWidth = 1.5; c.setLineDash([4, 3]); c.strokeRect(p[0] - 4, p[1] - (o.s || 20), tw + 8, (o.s || 20) + 6); c.setLineDash([]); } } }
  for (const o of objs) { const g = o._g; if (g.K !== 'P') continue; const p = w2s(g.p), col = COLORS[o.col] || COLORS.ink;
    if (!opt.export && S.sel.has(o.id)) { c.beginPath(); c.arc(p[0], p[1], 9, 0, 7); c.fillStyle = 'rgba(30,111,217,.2)'; c.fill(); }
    c.beginPath(); c.arc(p[0], p[1], (o.lock ? 2.6 : 3) * k, 0, 7); c.fillStyle = col; c.fill();
    if (o.t === 'ix' || o.t === 'on') { c.beginPath(); c.arc(p[0], p[1], 4.6 * k, 0, 7); c.strokeStyle = col; c.lineWidth = 1 * k; c.globalAlpha = .55; c.stroke(); c.globalAlpha = 1; } }
  // подписи
  c.font = 'bold ' + (19 * k) + 'px NchGost,serif'; if ('letterSpacing' in c) c.letterSpacing = (1.2 * k) + 'px';
  for (const o of objs) { if (!o.name) continue; const sp = labelPosV(o, w2s, v, k); if (!sp) continue;
    c.lineWidth = 4 * k; c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineJoin = 'round'; c.strokeText(o.name, sp[0], sp[1]);
    c.fillStyle = COLORS[o.col] || COLORS.ink; c.fillText(o.name, sp[0], sp[1]); }
  if ('letterSpacing' in c) c.letterSpacing = '0px';
}
function labelPosV(o, w2s, v, k) {
  const g = o._g, off = (o.lab || [8, -9]).map(x => x * k);
  let base;
  if (g.K === 'P') base = g.p;
  else if (g.K === 'L') base = g.k === 'seg' ? DG.add(g.p, DG.mul(g.d, g.n * 0.5)) : DG.add(g.p, DG.mul(g.d, 75 / v.s));
  else if (g.K === 'C') { const T = 2 * Math.PI, nA = x => ((x % T) + T) % T;
    const a = g.a0 == null ? Math.PI / 4 : g.a0 + (g.ccw ? nA(g.a1 - g.a0) : -nA(g.a0 - g.a1)) / 2; base = [g.c[0] + g.r * Math.cos(a), g.c[1] + g.r * Math.sin(a)]; }
  else return null;
  const s = w2s(base); return [s[0] + off[0], s[1] + off[1]];
}
function drawInk(c, o, w2s, s, col, wAdd) {
  const p = o.pts; if (!p.length) return; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; c.setLineDash([]);
  if (wAdd) c.globalAlpha = .25;
  if (p.length === 1) { const a = w2s(p[0]); c.beginPath(); c.arc(a[0], a[1], Math.max(1, p[0][2] * s / 2) + (wAdd || 0), 0, 7); c.fillStyle = col; c.fill(); c.globalAlpha = 1; return; }
  for (let i = 1; i < p.length; i++) { const a = w2s(p[i - 1]), b = w2s(p[i]);
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineWidth = Math.max(0.8, (p[i - 1][2] + p[i][2]) / 2 * s) + (wAdd || 0); c.stroke(); }
  c.globalAlpha = 1;
}
/* то, что видно только во время построения: заготовка, привязка, направляющие, замер */
function overlay() {
  const c = ctx, cur = S.cur;
  if (inkNow) drawInk(c, inkNow, W2S, S.view.s, COLORS[inkNow.col]);
  if (cur && S.tool !== 'select' && S.tool !== 'ink' && S.tool !== 'erase') {
    const g = previewGeom();
    if (g) { c.save(); c.setLineDash([7, 5]); c.strokeStyle = SEL; c.lineWidth = 1.4; c.beginPath();
      if (g.K === 'L') { const R = Math.hypot(CW, CH) / S.view.s, c0 = S2W(CW / 2, CH / 2);
        let a, b; if (g.k === 'seg') { a = g.p; b = g.b; } else { const t0 = DG.dot(DG.sub(c0, g.p), g.d); a = DG.add(g.p, DG.mul(g.d, t0 - R)); b = DG.add(g.p, DG.mul(g.d, t0 + R)); }
        const A = W2S(a), B = W2S(b); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); }
      else if (g.K === 'C') { const C = W2S(g.c); if (g.a0 == null) c.arc(C[0], C[1], g.r * S.view.s, 0, 7); else c.arc(C[0], C[1], g.r * S.view.s, -g.a0, -g.a1, g.ccw); }
      c.stroke(); c.restore();
      if (g.lab) { const p = W2S(cur.p); pill(g.lab, p[0] + 16, p[1] + 30); }
    }
    const p = W2S(cur.p);
    if (cur.k === 'free') {
      c.save(); c.setLineDash([3, 4]); c.strokeStyle = 'rgba(30,111,217,.75)'; c.lineWidth = 1;
      if (cur.gx) { const q = W2S(cur.gx); c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(p[0], p[1]); c.stroke(); }
      if (cur.gy) { const q = W2S(cur.gy); c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(p[0], p[1]); c.stroke(); }
      c.restore();
    }
    if (needsPoint()) {
      c.save(); c.strokeStyle = SEL; c.fillStyle = SEL; c.lineWidth = 2;
      if (cur.k === 'pt') { c.beginPath(); c.arc(p[0], p[1], 9, 0, 7); c.stroke(); }
      else if (cur.k === 'ix') { c.beginPath(); c.arc(p[0], p[1], 9, 0, 7); c.stroke(); c.beginPath(); c.moveTo(p[0] - 5, p[1] - 5); c.lineTo(p[0] + 5, p[1] + 5); c.moveTo(p[0] + 5, p[1] - 5); c.lineTo(p[0] - 5, p[1] + 5); c.stroke(); }
      else if (cur.k === 'on') { c.beginPath(); c.moveTo(p[0], p[1] - 7); c.lineTo(p[0] + 7, p[1]); c.lineTo(p[0], p[1] + 7); c.lineTo(p[0] - 7, p[1]); c.closePath(); c.stroke(); }
      else { c.beginPath(); c.arc(p[0], p[1], 3.5, 0, 7); c.fill(); c.globalAlpha = .5; c.beginPath(); c.moveTo(p[0] - 14, p[1]); c.lineTo(p[0] - 6, p[1]); c.moveTo(p[0] + 6, p[1]); c.lineTo(p[0] + 14, p[1]); c.moveTo(p[0], p[1] - 14); c.lineTo(p[0], p[1] - 6); c.moveTo(p[0], p[1] + 6); c.lineTo(p[0], p[1] + 14); c.lineWidth = 1.2; c.stroke(); }
      c.restore();
    }
  }
  if (S.meas) { const p = W2S(S.meas.p); pill(S.meas.text, p[0] + 14, p[1] - 14, true); }
}
function pill(t, x, y, strong) {
  const c = ctx; c.font = '600 14px "Golos Text",system-ui,sans-serif'; const w = c.measureText(t).width + 16;
  x = Math.min(x, CW - w - 6); y = Math.max(y, 30);
  c.fillStyle = strong ? SEL : 'rgba(14,28,51,.85)'; c.beginPath(); c.roundRect ? c.roundRect(x, y - 19, w, 26, 13) : c.rect(x, y - 19, w, 26); c.fill();
  c.fillStyle = '#fff'; c.fillText(t, x + 8, y);
}
const fmt = (v, d) => (Math.round(v * 10 ** (d == null ? 1 : d)) / 10 ** (d == null ? 1 : d)).toString().replace('.', ',');
const ptPos = pick => pick.id != null ? obj(pick.id)._g.p : pick.p;
function previewGeom() {
  const t = S.tool, pk = S.picks, cur = S.cur; if (!cur) return null;
  const P = i => pk[i] && pk[i].id != null && obj(pk[i].id) && obj(pk[i].id)._g ? obj(pk[i].id)._g.p : null;
  if ((t === 'seg' || t === 'line') && P(0)) {
    let q = cur.p; const a = P(0), L = parseFloat(String(S.segLen).replace(',', '.'));
    if (t === 'seg' && L > 0) { const d = DG.unit(DG.sub(cur.p, a)); if (d) q = DG.add(a, DG.mul(d, L)); }
    const g = { K: 'L', p: a, d: DG.unit(DG.sub(q, a)) || [1, 0], k: t === 'seg' ? 'seg' : 'line', b: q, n: DG.dist(a, q) };
    if (t === 'seg') g.lab = fmt(DG.dist(a, q)) + ' мм'; return g;
  }
  if (t === 'vl') return { K: 'L', p: cur.p, d: S.vlDir === 'v' ? [0, 1] : [1, 0], k: 'line' };
  if ((t === 'perp' || t === 'par')) { const lp = pk.find(p => p.obj); const l = lp && obj(lp.obj) && obj(lp.obj)._g;
    if (l && l.K === 'L') return { K: 'L', p: cur.p, d: t === 'par' ? l.d : [-l.d[1], l.d[0]], k: 'line' }; }
  if (t === 'circ' && P(0)) { const r = DG.dist(P(0), cur.p); return { K: 'C', c: P(0), r, lab: 'R ' + fmt(r) }; }
  if (t === 'circ' && !P(0) && parseFloat(S.circR) > 0) return { K: 'C', c: cur.p, r: parseFloat(String(S.circR).replace(',', '.')) };
  if (t === 'arc' && P(0) && !P(1)) { const r = DG.dist(P(0), cur.p); return { K: 'C', c: P(0), r, lab: 'R ' + fmt(r) }; }
  if (t === 'arc' && P(0) && P(1)) { const c0 = P(0), a = P(1); const r = DG.dist(c0, a);
    return { K: 'C', c: c0, r, a0: Math.atan2(a[1] - c0[1], a[0] - c0[0]), a1: Math.atan2(cur.p[1] - c0[1], cur.p[0] - c0[0]), ccw: S.arcAcc >= 0 }; }
  if (t === 'compass') { if (S.compR) return { K: 'C', c: cur.p, r: S.compR.r, lab: 'R ' + fmt(S.compR.r) };
    if (P(0)) { const r = DG.dist(P(0), cur.p); return { K: 'L', p: P(0), d: DG.unit(DG.sub(cur.p, P(0))) || [1, 0], k: 'seg', b: cur.p, n: r, lab: fmt(r) + ' мм' }; } }
  if (t === 'measure' && pk.length === 1 && pk[0].p) { const a = pk[0].p, r = DG.dist(a, cur.p); return { K: 'L', p: a, d: DG.unit(DG.sub(cur.p, a)) || [1, 0], k: 'seg', b: cur.p, n: r, lab: fmt(r) + ' мм' }; }
  return null;
}
function needsPoint() { return ['point', 'seg', 'line', 'vl', 'circ', 'arc', 'compass', 'perp', 'par', 'measure', 'text'].includes(S.tool); }

/* ── инструменты ── */
function setTool(t) {
  if (S.bgEdit) S.bgEdit = false;
  S.tool = t; S.picks = []; S.cur = null; S.meas = null; S.hoverObj = null; S.compR = null; S.arcAcc = 0;
  if (t !== 'select') S.sel.clear();
  document.querySelectorAll('.tl').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  cv.className = t === 'select' ? 'sel' : '';
  renderCtx(); draw();
}
const curStyle = () => AUX_TOOLS.has(S.tool) ? S.st.aux : S.st.main;
function mk(o) { o.st = o.st || curStyle(); o.col = o.col || S.st.c; return add(o); }

/* тап с инструментом (по отпусканию: пока держишь — видна привязка) */
function toolTap(w, e) {
  const t = S.tool, tol = tolPx(e), sn = snapAt(w, tol);
  const lineHit = () => hit(w, tol, o => o._g.K === 'L');
  switch (t) {
    case 'point': {
      if (sn.k === 'pt') { toast('Здесь уже есть точка'); return; }
      begin(); ensurePoint(sn); changed(); return; }
    case 'seg': case 'line': {
      begin();
      if (!S.picks.length) { S.picks.push({ id: ensurePoint(sn) }); changed(); return; }
      const a = S.picks[0].id; let b;
      const L = parseFloat(String(S.segLen).replace(',', '.'));
      if (t === 'seg' && L > 0) { const pa = obj(a)._g.p, d = DG.unit(DG.sub(sn.p, pa)); if (!d) { U.stack.pop(); return; } const q = DG.add(pa, DG.mul(d, L)); b = add({ t: 'pt', x: r3(q[0]), y: r3(q[1]), col: S.st.c }); }
      else b = ensurePoint(sn);
      if (b === a) { U.stack.pop(); return; }
      mk({ t, p: a, q: b });
      S.picks = t === 'seg' && S.chain ? [{ id: b }] : []; changed(); return; }
    case 'vl': { begin(); const p = ensurePoint(sn); mk({ t: S.vlDir === 'v' ? 'vl' : 'hl', p }); changed(); return; }
    case 'perp': case 'par': {
      const has = S.picks.find(p => p.obj), hasP = S.picks.find(p => p.id != null);
      if (!has) { const l = lineHit(); if (l) { S.picks.push({ obj: l.id }); if (!hasP) { renderCtx(); draw(); return; } }
        else if (!hasP) { if (sn.k !== 'pt') { toast('Сначала коснись прямой'); return; } S.picks.push({ id: sn.id }); renderCtx(); draw(); return; }
        else { toast('Коснись прямой'); return; } }
      begin(); const pid = hasP ? hasP.id : ensurePoint(sn), lid = (S.picks.find(p => p.obj)).obj;
      mk({ t, p: pid, l: lid }); S.picks = [{ obj: lid }]; changed(); return; }
    case 'circ': {
      const R = parseFloat(String(S.circR).replace(',', '.'));
      begin();
      if (!S.picks.length) { const c = ensurePoint(sn); if (R > 0) { mk({ t: 'circr', c, r: R }); } else S.picks.push({ id: c }); changed(); return; }
      const c = S.picks[0].id, p = ensurePoint(sn); if (p === c) { U.stack.pop(); return; }
      mk({ t: 'circ', c, p }); S.picks = []; changed(); return; }
    case 'arc': {
      begin();
      if (S.picks.length < 2) { const id = ensurePoint(sn); if (S.picks.length === 1 && id === S.picks[0].id) { U.stack.pop(); return; } S.picks.push({ id }); S.arcAcc = 0; S.arcLast = null; changed(); return; }
      const q = ensurePoint(sn); mk({ t: 'arc', c: S.picks[0].id, p: S.picks[1].id, q, ccw: S.arcAcc >= 0 }); S.picks = []; changed(); return; }
    case 'compass': {
      if (!S.compR) {
        if (!S.picks.length) { const sg = sn.k === 'pt' || sn.k === 'ix' ? null : hit(w, tol, o => o._g.K === 'L' && o._g.k === 'seg');
          if (sg) { const p = obj(sg.p)._g.p, q = obj(sg.q)._g.p; S.compR = { p1: sg.p, p2: sg.q, r: DG.dist(p, q) }; renderCtx(); draw(); return; }
          begin(); S.picks.push({ id: ensurePoint(sn) }); changed(); return; }
        begin(); const b = ensurePoint(sn); if (b === S.picks[0].id) { U.stack.pop(); return; }
        S.compR = { p1: S.picks[0].id, p2: b, r: DG.dist(obj(S.picks[0].id)._g.p, obj(b)._g.p) }; S.picks = []; changed(); return; }
      begin(); const c = ensurePoint(sn); mk({ t: 'circd', c, p1: S.compR.p1, p2: S.compR.p2 }); changed(); return; }
    case 'measure': return measureTap(w, sn, tol);
    case 'text': return askText('', s => { if (!s) return; begin(); add({ t: 'txt', x: r3(sn.p[0]), y: r3(sn.p[1]), text: s, col: S.st.c, s: 20 }); changed(); });
  }
}
function measureTap(w, sn, tol) {
  const pk = S.picks;
  const isPt = sn.k === 'pt' || sn.k === 'ix';
  const o = isPt ? null : hit(w, tol, q => q._g.K === 'L' || q._g.K === 'C');
  const show = (text, p) => { S.meas = { text, p }; S.picks = []; renderCtx(); draw(); };
  if (!pk.length) {
    if (isPt) { pk.push({ p: sn.p }); S.meas = null; renderCtx(); draw(); return; }
    if (o && o._g.K === 'C') return show('R = ' + fmt(o._g.r) + ' мм · Ø ' + fmt(2 * o._g.r), sn.p);
    if (o && o._g.k === 'seg') { show(fmt(o._g.n) + ' мм', sn.p); S.picks = [{ obj: o.id }]; renderCtx(); draw(); return; }
    if (o) { pk.push({ obj: o.id }); renderCtx(); draw(); return; }
    pk.push({ p: sn.p }); renderCtx(); draw(); return;
  }
  const a = pk[0];
  if (a.p && (isPt || !o)) return show(fmt(DG.dist(a.p, sn.p)) + ' мм', sn.p);
  if (a.p && o && o._g.K === 'L') return show('до прямой ' + fmt(DG.distTo({ ...o._g, k: 'line' }, a.p)) + ' мм', sn.p);
  const la = a.obj && obj(a.obj) && obj(a.obj)._g;
  if (la && o && o._g.K === 'L' && o.id !== a.obj) { const ang = DG.angleLL(la, o._g); return show('угол ' + fmt(ang) + '° (смежный ' + fmt(180 - ang) + '°)', sn.p); }
  if (la && isPt) return show('до прямой ' + fmt(DG.distTo({ ...la, k: 'line' }, sn.p)) + ' мм', sn.p);
  S.picks = []; measureTap(w, sn, tol);
}

/* ── указатель: перо и мышь чертят, пальцы двигают ── */
const ptrs = new Map(); let G = null, penDown = false, inkNow = null, spaceDown = false;
const posOf = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function touchNav() { return S.penSeen && !S.fingerDraw; }
cv.addEventListener('pointerdown', e => {
  hideTip();
  if (document.activeElement && document.activeElement.blur && document.activeElement !== document.body) document.activeElement.blur();
  if (e.pointerType === 'pen' && !S.penSeen) { S.penSeen = true; savePref(); toast('Перо найдено: теперь пальцы только двигают лист'); }
  if (e.pointerType === 'touch' && penDown) return;   // ладонь
  const sp = posOf(e); ptrs.set(e.pointerId, { x: sp[0], y: sp[1], t: e.pointerType });
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  const touches = [...ptrs.values()].filter(p => p.t === 'touch');
  if (e.pointerType === 'touch' && touches.length >= 2) { cancelGesture(); startPinch(); return; }
  if (e.pointerType === 'mouse' && (e.button === 1 || e.button === 2 || spaceDown)) { G = { m: 'pan', x: sp[0], y: sp[1] }; cv.classList.add('grab'); return; }
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.pointerType === 'touch' && touchNav()) { G = { m: 'pan', x: sp[0], y: sp[1] }; return; }
  if (e.pointerType === 'pen') penDown = true;
  toolDown(sp, e);
});
cv.addEventListener('pointermove', e => {
  const sp = posOf(e), p = ptrs.get(e.pointerId);
  const w = S2W(sp[0], sp[1]);
  showCoord(w);
  if (!p) { if (e.pointerType !== 'touch') hover(sp, e); return; }
  p.x = sp[0]; p.y = sp[1];
  if (!G) return;
  if (G.m === 'pinch') return movePinch();
  if (G.m === 'pan') { S.view.ox += sp[0] - G.x; S.view.oy += sp[1] - G.y; G.x = sp[0]; G.y = sp[1]; draw(); return; }
  toolMove(sp, e);
});
const endPtr = e => {
  const p = ptrs.get(e.pointerId); if (!p) return; ptrs.delete(e.pointerId);
  if (e.pointerType === 'pen') penDown = false;
  if (!G) return;
  if (G.m === 'pinch') { if ([...ptrs.values()].filter(q => q.t === 'touch').length < 2) G = { m: 'none' }; if (!ptrs.size) G = null; return; }
  if (G.m === 'pan') { cv.classList.remove('grab'); if (G.tap && Math.hypot(G.x - G.x0, G.y - G.y0) < 6) { /* тап по пустому в выборе */ S.sel.clear(); renderCtx(); draw(); } G = null; return; }
  if (G.m === 'none') { if (!ptrs.size) G = null; return; }
  if (e.type === 'pointercancel') { cancelGesture(); return; }
  toolUp(posOf(e), e); G = null;
};
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('pointerleave', e => { if (!ptrs.size && e.pointerType !== 'touch') { S.cur = null; S.hoverObj = null; $('#coord').textContent = ''; draw(); } });
cv.addEventListener('contextmenu', e => e.preventDefault());
function startPinch() { const t = [...ptrs.values()].filter(p => p.t === 'touch').slice(0, 2);
  G = { m: 'pinch', d: Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y), mx: (t[0].x + t[1].x) / 2, my: (t[0].y + t[1].y) / 2, s: S.view.s, ox: S.view.ox, oy: S.view.oy }; }
function movePinch() { const t = [...ptrs.values()].filter(p => p.t === 'touch').slice(0, 2); if (t.length < 2) return;
  const d = Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y), mx = (t[0].x + t[1].x) / 2, my = (t[0].y + t[1].y) / 2;
  const s = Math.max(0.3, Math.min(60, G.s * d / G.d)), wx = (G.mx - G.ox) / G.s, wy = (G.oy - G.my) / G.s;
  S.view.s = s; S.view.ox = mx - wx * s; S.view.oy = my + wy * s; draw(); updZoom(); }
function cancelGesture() {
  if (G && G.m === 'drag' && G.moved) { undo(); U.redo.pop(); updUndo(); }
  if (G && G.m === 'erase' && G.n) { undo(); U.redo.pop(); updUndo(); }
  inkNow = null; G = null; S.cur = null; draw();
}
function hover(sp, e) {
  const w = S2W(sp[0], sp[1]);
  if (S.tool === 'select' || S.tool === 'erase') { const o = hit(w, tolPx(e)); const id = o ? o.id : null; if (id !== S.hoverObj) { S.hoverObj = id; draw(); } cv.style.cursor = S.tool === 'select' && o ? (o._g.K === 'P' && (o.t === 'pt' || o.t === 'on') && !o.lock ? 'move' : 'pointer') : ''; return; }
  if (S.tool === 'ink') return;
  trackCur(w, e);
}
function trackCur(w, e) {
  S.cur = snapAt(w, tolPx(e));
  if (S.tool === 'arc' && S.picks.length === 2) { const c = obj(S.picks[0].id)._g.p, a = Math.atan2(S.cur.p[1] - c[1], S.cur.p[0] - c[0]);
    if (S.arcLast != null) { let d = a - S.arcLast; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; S.arcAcc += d; } S.arcLast = a; }
  if (S.tool === 'perp' || S.tool === 'par' || (S.tool === 'measure' && !S.picks.length) || (S.tool === 'compass' && !S.picks.length && !S.compR)) {
    const isPt = S.cur.k === 'pt' || S.cur.k === 'ix';
    const filt = S.tool === 'compass' ? (o => o._g.K === 'L' && o._g.k === 'seg') : S.tool === 'measure' ? (o => o._g.K === 'L' || o._g.K === 'C') : (o => o._g.K === 'L');
    const o = (S.tool === 'perp' || S.tool === 'par') && S.picks.some(p => p.obj) ? null : isPt ? null : hit(w, tolPx(e), filt);
    S.hoverObj = o ? o.id : null;
  }
  draw();
}
function toolDown(sp, e) {
  const w = S2W(sp[0], sp[1]);
  if (S.bgEdit && S.bg) { G = { m: 'bg', x: sp[0], y: sp[1] }; return; }
  if (S.tool === 'select') {
    const lo = labelHit(sp);
    if (lo) { G = { m: 'label', o: lo, x: sp[0], y: sp[1], lab: (lo.lab || [8, -9]).slice(), moved: false }; return; }
    const o = hit(w, tolPx(e));
    if (o && !o.lock && (o.t === 'pt' || o.t === 'on' || o.t === 'txt')) { G = { m: 'drag', o, x0: sp[0], y0: sp[1], moved: false, ex: DG.dependents(S.objs, [o.id]) }; return; }
    if (o) { G = { m: 'pick', o, x0: sp[0], y0: sp[1] }; return; }
    G = { m: 'pan', x: sp[0], y: sp[1], x0: sp[0], y0: sp[1], tap: true }; return;
  }
  if (S.tool === 'ink') {
    const pr = e.pointerType === 'pen' ? Math.max(0.15, e.pressure || 0.5) : 0.5;
    const base = S.st.main === 'main' ? 0.7 : 0.35;
    inkNow = { t: 'ink', pts: [[r3(w[0]), r3(w[1]), r3(base * (0.4 + pr * 1.2))]], col: S.st.c, st: S.st.main, base }; G = { m: 'ink' }; draw(); return;
  }
  if (S.tool === 'erase') { G = { m: 'erase', n: 0, last: sp }; eraseAt(w, e); return; }
  G = { m: 'tool', x0: sp[0], y0: sp[1] }; trackCur(w, e);
}
function toolMove(sp, e) {
  const w = S2W(sp[0], sp[1]);
  if (G.m === 'bg') { S.bg.x += (sp[0] - G.x) / S.view.s; S.bg.y -= (sp[1] - G.y) / S.view.s; G.x = sp[0]; G.y = sp[1]; draw(); return; }
  if (G.m === 'label') { const d = [sp[0] - G.x, sp[1] - G.y]; if (!G.moved && Math.hypot(d[0], d[1]) < 3) return; if (!G.moved) { begin(); G.moved = true; } G.o.lab = [G.lab[0] + d[0], G.lab[1] + d[1]]; draw(); return; }
  if (G.m === 'drag') {
    if (!G.moved && Math.hypot(sp[0] - G.x0, sp[1] - G.y0) < 4) return;
    if (!G.moved) { begin(); G.moved = true; S.sel.clear(); }
    const o = G.o;
    if (o.t === 'txt') { o.x = r3(w[0]); o.y = r3(w[1] + 0); }
    else if (o.t === 'pt') { const sn = snapAt(w, tolPx(e), { exclude: G.ex, noOn: true }); S.cur = sn; o.x = r3(sn.p[0]); o.y = r3(sn.p[1]); }
    else if (o.t === 'on') { const par = obj(o.o); if (par && par._g) o.u = DG.project(par._g, w).u; }
    S.M = DG.recompute(S.objs); draw(); return;
  }
  if (G.m === 'pick') { if (Math.hypot(sp[0] - G.x0, sp[1] - G.y0) > 8) G = { m: 'pan', x: sp[0], y: sp[1] }; return; }
  if (G.m === 'ink') {
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; const r = cv.getBoundingClientRect();
    for (const ce of evs.length ? evs : [e]) { const q = S2W(ce.clientX - r.left, ce.clientY - r.top), last = inkNow.pts[inkNow.pts.length - 1];
      if (DG.dist(q, last) * S.view.s < 1.2) continue;
      const pr = ce.pointerType === 'pen' ? Math.max(0.15, ce.pressure || 0.5) : 0.5;
      inkNow.pts.push([r3(q[0]), r3(q[1]), r3(inkNow.base * (0.4 + pr * 1.2))]); }
    draw(); return;
  }
  if (G.m === 'erase') { const a = G.last, n = Math.max(1, Math.ceil(Math.hypot(sp[0] - a[0], sp[1] - a[1]) / 5));
    for (let i = 1; i <= n; i++) eraseAt(S2W(a[0] + (sp[0] - a[0]) * i / n, a[1] + (sp[1] - a[1]) * i / n), e); G.last = sp; return; }
  if (G.m === 'tool') trackCur(w, e);
}
function toolUp(sp, e) {
  const w = S2W(sp[0], sp[1]);
  if (G.m === 'bg') { saveSoon(); return; }
  if (G.m === 'label') { if (G.moved) changed(); else selectTap(G.o, e); return; }
  if (G.m === 'drag') { S.cur = null; if (G.moved) changed(); else selectTap(G.o, e); return; }
  if (G.m === 'pick') { selectTap(G.o, e); return; }
  if (G.m === 'ink') { const o = inkNow; inkNow = null; if (o.pts.length) { begin(); delete o.base; add(o); changed(); } return; }
  if (G.m === 'erase') { if (G.n) changed(); return; }
  if (G.m === 'tool') { trackCur(w, e); toolTap(w, e); if (e.pointerType === 'touch') S.cur = null; draw(); }
}
function selectTap(o, e) {
  if (e.shiftKey || e.ctrlKey || e.metaKey) { if (S.sel.has(o.id)) S.sel.delete(o.id); else S.sel.add(o.id); }
  else { S.sel.clear(); S.sel.add(o.id); }
  renderCtx(); draw();
}
function eraseAt(w, e) {
  const o = hit(w, tolPx(e) + 4, q => !q.lock); if (!o) return;
  if (!G.n) begin(); G.n += del([o.id]); S.M = DG.recompute(S.objs); draw();
}
function showCoord(w) {
  const x = -w[0], v = w[1];
  $('#coord').textContent = 'x ' + fmt(x, 0) + (Math.abs(v) < 0.5 ? '' : v > 0 ? '  ·  z ' + fmt(v, 0) : '  ·  y ' + fmt(-v, 0)) + ' мм';
}
/* колесо: мышь — масштаб, тачпад — сдвиг (с Ctrl или щипком — масштаб) */
cv.addEventListener('wheel', e => {
  e.preventDefault(); const sp = posOf(e);
  if (e.ctrlKey || (e.deltaMode === 1) || (Math.abs(e.deltaY) >= 50 && !e.deltaX && Number.isInteger(e.deltaY))) {
    if (S.bgEdit && S.bg) { scaleBg(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); return; }
    zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), sp[0], sp[1]); return; }
  S.view.ox -= e.deltaX; S.view.oy -= e.deltaY; draw();
}, { passive: false });

/* ── клавиатура (ноутбук) ── */
const KEYS = {}; TOOLS.forEach(t => { if (t.key) KEYS['Key' + t.key] = t.id; });
document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea') { if (e.key === 'Escape') e.target.blur(); return; }
  if (!$('#modal').hidden) { if (e.key === 'Escape') closeModal(); return; }
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && e.code === 'KeyY') { e.preventDefault(); redo(); return; }
  if (mod) return;
  if (e.code === 'Space') { spaceDown = true; cv.classList.add('pan'); e.preventDefault(); return; }
  if (e.key === 'Escape') { if (S.picks.length || S.compR || S.meas) { S.picks = []; S.compR = null; S.meas = null; renderCtx(); draw(); } else if (S.sel.size) { S.sel.clear(); renderCtx(); draw(); } else setTool('select'); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel.size) { delSel(); return; }
  if (e.code === 'KeyF') { fit(); return; }
  if (e.code === 'KeyQ') { xyzDialog(); return; }
  if (e.code === 'KeyH') { S.clean = !S.clean; toast(S.clean ? 'Чистовик: вспомогательное скрыто' : 'Вспомогательные линии видны'); changed(); return; }
  if (e.code === 'KeyG') { S.grid = !S.grid; savePref(); draw(); return; }
  if (e.key === '+' || e.key === '=') { zoomAt(1.25, CW / 2, CH / 2); return; }
  if (e.key === '-') { zoomAt(0.8, CW / 2, CH / 2); return; }
  if (KEYS[e.code]) setTool(KEYS[e.code]);
});
document.addEventListener('keyup', e => { if (e.code === 'Space') { spaceDown = false; cv.classList.remove('pan'); } });

/* ── панели ── */
function buildTools() {
  const nav = $('#tools'); nav.innerHTML = '';
  for (const t of TOOLS) {
    if (t === '|') { nav.appendChild(document.createElement('hr')); continue; }
    const b = document.createElement('button'); b.className = 'tl'; b.dataset.t = t.id; b.setAttribute('aria-label', t.name);
    b.innerHTML = svg(t.id) + (matchMedia('(pointer:fine)').matches ? `<span class="k">${t.key}</span>` : '');
    b.onclick = () => setTool(t.id);
    b.onpointerenter = ev => { if (ev.pointerType === 'mouse') showTip(b, t.name + '  ·  ' + t.key); };
    b.onpointerleave = hideTip;
    nav.appendChild(b);
  }
}
let tipEl = null;
function showTip(el, text) { hideTip(); const r = el.getBoundingClientRect(); tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.textContent = text; document.body.appendChild(tipEl); tipEl.style.left = (r.right + 10) + 'px'; tipEl.style.top = (r.top + r.height / 2 - 15) + 'px'; }
function hideTip() { if (tipEl) { tipEl.remove(); tipEl = null; } }

const HINTS = {
  select: () => S.bgEdit ? 'Двигай фото условия под чертёж' : 'Коснись объекта — выбрать. Тяни точку — двигать. Тяни подпись — переложить',
  point: () => 'Коснись листа — точка. Привязка к пересечениям и линиям',
  seg: () => S.picks.length ? 'Вторая точка отрезка' : 'Первая точка отрезка',
  line: () => S.picks.length ? 'Вторая точка прямой' : 'Первая точка прямой',
  vl: () => 'Коснись точки — линия связи через неё',
  perp: () => !S.picks.some(p => p.obj) ? 'Коснись прямой' : 'Точка, через которую провести ⊥ (ещё точка — ещё ⊥)',
  par: () => !S.picks.some(p => p.obj) ? 'Коснись прямой' : 'Точка, через которую провести ∥',
  circ: () => S.picks.length ? 'Точка на окружности (или задай R)' : 'Центр окружности',
  arc: () => ['Центр дуги', 'Начало дуги (радиус)', 'Конец дуги — веди в нужную сторону'][S.picks.length] || '',
  compass: () => S.compR ? `Раствор <b>${fmt(S.compR.r)} мм</b> — коснись центра` : S.picks.length ? 'Вторая ножка циркуля' : 'Поставь ножки на две точки или коснись отрезка',
  measure: () => S.picks.length ? (S.picks[0].obj ? 'Вторая прямая (угол) или точка (расстояние)' : 'Вторая точка или прямая') : 'Точка, отрезок, окружность или прямая',
  text: () => 'Коснись места надписи',
  ink: () => 'Пиши и рисуй от руки',
  erase: () => 'Веди по тому, что стереть (с построенным от него)',
};
function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
function styleChips(cur, onPick) {
  const g = el('<div class="grp" role="group" aria-label="Тип линии"></div>');
  for (const k in STYLES) { const st = STYLES[k];
    const b = el(`<button class="chip${cur === k ? ' on' : ''}" title="${st.name}" aria-label="${st.name}"><svg viewBox="0 0 30 14"><path d="M2 7h26" stroke="currentColor" stroke-width="${Math.min(3, st.w)}" stroke-dasharray="${st.dash.map(x => x * 0.55).join(' ')}" fill="none" stroke-linecap="round"/></svg></button>`);
    b.onclick = () => onPick(k); g.appendChild(b); }
  return g;
}
function colorChips(cur, onPick) {
  const g = el('<div class="grp" role="group" aria-label="Цвет"></div>');
  for (const k in COLORS) { const b = el(`<button class="chip dot${cur === k ? ' on' : ''}" style="color:${COLORS[k]}" title="${COLOR_NAMES[k]}" aria-label="${COLOR_NAMES[k]}"><i style="background:${COLORS[k]}"></i></button>`); b.onclick = () => onPick(k); g.appendChild(b); }
  return g;
}
function numField(label, val, ph, on, enter) {
  const d = el(`<label class="num">${label}<input inputmode="decimal" placeholder="${ph}" value="${val || ''}"></label>`);
  const i = d.querySelector('input'); i.oninput = () => on(i.value.trim()); i.onkeydown = e => { if (e.key === 'Enter') { i.blur(); enter && enter(); } }; return d;
}
function btn(text, on, cls) { const b = el(`<button class="chip ${cls || ''}">${text}</button>`); b.onclick = on; return b; }
function renderCtx() {
  const box = $('#ctx'); box.innerHTML = '';
  if (S.tool === 'select' && S.bgEdit) { bgPanel(box); return; }
  if (S.tool === 'select' && S.sel.size) { selPanel(box); return; }
  const h = HINTS[S.tool]; box.appendChild(el(`<span class="hint">${h ? h() : ''}</span>`));
  const t = S.tool;
  if (t === 'point') box.appendChild(nameNext());
  if (t === 'seg') { box.appendChild(numField('L', S.segLen, 'мм', v => { S.segLen = v; draw(); })); box.appendChild(btn(S.chain ? 'Цепочкой ✓' : 'Цепочкой', () => { S.chain = !S.chain; S.picks = []; renderCtx(); }, S.chain ? 'on' : '')); }
  if (t === 'circ') box.appendChild(numField('R', S.circR, 'мм', v => { S.circR = v; draw(); }, () => {
    const R = parseFloat(String(S.circR).replace(',', '.')); if (R > 0 && S.picks.length) { begin(); mk({ t: 'circr', c: S.picks[0].id, r: R }); S.picks = []; changed(); } }));
  if (t === 'vl') { const g = el('<div class="grp"></div>'); g.appendChild(btn('│ вертикальная', () => { S.vlDir = 'v'; renderCtx(); draw(); }, S.vlDir === 'v' ? 'on' : '')); g.appendChild(btn('─ горизонтальная', () => { S.vlDir = 'h'; renderCtx(); draw(); }, S.vlDir === 'h' ? 'on' : '')); box.appendChild(g); }
  if (t === 'compass' && S.compR) box.appendChild(btn('Новый раствор', () => { S.compR = null; S.picks = []; renderCtx(); draw(); }));
  if (t === 'measure' && S.meas) box.appendChild(el(`<span class="res">${S.meas.text}</span>`));
  if (['seg', 'line', 'vl', 'perp', 'par', 'circ', 'arc', 'compass', 'ink'].includes(t)) {
    const key = AUX_TOOLS.has(t) ? 'aux' : 'main';
    box.appendChild(styleChips(S.st[key], k => { S.st[key] = k; renderCtx(); }));
  }
  if (['point', 'seg', 'line', 'vl', 'perp', 'par', 'circ', 'arc', 'compass', 'ink', 'text'].includes(t)) box.appendChild(colorChips(S.st.c, k => { S.st.c = k; renderCtx(); }));
  if (S.picks.length || S.compR) box.appendChild(btn('Отмена', () => { S.picks = []; S.compR = null; renderCtx(); draw(); }));
}
function nameNext() {
  const d = el(`<label class="num">Имя<input class="nm" placeholder="A, 1…" value="${S.nextName}" style="width:74px;text-align:left"></label>`);
  const i = d.querySelector('input'); i.oninput = () => { S.nextName = i.value.trim(); };
  const g = el('<div class="grp"></div>'); g.appendChild(d);
  PR.forEach(p => g.appendChild(btn('<span class="pr">' + p + '</span>', () => { S.nextName = S.nextName.replace(/[′″‴]+$/, '') + p; renderCtx(); })));
  return g;
}
function selPanel(box) {
  const ids = [...S.sel], os = ids.map(obj).filter(Boolean); if (!os.length) { S.sel.clear(); renderCtx(); return; }
  const o = os[0], one = os.length === 1, g = o._g || {};
  if (one) {
    const kindName = { P: 'Точка', L: g.k === 'seg' ? 'Отрезок' : 'Прямая', C: g.a0 != null ? 'Дуга' : 'Окружность', T: 'Надпись', I: 'Штрих' }[g.K] || '';
    box.appendChild(el(`<span class="hint">${kindName}${o.lock ? ' · данные' : ''}</span>`));
    if (g.K !== 'I') {
      const isT = g.K === 'T';
      const wrap = el('<div class="grp"></div>');
      const inp = el(`<input class="nm" placeholder="${isT ? 'текст' : 'имя'}" style="width:${isT ? 180 : 84}px">`); inp.value = isT ? (o.text || '') : (o.name || '');
      let snapped = false; inp.oninput = () => { if (!snapped) { begin(); snapped = true; } if (isT) o.text = inp.value; else o.name = inp.value.trim(); draw(); saveSoon(); };
      inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
      wrap.appendChild(inp);
      if (!isT) ['′', '″', '‴', '₁', '₂'].forEach(p => wrap.appendChild(btn('<span class="pr">' + p + '</span>', () => { begin(); const n = o.name || '';
        o.name = /[′″‴]/.test(p) ? n.replace(/[′″‴]+$/, '') + p : n.replace(/[₀-₉]+([′″‴]*)$/, '$1').replace(/([′″‴]*)$/, p + '$1'); changed(); })));
      box.appendChild(wrap);
    }
    if (g.K === 'L') box.appendChild(el(`<span class="res">${g.k === 'seg' ? fmt(g.n) + ' мм' : ''}</span>`));
    if (g.K === 'C') box.appendChild(o.t === 'circr' ? numField('R', o.r, 'мм', v => { const r = parseFloat(v.replace(',', '.')); if (r > 0) { o.r = r; S.M = DG.recompute(S.objs); draw(); saveSoon(); } }) : el(`<span class="res">R ${fmt(g.r)}</span>`));
    if (o.t === 'pt' && !o.lock) {
      box.appendChild(numField('x', fmt(-o.x), '', v => { const n = parseFloat(v.replace(',', '.')); if (!isNaN(n)) { o.x = -n; S.M = DG.recompute(S.objs); draw(); saveSoon(); } }));
      box.appendChild(numField(o.y >= 0 ? 'z' : 'y', fmt(Math.abs(o.y)), '', v => { const n = parseFloat(v.replace(',', '.')); if (!isNaN(n)) { o.y = (o.y >= 0 ? 1 : -1) * n; S.M = DG.recompute(S.objs); draw(); saveSoon(); } }));
    }
    if (o.t === 'seg') box.appendChild(btn('Середина', () => { begin(); add({ t: 'mid', p: o.p, q: o.q, col: o.col }); changed(); }));
  } else box.appendChild(el(`<span class="hint">Выбрано: ${os.length}</span>`));
  const lines = os.filter(q => q._g && (q._g.K === 'L' || q._g.K === 'C' || q._g.K === 'I'));
  if (lines.length) box.appendChild(styleChips(one ? o.st : null, k => { begin(); lines.forEach(q => { q.st = k; }); changed(); }));
  box.appendChild(colorChips(one ? o.col : null, k => { begin(); os.forEach(q => { q.col = k; }); changed(); }));
  if (os.some(q => q.lock)) box.appendChild(btn('Открепить', () => { begin(); os.forEach(q => { delete q.lock; }); changed(); }));
  box.appendChild(btn(os.every(q => q.hid) ? 'Показать' : 'Скрыть', () => { begin(); const h = !os.every(q => q.hid); os.forEach(q => { q.hid = h; }); if (h) S.sel.clear(); changed(); if (h) toast('Скрыто. Вернуть — «Лист» → «Показывать скрытое»'); }));
  box.appendChild(btn('Удалить', delSel, 'warn'));
}
function delSel() { begin(); const n = del([...S.sel]); changed(); if (n > S.sel.size + 1) toast('Удалено вместе с построенным: ' + n); }
function bgPanel(box) {
  box.appendChild(el('<span class="hint">Фото: двигай пальцем или пером</span>'));
  const g = el('<div class="grp"></div>');
  g.appendChild(btn('−', () => scaleBg(1 / 1.1))); g.appendChild(btn('+', () => scaleBg(1.1))); box.appendChild(g);
  const r = el(`<label class="num">Прозрачность<input type="range" min="0.1" max="1" step="0.05" value="${S.bg.op == null ? 0.6 : S.bg.op}" style="width:110px;height:auto;border:0"></label>`);
  r.querySelector('input').oninput = e => { S.bg.op = +e.target.value; draw(); saveSoon(); }; box.appendChild(r);
  box.appendChild(btn('Убрать фото', () => { S.bg = null; S.bgEdit = false; renderCtx(); draw(); saveSoon(); }, 'warn'));
  box.appendChild(btn('Готово', () => { S.bgEdit = false; renderCtx(); draw(); }, 'on'));
}
function scaleBg(f) { const b = S.bg, cx = b.x + b.w / 2, cy = b.y - b.h / 2; b.w *= f; b.h *= f; b.x = cx - b.w / 2; b.y = cy + b.h / 2; draw(); saveSoon(); }

/* ── сообщения и окна ── */
let tt = 0;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); }
function openModal(html, onReady) { const m = $('#modal'), b = $('#mbox'); b.innerHTML = html; m.hidden = false; const x = b.querySelector('[data-x]'); if (x) x.onclick = closeModal; onReady && onReady(b); }
function closeModal() { $('#modal').hidden = true; $('#mbox').innerHTML = ''; }
$('#modal').addEventListener('pointerdown', e => { if (e.target.id === 'modal') closeModal(); });
const X_BTN = '<button class="ib" data-x aria-label="Закрыть">✕</button>';
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function askText(val, done) {
  openModal(`<div class="mh"><h2>Надпись</h2>${X_BTN}</div><div class="mb"><div class="fld"><input id="tIn" value="${esc(val)}" placeholder="Например: h′, f″, K = 48 мм"></div>
    <div class="row" id="tSym"></div><div class="row"><button class="btn pri" id="tOk">Поставить</button></div></div>`, b => {
    const i = b.querySelector('#tIn'); setTimeout(() => i.focus(), 50);
    ['′', '″', '‴', '₁', '₂', '₃', 'π', '°', '⊥', '∥', '∈', '∩', '≡', 'α', 'β', 'φ', 'Σ', 'Γ'].forEach(s => { const x = el(`<button class="btn sm">${s}</button>`); x.onclick = () => { i.setRangeText(s, i.selectionStart, i.selectionEnd, 'end'); i.focus(); }; b.querySelector('#tSym').appendChild(x); });
    const ok = () => { const v = i.value.trim(); closeModal(); done(v); };
    b.querySelector('#tOk').onclick = ok; i.onkeydown = e => { if (e.key === 'Enter') ok(); };
  });
}

/* ── эпюр: оси, точки по координатам, задачи ── */
function P0(x, y, extra) { return add(Object.assign({ t: 'pt', x: r3(x), y: r3(y), col: 'ink', lock: true }, extra || {})); }
function segFix(a, b, st, extra) { const p = P0(a[0], a[1], { gh: true }), q = P0(b[0], b[1], { gh: true }); return add(Object.assign({ t: 'seg', p, q, st: st || 'main', col: 'ink', lock: true }, extra || {})); }
function txtFix(x, y, text, s) { return add({ t: 'txt', x, y, text, s: s || 18, col: 'ink', lock: true }); }
function axes(views, X, Y, Z) {
  X = Math.max(X, 60); Y = Math.max(Y, 50); Z = Math.max(Z, 50);
  if (views === 1) return;
  if (views === 2) { segFix([-X - 20, 0], [20, 0], 'thin', { ax: 1 }); txtFix(-X - 19, 3, 'x', 19); txtFix(-X - 12, 12, 'π₂', 15); txtFix(-X - 12, -17, 'π₁', 15); }
  else {
    segFix([-X - 20, 0], [0, 0], 'thin', { ax: 1 }); txtFix(-X - 19, 3, 'x', 19);
    segFix([0, 0], [0, Z + 20], 'thin', { ax: 1 }); txtFix(3, Z + 14, 'z', 19);
    segFix([0, 0], [0, -Y - 20], 'thin', { ax: 1 }); txtFix(3, -Y - 18, 'y', 19);
    segFix([0, 0], [Y + 20, 0], 'thin', { ax: 1 }); txtFix(Y + 15, 3, 'y', 19);
    segFix([0, 0], [Y + 15, -Y - 15], 'thin', { ax: 1, name: 'k₀', lab: [6, 4] });
  }
  P0(0, 0, { name: 'O', lab: [6, 18] });
}
function frameA3() {
  const x0 = -235, y0 = -152, W = 420, H = 297;
  const L = (a, b, st) => segFix(a, b, st || 'main', { nosnap: 1 });
  L([x0, y0], [x0 + W, y0], 'thin'); L([x0 + W, y0], [x0 + W, y0 + H], 'thin'); L([x0 + W, y0 + H], [x0, y0 + H], 'thin'); L([x0, y0 + H], [x0, y0], 'thin');
  const a = [x0 + 20, y0 + 5], b = [x0 + W - 5, y0 + H - 5];
  L(a, [b[0], a[1]]); L([b[0], a[1]], b); L(b, [a[0], b[1]]); L([a[0], b[1]], a);
  const tx = b[0] - 185, ty = a[1] + 55;
  L([tx, a[1]], [tx, ty]); L([tx, ty], [b[0], ty]); L([tx + 130, a[1]], [tx + 130, ty]); L([tx, a[1] + 15], [tx + 130, a[1] + 15], 'thin'); L([tx, a[1] + 35], [tx + 130, a[1] + 35], 'thin');
  S.objs.filter(o => o.nosnap && o.t === 'seg').forEach(o => { obj(o.p).hid = obj(o.q).hid = true; obj(o.p).nosnap = obj(o.q).nosnap = 1; });
  add({ t: 'txt', x: tx + 6, y: a[1] + 42, text: 'Эпюр', s: 22, col: 'ink' });
  add({ t: 'txt', x: tx + 6, y: a[1] + 22, text: 'Фамилия И. О.', s: 16, col: 'ink' });
  add({ t: 'txt', x: tx + 136, y: a[1] + 30, text: 'Начерт', s: 18, col: 'ink' });
}
/* точка A(x;y;z): A″, A′ (и A‴), линии связи */
function monge(name, P, opt) {
  opt = opt || {}; const lock = !!opt.lock, col = opt.c || 'ink';
  const F = DG.front(P), T = DG.top(P);
  const f = P0(F[0], F[1], { name: name + '″', lock, col }), t = P0(T[0], T[1], { name: name + '′', lock, col, lab: [8, 18] });
  add({ t: 'seg', p: t, q: f, st: 'thin', col, lock, link: 1 });
  const ids = { f, t };
  if (S.views === 3) {
    const Sd = DG.side(P), s = P0(Sd[0], Sd[1], { name: name + '‴', lock, col });
    add({ t: 'seg', p: f, q: s, st: 'thin', col, lock, link: 1 });
    const k = P0(P[1], -P[1], { gh: true, lock: true });
    add({ t: 'seg', p: t, q: k, st: 'thin', col, lock, link: 1 }); add({ t: 'seg', p: k, q: s, st: 'thin', col, lock, link: 1 });
    ids.s = s;
  }
  return ids;
}
function newSheet(name, views, frame, keepTask) {
  saveNow();
  S.id = 's' + Date.now().toString(36); S.name = name || 'Лист'; S.objs = []; S.nid = 1; S.views = views; S.bg = null; S.sel.clear(); S.picks = [];
  if (!keepTask) S.task = null; U.stack = []; U.redo = []; updUndo();
  $('#sname').value = S.name;
}
function blankSheet(views, frame) {
  newSheet(views === 1 ? 'Чистый лист' : views === 3 ? 'Эпюр · три проекции' : 'Эпюр', views, frame);
  axes(views, 170, 120, 120); if (frame) frameA3(); changed(); renderTask(); fit(); saveNow();
}
function buildTask(t) {
  const names = Object.keys(t.P), xs = names.map(k => t.P[k][0]), ys = names.map(k => t.P[k][1]), zs = names.map(k => t.P[k][2]);
  let X = Math.max(0, ...xs), Y = Math.max(0, ...ys), Z = Math.max(0, ...zs);
  if (t.extra && t.extra.length) t.extra.forEach(e => { const pts = e.seg || e.ax || (e.circ ? [[e.circ[0][0] - e.circ[1], 0]] : e.arc || []); pts.forEach(p => { X = Math.max(X, -p[0]); }); });
  axes(S.views, X, Y, Z);
  const ids = {};
  for (const k of names) ids[k] = monge(k, t.P[k], { lock: true });
  for (const [a, b] of t.segs || []) { if (!ids[a] || !ids[b]) continue;
    for (const v of ['f', 't', 's']) if (ids[a][v] && ids[b][v]) add({ t: 'seg', p: ids[a][v], q: ids[b][v], st: 'main', col: 'ink', lock: true }); }
  for (const e of t.extra || []) {
    if (e.seg) segFix(e.seg[0], e.seg[1], 'main', { gh: undefined });
    if (e.ax) segFix(e.ax[0], e.ax[1], 'axis');
    if (e.circ) add({ t: 'circr', c: P0(e.circ[0][0], e.circ[0][1], { gh: true }), r: e.circ[1], st: 'main', col: 'ink', lock: true });
    if (e.arc) add({ t: 'arc', c: P0(e.arc[0][0], e.arc[0][1], { gh: true }), p: P0(e.arc[1][0], e.arc[1][1], { gh: true }), q: P0(e.arc[2][0], e.arc[2][1], { gh: true }), ccw: true, st: 'main', col: 'ink', lock: true });
  }
}
function loadTask(t, views) {
  if (!t) { toast('Задача не загрузилась'); return; }
  newSheet(t.title, views || 2, false, true); S.task = t; buildTask(t);
  changed(); renderTask(true); fit(); saveNow(); closeModal(); setTool('select');
}
function renderTask(open) {
  const box = $('#task'), t = S.task; $('#bTaskPanel').hidden = !t;
  if (!t) { box.hidden = true; return; }
  const rows = Object.keys(t.P).map(k => `<tr><td>${esc(k)}</td><td>${t.P[k][0]}</td><td>${t.P[k][1]}</td><td>${t.P[k][2]}</td></tr>`).join('');
  const lv = t.kind === 'oly' ? (DT.OLY.find(o => o.id === t.id) || {}).lvl : 0;
  box.innerHTML = `<button class="ib x" id="tClose" aria-label="Свернуть">✕</button><h3>${esc(t.title)}${lv ? `<span class="lv" title="Сложность">${[1, 2, 3].map(i => `<i class="${i <= lv ? 'f' : ''}"></i>`).join('')}</span>` : ''}</h3>
    ${t.sub ? `<div class="sub">${esc(t.sub)}</div>` : ''}<p>${esc(t.text)}</p>
    ${rows ? `<table><tr><th></th><th>x</th><th>y</th><th>z</th></tr>${rows}</table>` : ''}
    ${(t.ask || []).map((a, i) => `<div class="ask"><label>${esc(a.q)}, ${a.u}</label><input inputmode="decimal" data-i="${i}" placeholder="?"><span data-r="${i}"></span></div>`).join('')}
    <div class="row">${t.ask && t.ask.length ? '<button class="btn pri sm" id="tChk">Проверить</button><button class="btn sm ghost" id="tShow">Ответ</button>' : ''}
    ${t.kind === 'oly' ? '<button class="btn sm" id="tNew">Другие числа</button>' : ''}<button class="btn sm" id="tRe">Начать заново</button>
    <button class="btn sm" id="t3">${S.views === 3 ? 'Две проекции' : '+ π₃'}</button></div>`;
  if (open) box.hidden = false;
  $('#tClose').onclick = () => { box.hidden = true; };
  const chk = $('#tChk'); if (chk) chk.onclick = () => t.ask.forEach((a, i) => {
    const v = parseFloat(box.querySelector(`[data-i="${i}"]`).value.replace(',', '.')), r = box.querySelector(`[data-r="${i}"]`);
    if (isNaN(v)) { r.textContent = ''; return; }
    const tol = a.u === '°' ? 1.5 : Math.max(1.5, a.a * 0.025), d = v - a.a;
    r.className = Math.abs(d) <= tol ? 'ok' : 'no'; r.textContent = Math.abs(d) <= tol ? '✓ верно' : Math.abs(d) <= tol * 3 ? '≈ близко, уточни' : '✗ нет'; });
  const sh = $('#tShow'); if (sh) sh.onclick = () => t.ask.forEach((a, i) => { box.querySelector(`[data-r="${i}"]`).textContent = '= ' + fmt(a.a) + ' ' + a.u; box.querySelector(`[data-r="${i}"]`).className = ''; });
  const nw = $('#tNew'); if (nw) nw.onclick = () => loadTask(DT.olympiad(t.id, Math.floor(Math.random() * 1e9)), S.views);
  $('#tRe').onclick = () => { if (!confirm('Стереть построения и начать задачу заново?')) return; loadTask(t, S.views); };
  $('#t3').onclick = () => { if (S.objs.length > 40 && !confirm('Перестроить данные на ' + (S.views === 3 ? 'двух' : 'трёх') + ' проекциях? Построения на листе сотрутся.')) return; loadTask(t, S.views === 3 ? 2 : 3); };
}
function xyzDialog() {
  const used = new Set(S.objs.map(o => (o.name || '').replace(/[′″‴]+$/, '')));
  let nm = 'A'; for (let i = 0; i < 26 && used.has(nm); i++) nm = nextName(nm);
  openModal(`<div class="mh"><h2>Точка по координатам</h2>${X_BTN}</div><div class="mb">
    <div class="xyz"><label class="fld"><span>Имя</span><input class="nmf" id="qN" value="${nm}"></label>
    <label class="fld"><span>x</span><input id="qX" inputmode="decimal"></label><label class="fld"><span>y</span><input id="qY" inputmode="decimal"></label><label class="fld"><span>z</span><input id="qZ" inputmode="decimal"></label></div>
    <p class="note">Строятся проекции ${'<b>'}${nm}″${'</b>'} (над осью x, на высоте z) и ${'<b>'}${nm}′${'</b>'} (под осью, на расстоянии y)${S.views === 3 ? ', профильная ‴' : ''} и линия связи. x откладывается влево от O.</p>
    <div class="row"><button class="btn pri" id="qOk">Построить</button><button class="btn" id="qMore">Построить и ещё</button></div></div>`, b => {
    const N = b.querySelector('#qN'), Xi = b.querySelector('#qX'), Yi = b.querySelector('#qY'), Zi = b.querySelector('#qZ'); setTimeout(() => Xi.focus(), 50);
    const go = more => { const v = [Xi, Yi, Zi].map(i => parseFloat(i.value.replace(',', '.'))); if (v.some(isNaN) || !N.value.trim()) { toast('Заполни имя и три координаты'); return; }
      begin(); monge(N.value.trim(), v, { c: S.st.c }); changed();
      if (more) { N.value = nextName(N.value.trim()); [Xi, Yi, Zi].forEach(i => { i.value = ''; }); Xi.focus(); toast('Построено'); } else closeModal(); };
    b.querySelector('#qOk').onclick = () => go(false); b.querySelector('#qMore').onclick = () => go(true);
    [N, Xi, Yi, Zi].forEach((i, k, a) => { i.onkeydown = e => { if (e.key === 'Enter') { if (k < 3) a[k + 1].focus(); else go(false); } }; });
  });
}
function tasksDialog(tab) {
  tab = tab || 'oly';
  const tabs = [['oly', 'Олимпиадные'], ['dz', 'ДЗ с сайта'], ['own', 'Своя задача'], ['photo', 'Фото условия']];
  openModal(`<div class="mh"><h2>Задачи</h2>${X_BTN}</div><div class="tabs">${tabs.map(([k, n]) => `<button class="tab${k === tab ? ' on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div><div class="mb" id="tb"></div>`, b => {
    b.querySelectorAll('[data-tab]').forEach(x => { x.onclick = () => tasksDialog(x.dataset.tab); });
    const body = b.querySelector('#tb');
    if (tab === 'oly') {
      body.innerHTML = `<p class="note" style="margin-top:0">Метрические и позиционные задачи олимпиадного типа. Ответ считается в пространстве — строишь, меряешь, сверяешь. «Другие числа» — новый вариант той же задачи.</p><div class="list">${DT.OLY.map((o, i) => `<button class="it" data-o="${o.id}"><span class="n">${i + 1}</span><span><b>${esc(o.title)}<span class="lv">${[1, 2, 3].map(k => `<i class="${k <= o.lvl ? 'f' : ''}"></i>`).join('')}</span></b><small>${esc(o.text)}</small></span></button>`).join('')}</div>`;
      body.querySelectorAll('[data-o]').forEach(x => { x.onclick = () => loadTask(DT.olympiad(x.dataset.o)); });
    } else if (tab === 'dz') {
      const L = DT.dzList();
      body.innerHTML = L.length ? L.map(d => `<div class="tg">ДЗ №${d.num} · ${esc(d.title)}</div><div class="vgrid">${Array.from({ length: d.count }, (_, i) => `<button data-d="${d.id}" data-n="${i + 1}">${i + 1}</button>`).join('')}</div>`).join('') + '<p class="note">Данные вариантов — те же, что в разборах ДЗ на сайте. У ДЗ №3 ответы проверяются.</p>' : '<p>Данные ДЗ не загрузились — проверь интернет и открой окно снова.</p>';
      body.querySelectorAll('[data-d]').forEach(x => { x.onclick = () => loadTask(DT.dzTask(x.dataset.d, +x.dataset.n)); });
    } else if (tab === 'own') {
      body.innerHTML = `<label class="fld"><span>Название</span><input id="oT" placeholder="Олимпиада 2025, задача 3"></label>
        <label class="fld"><span>Условие</span><textarea id="oC" placeholder="Текст условия"></textarea></label>
        <label class="fld"><span>Точки — по одной в строке: A(60; 105; 70)</span><textarea id="oP" placeholder="A(60; 105; 70)&#10;B(25; 45; 40)&#10;C(150; 20; 70)"></textarea></label>
        <label class="fld"><span>Отрезки: AB BC CA (или ABCA)</span><input id="oS" placeholder="ABCA"></label>
        <label class="chk"><input type="checkbox" id="o3"> Три проекции (π₁, π₂, π₃)</label>
        <div class="row"><button class="btn pri" id="oGo">Построить эпюр</button></div>`;
      body.querySelector('#oGo').onclick = () => { const r = DT.parseOwn(body.querySelector('#oT').value.trim(), body.querySelector('#oC').value.trim(), body.querySelector('#oP').value, body.querySelector('#oS').value);
        if (!Object.keys(r.task.P).length) { toast('Не нашёл ни одной точки. Пример: A(60; 105; 70)'); return; }
        if (r.bad.length) toast('Не понял: ' + r.bad.slice(0, 3).join(', '));
        loadTask(r.task, body.querySelector('#o3').checked ? 3 : 2); };
    } else {
      body.innerHTML = `<p style="margin-top:0">Сфотографируй условие из задачника или олимпиады — фото ляжет под лист, а чертить можно поверх: привязки к линиям фото нет, но точки легко снять «на глаз» и поправить координатами.</p>
        <div class="row"><button class="btn pri" id="phNew">Новый лист с фото</button><button class="btn" id="phCur">Фото на этот лист</button></div>
        <p class="note">Фото хранится в листе (сжатое). Двигать и менять размер — «Лист» → «Фото: подвинуть».</p>`;
      body.querySelector('#phNew').onclick = () => { pickImage(true); };
      body.querySelector('#phCur').onclick = () => { pickImage(false); };
    }
  });
}
let imgNew = false;
function pickImage(asNew) { imgNew = asNew; $('#fImg').value = ''; $('#fImg').click(); }
$('#fImg').onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => {
    const k = Math.min(1, 1800 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const src = c.toDataURL('image/jpeg', 0.82);
    if (imgNew) { newSheet('Задача с фото', 2); axes(2, 170, 120, 120); }
    const R = safeRect(), a = S2W(R.l, R.t), b = S2W(R.r, R.b), ww = (b[0] - a[0]) * 0.9, hh = ww * c.height / c.width, hmax = (a[1] - b[1]) * 0.9;
    const w = hh > hmax ? hmax * c.width / c.height : ww, h = w * c.height / c.width;
    S.bg = { src, x: (a[0] + b[0]) / 2 - w / 2, y: (a[1] + b[1]) / 2 + h / 2, w, h, op: 0.6 };
    closeModal(); setTool('select'); S.bgEdit = true; changed(); renderCtx(); saveNow();
  }; im.src = rd.result; }; rd.readAsDataURL(f);
};

/* ── листы: память браузера, файл, ссылка ── */
const IDX = 'doska:idx', KEY = id => 'doska:s:' + id;
const index = () => { try { return JSON.parse(LS.getItem(IDX) || '[]'); } catch (e) { return []; } };
const sheetData = () => ({ v: 1, id: S.id, name: S.name, objs: S.objs.map(strip), nid: S.nid, views: S.views, task: S.task, bg: S.bg, view: S.view });
let st = 0;
function saveSoon() { clearTimeout(st); $('#saved').textContent = '…'; st = setTimeout(saveNow, 700); }
function saveNow() {
  clearTimeout(st); if (!LS || !S.id) return;
  if (!S.objs.length && !S.bg && !S.task) { $('#saved').textContent = ''; return; }
  try {
    LS.setItem(KEY(S.id), JSON.stringify(sheetData()));
    const ix = index().filter(x => x.id !== S.id); ix.unshift({ id: S.id, name: S.name, ts: Date.now() }); LS.setItem(IDX, JSON.stringify(ix.slice(0, 200)));
    LS.setItem('doska:last', S.id); $('#saved').textContent = 'сохранено';
  } catch (e) { $('#saved').textContent = 'не сохранено'; toast('Память браузера заполнена: удали старые листы или фото'); }
}
function openSheet(d) {
  S.id = d.id || 's' + Date.now().toString(36); S.name = d.name || 'Лист'; S.objs = d.objs || []; S.nid = d.nid || (Math.max(0, ...S.objs.map(o => o.id)) + 1);
  S.views = d.views || 2; S.task = d.task || null; S.bg = d.bg || null; S.sel.clear(); S.picks = []; U.stack = []; U.redo = []; updUndo();
  $('#sname').value = S.name; S.M = DG.recompute(S.objs); renderTask(); renderCtx();
  if (d.view && d.view.s) { S.view = Object.assign({}, d.view); draw(); updZoom(); } else fit();
}
function loadSheet(id) { try { const d = JSON.parse(LS.getItem(KEY(id))); if (d) { saveNow(); openSheet(d); return true; } } catch (e) {} return false; }
function deleteSheet(id) { LS.removeItem(KEY(id)); LS.setItem(IDX, JSON.stringify(index().filter(x => x.id !== id))); }
async function encodeSheet() {
  const d = sheetData(); delete d.bg; delete d.view; const js = JSON.stringify(d), bytes = new TextEncoder().encode(js);
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  if (window.CompressionStream) { const cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'z' + b64(new Uint8Array(await new Response(cs).arrayBuffer())); }
  return 'j' + b64(bytes);
}
async function decodeSheet(code) {
  const u8 = (s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); const b = atob(s); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; })(code.slice(1));
  if (code[0] === 'z') { const ds = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return JSON.parse(await new Response(ds).text()); }
  return JSON.parse(new TextDecoder().decode(u8));
}
async function shareLink() {
  const url = location.origin + location.pathname + '#s=' + await encodeSheet();
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: S.name, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована — открой её на ноутбуке'); }
  catch (e) { openModal(`<div class="mh"><h2>Ссылка на лист</h2>${X_BTN}</div><div class="mb"><div class="fld"><textarea readonly style="min-height:120px">${esc(url)}</textarea></div></div>`); }
}
function download(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
const fname = ext => (S.name || 'лист').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) + '.' + ext;
function exportPNG() {
  const b = bbox(S.objs); if (!b) { toast('Лист пуст'); return; }
  const m = 8, w = b.x1 - b.x0 + 2 * m, h = b.y1 - b.y0 + 2 * m, s = Math.min(10, 3600 / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  const v = { s, ox: (m - b.x0) * s, oy: (b.y1 + m) * s, w: c.width, h: c.height };
  if (S.bg && bgImg.complete && bgImg.naturalWidth) { x.globalAlpha = S.bg.op == null ? .6 : S.bg.op; x.drawImage(bgImg, v.ox + S.bg.x * s, v.oy - S.bg.y * s, S.bg.w * s, S.bg.h * s); x.globalAlpha = 1; }
  render(x, v, { export: true, k: Math.max(1, s / 4) });
  c.toBlob(bl => download(fname('png'), bl), 'image/png');
}
function exportJSON() { download(fname('json'), new Blob([JSON.stringify(sheetData())], { type: 'application/json' })); }
$('#fJson').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { try { const d = JSON.parse(t); if (!Array.isArray(d.objs)) throw 0; saveNow(); d.id = 's' + Date.now().toString(36); openSheet(d); saveNow(); closeModal(); toast('Лист открыт'); } catch (er) { toast('Это не файл доски'); } }); };

function menuDialog() {
  const ix = index();
  openModal(`<div class="mh"><h2>Лист</h2>${X_BTN}</div><div class="mb">
    <div class="tg" style="margin-top:0">Новый лист</div>
    <div class="menu">
      <button class="it" data-a="new2"><span><b>Эпюр π₁ / π₂</b><small>Ось x и точка O</small></span></button>
      <button class="it" data-a="new3"><span><b>Эпюр π₁ / π₂ / π₃</b><small>Оси x, y, z и постоянная прямая</small></span></button>
      <button class="it" data-a="new1"><span><b>Чистый лист</b><small>Без осей — безосный чертёж</small></span></button>
      <button class="it" data-a="newA3"><span><b>Лист А3 с рамкой</b><small>Рамка и основная надпись</small></span></button>
    </div>
    <div class="tg">Мои листы</div>
    <div class="list sheets">${ix.length ? ix.map(x => `<div class="it${x.id === S.id ? ' cur' : ''}" data-s="${x.id}"><span><b>${esc(x.name)}</b><small>${new Date(x.ts).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span><button class="btn sm ghost" data-del="${x.id}">Удалить</button></div>`).join('') : '<p class="note">Пока пусто — листы сохраняются сами.</p>'}</div>
    <div class="tg">Перенос и экспорт</div>
    <div class="menu">
      <button class="it" data-a="link"><span><b>Ссылка на лист</b><small>Открыть этот же чертёж на ноутбуке</small></span></button>
      <button class="it" data-a="png"><span><b>Картинка PNG</b><small>Сдать, отправить, распечатать</small></span></button>
      <button class="it" data-a="json"><span><b>Сохранить файлом</b><small>.json — со всеми построениями</small></span></button>
      <button class="it" data-a="open"><span><b>Открыть файл</b><small>.json с другого устройства</small></span></button>
      <button class="it" data-a="dup"><span><b>Копия листа</b><small>Попробовать другой способ решения</small></span></button>
      <button class="it" data-a="bg"><span><b>${S.bg ? 'Фото: подвинуть' : 'Фото условия'}</b><small>${S.bg ? 'Размер, прозрачность, убрать' : 'Положить фото под чертёж'}</small></span></button>
    </div>
    <div class="tg">Настройки</div>
    <label class="chk"><input type="checkbox" data-o="grid" ${S.grid ? 'checked' : ''}> Миллиметровка</label>
    <label class="chk"><input type="checkbox" data-o="gsnap" ${S.gsnap ? 'checked' : ''}> Привязка к сетке 5 мм</label>
    <label class="chk"><input type="checkbox" data-o="clean" ${S.clean ? 'checked' : ''}> Чистовик: скрыть вспомогательные линии и безымянные точки (H)</label>
    <label class="chk"><input type="checkbox" data-o="showHidden" ${S.showHidden ? 'checked' : ''}> Показывать скрытое</label>
    <label class="chk"><input type="checkbox" data-o="fingerDraw" ${S.fingerDraw ? 'checked' : ''}> Чертить пальцем, даже если есть перо</label>
    <p class="note">Жесты: два пальца — двигать и масштабировать. Перо чертит, палец двигает лист. На ноутбуке: колесо — масштаб, пробел или правая кнопка — сдвиг, буквы на кнопках — инструменты, Ctrl+Z — отмена, F — показать всё, Q — точка по координатам.</p>
  </div>`, b => {
    b.querySelectorAll('[data-a]').forEach(x => { x.onclick = () => { const a = x.dataset.a;
      if (a === 'new2') { closeModal(); blankSheet(2); } if (a === 'new3') { closeModal(); blankSheet(3); } if (a === 'new1') { closeModal(); blankSheet(1); }
      if (a === 'newA3') { closeModal(); blankSheet(2, true); }
      if (a === 'link') { closeModal(); shareLink(); } if (a === 'png') { closeModal(); exportPNG(); } if (a === 'json') { closeModal(); exportJSON(); }
      if (a === 'open') { $('#fJson').value = ''; $('#fJson').click(); }
      if (a === 'dup') { saveNow(); const d = sheetData(); d.id = 's' + Date.now().toString(36); d.name = S.name + ' (копия)'; openSheet(d); saveNow(); closeModal(); toast('Это копия — оригинал сохранён'); }
      if (a === 'bg') { if (S.bg) { closeModal(); setTool('select'); S.bgEdit = true; renderCtx(); draw(); } else tasksDialog('photo'); } }; });
    b.querySelectorAll('[data-s]').forEach(x => { x.onclick = ev => { if (ev.target.dataset.del) return; closeModal(); loadSheet(x.dataset.s); }; });
    b.querySelectorAll('[data-del]').forEach(x => { x.onclick = () => { if (!confirm('Удалить лист «' + (index().find(q => q.id === x.dataset.del) || {}).name + '»?')) return; deleteSheet(x.dataset.del); if (x.dataset.del === S.id) S.id = 's' + Date.now().toString(36); menuDialog(); }; });
    b.querySelectorAll('[data-o]').forEach(x => { x.onchange = () => { S[x.dataset.o] = x.checked; savePref(); changed(); }; });
  });
}

/* ── запуск ── */
function init() {
  buildTools();
  $('#bUndo').innerHTML = svg('undo'); $('#bRedo').innerHTML = svg('redo');
  $('#bXYZ i').innerHTML = svg('xyz'); $('#bTasks i').innerHTML = svg('tasks'); $('#bTaskPanel i').innerHTML = svg('cond'); $('#bMenu i').innerHTML = svg('menu');
  $('#bUndo').onclick = undo; $('#bRedo').onclick = redo;
  $('#bXYZ').onclick = xyzDialog; $('#bTasks').onclick = () => tasksDialog(); $('#bMenu').onclick = menuDialog;
  $('#bTaskPanel').onclick = () => { const t = $('#task'); t.hidden = !t.hidden; };
  $('#bZin').onclick = () => zoomAt(1.25, CW / 2, CH / 2); $('#bZout').onclick = () => zoomAt(0.8, CW / 2, CH / 2); $('#bFit').onclick = fit;
  $('#sname').onchange = e => { S.name = e.target.value.trim() || 'Лист'; saveNow(); };
  $('#sname').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  window.addEventListener('resize', resize);
  window.addEventListener('pagehide', saveNow); document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
  resize(); updUndo();
  const m = location.hash.match(/#s=([A-Za-z0-9_-]+)/);
  if (m) { decodeSheet(m[1]).then(d => { d.id = 's' + Date.now().toString(36); openSheet(d); saveNow(); history.replaceState(null, '', location.pathname); toast('Лист открыт по ссылке'); })
    .catch(() => { toast('Ссылка повреждена'); start(); }); }
  else start();
  setTool('select');
  if (document.fonts) document.fonts.ready.then(draw);
}
function start() {
  const last = LS && LS.getItem('doska:last');
  if (last && loadSheet(last)) return;
  newSheet('Эпюр', 2); axes(2, 170, 120, 120); changed(); fit();
  setTimeout(() => toast('Перо чертит, пальцы двигают лист. Задачи — справа вверху'), 600);
}
window.DOSKA = { S, add, changed, fit, loadTask, setTool, snapAt, ensurePoint, undo, redo, monge, exportPNG, encodeSheet, decodeSheet, W2S, S2W };
init();
})();
