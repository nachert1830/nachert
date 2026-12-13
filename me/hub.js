/* Пульт владельца me/: сканер чертежей + кабинет («Мои чертежи», доводка, 3D) + голограмма с жестами + сайт — одна страница.
   Доступ: код владельца проверяет облачная функция сканера (GET ?owner=1, сверка с OWNER_CODE_SHA256 — server/scan/index.js);
   пока сервер не подтвердил, разделы не загружаются. Тот же код пульт отдаёт сканеру кабинета (localStorage scanCode, общий
   с lk/ — одна страница сайта), поэтому сканировать можно сразу.
   Разделы — страницы сайта в iframe того же адреса: они живут, пока открыт пульт (переключение не сбрасывает работу).
   «Руки» — одна камера на весь пульт: кончик указательного — курсор, щипок — нажатие, щипок и вести — перетаскивание
   (в 3D кабинета — вращение) или прокрутка, щипок двумя руками — зум, ладонь 1,5 с — «назад». Распознаёт воркер
   голограммы hands/detector.worker.js (MediaPipe в браузере, видео никуда не уходит), логика жестов — me/pointer.js. */
import { createPointer } from './pointer.js';

const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const API = self.SCAN_API || '';
const SRC = { lk: '../lk/', holo: '../hands/', site: '../' };
let toastT = 0;
function toast(t, ms) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms || 3200); }

/* ───────── вход: только код владельца, проверка на сервере ───────── */
async function verify(code) {
  if (!API) return { ok: false, why: 'Не задан адрес сканера (lk/scan/config.js).' };
  let r; for (let i = 0; i < 2 && !r; i++) { try { r = await fetch(API + '?owner=1', { headers: { 'x-scan-code': encodeURIComponent(code) }, cache: 'no-store' }); }
    catch (e) { if (i) return { ok: false, why: netWhy(), net: true }; await new Promise(res => setTimeout(res, 1500)); } }
  const j = await r.json().catch(() => ({}));
  if (r.ok && j.owner === true) return { ok: true, info: j };
  if (r.status === 429) return { ok: false, why: j.error || 'Слишком много попыток. Подождите 10 минут.' };
  if (r.status === 401 || r.status === 403) return { ok: false, why: 'Это страница владельца. Код не подходит.', bad: true };
  return { ok: false, why: j.error || ('Сервер ответил ' + r.status) };
}
/* 04.12: «Сервер не отвечает» — браузер не достучался до функции сканера (functions.yandexcloud.net): сеть, VPN/блокировщик или
   страница открыта не с https://nachert1830.ru (функция пускает только адреса сайта). Тогда пульт пускает и по сессии кабинета
   владельца (роль admin на сервере кабинета) — без сканера, но с кабинетом, вопросами, наставником и сайтом */
function netWhy() { const site = /^https:\/\/(www\.)?nachert1830\.ru$/.test(location.origin);
  return site ? 'Сканер (functions.yandexcloud.net) не отвечает с этого устройства — сеть, VPN или блокировщик рекламы. Пульт откроется и без него, если войти в «Кабинет» аккаунтом владельца.'
    : 'Пульт открыт с адреса ' + location.origin + ' — сервер пускает только https://nachert1830.ru. Откройте https://nachert1830.ru/me/'; }
const lkTok = () => { const v = ls.get('lk_tok'); try { const j = JSON.parse(v); return typeof j === 'string' ? j : v; } catch (e) { return v; } };
async function clubOwner() { const club = String(self.CLUB_API || '').replace(/\/$/, ''), tok = lkTok(); if (!club || !tok) return false;
  try { const r = await fetch(club + '/api/admin/live', { headers: { authorization: 'Bearer ' + tok }, cache: 'no-store' }); return r.ok; } catch (e) { return false; } }
let INFO = null;
async function unlock(code, quiet) {
  const err = $('#lockErr'), btn = $('#enter'); btn.disabled = true; err.textContent = 'Проверяю код…';
  let v = await verify(code);
  if (!v.ok && v.net && await clubOwner()) { v = { ok: true, info: { owner: true, club: true } }; setTimeout(() => toast('Сканер не отвечает — пульт открыт по входу владельца в кабинет. Скан заработает, когда сканер снова ответит.', 6000), 300); }
  btn.disabled = false;
  if (!v.ok) { err.innerHTML = esc(v.why) + (v.net ? ' <a href="../lk/" target="_blank" rel="noopener">Войти в кабинет</a>' : ''); if (v.bad) ls.set('ownerCode', null); $('#lock').hidden = false; $('#code').focus(); return; }
  if (v.info && v.info.club) { ls.set('ownerCode', code); INFO = v.info; err.textContent = ''; $('#lock').hidden = true; $('#hub').hidden = false; start(); return; }
  ls.set('ownerCode', code); ls.set('scanCode', code);   /* сканер кабинета берёт код отсюда */
  INFO = v.info; err.textContent = ''; $('#lock').hidden = true; $('#hub').hidden = false; start();
}
$('#lockForm').addEventListener('submit', e => { e.preventDefault(); const c = $('#code').value.trim(); if (c) unlock(c); });
$('#lockBtn').addEventListener('click', () => { ls.set('ownerCode', null); stopHands(); location.replace(location.pathname); });

