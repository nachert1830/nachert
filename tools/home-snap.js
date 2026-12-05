/* Встроенный снимок главной для мгновенного первого показа нового посетителя (07.12, скорость): рисует главную гостя настоящим
   кодом (тот же HOMESNAP.data(), что пишет снимок в localStorage) и вписывает разметку в new/index.html между
   <!--homesnap--> и <!--/homesnap-->. Запускать после правок главной (viewHome, homeNews, нижнее меню, поиск):
   tests/new-copy.js проверяет, что снимок совпадает с живой главной.
   node tools/home-snap.js */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), F = path.join(ROOT, 'new', 'index.html');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
/* гостевая главная на телефоне: без входа, без сети наружу; число просмотров — из views.json сайта */
async function grab(base, page) {
  await page.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('nch2_ck', 'n'); if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {}); } catch (e) {} });
  await page.goto(base + 'new/#/'); await page.waitForFunction(() => window.HOMESNAP && document.getElementById('v8h') && !document.getElementById('view').dataset.snap, null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  return page.evaluate(() => window.HOMESNAP.data());
}
const markup = d => '<div data-p="v">' + d.v.replace(/\n\s+/g, '\n') + '</div><nav data-p="b">' + d.b + '</nav><nav data-p="n">' + d.n + '</nav>';
async function run(write) {
  const srv = await new Promise(res => { const s = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const p = path.join(ROOT, f);
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p)); }).listen(0, '127.0.0.1', () => res(s)); });
  const base = 'http://127.0.0.1:' + srv.address().port + '/', { chromium, devices } = require('playwright'), br = await chromium.launch();
  try {
    const ctx = await br.newContext(devices['Pixel 5']); await ctx.route(u => !u.href.startsWith(base), r => r.abort());
    const d = await grab(base, await ctx.newPage()); if (!d || !/bh-news/.test(d.v)) throw new Error('главная не нарисовалась');
    const h = markup(d);
    if (write) { const s = fs.readFileSync(F, 'utf8'); if (!/<!--homesnap-->[\s\S]*?<!--\/homesnap-->/.test(s)) throw new Error('нет места для снимка в new/index.html');
      fs.writeFileSync(F, s.replace(/<!--homesnap-->[\s\S]*?<!--\/homesnap-->/, () => '<!--homesnap-->' + h + '<!--/homesnap-->')); console.log('снимок главной: ' + h.length + ' знаков → new/index.html'); }
    return h;
  } finally { await br.close(); srv.close(); }
}
if (require.main === module) run(true).catch(e => { console.error(e); process.exit(1); });
module.exports = { run, grab, markup };
