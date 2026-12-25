/* ═══════════ Скорость загрузки и сборка витрины (06.12) ═══════════
   1. В index.html и new/index.html нет тега <meta http-equiv="Content-Security-Policy">: увидев его, Chrome выключает
      предзагрузку и запрашивает скрипты страницы по одному (замер 06.12: задержка 150 мс — 13 с вместо 1,6 с).
      CSP ставится скриптом в начале <head> — проверяем, что она действует (чужой fetch и чужой скрипт заблокированы).
   2. Скрипты /new/ запрашиваются параллельно (при задержке 300 мс все ../dz/ и ../prep/ — в пределах 1 с).
   3. Сборка витрины (tools/site-build.js) на временной копии new/index.html: все блоки сжаты с проверкой токенов, стили первого
      экрана (new/critical.css) встроены и свежие, адреса url() в вынесенных стилях ведут на файлы,
      экраны собранной страницы показывают то же, что исходной, без ошибок JS.
   4. Лёгкий первый заход (25.12): на главной до события load — не больше 45 запросов, поздние части (tools/site-build.js, packScripts)
      не запрошены и не понадобились (ловушки не сработали), потом догрузились сами и выполнились все;
      без действий студента украшения замирают (new/still.js) и оживают при первом движении.
   node tests/csp-preload.js */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const ROUTES = ['#/', '#/ng/tasks/48', '#/dz', '#/ng5/7', '#/ng/rk3', '#/ig3/7', '#/about'];