/* ───────── разделы ───────── */
const PANE_OF = { scan: 'lk', lk: 'lk', holo: 'holo', site: 'site', ask: 'ask', reports: 'reports', tutor: 'tutor' };
let cur = '', prevPane = '', split = false, splitUser = false, started = false;
const frame = p => $('.pane[data-pane="' + p + '"]');
function load(p) { const f = frame(p); if (p === 'ask') { qaStart(); return f; } if (p === 'reports') { repRender(); return f; } if (p === 'tutor') { tutRender(); return f; } if (!f.getAttribute('src') || f.getAttribute('src') === 'about:blank') { f.onload = () => patch(f); f.src = SRC[p]; } return f; }
function lkReady(f, ms) { return new Promise(res => { const t0 = Date.now(); (function poll() { let w = null; try { w = f.contentWindow; } catch (e) {}
  if (w && w.LKSCAN && w.document.readyState !== 'loading') return res(w); if (Date.now() - t0 > (ms || 15000)) return res(null); setTimeout(poll, 120); })(); }); }
async function lkTab(id) { const w = await lkReady(load('lk')); if (!w) return null; const t = w.document.querySelector('.tab[data-tab="' + id + '"]'); if (t) t.click(); return w; }

function go(id, opt) {
  if (!PANE_OF[id]) id = 'scan';
  const p = PANE_OF[id], was = PANE_OF[cur] || '';
  if (was && was !== p) prevPane = was;
  split = splitUser && p !== 'holo';   /* голограмма — всегда на весь экран */
  if (prevPane === 'holo') prevPane = p === 'site' ? 'lk' : 'site';   /* и в «Рядом» её не ставим */
  cur = id; $$('.tab').forEach(b => { const on = b.getAttribute('data-go') === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  load(p);
  /* голограмма держит свою камеру: пока она на экране, руки пульта молчат; ушли с неё — выгружаем, камера свободна */
  const holoSeen = p === 'holo' || (split && prevPane === 'holo');
  if (!holoSeen && frame('holo').getAttribute('src') && frame('holo').getAttribute('src') !== 'about:blank') frame('holo').src = 'about:blank';
  if (holoSeen && HANDS.on) { stopHands(true); toast('У голограммы свои жесты — «Включить руки» внутри. Руки пульта вернутся, когда уйдёте с неё.', 4500); }
  if (!holoSeen && HANDS.resume) { HANDS.resume = false; startHands(); }
  layout();
  if (id === 'scan') lkTab('check'); else if (id === 'lk' && !(opt && opt.keep)) lkTab('home');
  if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
}
function layout() {
  const p = PANE_OF[cur], two = split && prevPane && prevPane !== p;
  $('#panes').classList.toggle('split', !!two);
  $('.stage').classList.toggle('full', p === 'holo');   /* на голограмме — без боковой панели, вся ширина ей */
  $$('.pane').forEach(f => { const n = f.getAttribute('data-pane'); f.classList.toggle('on', n === p); f.classList.toggle('prev', !!two && n === prevPane); });
  if (two) load(prevPane);
}
$$('.tab').forEach(b => b.addEventListener('click', () => go(b.getAttribute('data-go'))));
$('#splitBtn').addEventListener('click', () => { splitUser = !splitUser; $('#splitBtn').classList.toggle('on', splitUser); $('#splitBtn').setAttribute('aria-pressed', splitUser);
  if (splitUser && !prevPane) prevPane = PANE_OF[cur] === 'site' ? 'lk' : 'site'; go(cur, { keep: true }); });

/* ───────── «Мои чертежи» и сканер — сбоку ───────── */
function sheets() { try { const a = JSON.parse(ls.get('lk_sheets') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? b : c; };
function renderSide() {
  const S = sheets(), i = INFO || {};
  $('#stat').innerHTML = '<span>Код: <b>владелец</b> · сканер открыт</span>' + (i.limit ? '<span>Расход функции: <b>$' + (+i.spent || 0).toFixed(2) + '</b> из $' + i.limit + '</span>' : '')
    + '<span>Листов в этом браузере: <b>' + S.length + '</b></span><div class="row" style="display:flex;gap:6px"><button class="btn sm" data-act="scan">Сканировать</button><button class="btn sm" data-act="lk">Кабинет</button></div>';
  $('#sheets').innerHTML = S.length ? S.map(sh => { const d = new Date(sh.created || Date.now()), n = (sh.drawings || []).length;
    return '<div class="sheet"><b>' + esc(sh.name || 'Лист') + '</b><small>' + d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0') + ' · ' + n + ' ' + plural(n, 'чертёж', 'чертежа', 'чертежей') + (sh.demo ? ' · пример' : '') + '</small>'
      + '<div class="row"><button class="btn sm" data-open="' + esc(sh.id) + '" data-p="copy">Копия</button><button class="btn sm" data-open="' + esc(sh.id) + '" data-p="fix">Доводка</button><button class="btn sm" data-open="' + esc(sh.id) + '" data-p="3d">3D</button></div></div>'; }).join('')
    : '<p class="empty">Пока пусто. «Сканировать» — фото листа станет копией, доводкой и 3D.</p>';
}
$('#side').addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (a) { go(a.getAttribute('data-act')); return; }
  const b = e.target.closest('[data-open]'); if (!b) return;
  go('lk', { keep: true }); const w = await lkTab('check'); if (!w) { toast('Кабинет не загрузился'); return; }
  w.LKSCAN.open(b.getAttribute('data-open')); w.LKSCAN.pane(b.getAttribute('data-p'));
  if (innerWidth <= 900) side(false);
});
/* ───────── пользователи: сколько вошло в кабинет (API клуба, GET /api/admin/live — только для админа) ─────────
   Пульт берёт сессию кабинета этого браузера (localStorage lk_tok, общий с lk/): войти в «Кабинет» аккаунтом владельца. */
const CLUB = String(self.CLUB_API || '').replace(/\/$/, '');
let usersT = 0;
async function renderUsers() {
  const el = $('#users'); if (!el) return; clearTimeout(usersT);
  const tok = ls.get('lk_tok'), login = '<div class="row" style="display:flex;gap:6px"><button class="btn sm" data-act="lk">Войти в кабинет</button></div>';
  if (!CLUB) { el.innerHTML = '<span>Сервер кабинета не задан (lk/config.js).</span>'; return; }
  if (!tok) { el.innerHTML = '<span>Чтобы видеть пользователей, войдите в «Кабинет» аккаунтом владельца.</span>' + login; return; }
  let r, j = {};
  try { r = await fetch(CLUB + '/api/admin/live', { headers: { authorization: 'Bearer ' + tok }, cache: 'no-store' }); j = await r.json().catch(() => ({})); }
  catch (e) { el.innerHTML = '<span>Сервер кабинета не отвечает.</span>'; usersT = setTimeout(renderUsers, 60e3); return; }
  if (r.status === 401) { el.innerHTML = '<span>Сессия кабинета истекла — войдите снова.</span>' + login; return; }
  if (r.status === 403) { el.innerHTML = '<span>Этот аккаунт кабинета — не админ: счётчик видит только владелец.</span>'; return; }
  if (!r.ok || !j.kpi) { el.innerHTML = '<span>' + esc(j.error || ('Сервер ответил ' + r.status)) + '</span>'; usersT = setTimeout(renderUsers, 60e3); return; }
  const k = j.kpi, on = (j.online || []).slice(0, 8);
  el.innerHTML = '<span>Авторизованных всего: <b>' + k.total + '</b>' + (k.newToday ? ' · новых сегодня: <b>' + k.newToday + '</b>' : '') + '</span>'
    + '<span>Сейчас онлайн: <b>' + k.online + '</b> · сегодня: <b>' + k.today + '</b> · за неделю: <b>' + k.week + '</b></span>'
    + (on.length ? '<span>' + on.map(u => esc(u.name) + (u.group ? ' (' + esc(u.group) + ')' : '')).join(', ') + '</span>' : '');
  usersT = setTimeout(() => { if (!$('#side').hidden) renderUsers(); }, 60e3);
}
function side(on) { $('#side').hidden = !on; $('#sideBtn').classList.toggle('on', on); $('#sideBtn').setAttribute('aria-pressed', on); if (on) { renderSide(); renderUsers(); } ls.set('me_side', on ? '1' : '0'); }
$('#sideBtn').addEventListener('click', () => side($('#side').hidden));
addEventListener('storage', e => { if ($('#side').hidden) return; if (e.key === 'lk_sheets') renderSide(); if (e.key === 'lk_tok') renderUsers(); });   /* кабинет сохранил лист */

/* ───────── вопросы учеников: все ветки, ответ, фото, закрыть (API клуба /api/admin/ask*, сессия кабинета lk_tok) ─────────
   Ученики пишут на сайте (#/ask, lk/ask.js); число ждущих ответа — на вкладке и в заголовке окна, проверка раз в 30 с. */
const QA = { list: null, cur: null, f: 'wait', t: 0, pic: null, sig: '' };
async function qreq(m, p, b) { const h = { authorization: 'Bearer ' + (ls.get('lk_tok') || '') }; if (b) h['content-type'] = 'application/json';
  const r = await fetch(CLUB + p, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined, cache: 'no-store' }); const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || ('Сервер ответил ' + r.status)); e.status = r.status; throw e; } return j; }
