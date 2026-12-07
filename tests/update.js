/* ═══════════ Обновление сайта без инструкций (sw.js + new/index.html, 07.12) ═══════════
   Телефон (iPhone 13). Сайт отдаётся с 127.0.0.1 (service worker работает). В страницу /new/ сервер вставляет пустой скрипт-метку
   upd-probe.js?v=N; «выложить новую версию» — поднять N.
   SITE=<папка> — проверить собранный сайт (tools/site-build.js), иначе — исходники.
   1. Первый заход — service worker взял страницу.
   2. Новая версия выложена; повторный заход показывает копию (старую), и страница сама перезагружается на новую — без действий человека.
   3. Если человек уже нажал на экран, перезагрузки нет; она случается при возврате в приложение (visibilitychange).
   4. То же, но человек перешёл на другой экран сайта — новая версия открывается сразу на этом экране.
   node tests/update.js */
const http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
async function run() {
  const bad = [], B = (rule, msg) => bad.push({ name: 'Обновление сайта', rule, msg: String(msg === undefined ? '' : msg).slice(0, 200) });
  let ver = 0; const html = fs.readFileSync(path.join(ROOT, 'new/index.html'), 'utf8');
  if (html.lastIndexOf('</body>') < 0) throw new Error('нет </body> в new/index.html');
  const page0 = () => { const i = html.lastIndexOf('</body>'); return html.slice(0, i) + '<script src="upd-probe.js?v=' + ver + '" defer></script>' + html.slice(i); };
  const srv = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html';
    if (f === '/new/upd-probe.js') { r.writeHead(200, { 'content-type': TYPES['.js'] }); return r.end(''); }
    if (f === '/new/index.html') { r.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-cache' }); return r.end(page0()); }
    const p = path.join(ROOT, f);
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
  await new Promise(res => srv.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + srv.address().port;
  const { chromium, devices } = require('playwright'), br = await chromium.launch();
  const probe = p => p.evaluate(() => (document.querySelector('script[src^="upd-probe.js"]') || { getAttribute: () => '' }).getAttribute('src'));
  try {
    const ctx = await br.newContext(devices['iPhone 13']);
    await ctx.route(u => !u.href.startsWith(base), r => r.abort());
    await ctx.addInitScript(() => { try { localStorage.setItem('nch-preview-ok', '1'); localStorage.setItem('nch2_ck', 'n'); } catch (e) {} });
    const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(base + '/new/#/ig5', { waitUntil: 'load' });
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 }).catch(() => null);
    if (!(await page.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller)))) { await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 }).catch(() => B('service worker не взял страницу')); }
    await page.waitForTimeout(1500);
    /* 2. новая версия; заход без касаний — сама перезагрузка */
    ver = 1; const want1 = 'upd-probe.js?v=' + ver;
    await page.goto('about:blank'); await page.goto(base + '/new/#/ig5', { waitUntil: 'load' });
    const got1 = await page.waitForFunction(w => (((document.querySelector('script[src^="upd-probe.js"]') || { getAttribute: () => '' }).getAttribute('src')) || '').indexOf(w) >= 0, want1, { timeout: 15000 }).then(() => true).catch(() => false);
    if (!got1) B('новая версия не пришла сама после захода', await probe(page).catch(() => '?'));
    if (!/#\/ig5$/.test(page.url())) B('после обновления потерялось место на сайте', page.url());
    /* 3. новая версия, но человек сразу нажал — без перезагрузки; возврат в приложение — обновление */
    await page.evaluate(() => sessionStorage.removeItem('nch_upd'));   /* защита «не чаще раза в минуту» — между шагами снимается */
    ver = 2; const want2 = 'upd-probe.js?v=' + ver;
    await page.goto('about:blank'); await page.goto(base + '/new/#/ig5', { waitUntil: 'commit' });
    await page.waitForFunction(() => document.readyState !== 'loading', null, { timeout: 15000 });
    await page.mouse.click(5, 300);
    await page.waitForTimeout(17000);
    if ((await probe(page)).indexOf(want2) >= 0) B('перезагрузка случилась, хотя человек уже нажал на экран');
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
    const got2 = await page.waitForFunction(w => (((document.querySelector('script[src^="upd-probe.js"]') || { getAttribute: () => '' }).getAttribute('src')) || '').indexOf(w) >= 0, want2, { timeout: 15000 }).then(() => true).catch(() => false);
    if (!got2) B('при возврате в приложение новая версия не пришла', await probe(page).catch(() => '?'));
    /* 4. переход по сайту */
    await page.evaluate(() => sessionStorage.removeItem('nch_upd'));
    ver = 3; const want3 = 'upd-probe.js?v=' + ver;
    await page.goto('about:blank'); await page.goto(base + '/new/#/ig5', { waitUntil: 'commit' });
    await page.waitForFunction(() => document.readyState !== 'loading', null, { timeout: 15000 });
    await page.mouse.click(5, 300); await page.waitForTimeout(17000);
    await page.evaluate(() => { location.hash = '#/ig5/7'; });
    const got3 = await page.waitForFunction(w => (((document.querySelector('script[src^="upd-probe.js"]') || { getAttribute: () => '' }).getAttribute('src')) || '').indexOf(w) >= 0, want3, { timeout: 15000 }).then(() => true).catch(() => false);
    if (!got3) B('при переходе по сайту новая версия не пришла', await probe(page).catch(() => '?'));
    else if (!/#\/ig5\/7$/.test(page.url())) B('после обновления открылся не тот экран', page.url());
    if (errs.length) B('ошибки JS', errs.slice(0, 3).join(' | '));
    await ctx.close();
  } finally { await br.close(); srv.close(); }
  return bad;
}
if (require.main === module) run().then(bad => { bad.forEach(x => console.log('✖ ' + x.rule + (x.msg ? ' — ' + x.msg : '')));
  console.log(bad.length ? 'Обновление сайта: замечаний ' + bad.length : 'Обновление сайта: ошибок нет'); if (bad.length) process.exitCode = 1; }).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
