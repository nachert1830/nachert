/* ═══════════ Стили первого экрана (07.12, скорость) ═══════════
   Что это: из всех стилей /new/ (большой <style> страницы и 13 файлов .css) выбираются правила, нужные тому, что видно до запуска
   кода: шапка, нижнее меню, снимок главной (#homesnap0), снимок плана РК3 (#rk3snap0), заглушка остальных страниц (#view:empty),
   уведомление о cookie. Результат — new/critical.css. Сборка витрины (tools/site-build.js) вставляет его в <head>, а полные стили
   переносит в начало <body>: шапка и снимок рисуются сразу по встроенным правилам, полные стили догружаются, не задерживая показ,
   и код страницы по-прежнему запускается только после них (стиль в <body> задерживает скрипты после себя).
   Как выбираются правила: текст правил берётся из исходных файлов как есть (браузерная запись правил с var() в сокращённых
   свойствах теряет значения). Браузер только отвечает, совпадает ли селектор (без :hover/:focus/::before и т. п.) хоть с одним
   элементом страницы, открытой в собранном виде с задержанными скриптами (виден ровно снимок): телефон и компьютер, обе темы,
   главная, план РК3, другая страница. @property — целиком, @keyframes — те, что упомянуты; @font-face — нет (они в странице).
   Правила идут в исходном порядке, а полные стили потом повторяют их же — итоговый вид от встроенной копии не зависит.
   Запускать после правок стилей шапки, меню, главной и плана РК3: tests/csp-preload.js проверяет, что файл свежий.
   node tools/critical-css.js [--check] */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'new', 'critical.css');
