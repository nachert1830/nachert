/* ═══════════ Сборка витрины для публикации (06.12): быстрее грузится, логика не меняется ═══════════
   node tools/site-build.js <папка _site>
   Запускается в .github/workflows/pages.yml после копирования сайта в _site, до выкладки. Репозиторий не меняет:
   тесты по-прежнему проверяют исходный new/index.html, а этот шаг проверяет себя сам (ниже) и tools/site-smoke.js.

   1. new/index.html: большие встроенные <script> и <style> выносятся в файлы new/b/<хэш>.js|css.
      Зачем: (а) после выпуска браузер качает заново только изменившиеся части, остальное — из кэша (раньше любой коммит
      заставлял качать весь 1,2 МБ); (б) скомпилированный код внешних скриптов браузер кэширует (V8 code cache), встроенных —
      нет, и 3,9 МБ JS компилировались при каждом входе; (в) части качаются параллельно.
      Порядок выполнения прежний: обычные <script src> без async/defer выполняются в том же порядке, что встроенные.
   2. Из вынесенного кода убираются комментарии и отступы. Безопасность доказывается, а не предполагается: результат снова
      разбирается (acorn) и сравнивается с исходным — те же токены в том же порядке и перевод строки ровно там же, где был
      (от него зависит автоматическая «;»). Не совпало — блок остаётся как был, сборка пишет предупреждение.
   3. Корневой index.html (старый дизайн, ~4 МБ) — только переадресация на /new/: раньше каждый, кто открывал
      nachert1830.ru, начинал качать старый сайт, и лишь потом его уводило на /new/. Старый дизайн — index-old.html
      (адрес ?old ведёт туда). Мета-теги (превью ссылки в Telegram/VK) остаются в корне. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const acorn = require(path.join(__dirname, '..', 'node_modules', 'acorn'));

const MIN_BLOCK = 16 * 1024;   // меньшие встроенные блоки оставляем: отдельный запрос им дороже
const sha = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 10);

/* ── JS: токены и переводы строк между ними ── */
function tokens(src) {
  const out = []; let prevEnd = 0;
  for (const t of acorn.tokenizer(src, { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true })) {
    const gap = src.slice(prevEnd, t.start);
    out.push({ type: t.type.label, value: src.slice(t.start, t.end), start: t.start, end: t.end, gap: gap.length > 0, nl: /[\n\r\u2028\u2029]/.test(gap) });
    prevEnd = t.end;
  }
  return out;
}
const WORD = /[A-Za-z0-9_$\u0080-\uffff\\]/, OPS = /[+\-*/%<>=!&|^~?:.#@]/;
function minifyJS(src) {
  acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true });   // синтаксис цел — иначе исключение
  const T = tokens(src); let out = '', last = '';   /* last — последний символ out: чтение out[…] на каждом шаге заново склеивало всю строку */
  for (let i = 0; i < T.length; i++) {
    const t = T[i];
    if (t.type === 'eof') break;
    if (i > 0 && t.gap) {   // токены, стоявшие вплотную (например, части шаблонной строки), так и остаются вплотную
      const a = last, b = t.value[0];
      if (t.nl) out += (last = '\n');
      else if ((WORD.test(a) && WORD.test(b)) || (OPS.test(a) && OPS.test(b)) || (a === '/' || b === '/')) out += (last = ' ');
    }
    if (t.value) { out += t.value; last = t.value[t.value.length - 1]; }
  }
  return out + '\n';
}
function sameJS(a, b) {
  const A = tokens(a), B = tokens(b);
  if (A.length !== B.length) return 'число токенов ' + A.length + ' ≠ ' + B.length;
  for (let i = 0; i < A.length; i++) {
    if (A[i].type !== B[i].type || A[i].value !== B[i].value) return 'токен ' + i + ': ' + A[i].value.slice(0, 40) + ' ≠ ' + B[i].value.slice(0, 40);
    if (i > 0 && A[i].nl !== B[i].nl) return 'перевод строки перед токеном ' + i + ' (' + A[i].value.slice(0, 40) + ')';
  }
  return '';
}

/* ── CSS: убрать комментарии, сжать пробелы вне строк ── */
function minifyCSS(s) {
  let o = '', i = 0, ws = false;
  while (i < s.length) {
    const c = s[i];
    if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); i = e < 0 ? s.length : e + 2; ws = true; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < s.length && s[j] !== c) { if (s[j] === '\\') j++; j++; }
      if (ws && o && !/[{};:,>(]$/.test(o)) o += ' '; ws = false; o += s.slice(i, j + 1); i = j + 1; continue; }
    if (/\s/.test(c)) { ws = true; i++; continue; }
    if (ws && o && !/[{};,>]$/.test(o) && !/[{};,>]/.test(c)) o += ' ';
    ws = false; o += c; i++;
  }
  return o;
}
function sameCSS(a, b) {   // строки и содержимое без пробелов и комментариев совпадают
  const norm = s => { let o = '', i = 0; while (i < s.length) { const c = s[i];
      if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); i = e < 0 ? s.length : e + 2; continue; }
      if (c === '"' || c === "'") { let j = i + 1; while (j < s.length && s[j] !== c) { if (s[j] === '\\') j++; j++; } o += s.slice(i, j + 1); i = j + 1; continue; }
      if (!/\s/.test(c)) o += c; i++; } return o; };
  return norm(a) === norm(b) ? '' : 'содержимое CSS разошлось';
}