const qwhen = t => { const d = new Date(t), n = new Date(), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return d.toDateString() === n.toDateString() ? hm : d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0') + ' ' + hm; };
function qaGate(msg, login) { $('#qaItems').innerHTML = ''; $('#qaTh').innerHTML = '<div class="qa-gate"><b>' + esc(msg) + '</b>' + (login ? 'Вопросы видит только владелец: войдите в «Кабинет» своим аккаунтом (Яндекс ID или почта).<p><button class="btn sm" data-act="lk">Войти в кабинет</button></p>' : '') + '</div>'; }
document.addEventListener('visibilitychange', () => { if (!document.hidden && QA.t) qaPoll(); });
async function qaPoll() { clearTimeout(QA.t); QA.t = setTimeout(qaPoll, document.hidden ? 300e3 : 30e3);   /* 13.12: вкладка в фоне — раз в 5 мин */
  if (!CLUB || !ls.get('lk_tok')) { badge(0); if (cur === 'ask') qaGate('Нужен вход в кабинет', true); return; }
  try { const j = await qreq('GET', '/api/admin/ask'); QA.list = j.threads; badge(j.waiting); if (cur === 'ask') { qaPaintList(); if (QA.cur) qaOpen(QA.cur, true); } }
  catch (e) { if (cur !== 'ask') return; if (e.status === 401) qaGate('Сессия кабинета истекла', true); else if (e.status === 403) qaGate('Этот аккаунт кабинета — не админ', true); else qaGate(e.message || 'Сервер кабинета не отвечает'); } }
function badge(n) { const b = $('#askBadge'); b.hidden = !n; b.textContent = n || ''; document.title = (n ? '(' + n + ') ' : '') + 'Начерт — пульт'; }
function qaStart() { if (!QA.started) { QA.started = true; } qaPaintList(); qaPoll(); }
function qaPaintList() { if (!QA.list) return; const L = QA.f === 'wait' ? QA.list.filter(t => t.waiting) : QA.list;
  $$('.qa-f button').forEach(b => { const w = b.getAttribute('data-qf') === 'wait'; b.classList.toggle('on', b.getAttribute('data-qf') === QA.f); if (w) b.textContent = 'Ждут ответа' + (QA.list.filter(t => t.waiting).length ? ' · ' + QA.list.filter(t => t.waiting).length : ''); });
  $('#qaItems').innerHTML = L.length ? L.map(t => '<button class="qa-it' + (t.waiting ? ' wait' : '') + (t.id === QA.cur ? ' on' : '') + '" data-q="' + esc(t.id) + '"><span class="h"><b>' + esc(t.title) + '</b><time>' + qwhen(t.updatedAt) + '</time></span>'
    + '<p>' + (t.last.from === 'a' ? 'Вы: ' : '') + esc(t.last.text || 'Фото') + '</p><small>' + esc(t.user.name) + (t.user.group ? ' · ' + esc(t.user.group) : '') + (t.user.variant ? ' · в.' + t.user.variant : '') + (t.closed ? ' · закрыт' : '') + '</small></button>').join('')
    : '<p class="empty" style="padding:12px">' + (QA.f === 'wait' ? 'Все вопросы отвечены 🎉' : 'Вопросов пока нет') + '</p>';
  if (!QA.cur && !$('#qaTh .qa-hd') && !$('#qaTh .qa-gate')) $('#qaTh').innerHTML = '<p class="qa-none">Выберите вопрос слева</p>'; }
const QIMG = {};
async function qaImg(id) { if (QIMG[id]) return QIMG[id]; const j = await qreq('GET', '/api/ask/img?id=' + encodeURIComponent(id)); return QIMG[id] = j.data; }
async function qaOpen(id, quiet) { QA.cur = id; $('.pane.qa').classList.add('open'); if (!quiet) qaPaintList();
  let t; try { t = (await qreq('GET', '/api/admin/ask/t?id=' + encodeURIComponent(id))).thread; } catch (e) { if (!quiet) toast(e.message); return; }
  if (QA.cur !== id) return; const sig = id + t.msgs.map(m => m.id).join() + t.closed; if (quiet && sig === QA.sig) return; QA.sig = sig;
  const lt = QA.list && QA.list.find(x => x.id === id); if (lt) { lt.unread = 0; }
  const keep = $('#qaTxt') && QA.cur === id ? $('#qaTxt').value : '', u = t.user || {};
  const srcL = t.src ? '<a href="#" data-src="' + esc(t.src) + '">' + esc(t.where || t.src) + '</a>' : '';
  $('#qaTh').innerHTML = '<div class="qa-hd"><button class="btn sm qa-back" data-qback>←</button><h2>' + esc(t.title) + '</h2>'
    + '<button class="btn sm" data-qclose="' + (t.closed ? '0' : '1') + '">' + (t.closed ? 'Открыть снова' : 'Закрыть вопрос') + '</button>'
    + '<div class="who"><b>' + esc(u.name || '') + '</b>' + (u.group ? ' · ' + esc(u.group) : '') + (u.variant ? ' · вариант ' + u.variant : '') + (srcL ? ' · со страницы ' + srcL : '') + ' · ' + qwhen(t.createdAt) + '</div></div>'
    + '<div class="qa-msgs" id="qaMsgs">' + t.msgs.map(m => '<div class="qa-m ' + (m.from === 'a' ? 'a' : 'u') + '">' + (m.img ? '<img data-qimg="' + esc(m.img) + '" alt="Фото">' : '') + (m.text ? '<div class="bb">' + esc(m.text) + '</div>' : '') + '<time>' + (m.from === 'a' ? 'вы · ' : '') + qwhen(m.ts) + '</time></div>').join('') + '</div>'
    + '<form class="qa-cp" id="qaCp"><div class="qa-pv" id="qaPv"></div><textarea id="qaTxt" placeholder="Ответ… (Ctrl+Enter — отправить)"></textarea><div class="row"><label class="btn sm">📷 Фото<input type="file" accept="image/*" id="qaFile"></label><span class="sp"></span><button class="btn pri sm" type="submit" style="flex:none">Ответить</button></div></form>';
  $('#qaTxt').value = keep; qaPv();
  $$('#qaMsgs [data-qimg]').forEach(async im => { try { im.src = await qaImg(im.getAttribute('data-qimg')); } catch (e) { im.alt = 'Фото не загрузилось'; } });
  const box = $('#qaMsgs'); box.scrollTop = box.scrollHeight; if (!quiet && innerWidth > 900) $('#qaTxt').focus(); }
function qaPv() { const p = $('#qaPv'); if (!p) return; p.innerHTML = QA.pic ? '<img src="' + QA.pic + '" alt="Фото к ответу"> <button type="button" class="btn sm" data-qpicx>Убрать</button>' : ''; }
function qshrink(file) { return new Promise((ok, no) => { const url = URL.createObjectURL(file), im = new Image(); im.onload = () => { URL.revokeObjectURL(url); let k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight));
  const cv = document.createElement('canvas'), cx = cv.getContext('2d'); for (let i = 0; i < 8; i++) { cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(im, 0, 0, cv.width, cv.height);
    for (const q of [.8, .66]) { const d = cv.toDataURL('image/jpeg', q); if (d.length <= 270 * 1024) return ok(d); } k *= .78; } no(new Error('Фото слишком большое')); }; im.onerror = () => no(new Error('Фото не открылось')); im.src = url; }); }