const VIEWS = [{ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, { viewport: { width: 1366, height: 900 } }];
const STATES = ['/new/', '/new/#/ng/rk3', '/new/#/dz'];
const HEAD = '/* стили первого экрана — tools/critical-css.js, вручную не править */\n';

/* ── разбор CSS: правила верхнего уровня с исходным текстом; @media/@supports/@layer/@container — с вложенными ── */
function parse(css) {
  let i = 0;
  const str = () => { const q = css[i++]; while (i < css.length && css[i] !== q) { if (css[i] === '\\') i++; i++; } i++; };
  const comment = () => { const e = css.indexOf('*/', i + 2); i = e < 0 ? css.length : e + 2; };
  const skipWs = () => { for (;;) { while (i < css.length && /\s/.test(css[i])) i++; if (css.startsWith('/*', i)) comment(); else break; } };
  const until = stops => { const s = i; while (i < css.length) { const c = css[i];
      if (c === '"' || c === "'") { str(); continue; }
      if (css.startsWith('/*', i)) { comment(); continue; }
      if (c === '(') { let d = 0; while (i < css.length) { const ch = css[i]; if (ch === '"' || ch === "'") { str(); continue; } if (ch === '(') d++; else if (ch === ')') { d--; if (!d) { i++; break; } } i++; } continue; }
      if (stops.includes(c)) break; i++; } return css.slice(s, i); };
  const block = () => { const s = i; let d = 0; while (i < css.length) { const c = css[i];
      if (c === '"' || c === "'") { str(); continue; }
      if (css.startsWith('/*', i)) { comment(); continue; }
      if (c === '{') d++; else if (c === '}') { d--; if (d === 0) { i++; break; } } i++; } return css.slice(s, i); };
  const walk = end => { const list = [];
    for (;;) { skipWs(); if (i >= css.length) break; if (css[i] === '}') { i++; if (end) break; continue; }
      const pre = until(['{', ';', '}']).replace(/\/\*[\s\S]*?\*\//g, '').trim();
      if (css[i] === ';') { i++; if (pre) list.push({ kind: 'stmt', text: pre + ';' }); continue; }
      if (css[i] === '}' || i >= css.length) continue;
      if (/^@(media|supports|layer|container|document)\b/i.test(pre)) { i++; list.push({ kind: 'group', pre, rules: walk(true) }); continue; }
      const body = block();
      if (/^@/.test(pre)) { const name = ((/^@([\w-]+)/.exec(pre) || [])[1] || '').toLowerCase(), kf = /keyframes$/.test(name);
        list.push({ kind: kf ? 'keyframes' : 'at', name, pre, text: pre + body, kf: kf ? pre.split(/\s+/)[1] : '' }); continue; }
      list.push({ kind: 'rule', sel: pre, text: pre + body }); }
    return list; };
  return walk(false);
}
const each = (tree, f) => { for (const r of tree) { f(r); if (r.rules) each(r.rules, f); } };

/* адреса url() — от файла стиля к странице /new/ */
function rebase(text, sheetUrl, pageUrl) {
  return text.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => { if (/^(data:|[a-z]+:|#)/i.test(u)) return m;
    const abs = new URL(u, sheetUrl), page = new URL(pageUrl); if (abs.origin !== page.origin) return m;
    const from = page.pathname.replace(/[^/]*$/, '').split('/').filter(Boolean), to = abs.pathname.split('/').filter(Boolean);
    let k = 0; while (k < from.length && k < to.length - 1 && from[k] === to[k]) k++;
    return 'url(' + q + '../'.repeat(from.length - k) + to.slice(k).join('/') + abs.search + q + ')'; });
}

async function generate() {
  const V = require(path.join(ROOT, 'tests', 'vitals.js')), site = V.build({ critical: false });
  const srv = await V.serve(site), base = 'http://127.0.0.1:' + srv.address().port, pageUrl = base + '/new/';
  const { chromium } = require('playwright'), br = await chromium.launch();
  try {
    const html = fs.readFileSync(path.join(site, 'new', 'index.html'), 'utf8'), head = html.slice(0, html.indexOf('</head>'));
    const sheets = [...head.matchAll(/<link rel="stylesheet" href="([^"]*)">/g)].map(m => new URL(m[1], pageUrl).href);
    const trees = sheets.map(u => parse(fs.readFileSync(path.join(site, decodeURIComponent(new URL(u).pathname)), 'utf8')));
    const sels = []; trees.forEach(t => each(t, r => { if (r.kind === 'rule') { r.id = sels.length; sels.push(r.sel); } }));
    const hit = new Array(sels.length).fill(false);
    const todo = []; for (const dev of VIEWS) for (const url of STATES) for (const theme of ['dark', 'light']) todo.push([dev, url, theme]);
    const one = async ([dev, url, theme]) => {
      const ctx = await br.newContext(dev);
      /* скрипты страницы не отвечают: остаётся то, что видно до запуска кода */
      await ctx.route(u => !u.href.startsWith(base) || /\.js(\?|$)/.test(u.href), r => { if (!r.request().url().startsWith(base)) return r.abort(); });
      await ctx.addInitScript(t => { try { localStorage.setItem('nch2_theme', JSON.stringify(t)); } catch (e) {} }, theme);
      const page = await ctx.newPage();
      await page.goto(base + url, { waitUntil: 'commit', timeout: 60000 }).catch(() => {});
      await page.waitForFunction(() => document.querySelector('.ckn'), null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(200);
      const r = await page.evaluate(S => {
        const USER = /:(hover|focus|focus-visible|focus-within|active|visited|target|checked|disabled|enabled|placeholder-shown|invalid|valid|indeterminate|autofill|-webkit-autofill|user-invalid|user-valid)\b/g;
        const PSEUDO = /::?(before|after|placeholder|selection|marker|backdrop|first-line|first-letter|-webkit-[a-z-]+|-moz-[a-z-]+|-ms-[a-z-]+|file-selector-button|view-transition[a-z-]*(\([^)]*\))?|part\([^)]*\))/g;
        const one = s => { s = s.replace(PSEUDO, '').replace(USER, '').replace(/:(is|where|not)\(\s*\)/g, '').trim(); if (!s || /^[>+~]|[>+~]$/.test(s)) return true;
          try { return !!document.querySelector(s); } catch (e) { return true; } };
        /* запятые внутри скобок — не разделители */
        const split = sel => { const o = []; let d = 0, c = ''; for (const ch of sel) { if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--; if (ch === ',' && !d) { o.push(c); c = ''; } else c += ch; } o.push(c); return o; };
        return S.map(sel => /^(from|to|\d)/.test(sel) || split(sel).some(one));
      }, sels);
      r.forEach((b, k) => { if (b) hit[k] = true; });
      await ctx.close();
    };
    await Promise.all([0, 1, 2].map(async () => { while (todo.length) await one(todo.shift()); }));   /* состояния независимы — по три сразу */
    /* текст: выбранные правила и их обёртки, @font-face/@property целиком, упомянутые @keyframes */
    const used = new Set(), emit = (tree, url) => tree.map(r => {
      if (r.kind === 'rule') { if (!hit[r.id]) return ''; (r.text.match(/animation(-name)?\s*:[^;}]*/g) || []).forEach(a => a.split(/[\s,:]+/).forEach(w => used.add(w))); return rebase(r.text, url, pageUrl); }
      if (r.kind === 'group') { const inner = emit(r.rules, url); return inner.trim() ? r.pre + '{' + inner + '}' : ''; }
      if (r.kind === 'keyframes') return '\u0000' + r.kf + '\u0000' + r.text + '\u0000';
      if (r.kind === 'stmt') return /^@(charset|layer)\b/i.test(r.text) ? r.text : '';
      /* @font-face сюда не берём: шрифты объявлены в странице один раз (site-build.js), а второе объявление после загрузки полных
         стилей подменяет шрифт уже видимого текста. Шрифты из файлов .css (Unbounded — кабинет) первому экрану не нужны */
      return /^(property|font-feature-values|counter-style)$/.test(r.name) ? rebase(r.text, url, pageUrl) : '';
    }).filter(Boolean).join('\n');
    const css = trees.map((t, k) => emit(t, sheets[k])).filter(Boolean).join('\n')
      .replace(/\u0000([^\u0000]*)\u0000([^\u0000]*)\u0000/g, (m, name, t) => used.has(name) ? t : '');
    return css + '\n';
  } finally { await br.close(); srv.close(); fs.rmSync(site, { recursive: true, force: true }); }
}

async function run(check) {
  const css = HEAD + await generate();
  if (check) return fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === css;
  fs.writeFileSync(OUT, css); console.log('стили первого экрана: ' + (Buffer.byteLength(css) >> 10) + ' КБ → new/critical.css');
  return true;
}
if (require.main === module) run(process.argv.includes('--check')).then(ok => { if (!ok) { console.log('new/critical.css устарел — запусти node tools/critical-css.js'); process.exit(1); } })
  .catch(e => { console.error(e); process.exit(1); });
module.exports = { run, parse, rebase };
