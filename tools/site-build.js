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
  const T = tokens(src); let out = '';
  for (let i = 0; i < T.length; i++) {
    const t = T[i];
    if (t.type === 'eof') break;
    if (i > 0 && t.gap) {   // токены, стоявшие вплотную (например, части шаблонной строки), так и остаются вплотную
      const a = out[out.length - 1], b = t.value[0];
      if (t.nl) out += '\n';
      else if ((WORD.test(a) && WORD.test(b)) || (OPS.test(a) && OPS.test(b)) || (a === '/' || b === '/')) out += ' ';
    }
    out += t.value;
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
  const loader = '<script>/* скрипты приложения — после стилей и первого кадра, в прежнем порядке (tools/site-build.js, lateScripts) */\n'
    + '(function(){var L=' + JSON.stringify(list) + ',d=document,on=0;function go(){if(on)return;on=1;for(var i=0;i<L.length;i++){var s=d.createElement(\'script\');s.src=L[i];s.async=false;d.body.appendChild(s);}}'
    /* картинки первого экрана снимка (#view, в пределах окна) — сначала: им нужно ~0,1–0,5 с канала; не дольше 1,2 с */
    + 'function imgs(){try{var a=d.querySelectorAll(\'#view img\'),h=innerHeight;for(var i=0;i<a.length;i++){var r=a[i].getBoundingClientRect();if(!a[i].complete&&r.top<h&&r.bottom>0)return 1;}}catch(e){}return 0;}'
    /* go() — прямо в обработчике load/error картинки: вставленный там скрипт ещё задерживает событие load окна
       (код сайта вешает обработчики на load — регистрация service worker и др.) */
    + 'function tick(){if(on)return;if(!imgs())return go();var a=d.querySelectorAll(\'#view img\');for(var i=0;i<a.length;i++)if(!a[i].complete){a[i].addEventListener(\'load\',tick);a[i].addEventListener(\'error\',tick);}}'
    /* сразу, а не по rAF: без картинок в окне (не главная) событие load приходило раньше первого кадра — скрипты опаздывали к нему */
    + 'tick();setTimeout(go,1200);})();</script>\n';
  html = html.slice(0, a) + loader + html.slice(b);
  fs.writeFileSync(file, html);
  return { scripts: list.length };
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
    console.log(l ? 'скрипты приложения: ' + l.scripts + ' — загрузчиком после стилей' : '::warning::скрипты приложения остались в разметке (lateScripts не применим)'); }
  const f = minifyFiles(site);
  console.log('остальные .js/.css: сжато файлов ' + f.n + ', ' + (f.before >> 10) + ' → ' + (f.after >> 10) + ' КБ');
  const q = rootRedirect(site);
  console.log('index.html (корень): ' + (q.before >> 10) + ' КБ → ' + q.after + ' байт, старый дизайн — index-old.html');
  if (process.env.STRICT && warns.length) process.exit(1);
}
if (require.main === module) main();
module.exports = { gymTests, minifyJS, sameJS, minifyCSS, sameCSS, splitPage, deferCSS, lateScripts, minifyFiles, rootRedirect };