async function qaSend() { const ta = $('#qaTxt'), text = ta.value.trim(); if (!text && !QA.pic) { ta.focus(); return; } const btn = $('#qaCp [type=submit]'); btn.disabled = true;
  try { await qreq('POST', '/api/admin/ask/msg', { id: QA.cur, text, img: QA.pic || undefined }); ta.value = ''; QA.pic = null; QA.sig = ''; toast('Ответ отправлен'); await qaPoll(); await qaOpen(QA.cur, true); }
  catch (e) { toast(e.message); } btn.disabled = false; }
$('.pane.qa').addEventListener('click', async e => {
  const f = e.target.closest('[data-qf]'); if (f) { QA.f = f.getAttribute('data-qf'); qaPaintList(); return; }
  const q = e.target.closest('[data-q]'); if (q) { QA.sig = ''; qaOpen(q.getAttribute('data-q')); return; }
  if (e.target.closest('[data-qback]')) { QA.cur = null; $('.pane.qa').classList.remove('open'); qaPaintList(); return; }
  const c = e.target.closest('[data-qclose]'); if (c) { try { await qreq('POST', '/api/admin/ask/close', { id: QA.cur, closed: c.getAttribute('data-qclose') === '1' }); QA.sig = ''; await qaPoll(); qaOpen(QA.cur, true); } catch (er) { toast(er.message); } return; }
  const s = e.target.closest('[data-src]'); if (s) { e.preventDefault(); const f2 = frame('site'); f2.onload = () => patch(f2); f2.src = '../' + s.getAttribute('data-src'); go('site'); return; }
  if (e.target.closest('[data-qpicx]')) { QA.pic = null; qaPv(); return; }
  const im = e.target.closest('[data-qimg]'); if (im && im.src) { const d = document.createElement('div'); d.className = 'qa-lb'; d.innerHTML = '<img alt="Фото" src="' + im.src + '">'; d.onclick = () => d.remove(); document.body.appendChild(d); return; }
  const a = e.target.closest('[data-act]'); if (a) go(a.getAttribute('data-act'));
});
$('.pane.qa').addEventListener('submit', e => { e.preventDefault(); qaSend(); });
$('.pane.qa').addEventListener('keydown', e => { if (e.target.id === 'qaTxt' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); qaSend(); } });
$('.pane.qa').addEventListener('change', async e => { if (e.target.id !== 'qaFile') return; const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  try { QA.pic = await qshrink(f); qaPv(); } catch (er) { toast(er.message); } });
addEventListener('storage', e => { if (e.key === 'lk_tok') qaPoll(); });