async function run() {
  const bad = [], B = (r, m) => bad.push(r + (m ? ' — ' + String(m).slice(0, 200) : ''));
  for (const f of ['index.html', 'new/index.html']) {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (/<meta[^>]+http-equiv=["']?Content-Security-Policy/i.test(s)) B(f + ': тег <meta http-equiv="Content-Security-Policy"> выключает предзагрузку — ставьте CSP скриптом');
    const i = s.indexOf("m.httpEquiv='Content-Security-Policy'");
    if (i < 0) B(f + ': нет скрипта, ставящего CSP');
    else if (/<(link|img)\b|<script\s+src/i.test(s.slice(0, i))) B(f + ': до установки CSP загружается внешний ресурс');
  }
  /* временная собранная копия рядом с исходной — те же относительные пути ../ */
  const { splitPage } = require('../tools/site-build.js'), T = path.join(ROOT, 'new', '_build_t.html'), TB = path.join(ROOT, 'new', '_build_b');
  fs.copyFileSync(path.join(ROOT, 'new', 'index.html'), T);
  const warns = []; const st = splitPage(T, TB, m => warns.push(m));
  /* 07.12: стили первого экрана и полные — одним файлом в <head> (как при публикации) */
  const dc = require('../tools/site-build.js').deferCSS(T, path.join(ROOT, 'new', 'critical.css'), TB);
  if (!dc) B('сборка витрины: стили первого экрана не встроены (нет new/critical.css?)');
  /* 19.12: скрипты приложения — загрузчиком после стилей (lateScripts), в прежнем порядке */
  const ls = require('../tools/site-build.js').lateScripts(T, TB);
  if (!ls || ls.scripts < 100) B('сборка витрины: скрипты приложения не переведены на загрузчик', ls ? ls.scripts + ' скриптов' : 'lateScripts не применим');
  warns.forEach(w => B('сборка витрины', w));
  if (st.moved < 4) B('сборка витрины: вынесено блоков ' + st.moved + ' (ждали ≥ 4)');
  /* 07.12: адреса url() в вынесенных стилях ведут на существующие файлы (раньше шрифты искались в new/fonts/ и не загружались) */
  for (const f of fs.readdirSync(TB).filter(x => x.endsWith('.css'))) {
    const miss = new Set(); for (const m of fs.readFileSync(path.join(TB, f), 'utf8').matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) {
      const u = m[2].split(/[?#]/)[0]; if (!u || /^(data:|[a-z]+:|\/)/i.test(m[2])) continue; if (!fs.existsSync(path.join(TB, u))) miss.add(u); }
    if (miss.size) B('сборка витрины: в стиле ' + f + ' нет файлов', [...miss].slice(0, 4).join(', ')); }
  const srv = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const p = path.join(ROOT, f);
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
  await new Promise(res => srv.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + srv.address().port;
  const { chromium } = require('playwright'), br = await chromium.launch();
  const open = async (url, slow) => {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('nch-preview-ok', '1'); localStorage.setItem('nch_consent', '1');
      window.__lzhit = []; window.__lzdbg = n => window.__lzhit.push(n); let s = 1; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; } catch (e) {} });
    await ctx.route(u => !u.href.startsWith(base), r => r.abort());
    const page = await ctx.newPage(), errs = [], req = []; page.on('pageerror', e => errs.push(e.message));
    if (slow) { const c = await ctx.newCDPSession(page); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 2e7, uploadThroughput: 2e7 });
      c.on('Network.requestWillBeSent', e => req.push([e.timestamp, e.request.url])); }
    await page.goto(url, { waitUntil: 'load', timeout: 120000 }); await page.waitForTimeout(slow ? 300 : 2200);
    return { ctx, page, errs, req };
  };
  /* стили первого экрана и встроенный снимок главной свежие (иначе первый показ отличается от страницы) */
  try { if (!(await require('../tools/critical-css.js').run(true))) B('new/critical.css устарел', 'запусти node tools/critical-css.js'); } catch (e) { B('стили первого экрана не проверены', e.message); }
  try {
    { const { ctx, page, req } = await open(base + '/new/#/', true);
      const js = req.filter(r => /\/(dz|prep)\//.test(r[1])).map(r => r[0]), spread = js.length ? Math.max(...js) - Math.min(...js) : 99;
      if (spread > 1) B('скрипты /new/ грузятся по одному', 'разброс запросов ' + spread.toFixed(1) + ' с при задержке 0,3 с');
      const v = await page.evaluate(async () => { const viol = []; document.addEventListener('securitypolicyviolation', e => viol.push(e.violatedDirective));
        try { await fetch('https://example.com/x'); } catch (e) {} const s = document.createElement('script'); s.src = 'https://example.com/x.js'; document.head.appendChild(s);
        await new Promise(r => setTimeout(r, 400)); return viol.join(','); });
      if (!/connect-src/.test(v) || !/script-src/.test(v)) B('CSP не действует', 'нарушения: ' + (v || 'нет'));
      await ctx.close(); }
    /* адреса независимы — по два сразу; исходная и собранная страницы одного адреса — тоже вместе */
    const todo = ROUTES.slice(), one = async r => {
      const [a, b] = await Promise.all([open(base + '/new/' + r), open(base + '/new/_build_t.html' + r)]);
      if (r === '#/') await b.page.waitForFunction(() => window.__lz && !__lz.left(), null, { timeout: 15000 }).catch(() => B('главная', 'поздние части не выполнились в простое'));
      const txt = p => p.evaluate(() => ['view', 'nd'].map(id => (document.getElementById(id) || {}).innerText || '').join('\n').replace(/\d+/g, '#'));
      const [ta, tb] = [await txt(a.page), await txt(b.page)];
      if (!ta.trim()) B('собранная копия ' + r, 'исходная страница пустая');
      if (ta !== tb) B('собранная копия ' + r, 'текст экрана отличается от исходной');
      if (b.errs.length > a.errs.length) B('собранная копия ' + r, 'ошибки JS: ' + b.errs.slice(0, 2).join(' | '));
      /* событие load ждёт скрипты приложения: на него повешены регистрация service worker и счётчики */
      const parts = r === '#/' && ls ? ls.late.map(u => u.split('/').pop()) : [];
      const late = await b.page.evaluate(parts => { const L = performance.getEntriesByType('navigation')[0].loadEventStart;
        return performance.getEntriesByType('resource').filter(x => x.initiatorType === 'script' && x.responseEnd > L).map(x => x.name.split('/').pop()).filter(n => !parts.includes(n)); }, parts);
      if (r === '#/') { const h = await b.page.evaluate(parts => { const L = performance.getEntriesByType('navigation')[0].loadEventStart, R = performance.getEntriesByType('resource').filter(x => x.startTime < L);
          return { n: R.length + 1, early: R.filter(x => parts.includes(x.name.split('/').pop())).length, hit: window.__lzhit }; }, parts);
        if (h.n > 45) B('главная', 'запросов до события load ' + h.n + ' (не больше 45)');
        if (h.early || h.hit.length) B('главная', 'поздние части понадобились до простоя: ' + (h.hit.join(', ') || h.early + ' файлов') + ' — этому модулю место в основных связках (LATE_* в tools/site-build.js)'); }
      if (late.length) B('собранная копия ' + r, 'скрипты пришли после события load: ' + late.slice(0, 3).join(', '));
      if (r === '#/') { /* покой (new/still.js): через 4 с без действий украшения замирают, при движении мыши продолжаются */
        const run = () => b.page.evaluate(() => document.getAnimations().filter(x => x.playState === 'running' && x.animationName && x.effect.getTiming().iterations === Infinity).map(x => x.animationName));
        if (!(await b.page.waitForFunction(() => window.STILL && STILL.on, null, { timeout: 9000 }).then(() => true).catch(() => false))) B('покой', 'не наступил');
        await b.page.waitForTimeout(300); const n0 = await run(); if (n0.length) B('покой', 'не замерли: ' + n0.join(', '));
        await b.page.mouse.move(300, 300); await b.page.waitForTimeout(300); if (!(await run()).length) B('покой', 'украшения не ожили после движения мыши'); }
      await a.ctx.close(); await b.ctx.close();
    };
    await Promise.all([0, 1].map(async () => { while (todo.length) await one(todo.shift()); }));
  } finally { await br.close(); srv.close(); fs.rmSync(T, { force: true }); fs.rmSync(TB, { recursive: true, force: true }); }
  return bad;
}
if (require.main === module) run().then(b => { b.forEach(x => console.log('✗ ' + x)); console.log(b.length ? b.length + ' замечаний' : 'Загрузка и сборка витрины: замечаний нет'); process.exit(b.length ? 1 : 0); })
  .catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
