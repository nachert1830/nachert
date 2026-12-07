/* ═══════════ Скорость копии /new/ на слабом телефоне (эмуляция) ═══════════
   iPhone 13 в Playwright + замедление процессора ×4 (CDP Emulation.setCPUThrottlingRate) — грубая модель недорогого Android.
   Меряет: главная — DOMContentLoaded, «интерактивна» (строка вопроса и Мармелад готовы: есть .sr-in и холст желе отрисован),
   кадры желе за 4 с (requestAnimationFrame; цель — 60 к/с), долгие задачи (> 50 мс) в эти 4 с.
   Эмуляция — не настоящий телефон: числа для сравнения «до / после», а не обещание.
   node tests/perf.js [--rate=4] */
const http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const arg = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : null; };
async function run() {
  const rate = +arg('rate') || 4;
  const srv = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const p = path.join(ROOT, f);
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
  await new Promise(res => srv.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + srv.address().port;
  const { chromium, devices } = require('playwright'), br = await chromium.launch(); const out = {};
  try {
    const ctx = await br.newContext(devices['iPhone 13']);
    await ctx.route(u => !u.href.startsWith(base), r => r.abort());
    await ctx.addInitScript(() => { try { localStorage.setItem('nch-preview-ok', '1'); localStorage.setItem('nch_consent', '1'); } catch (e) {}
      window.__lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(e.duration))).observe({ type: 'longtask', buffered: true }); } catch (e) {} });
    const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
    await page.goto(base + '/new/', { waitUntil: 'load' }); await page.waitForTimeout(800);   /* прогрев кэша — как повторный заход */
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await page.goto(base + '/new/', { waitUntil: 'commit' }); const t0 = Date.now();
    await page.waitForFunction(() => { const i = document.querySelector('.sr-in'), c = document.querySelector('canvas'); return !!(i && c && c.width > 0 && window.AGENT && window.BRAIN); }, null, { timeout: 30000 });
    out.interactive = Date.now() - t0;
    out.dcl = await page.evaluate(() => Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd));
    await page.waitForTimeout(1000);
    const r = await page.evaluate(() => new Promise(res => { const lt0 = window.__lt.length; let n = 0, worst = 0, last = performance.now(); const t0 = last;
      const f = now => { n++; worst = Math.max(worst, now - last); last = now; if (now - t0 < 4000) requestAnimationFrame(f); else res({ fps: Math.round(n / ((now - t0) / 1000) * 10) / 10, worst: Math.round(worst), long: window.__lt.slice(lt0).filter(d => d > 50).length }); };
      requestAnimationFrame(f); }));
    Object.assign(out, r);
    await ctx.close();
  } finally { await br.close(); srv.close(); }
  console.log('Скорость (iPhone 13, процессор ×' + rate + '): главная интерактивна через ' + out.interactive + ' мс (DOMContentLoaded ' + out.dcl + ' мс) · желе ' + out.fps + ' к/с, худший кадр ' + out.worst + ' мс, долгих задач ' + out.long);
  return out;
}
if (require.main === module) run().catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