function splitPage(file, outDir, warn) {
  let html = fs.readFileSync(file, 'utf8');
  const rel = path.relative(path.dirname(file), outDir).split(path.sep).join('/');
  fs.mkdirSync(outDir, { recursive: true });
  let moved = 0, before = Buffer.byteLength(html);
  const put = (code, ext) => { const name = sha(code) + '.' + ext; fs.writeFileSync(path.join(outDir, name), code); return rel + '/' + name; };
  html = html.replace(/<script>([\s\S]*?)<\/script>/g, (all, code) => {
    if (Buffer.byteLength(code) < MIN_BLOCK) return all;
    let out = code;
    try { const m = minifyJS(code), d = sameJS(code, m); if (d) warn('JS не сжат (' + d + ')'); else out = m; }
    catch (e) { warn('JS не разобран, вынесен как есть: ' + e.message); }
    moved++; return '<script src="' + put(out, 'js') + '"></script>';
  });
  /* 07.12: адреса в url() стиля считаются от файла стиля, а не от страницы: вынесенный в new/b/ стиль без поправки искал
     ../fonts/… в new/fonts/ — шрифты сайта не загружались (был запасной шрифт), картинки из CSS тоже */
  const back = path.relative(outDir, path.dirname(file)).split(path.sep).join('/');
  const rebase = css => css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => /^(data:|[a-z]+:|\/|#)/i.test(u) ? m : 'url(' + q + back + '/' + u + q + ')');
  html = html.replace(/<style>([\s\S]*?)<\/style>/g, (all, css) => {
    if (Buffer.byteLength(css) < MIN_BLOCK) return all;
    /* 07.12: @font-face остаются в странице маленьким <style>: шрифты объявлены один раз и раньше всего, а стили первого экрана
       (deferCSS) их не повторяют — повторное объявление после загрузки полных стилей подменяло шрифт уже видимого текста */
    const faces = []; css = css.replace(/@font-face\s*\{[^}]*\}/g, m => { faces.push(m); return ''; });
    const pre = faces.length ? '<style>' + minifyCSS(faces.join('\n')) + '</style>\n' : '';
    css = rebase(css);
    let out = minifyCSS(css); const d = sameCSS(css, out); if (d) { warn(d); out = css; }
    moved++; return pre + '<link rel="stylesheet" href="' + put(out, 'css') + '">';
  });
  fs.writeFileSync(file, html);
  return { moved, before, after: Buffer.byteLength(html) };
}

/* остальные .js и .css сайта — те же сжатие и проверка; файл, который не разбирается как обычный скрипт (модуль и т. п.),
   или не прошёл проверку — остаётся как был. Чужие библиотеки (vendor) не трогаем. ?v= в адресах не меняется: содержимое
   по смыслу то же, браузеру всё равно, что кэш хранил версию с комментариями. */
function minifyFiles(site) {
  let n = 0, before = 0, after = 0;
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!/^(vendor|node_modules|b|\..*)$/.test(e.name)) walk(p); continue; }
    if (!/\.(js|css)$/.test(e.name) || /\.min\.(js|css)$/.test(e.name)) continue;
    const src = fs.readFileSync(p, 'utf8'); let out = null;
    try { if (e.name.endsWith('.js')) { const m = minifyJS(src); if (!sameJS(src, m)) out = m; }
      else { const m = minifyCSS(src); if (!sameCSS(src, m)) out = m; } } catch (err) {}
    if (out != null && Buffer.byteLength(out) < Buffer.byteLength(src)) { fs.writeFileSync(p, out); n++; before += Buffer.byteLength(src); after += Buffer.byteLength(out); }
  } };
  walk(site);
  return { n, before, after };
}

/* 07.12, скорость: стили первого экрана (new/critical.css, tools/critical-css.js) — в <head>, полные стили одним файлом —
   в начало <body> перед первым внешним скриптом. Шапка и снимок главной/плана РК3 рисуются по встроенным правилам, не дожидаясь ~170 КБ стилей;
   скрипты страницы, как и раньше, запускаются только после полных стилей (стиль в <body> задерживает скрипты после себя),
   поэтому размеры, которые код меряет при запуске, те же. Порядок стилей не меняется */