/* ───────── клавиши (и внутри разделов) ───────── */
function keys(e) {
  if (!e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.code, map = { Digit1: 'scan', Digit2: 'lk', Digit3: 'holo', Digit4: 'site', Digit5: 'ask', Digit6: 'reports', Digit7: 'tutor' };
  if (map[k]) { e.preventDefault(); go(map[k]); }
  else if (k === 'KeyD') { e.preventDefault(); side($('#side').hidden); }
  else if (k === 'KeyS') { e.preventDefault(); $('#splitBtn').click(); }
  else if (k === 'KeyG') { e.preventDefault(); $('#gestBtn').click(); }
}
addEventListener('keydown', keys);
/* в каждый раздел — те же клавиши; setPointerCapture — без ошибки для «руки» (у синтетического указателя нет захвата) */
function patch(f) { let w; try { w = f.contentWindow; if (!w || !w.document || w.__mePatched) return; } catch (e) { return; }
  w.__mePatched = true; w.addEventListener('keydown', keys);
  for (const m of ['setPointerCapture', 'releasePointerCapture']) { const o = w.Element.prototype[m]; w.Element.prototype[m] = function () { try { return o.apply(this, arguments); } catch (e) {} }; } }

/* ───────── руки на весь пульт ───────── */
const HANDS = { on: false, resume: false, stream: null, worker: null, busy: false, raf: 0, ptr: null, tgt: null, scroll: false };
const cursor = $('#cursor');
async function startHands() {
  if (HANDS.on) return; if (PANE_OF[cur] === 'holo') { toast('На голограмме — её собственные руки: кнопка «Включить руки» внутри.'); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Камера недоступна в этом браузере.'); return; }
  $('#gestBtn').textContent = '✋ Запуск…';
  try {
    HANDS.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
    const v = $('#camv'); v.srcObject = HANDS.stream; await v.play(); v.hidden = false;
    const w = new Worker('../hands/detector.worker.js'); HANDS.worker = w;
    await new Promise((res, rej) => { w.onmessage = e => e.data.type === 'ready' ? res() : rej(new Error(e.data.error || 'модель рук не загрузилась')); w.onerror = ev => rej(new Error(ev.message || 'воркер')); w.postMessage({ type: 'init', delegate: 'GPU' }); });
    w.onmessage = e => { HANDS.busy = false; if (e.data.type === 'hands') act(HANDS.ptr.update(e.data.hands || [], e.data.t)); };
    HANDS.ptr = createPointer(); HANDS.on = true; cursor.hidden = false;
    $('#gestBtn').textContent = '✋ Руки вкл'; $('#gestBtn').classList.add('on'); $('#gestBtn').setAttribute('aria-pressed', 'true');
    toast('Указательный — курсор, щипок — нажать, щипок и вести — крутить или листать, две руки — зум, ладонь — назад.', 5000);
    loop();
  } catch (e) { stopHands(); toast('Руки не включились: ' + (e && e.message || e)); }
}
function stopHands(resume) {
  HANDS.resume = !!resume && HANDS.on; HANDS.on = false; cancelAnimationFrame(HANDS.raf);
  if (HANDS.tgt) fire('up', HANDS.tgt.x, HANDS.tgt.y); HANDS.tgt = null;
  if (HANDS.worker) { try { HANDS.worker.postMessage({ type: 'close' }); } catch (e) {} HANDS.worker.terminate(); HANDS.worker = null; }
  if (HANDS.stream) { HANDS.stream.getTracks().forEach(t => t.stop()); HANDS.stream = null; }
  $('#camv').hidden = true; cursor.hidden = true; HANDS.busy = false;
  $('#gestBtn').textContent = '✋ Руки'; $('#gestBtn').classList.remove('on'); $('#gestBtn').setAttribute('aria-pressed', 'false');
}
$('#gestBtn').addEventListener('click', () => HANDS.on ? stopHands() : startHands());
function loop() {
  if (!HANDS.on) return; HANDS.raf = requestAnimationFrame(loop);
  const v = $('#camv'); if (HANDS.busy || v.readyState < 2) return; HANDS.busy = true;
  createImageBitmap(v).then(bm => { if (!HANDS.worker) { bm.close(); return; } HANDS.worker.postMessage({ type: 'frame', bitmap: bm, t: performance.now() }, [bm]); }).catch(() => { HANDS.busy = false; });
}
/* элемент под точкой — сквозь iframe того же адреса; x, y — в координатах его окна */
function deepAt(x, y) {
  let doc = document, el = doc.elementFromPoint(x, y);
  while (el && el.tagName === 'IFRAME') { let d; try { d = el.contentDocument; } catch (e) { d = null; } if (!d) break; const r = el.getBoundingClientRect(); x -= r.left; y -= r.top; doc = d; el = d.elementFromPoint(x, y); }
  return el ? { el, x, y, win: doc.defaultView } : null;
}
function fire(kind, X, Y) {
  const t = HANDS.tgt; if (!t) return;
  const r = t.frameOff(), x = X - r.x, y = Y - r.y, W = t.win, base = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, view: W };
  const P = (type, b) => { try { t.el.dispatchEvent(new W.PointerEvent(type, Object.assign({ pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: b }, base))); } catch (e) {} };
  const M = (type, b) => t.el.dispatchEvent(new W.MouseEvent(type, Object.assign({ button: 0, buttons: b }, base)));
  if (kind === 'down') { P('pointerdown', 1); M('mousedown', 1); }
  else if (kind === 'drag') { P('pointermove', 1); M('mousemove', 1); }
  else if (kind === 'up') { P('pointerup', 0); M('mouseup', 0); }
}
/* смещение окна раздела относительно пульта (для пересчёта координат на каждом кадре) */
function offsetOf(win) { let x = 0, y = 0, w = win; while (w && w !== window) { const f = w.frameElement; if (!f) break; const r = f.getBoundingClientRect(); x += r.left; y += r.top; w = w.parent; } return { x, y }; }
function scroller(el) { for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const s = n.ownerDocument.defaultView.getComputedStyle(n); if (/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 2) return n; }
  return el.ownerDocument.scrollingElement; }
