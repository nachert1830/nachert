/* ═══════════ Обход копии /new/: все маршруты, телефон и компьютер ═══════════
   Открывает главную, собирает все внутренние ссылки «#/…» (в ширину: меню, главные предметов, методички, колода, тетради, РК,
   подготовка, разбор вариантов), открывает каждую на телефоне (iPhone 13) и на компьютере (1366×900) и записывает:
   ошибки JS (pageerror, console.error), запросы к своим файлам с ответом 404, горизонтальную прокрутку, пустой экран
   (в #view нет ни текста, ни картинки). Сеть наружу закрыта, API кабинета отвечает 401 (гость) — как в tests/new-copy.js.
   Сверх ссылок — обязательный список (все ДЗ и по два варианта каждого, тетради, страницы агента).
   node tests/crawl.js [--max=400] [--dev=phone|desktop] [--json=файл]  → «Обход /new/: N адресов × 2, замечаний: M» */
const http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const arg = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=').slice(1).join('=') : null; };
/* обязательные адреса: ДЗ (методичка и два варианта), тетради, агент */
const MUST = ['#/', '#/dz', '#/ng', '#/ig', '#/rk', '#/prep', '#/method', '#/about', '#/ask', '#/honesty', '#/teach', '#/offline', '#/ng/tasks', '#/ig/wb', '#/ng/learn',
  ...['ng1', 'ng2', 'ng3', 'ng4', 'ng5', 'ig3', 'ig4', 'ig5', 'ig6'].flatMap(d => ['#/' + d, '#/' + d + '/7', '#/' + d + '/13']),
  '#/ng4/how', '#/ng4/faq', '#/ng/tasks/47', '#/ng/tasks/70', '#/ig/wb/7', '#/ig/wb/9'];
/* адреса, которые не обходим: внешние разделы и служебные (кабинет, вход, печать) */
const SKIP = /^#\/(me|live\/show|author)(\/|$)|^#e3=/;
async function run() {
  const MAX = +arg('max') || 400, onlyDev = arg('dev');
  const srv = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const p = path.join(ROOT, f);
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
  await new Promise(res => srv.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + srv.address().port;
  const { chromium, devices } = require('playwright'), br = await chromium.launch();
  const found = [], seen = new Set(), report = { date: new Date().toISOString(), routes: [], issues: [] };
  const add = (dev, hash, kind, msg) => { found.push({ dev, hash, kind, msg: String(msg).slice(0, 300) }); };
  try {
    const DEVS = [{ name: 'телефон', key: 'phone', o: devices['iPhone 13'] }, { name: 'компьютер', key: 'desktop', o: { viewport: { width: 1366, height: 900 } } }].filter(d => !onlyDev || d.key === onlyDev);
    let routes = null;
    for (const dev of DEVS) {
      const ctx = await br.newContext(dev.o);
      await ctx.route(u => !u.href.startsWith(base), r => /apigw\.yandexcloud\.net/.test(r.request().url())
        ? r.fulfill({ status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"error":"нужен вход"}' }) : r.abort());
      await ctx.addInitScript(() => { try { localStorage.setItem('nch-preview-ok', '1'); localStorage.setItem('nch_consent', '1'); } catch (e) {} });
      const page = await ctx.newPage(); let cur = '';
      page.on('pageerror', e => add(dev.name, cur, 'js', e.message));
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|401|CORS|Access-Control/.test(m.text())) add(dev.name, cur, 'console', m.text()); });
      page.on('response', r => { const u = r.url(); if (u.startsWith(base) && r.status() === 404) add(dev.name, cur, '404', u.replace(base, '')); });
      await page.goto(base + '/new/', { waitUntil: 'load' }); await page.waitForTimeout(1200);
      const links = async () => page.evaluate(() => [...document.querySelectorAll('a[href^="#/"]')].map(a => a.getAttribute('href').replace(/\?.*$/, '')));
      /* список адресов собирает первый прибор (в ширину), второй идёт по тому же списку */
      if (!routes) { const q = MUST.slice(); routes = [];
        while (q.length && routes.length < MAX) { const h = q.shift(); if (seen.has(h) || SKIP.test(h)) continue; seen.add(h); routes.push(h); cur = h;
          try { await page.goto(base + '/new/' + h, { waitUntil: 'load' }); await page.waitForTimeout(900); await check(page, dev, h); (await links()).forEach(x => { if (!seen.has(x) && !SKIP.test(x)) q.push(x); }); }
          catch (e) { add(dev.name, h, 'open', e.message); } } }
      else for (const h of routes) { cur = h; try { await page.goto(base + '/new/' + h, { waitUntil: 'load' }); await page.waitForTimeout(900); await check(page, dev, h); } catch (e) { add(dev.name, h, 'open', e.message); } }
      await ctx.close();
    }
    report.routes = routes;
    async function check(page, dev, h) {
      const r = await page.evaluate(() => { const v = document.getElementById('view'); const txt = v ? v.innerText.trim().length : 0, pic = v ? v.querySelectorAll('svg,canvas,img').length : 0;
        const deck = !!document.querySelector('#nd-stage'), home = document.body.dataset.subj === 'home';
        const err = v && /Страница не открылась/.test(v.innerText);
        return { w: document.documentElement.scrollWidth - innerWidth, txt, pic, deck, home, err }; });
      if (r.w > 1) add(dev.name, h, 'scroll-x', r.w + ' px');
      if (r.err) add(dev.name, h, 'render', 'Страница не открылась');
      if (!r.deck && !r.home && r.txt < 30 && !r.pic) add(dev.name, h, 'empty', 'текста ' + r.txt + ', картинок ' + r.pic);
    }
  } finally { await br.close(); srv.close(); }
  /* одинаковые ошибки на многих адресах — одной строкой */
  const g = new Map(); found.forEach(f => { const k = f.dev + '|' + f.kind + '|' + f.msg; if (!g.has(k)) g.set(k, Object.assign({ at: [] }, f)); g.get(k).at.push(f.hash); });
  report.issues = [...g.values()].map(x => ({ dev: x.dev, kind: x.kind, msg: x.msg, n: x.at.length, at: x.at.slice(0, 8) }));
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(report, null, 1));
  console.log('Обход /new/: адресов ' + report.routes.length + ' × ' + (onlyDev ? 1 : 2) + ', замечаний: ' + report.issues.length);
  report.issues.forEach(x => console.log(' · ' + x.dev + ' · ' + x.kind + ' · ' + x.msg + ' — ' + x.n + ' адр.: ' + x.at.join(' ')));
  process.exitCode = report.issues.length ? 1 : 0;
}
if (require.main === module) run().catch(e => { console.error(e); process.exit(1); });
module.exports = { run, MUST };