function deferCSS(file, critFile, outDir) {
  if (!fs.existsSync(critFile)) return null;
  let html = fs.readFileSync(file, 'utf8'); const crit = minifyCSS(fs.readFileSync(critFile, 'utf8'));
  const dir = path.dirname(file); outDir = outDir || path.join(dir, 'b');
  const rel = path.relative(dir, outDir).split(path.sep).join('/');
  const hEnd = html.indexOf('</head>'); if (hEnd < 0) throw new Error('нет </head>');
  const hrefs = []; let head = html.slice(0, hEnd), at = -1;
  head = head.replace(/<link rel="stylesheet" href="([^"]*)">\n?/g, (m, h, off) => { if (at < 0) at = off; hrefs.push(h); return ''; });
  if (!hrefs.length) return null;
  /* все полные стили — одним файлом в исходном порядке: по одному они применялись бы по мере прихода, и между приходами
     поздний файл временно перебивал правила более позднего (вид дёргался); заодно 1 запрос вместо 14 */
  const all = hrefs.map(h => { const f = path.join(dir, h.split('?')[0]), from = path.dirname(f);
    return fs.readFileSync(f, 'utf8').replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => /^(data:|[a-z]+:|\/|#)/i.test(u) ? m
      : 'url(' + q + path.relative(outDir, path.join(from, u.split(/[?#]/)[0])).split(path.sep).join('/') + (u.match(/[?#].*$/) || [''])[0] + q + ')'); }).join('\n');
  let min = minifyCSS(all); if (sameCSS(all, min)) min = all;
  const name = sha(min) + '.css'; fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, name), min);
  hrefs.filter(h => /^b\//.test(h)).forEach(h => fs.rmSync(path.join(dir, h), { force: true }));   /* вынесенный ранее большой стиль — теперь внутри общего файла */
  /* 07.12 вечер: полные стили — снова в <head>, сразу за встроенными. В <body> Safari на iPhone иногда рисовал страницу
     до их прихода: шапка без оформления, логотип на весь экран. Стиль в <head> держит первую отрисовку — так на всех браузерах */
  head = head.slice(0, at) + '<style>' + crit + '</style>\n<link rel="stylesheet" href="' + rel + '/' + name + '">\n' + head.slice(at);
  fs.writeFileSync(file, head + html.slice(hEnd));
  return { links: hrefs.length, crit: Buffer.byteLength(crit), full: Buffer.byteLength(min) };
}

/* ═══ 25.12, лёгкий первый заход: главная получает только то, что ей нужно; остальное — «поздние части» ═══
   Скрипты приложения — самостоятельные модули: (function(){…})(), window.X=(function(){…})(), DZR.def(…). На главной большей их
   части (решатели ДЗ, РК3, 3D, тетрадь, тренажёры) работы нет. Сборка делит список скриптов на:
     · основные связки b/<хэш>.js — подряд идущие мелкие файлы одним файлом, в прежнем порядке (ошибка одного не останавливает
       остальные: каждый — в своём try); большие блоки страницы остаются отдельными файлами — кэш при правке одного не теряется;
     · поздние части b/<хэш>.js — код, перечисленный в LATE_FILES, LATE_MODS, LATE_ANON, COLD_FN и WB3.later(…). На его месте в основной
       связке остаётся метка __lz.r(номер, имена, события).
   Порядок выполнения:
     · открыт не адрес главной — поздние части приходят раньше основных, метка сразу выполняет свой код: всё ровно как раньше;
     · открыта главная — части догружаются после события load в простое (или сразу при касании, наведении на ссылку, вводе) и
       выполняются в исходном порядке, порциями. До этого обращение к имени поздней части (window.RK2, IGS, …) само выполняет всё
       до неё (ловушка-геттер), а переход в раздел ждёт прихода частей — страница никогда не рисуется с половиной кода.
       Обработчики hashchange/click/keydown поздних частей встают на то же место очереди, где стояли бы сразу (события метки).
     · экономия трафика или медленная сеть (saveData, 2g) — без догрузки в простое, только по действию.
   Имя файла — хэш содержимого, список частей — внутри страницы: части разных выпусков не смешиваются. Если выпуск сменился, пока
   вкладка открыта, и старой части на сервере уже нет — страница перезагружается на том же адресе.
   Имени из списков в коде больше нет — оно просто остаётся в основной связке (сборка печатает предупреждение, не ошибку). */
const LATE_FILES = /^(\.\.\/(dz\/|prep\/|kernel\/(dz|prep|sheet|rk3)\.js)|\.\.\/lk\/lib\/(rk3engine|priyom|sap|gap)\.js|(honesty|method|student|pages|prepdz|origin|guide|luka|tutorstar|rk3tutor|probe|dzbets|think|guess|back|bank|door|sap|gap|stuck|panel|prepcards|learn|dzdeck|shell|agent|shtorka|shtorka-text|feedback|ring)\.js|mm\/(geo|stage|scene|smart|engine|dialog|mastery|trainer)\.js)/;
const LATE_MODS = ['SURF3', 'PZ', 'CAM', 'PLAYER', 'GLOSS', 'HWCHECK', 'TK3', 'THEORY', 'THEORY_EXTRA', 'ALL_THEORY', 'CHEAT', 'GEN', 'CHANGES', 'OWNER', 'DAYTOPIC', 'DAY3D', 'TASK3D', 'METHANIM',
  'SURFLAB', 'SURFX', 'GYM', 'LEARN', 'SPACE', 'RK2', 'RKP', 'RKG', 'PRINT', 'QR', 'IG3', 'IG_VARS', 'IG_DIMS', 'IG_WB', 'IGUI', 'IGL', 'IGS', 'IGNK', 'IGREAD', 'L3D', 'EPX', 'PYR', 'ROT', 'RK9', 'LIVESHOW'];
const LATE_ANON = [/window\.LABS\.push\(\{id:'\w+'/, /PANES\.train=/];   // безымянные модули: лаборатории, тренинг
const LATE_INLINE = /DZR\.all\(\)\.forEach/;   // маленький встроенный скрипт: пути картинок ДЗ — сразу после данных ДЗ
/* пока часть не выполнена, на главной имя честно «ещё не определено» (вызывающий код это проверяет, остановить нечего) */
const LATE_SOFT = ['LIVESHOW'];
/* функции верхнего уровня последнего блока страницы, которые главная не вызывает (экраны разделов) */
const COLD_FN = [
  'viewCab', 'viewNG', 'ngPath', 'ngLesson', 'handsHTML', 'dzWidget', 'dzWidgetBind', 'dzHub', 'dzPath', 'dzRoute', 'dzCard', 'dzPick', 'dzCond',
  'dzHow', 'dzFaq', 'dzPills', 'dz3D', 'condRepHTML', 'dzSec', 'dzExView', 'dzVariant', 'dzPart', 'dzView', 'dzLegacy', 'nbRing', 'ngTasks',
  'renderNB', 'openTaskView', 'rkHub', 'rkZeroHTML', 'rkTypesHTML', 'ngCheck', 'renderTK', 'ngCheat', 'renderBlock', 'renderCheck',
  'bindLessonInteractions', 'renderTH', 'renderQZ', 'qzStart', 'qzShow', 'qzAns', 'qzEnd', 'viewIG', 'viewKG', 'viewEpure', 'viewLive', 'viewMethod',
  'surfArt', 'rotCardArt', 'rk2CardArt', 'ig4CardArt'];
const BUCKET = ['hashchange', 'click', 'keydown'];

const IMGS_FIRST = ''
  /* картинки первого экрана снимка (#view, в пределах окна) — сначала: им нужно ~0,1–0,5 с канала; не дольше 1,2 с */
  + 'function imgs(){try{var a=d.querySelectorAll(\'#view img\'),h=innerHeight;for(var i=0;i<a.length;i++){var r=a[i].getBoundingClientRect();if(!a[i].complete&&r.top<h&&r.bottom>0)return 1;}}catch(e){}return 0;}'
  /* go() — прямо в обработчике load/error картинки: вставленный там скрипт ещё задерживает событие load окна
     (код сайта вешает обработчики на load — регистрация service worker и др.) */
  + 'function tick(){if(on)return;if(!imgs())return go();var a=d.querySelectorAll(\'#view img\');for(var i=0;i<a.length;i++)if(!a[i].complete){a[i].addEventListener(\'load\',tick);a[i].addEventListener(\'error\',tick);}}'
  /* сразу, а не по rAF: без картинок в окне (не главная) событие load приходило раньше первого кадра — скрипты опаздывали к нему */
  + 'tick();setTimeout(go,1200);';

/* загрузчик поздних частей: встроенный скрипт страницы. M — основные связки, Z — поздние части, SOFT — см. LATE_SOFT */
function lateLoader(M, Z, SOFT) {
  const f = function (M, Z, SOFT) {
    var w = window, d = document, D = {}, P = [], T = {}, B = {}, busy = 0, asked = 0, left = Z.length, waits = [];
    var isHome = function (h) { return !h || /^#\/?$/.test(h); }, home = isHome(location.hash);
    var err = function (e) { setTimeout(function () { throw e; }, 0); };
    function add(L, low, cb) { L.forEach(function (u) { var s = d.createElement('script'); s.src = u; s.async = false; if (low) try { s.fetchPriority = 'low'; } catch (e) {} if (cb) { s.onload = function () { cb(u, 1); }; s.onerror = function () { cb(u, 0); }; } d.body.appendChild(s); }); }
    function plain(n, v) { delete T[n]; Object.defineProperty(w, n, { configurable: true, enumerable: true, writable: true, value: v }); }
    function trap(n, i) {
      if (T[n] != null) { T[n] = i; return; }
      if (n in w) return;
      T[n] = i;
      Object.defineProperty(w, n, { configurable: true, enumerable: true, set: function (v) { plain(n, v); },
        get: function () { if (busy || SOFT.indexOf(n) >= 0) return undefined; if (w.__lzdbg) w.__lzdbg(n); drain(T[n]); return n in T ? undefined : w[n]; } });
    }
    /* обработчики страницы, которые вешает поздняя часть, — на её место в очереди (B), а событие load, уже прошедшее, — сразу */
    function hook(o, k, i) {
      var orig = o.addEventListener;
      o.addEventListener = function (t, fn, c) {
        var b = (c == null || typeof c === 'boolean') && B[i + k + t + (c ? 1 : 0)];
        if (b) b.push(fn);
        else if (t === 'load' && o === w && d.readyState === 'complete') setTimeout(function () { fn.call(w, new Event('load')); }, 0);
        else orig.call(o, t, fn, c);
      };
    }
    function run(i) {
      hook(w, 'w', i); hook(d, 'd', i);
      try { if (D[i]) D[i].call(w); } catch (e) { err(e); }
      delete w.addEventListener; delete d.addEventListener;
    }
    function need() {   /* запасной путь: код понадобился раньше, чем пришёл */
      Z.forEach(function (u) { if (need[u]) return; need[u] = 1;
        try { var x = new XMLHttpRequest(); x.open('GET', u, false); x.send(); if (x.status !== 200) throw new Error(u + ' ' + x.status);
          var s = d.createElement('script'); s.textContent = x.responseText; d.head.appendChild(s); s.remove(); } catch (e) { need[u] = 0; err(e); } });
    }
    function ready() { return Z.every(function (u) { return need[u]; }); }
    function drain(n) {
      if (busy || !P.length || P[0] > n) return;
      if (!ready()) need();
      if (!ready()) return;
      busy = 1;
      for (var k in T) if (T[k] <= n) { delete T[k]; delete w[k]; }
      while (P.length && P[0] <= n) run(P.shift());
      busy = 0;
    }
    function load(low) {
      if (asked) return; asked = 1;
      add(Z, low, function (u, ok) {
        if (ok) need[u] = 1;
        if (--left) return;
        waits.splice(0).forEach(function (f) { f(); }); slice();
      });
    }
    /* части нет на сервере: пока вкладка была открыта, вышел новый выпуск — страница открывается заново на том же адресе */
    function gone() { try { var t = +sessionStorage.getItem('lz_re') || 0; if (Date.now() - t < 60000) return 0; sessionStorage.setItem('lz_re', Date.now()); } catch (e) { return 0; } location.reload(); return 1; }
    var idle = function (f) { w.requestIdleCallback ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(function () { f(null); }, 60); };
    function slice() { if (!P.length || !ready()) return; idle(function (t) { do drain(P[0]); while (P.length && t && t.timeRemaining() > 5); slice(); }); }

    w.__lz = {
      d: D,
      r: function (i, names, ev) {
        if (!home && D[i]) return run(i);
        P.push(i); names.forEach(function (n) { trap(n, i); });
        ev.forEach(function (t) { [[w, 'w'], [d, 'd']].forEach(function (o) { [0, 1].forEach(function (c) { var b = B[i + o[1] + t + c] = [];
          o[0].addEventListener(t, function (e) { for (var j = 0; j < b.length; j++) try { b[j].call(this, e); } catch (x) { err(x); } }, !!c); }); }); });
      },
      f: function (i) { if (!D[i]) { if (w.__lzdbg) w.__lzdbg('#' + i); need(); } return D[i]; },
      e: err,
      cs: function (u) { return { src: new URL(u, d.baseURI).href }; },
      /* переход из кода (nav): части ещё в пути — отрисует событие hashchange, когда они придут */
      ok: function () { if (!P.length) return true; if (ready()) { drain(1e9); return true; } if (isHome(location.hash)) return true; load(); return false; },
      left: function () { return P.length; }
    };
    if (!home) { asked = 1; add(Z, 0, function (u, ok) { if (ok) need[u] = 1; if (--left || ready() || navigator.onLine === false) return; need(); if (!ready()) gone(); }); add(M); return; }
    var from = null;
    w.addEventListener('hashchange', function (e) {
      if (!P.length) return;
      if (isHome(location.hash)) { if (from) e.stopImmediatePropagation(); return; }
      if (ready()) { drain(1e9); return; }
      e.stopImmediatePropagation(); if (from) return; from = e.oldURL;
      /* ждём дольше 0,3 с — та же заставка, что при обычной долгой смене страницы (red.js) */
      var over = d.getElementById('rlOver'), tm = setTimeout(function () { if (over) over.classList.add('on'); }, 300);
      var go = function () { clearTimeout(tm); if (over) over.classList.remove('on'); if (!ready()) need(); if (!ready() && navigator.onLine !== false && gone()) return; drain(1e9); var o = from; from = null; w.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: o, newURL: location.href })); };
      if (asked && !left) return go();
      waits.push(go); load();
    });
    var soon = function (e) { if (!/^(mouseover|focusin)$/.test(e.type) || (e.target.closest && e.target.closest('a[href],button,input,textarea'))) load(); };
    ['pointerdown', 'touchstart', 'keydown', 'focusin', 'mouseover'].forEach(function (t) { d.addEventListener(t, soon, { capture: true, passive: true }); });
    w.addEventListener('load', function () { var c = navigator.connection || {}; if (c.saveData || /2g/.test(c.effectiveType || '')) return; setTimeout(function () { idle(function () { load(1); }); }, 250); });
    add(M);
  };
  /* порядок запуска прежний: картинки первого экрана снимка — раньше скриптов, но не дольше 1,2 с */
  return '<script>/* скрипты приложения — после стилей, в прежнем порядке; не нужное главной — позже (tools/site-build.js, lateScripts) */\n'
    + '(function(){var d=document,on=0;function go(){if(on)return;on=1;(' + minifyJS('(' + f.toString() + ')').trim().replace(/^\(|\)$/g, '') + ')(' + JSON.stringify(M) + ',' + JSON.stringify(Z) + ',' + JSON.stringify(SOFT) + ');}'
    + IMGS_FIRST
    /* ждём картинки — тем временем просим основные связки с низким приоритетом: их ответ пойдёт следом за картинками, без лишнего круга до сервера */
    + 'setTimeout(function(){if(!on)' + JSON.stringify(M) + '.forEach(function(u){var l=d.createElement(\'link\');l.rel=\'preload\';l.as=\'script\';l.fetchPriority=\'low\';l.href=u;d.head.appendChild(l);});},90);'
    + '})();</script>\n';
}

/* список скриптов страницы → основные связки и поздние части. list — адреса от страницы, dir — её папка */
function packScripts(list, dir, outDir) {
  const rel = path.relative(dir, outDir).split(path.sep).join('/');
  const M = [], Z = []; let run = [], n = 0; const seen = new Set();
  const put = code => { acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' }); const name = sha(code) + '.js'; fs.writeFileSync(path.join(outDir, name), code); return rel + '/' + name; };
  const min = code => { try { const m = minifyJS(code); return sameJS(code, m) ? code : m; } catch (e) { return code; } };
  const flush = () => { if (run.length) M.push(put(run.join(''))); run = []; };
  let zone = [], size = 0; const cut = () => { if (zone.length) Z.push(put(zone.join(''))); zone = []; size = 0; };
  const late = body => { const i = n++; zone.push('__lz.d[' + i + ']=' + body(i) + ';\n'); size += zone[zone.length - 1].length; if (size > 900 * 1024) cut(); return i; };
  const events = t => BUCKET.filter(e => new RegExp('addEventListener\\(\\s*[\'"]' + e + '[\'"]').test(t));
  const mark = (i, names, t) => '__lz.r(' + i + ',' + JSON.stringify(names) + ',' + JSON.stringify(events(t)) + ');\n';
  /* имена, которые модуль сам кладёт в window при запуске: присваивания вне функций, кроме тех, что вызваны на месте */
  const globals = node => { const out = new Set(); const walk = x => { if (!x || typeof x.type !== 'string') return;
      if (x.type === 'AssignmentExpression' && x.left.type === 'MemberExpression' && !x.left.computed && x.left.object.type === 'Identifier' && /^(window|self|root)$/.test(x.left.object.name)) out.add(x.left.property.name);
      for (const k in x) { const v = x[k]; for (const c of Array.isArray(v) ? v : [v]) { if (!c || typeof c.type !== 'string') continue;
        if (/Function/.test(c.type) && !(x.type === 'CallExpression' && k === 'callee')) continue; walk(c); } } };
    walk(node); return [...out]; };
  for (const u of list) {
    const file = path.join(dir, u.split('?')[0]); let src = fs.readFileSync(file, 'utf8');
    const own = u.startsWith(rel + '/');
    if (!own) src = min(src);
    src = src.replace(/\bdocument\.currentScript\b/g, '__lz.cs(' + JSON.stringify(u) + ')');
    const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script' }), body = ast.body;
    const plainOnly = body.every(x => (x.type === 'ExpressionStatement' && !x.directive) || x.type === 'EmptyStatement' || x.type === 'TryStatement' || x.type === 'IfStatement');
    if (plainOnly && (LATE_FILES.test(u) || (own && LATE_INLINE.test(src)))) { const i = late(() => 'function(){' + src + '}'); run.push(mark(i, globals(ast), src)); continue; }
    if (plainOnly && Buffer.byteLength(src) < 120 * 1024) { run.push('try{' + src + '}catch(e){__lz.e(e)}\n'); if (own) fs.rmSync(file, { force: true }); continue; }
    /* большой блок страницы: отдельный файл; его поздние модули — в части */
    flush(); const strict = !!(body[0] && body[0].directive === 'use strict'), S = strict ? '"use strict";' : '', cutAt = [];
    for (const x of body) { const t = src.slice(x.start, x.end); let i = -1, r = null;
      if (x.type === 'VariableDeclaration' && x.declarations.length === 1 && LATE_MODS.includes(x.declarations[0].id.name)) { const d = x.declarations[0]; seen.add(d.id.name);
        i = late(() => 'function(){' + S + 'window.' + d.id.name + '=' + src.slice(d.init.start, d.init.end) + ';}'); r = mark(i, [d.id.name].concat(globals(x).filter(g => g !== d.id.name)), t); }
      else if (x.type === 'ExpressionStatement' && x.expression.type === 'AssignmentExpression' && x.expression.operator === '=') { const m = /^window\.(\w+)$/.exec(src.slice(x.expression.left.start, x.expression.left.end));
        if (m && LATE_MODS.includes(m[1])) { seen.add(m[1]); i = late(() => 'function(){' + S + t + '}'); r = mark(i, [m[1]].concat(globals(x).filter(g => g !== m[1])), t); } }
      else if (x.type === 'ExpressionStatement' && x.expression.type === 'CallExpression') { const a = x.expression.arguments;
        if (/^WB3\.later\(/.test(t) && a.length === 1 && a[0].type === 'FunctionExpression' && !a[0].params.length) { i = late(() => strict ? '(function(){' + S + 'return ' + src.slice(a[0].start, a[0].end) + '})()' : src.slice(a[0].start, a[0].end)); r = 'WB3.later(function(){return __lz.f(' + i + ').call(this)});'; }
        else if (/^\(function\(/.test(t) && LATE_ANON.some(q => q.test(t))) { i = late(() => 'function(){' + S + t + '}'); r = mark(i, [], t); } }
      else if (x.type === 'FunctionDeclaration' && COLD_FN.includes(x.id.name) && !x.async && !x.generator) { seen.add(x.id.name);
        i = late(() => '(function(){' + S + 'return function' + src.slice(x.id.end, x.end) + '})()'); r = 'function ' + x.id.name + '(){return __lz.f(' + i + ').apply(this,arguments)}'; }
      if (r != null) cutAt.push([x.start, x.end, r]); }
    let out = '', p = 0; for (const [a, b, r] of cutAt) { out += src.slice(p, a) + r; p = b; } out += src.slice(p);
    M.push(put(out)); if (own && cutAt.length) fs.rmSync(file, { force: true });
  }
  flush(); cut();
  const lost = LATE_MODS.concat(COLD_FN).filter(x => !seen.has(x)); if (lost.length) console.log('поздние части: в коде страницы не найдены ' + lost.join(', ') + ' — остались в основных связках');
  return { M, Z, items: n };
}

/* 19.12, скорость первого захода: скрипты приложения (≈1,6 МБ gzip, ~110 файлов) запрашиваются ПОСЛЕ стилей, а не вместе с ними.
   Раньше сканер предзагрузки видел все <script src> в <body> сразу и делил канал между ними и стилями: на Slow 4G стили (168 КБ)
   шли 2 с вместо ~0,9 с, первая отрисовка снимка — 2,5 с, картинка первого экрана — 3,6 с. Теперь с места первого вынесенного
   скрипта до </body> все скрипты (вместе с defer и маленькими встроенными — те выносятся в b/) заменяются одним загрузчиком:
   он вставляет их с async=false — браузер выполняет такие скрипты строго в порядке вставки, как раньше. Загрузчик — встроенный
   скрипт после стилей, поэтому выполняется, когда стили уже пришли; запросы — сразу, а если в окне есть недогруженные картинки снимка —
   после них (из их onload, пока событие load окна ещё ждёт), но не позже 1,2 с.
   Отличия от прежнего порядка: скрипты выполняются после DOMContentLoaded (код сайта проверяет readyState и ждёт load —
   событие load по-прежнему ждёт эти скрипты, вставленные до него). Проверка — tests/csp-preload.js (экраны собранной страницы). */
function lateScripts(file, outDir) {
  let html = fs.readFileSync(file, 'utf8');
  const dir = path.dirname(file), rel = path.relative(dir, outDir).split(path.sep).join('/');
  const a = html.search(new RegExp('<script src="' + rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/[0-9a-f]{10}\\.js"></script>')), b = html.lastIndexOf('</body>');
  if (a < 0 || b < a) return null;
  const reg = html.slice(a, b), list = [];
  if (reg.replace(/<script([^>]*)>([\s\S]*?)<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '').trim()) return null;   // между скриптами есть разметка — не трогаем
  let bad = false;
  reg.replace(/<script([^>]*)>([\s\S]*?)<\/script>/g, (m, at, code) => {
    const src = (at.match(/\bsrc="([^"]+)"/) || [])[1], rest = at.replace(/\bsrc="[^"]+"/, '').replace(/\bdefer\b/, '').trim();
    if (rest) bad = true;                              // type=module, async, nomodule и т. п. — порядок другой, не трогаем
    if (src) { if (code.trim()) bad = true; list.push(src); return m; }
    if (!code.trim()) return m;
    let out = code; try { const mm = minifyJS(code); if (!sameJS(code, mm)) out = mm; } catch (e) { bad = true; }
    const name = sha(out) + '.js'; fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, name), out);
    list.push(rel + '/' + name); return m;
  });
  if (bad || !list.length) return null;
  const k = packScripts(list, dir, outDir), loader = lateLoader(k.M, k.Z, LATE_SOFT);
  html = html.slice(0, a) + loader + html.slice(b);
  fs.writeFileSync(file, html);
  return { scripts: list.length, main: k.M, late: k.Z, items: k.items };
}

/* 25.12: список офлайн-запаса в sw.js витрины — то, что страница действительно подключает: связки, поздние части, стиль, данные помощника.
   В исходном sw.js перечислены отдельные файлы ядер (их подключает несобранная страница): на витрине они приехали бы второй раз.
   Имена с хэшем, поэтому страница в кэше и её файлы — всегда из одного выпуска; новый выпуск = новый список = новая установка */
function swList(site) {
  const f = path.join(site, 'sw.js'); if (!fs.existsSync(f)) return 0;
  const html = fs.readFileSync(path.join(site, 'new', 'index.html'), 'utf8'), src = fs.readFileSync(f, 'utf8');
  const b = [...new Set(html.match(/\bb\/[0-9a-f]{10}\.(?:js|css)\b/g) || [])].map(x => './new/' + x);
  const own = [...html.slice(0, html.indexOf('</head>')).matchAll(/<script src="([\w./-]+\.js(?:\?[^"]*)?)"/g)].map(m => './new/' + m[1]);
  const m = /c\.addAll\(\[([^\]]*)\]\)/.exec(src); if (!m || !b.length) return 0;
  const keep = m[1].split(',').map(x => x.trim().replace(/^'|'$/g, '')).filter(x => !/^\.\/(kernel|prep|dz)\//.test(x));
  const list = keep.concat(own, b), out = src.slice(0, m.index) + 'c.addAll(' + JSON.stringify(list) + ')' + src.slice(m.index + m[0].length);
  acorn.parse(out, { ecmaVersion: 'latest' }); fs.writeFileSync(f, out); return list.length;
}

/* корень: переадресация вместо старого сайта; мета-теги и значки — из старого корня */
function rootRedirect(site) {
  const root = path.join(site, 'index.html'), old = fs.readFileSync(root, 'utf8');
  fs.writeFileSync(path.join(site, 'index-old.html'), old);
  const head = old.slice(0, old.indexOf('</head>'));
  const keep = (head.match(/<(meta|link)\b[^>]*>/g) || []).filter(t => !/http-equiv|rel="?(stylesheet|preload|modulepreload)/i.test(t));
  const title = (head.match(/<title>[\s\S]*?<\/title>/) || [''])[0];
  const page = '<!doctype html>\n<html lang="ru">\n<head>\n<meta charset="utf-8">\n'
    + '<script>/* 06.12: основной сайт — /new/ (тот же адрес после «#»); старый дизайн — ?old → index-old.html */\n'
    + '(function(){var s=location.search,h=location.hash;location.replace(/[?&]old(=|&|$)/.test(s)?\'/index-old.html\'+s+h:\'/new/\'+s+h);})();</script>\n'
    + keep.filter(t => !/charset/i.test(t)).join('\n') + '\n' + title + '\n</head>\n'
    + '<body><noscript><p><a href="/new/">Открыть «Начерт»</a></p></noscript></body>\n</html>\n';
  fs.writeFileSync(root, page);
  return { before: Buffer.byteLength(old), after: Buffer.byteLength(page) };
}

/* 20.12: тренажёр (#/ng/check/gym, GEN.checkers) грузит в браузере проверки чертежей tests/geometry|oracle|provenance.js и
   tests/certified/*.js, а витрина tests/ не копирует → «Тренажёр не загрузился» (404). Копируем их здесь, а не в site.yml:
   токен выгрузки в открытый репозиторий не может менять workflow-файлы. Источник — tests/ рядом с запуском (корень репозитория). */
function gymTests(site, root) {
  const src = path.join(root, 'tests'); let n = 0;
  if (path.resolve(site) === path.resolve(root) || !fs.existsSync(path.join(src, 'geometry.js'))) return 0;
  const put = (from, to) => { if (!fs.existsSync(from)) return; fs.mkdirSync(path.dirname(to), { recursive: true }); if (!fs.existsSync(to)) { fs.copyFileSync(from, to); n++; } };
  ['geometry.js', 'oracle.js', 'provenance.js'].forEach(f => put(path.join(src, f), path.join(site, 'tests', f)));
  const cd = path.join(src, 'certified');
  if (fs.existsSync(cd)) fs.readdirSync(cd).filter(f => f.endsWith('.js')).forEach(f => put(path.join(cd, f), path.join(site, 'tests', 'certified', f)));
  return n;
}
function main() {
  const site = path.resolve(process.argv[2] || '_site'); const warns = [];
  const g = gymTests(site, process.cwd()); if (g) console.log('проверки тренажёра: скопировано файлов ' + g);
  const warn = m => { warns.push(m); console.log('::warning::' + m); };
  const r = splitPage(path.join(site, 'new', 'index.html'), path.join(site, 'new', 'b'), warn);
  const gz = f => zlib.gzipSync(fs.readFileSync(f)).length;
  const files = fs.readdirSync(path.join(site, 'new', 'b')).map(f => path.join(site, 'new', 'b', f));
  console.log('new/index.html: вынесено блоков ' + r.moved + ', страница ' + (r.before >> 10) + ' → ' + (r.after >> 10) + ' КБ; '
    + 'всё вместе в gzip ' + ((gz(path.join(site, 'new', 'index.html')) + files.reduce((a, f) => a + gz(f), 0)) >> 10) + ' КБ');
  if (!process.env.NO_CRITICAL) { const c = deferCSS(path.join(site, 'new', 'index.html'), path.join(site, 'new', 'critical.css'));
    console.log(c ? 'стили первого экрана: ' + (c.crit >> 10) + ' КБ в <head>; полные стили (' + c.links + ' файлов, ' + (c.full >> 10) + ' КБ) — одним файлом в <body>' : '::warning::нет new/critical.css — стили грузятся как раньше'); }
  if (!process.env.NO_LATE) { const l = lateScripts(path.join(site, 'new', 'index.html'), path.join(site, 'new', 'b'));
    console.log(l ? 'скрипты приложения: ' + l.scripts + ' → связок ' + l.main.length + ' (' + (l.main.reduce((a, u) => a + gz(path.join(site, 'new', u)), 0) >> 10) + ' КБ gzip), поздних частей ' + l.late.length + ' (' + (l.late.reduce((a, u) => a + gz(path.join(site, 'new', u)), 0) >> 10) + ' КБ gzip)' : '::warning::скрипты приложения остались в разметке (lateScripts не применим)'); }
  if (!process.env.NO_LATE) { const w = swList(site); console.log(w ? 'sw.js: офлайн-запас — ' + w + ' файлов' : '::warning::sw.js: список офлайн-запаса не обновлён'); }
  if (process.env.DEV_FAST) return;   /* только для отладки: страница собрана, остальные файлы не сжаты */
  const f = minifyFiles(site);
  console.log('остальные .js/.css: сжато файлов ' + f.n + ', ' + (f.before >> 10) + ' → ' + (f.after >> 10) + ' КБ');
  const q = rootRedirect(site);
  console.log('index.html (корень): ' + (q.before >> 10) + ' КБ → ' + q.after + ' байт, старый дизайн — index-old.html');
  if (process.env.STRICT && warns.length) process.exit(1);
}
if (require.main === module) main();
module.exports = { swList, gymTests, minifyJS, sameJS, minifyCSS, sameCSS, splitPage, deferCSS, lateScripts, minifyFiles, rootRedirect };