function act(evs) {
  const W = innerWidth, H = innerHeight;
  for (const e of evs) {
    if ('x' in e) { cursor.style.transform = 'translate(' + (e.x * W) + 'px,' + (e.y * H) + 'px)'; }
    if (e.type === 'palm') cursor.style.setProperty('--p', e.p);
    if (e.type === 'down') { cursor.classList.add('pin'); const X = e.x * W, Y = e.y * H, hit = deepAt(X, Y); if (!hit) continue;
      const drag = !!hit.el.closest('canvas,svg,input[type=range],[draggable=true]');
      HANDS.tgt = { el: hit.el, win: hit.win, x: X, y: Y, frameOff: () => offsetOf(hit.win), scroll: drag ? null : scroller(hit.el) };
      if (drag) fire('down', X, Y); }
    else if (e.type === 'drag' && HANDS.tgt) { const X = e.x * W, Y = e.y * H; HANDS.tgt.x = X; HANDS.tgt.y = Y;
      if (HANDS.tgt.scroll) HANDS.tgt.scroll.scrollBy(0, -e.dy * H * 1.6); else fire('drag', X, Y); }
    else if (e.type === 'up') { cursor.classList.remove('pin'); const t = HANDS.tgt; HANDS.tgt = null; if (!t) continue;
      if (!t.scroll) { HANDS.tgt = t; fire('up', t.x, t.y); HANDS.tgt = null; }
      if (e.tap) { const c = t.el.closest('button,a,label,summary,input,select,textarea,[role=button],[data-open],[tabindex]') || t.el; if (c.focus) c.focus({ preventScroll: true }); c.click(); } }
    else if (e.type === 'zoom') { const c = cursor.getBoundingClientRect(), hit = deepAt(c.left + c.width / 2, c.top + c.height / 2); if (!hit) continue;
      hit.el.dispatchEvent(new hit.win.WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: hit.x, clientY: hit.y, deltaY: -Math.log(e.k) / 0.0015, view: hit.win })); }
    else if (e.type === 'back') { cursor.style.setProperty('--p', 0); back(); }
  }
}
/* «назад»: закрыть открытое в разделе (Esc), а нечего закрывать — история раздела */
function back() { const f = frame(PANE_OF[cur]); let w; try { w = f.contentWindow; } catch (e) { return; } if (!w) return;
  const dv = w.document.querySelector('.dv.on,#dv.on'); if (dv) { w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return; }
  try { w.history.back(); } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (document.hidden && HANDS.on) stopHands(true); else if (!document.hidden && HANDS.resume) { HANDS.resume = false; startHands(); } });

