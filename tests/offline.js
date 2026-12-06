/* ═══════════ Показ без сети (копия /new/, #/offline) ═══════════
   Телефон (iPhone 13). Сайт отдаётся с 127.0.0.1 — service worker (../sw.js) регистрируется (на localhost он выключен).
   1. Открыть #/offline, дождаться service worker, нажать «Сохранить для показа без сети», дождаться «Готово».
   2. Отключить сеть (context.setOffline) и открыть экраны сценария показа: главная, страница ДЗ №5 (путь и решение), разбор ng5/7 с Мармеладом,
      3D по команде, витрина #/honesty. Ни одной ошибки JS, всё на месте.
   3. Прогрев не потратил момент «сначала попробуй» (mm_tryoff пуст).
   node tests/offline.js */
const http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
async function run() {
  const bad = [], B = (r, m) => bad.push(r + (m ? ' — ' + String(m).slice(0, 200) : ''));
  const srv = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const p = path.join(ROOT, f);
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
  await new Promise(res => srv.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + srv.address().port;
  const { chromium, devices } = require('playwright'), br = await chromium.launch();
  try {
    const ctx = await br.newContext(devices['iPhone 13']);
    await ctx.route(u => !u.href.startsWith(base), r => r.abort());
    await ctx.addInitScript(() => { try { localStorage.setItem('nch-preview-ok', '1');localStorage.setItem('nch_consent', '1'); } catch (e) {} });
    const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(base + '/new/#/offline', { waitUntil: 'load' });
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => null);
    if (!(await page.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller)))) { await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => B('service worker не взял страницу')); }
    await page.evaluate(() => { dzSetVar(7); localStorage.removeItem('mm_tryoff'); const n = document.querySelector('.ckn [data-ck="n"]'); if (n) n.click(); });
    await page.click('#ofGo');
    if (!(await page.waitForFunction(() => /Готово/.test((document.querySelector('#ofLog') || {}).textContent || ''), null, { timeout: 180000 }).then(() => true).catch(() => false))) B('прогрев не дошёл до «Готово»');
    console.log('Прогрев: ' + await page.evaluate(() => document.querySelector('#ofLog').textContent));
    const off = await page.evaluate(() => localStorage.getItem('mm_tryoff')); if (off && off !== '{}') B('прогрев потратил «сначала попробуй»', off);
    await ctx.setOffline(true);
    const go = async (h, w) => { await page.goto(base + '/new/' + h, { waitUntil: 'load' }).catch(e => B('без сети не открылось ' + h, e.message)); await page.waitForTimeout(w || 1800); };
    await go('');
    if (!(await page.locator('canvas').count())) B('без сети: главная без Мармелада');
    /* страница ДЗ после редизайна 01.12: «Коротко о главном» и «Пройти подготовку» вместо тропы навыков */
    await go('#/ng5'); if (!(await page.evaluate(() => /ДЗ №5/.test(document.body.innerText) && /подготов/i.test(document.body.innerText)))) B('без сети: страница ДЗ №5 не открылась');
    await go('#/ng5/7', 2600);
    { const r = await page.evaluate(async () => { const b = document.querySelector('.rk3t-fab'); if (!b || !window.LUKA || !LUKA.here()) return { lk: false };   /* 06.12: один Наставник — звезда .rk3t-fab */
        LUKA.close(true); b.click(); await new Promise(f => setTimeout(f, 300)); LUKA.ask('вид сверху'); await new Promise(f => setTimeout(f, 1800));
        const s = window.TASK3D ? TASK3D.state() : { open: false }; return { lk: true, open: s.open, pit: s.pit }; });
      if (!r.lk) B('без сети: в разборе нет Мармелада'); else if (!r.open || Math.abs(r.pit - Math.PI / 2) > 0.05) B('без сети: 3D по команде не открылось', JSON.stringify(r)); }
    await page.evaluate(() => window.TASK3D && TASK3D.close());
    await go('#/honesty', 2500); { const n = await page.evaluate(() => document.querySelectorAll('.hns-ok').length); if (n < 5) B('без сети: витрина без примеров', n); }
    if (errs.length) B('ошибки JS', errs.slice(0, 3).join(' | '));
    await ctx.close();
  } finally { await br.close(); srv.close(); }
  if (bad.length) { bad.forEach(x => console.log('✖ ' + x)); console.log('Показ без сети: замечаний ' + bad.length); process.exitCode = 1; }
  else console.log('Показ без сети: ошибок нет');
}
if (require.main === module) run().catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