/* ───────── старт ───────── */
function start() { if (started) return; started = true; qaPoll(); side(ls.get('me_side') === '1' || (ls.get('me_side') == null && innerWidth > 900)); go((location.hash || '').slice(1) || 'scan'); }
addEventListener('hashchange', () => { const id = location.hash.slice(1); if (started && PANE_OF[id] && id !== cur) go(id); });
const saved = ls.get('ownerCode');
if (saved) unlock(saved, true); else $('#code').focus();
/* ───────── отчёты владельцу: сам текст лежит приватным документом на claude.ai (открывается только из аккаунта владельца),
   здесь — только ссылки; список рисуется после входа по коду владельца ───────── */
const REPORTS = [
  { title: 'Мысли о сайте: стратегия, тактика, сделать сразу', date: '2026-11-14', url: 'https://claude.ai/artifact/HpFYYnUdd3Di7SCqnMitjj',
    about: 'Разбор мыслей по категориям, безумные идеи, тарифы, ИИ-агент, демо для АСКОН и стандарт оформления чертежа на утверждение.' },
  { title: 'Гайд: максимум выгоды и рост в ИИ', date: '2026-11-13', url: 'https://claude.ai/artifact/FNYvS8wys7psttsUprXss6',
    about: 'Почему сайт сильный, исторические примеры учителей и школ, как получить выгоду, куда расти в ИИ и план до Нового года.' },
];
function repRender() {
  const d = s => s.split('-').reverse().join('.');
  $('#repList').innerHTML = '<h2>Отчёты</h2><p class="rep-note">Документы открываются в новой вкладке, только из вашего аккаунта Claude.</p>' +
    REPORTS.map(r => '<a class="rep-it" href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer"><b>' + esc(r.title) + '</b><time>' + esc(d(r.date)) + '</time><p>' + esc(r.about) + '</p></a>').join('');
}

/* ───────── наставник (ИИ на чертеже: начерт ДЗ №1–5, ИГ ДЗ №4): сводка за сегодня и неделю, сверщик, оценки, последние ответы ─────────
   API клуба /api/admin/tutor (server/lib/tutor/index.js), сессия кабинета lk_tok с ролью админа. */
async function tutRender() { const el = $('#tutList'), h = '<h2>Наставник · начерт ДЗ №1–5, ИГ ДЗ №4</h2>';
  if (!CLUB || !ls.get('lk_tok')) { el.innerHTML = h + '<div class="qa-gate"><b>Нужен вход в кабинет</b>Сводку видит только владелец.<p><button class="btn sm" data-act="lk">Войти в кабинет</button></p></div>'; return; }
  el.innerHTML = h + '<p class="rep-note">Загрузка…</p>'; let j;
  try { j = await qreq('GET', '/api/admin/tutor'); }
  catch (e) { el.innerHTML = h + '<div class="qa-gate"><b>' + esc(e.status === 401 ? 'Сессия кабинета истекла' : e.status === 403 ? 'Этот аккаунт кабинета — не админ' : e.status === 404 ? 'Наставник ещё не развёрнут на сервере' : (e.message || 'Сервер кабинета не отвечает')) + '</b></div>'; return; }
  const c = j.config || {}, pct = (a, b) => b ? Math.round(a * 100 / b) + ' %' : '—', v = j.verify || {}, r = j.rate || {};
  const card = (t, s) => '<div class="tut-c"><span>' + esc(t) + '</span><b>' + s + '</b></div>';
  const st = (t, x) => '<div class="tut-row"><h3>' + t + '</h3>' + card('реплик', x.turns) + card('студентов', x.users) + card('потрачено', x.rub + ' ₽') + card('фото', x.photos) + card('сбоев', x.errors) + '</div>';
  el.innerHTML = h +
    '<p class="rep-note">' + (c.on ? '🟢 включён' : '⚪ выключен') + ' · модель ' + esc(c.model || '—') + ', запасная ' + esc(c.light || '—') + (c.ru ? ' · без согласия — российская модель' : '') +
    ' · режим по умолчанию: ' + (c.mode === 'explain' ? 'разбор' : 'наставник') + ' · бюджет ' + (c.dayRub || 0) + ' ₽ в день, ' + (c.userDayRub || 0) + ' ₽ на студента · ' +
    '<button class="btn sm" id="tutRe">Обновить</button></p>' +
    st('Сегодня', j.today || {}) + st('7 дней', j.week || {}) +
    '<div class="tut-row"><h3>Качество</h3>' + card('сверено сразу', pct(v.first, v.total)) + card('переписано', pct(v.repaired, v.total)) + card('вырезано', pct(v.cut, v.total)) +
    card('👍 / 👎', (r.good || 0) + ' / ' + (r.bad || 0)) + card('время ответа', j.ms ? (j.ms / 1000).toFixed(1) + ' с' : '—') + '</div>' +
    /* фильтр честности (server/lib/tutor/honesty.js): утверждений, сверено, переписано, вырезано, «не знаю» */
    (j.honesty && j.honesty.answers ? '<div class="tut-row"><h3>Фильтр честности</h3>' + card('утверждений', j.honesty.claims) + card('сверено', pct(j.honesty.verified, j.honesty.claims)) +
      card('переписано', j.honesty.rewritten) + card('вырезано фраз', j.honesty.cut) + card('«не знаю»', pct(j.honesty.unknown, j.honesty.answers)) + '</div>' : '') +
    '<h3>Последние ответы</h3>' + ((j.recent || []).length ? '<table class="tut-t"><thead><tr><th>Когда</th><th>Кто</th><th>ДЗ · вар.</th><th>Модель</th><th>Инструменты</th><th>Сверка</th><th>₽</th><th>Оценка</th></tr></thead><tbody>' +
      j.recent.map(x => '<tr' + (x.error ? ' class="err"' : '') + '><td>' + esc(qwhen(x.ts)) + '</td><td>' + esc(x.name) + '</td><td>' + esc((x.dz || 'ig4').replace(/^ng/, 'НГ ').replace(/^ig/, 'ИГ ') + ' · ' + x.n) + (x.photo ? ' 📷' : '') + '</td><td>' + esc(x.model || '') + (x.ms ? ' · ' + (x.ms / 1000).toFixed(1) + ' с' : '') +
        '</td><td>' + esc((x.tools || []).join(', ')) + '</td><td>' + (x.error ? '⚠ ' + esc(x.error) : x.verify ? (x.verify.cut ? 'вырезано' : x.verify.repaired ? 'переписано' : 'сразу') : '—') +
        '</td><td>' + esc(x.rub) + '</td><td>' + (x.rate === 1 ? '👍' : x.rate === 0 ? '👎' : '') + '</td></tr>').join('') + '</tbody></table>' : '<p class="rep-note">Пока никто не спрашивал.</p>');
  const b = $('#tutRe'); if (b) b.onclick = tutRender; }

self.ME = { go, tutRender, side, renderUsers, qaPoll, qaOpen, startHands, stopHands, act, deepAt, get cur() { return cur; } };   /* для проверки tests/me-hub.js */
