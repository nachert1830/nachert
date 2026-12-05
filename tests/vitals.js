/* ═══════════ Замер скорости опубликованной сборки на «слабом телефоне» ═══════════
   Что делает: собирает сайт так же, как .github/workflows/pages.yml (копия без server/docs/tests/tools → tools/site-build.js),
   раздаёт его локальным сервером как GitHub Pages (gzip, Cache-Control: max-age=600), открывает в Chromium с эмуляцией
   Pixel 5, сети 1,6 Мбит/с + 150 мс и процессора ×4 и меряет:
     LCP  — когда показан самый крупный элемент первого экрана;
     TBT  — сколько главный поток был занят «долгими задачами» сверх 50 мс (от первой отрисовки до затишья 5 с, не дольше 30 с);
     CLS  — сдвиги вёрстки при загрузке;
     КБ / запросов — сколько скачано по сети (в сжатом виде) и сколько запросов.
   Первый заход — чистый браузер; повторный — тот же браузер через 2 с (HTTP-кэш, service worker).
   Сторонние адреса (Метрика, GA, GoatCounter) обрываются — их скорость от нас не зависит, а в замере они дают шум.
   Числа эмуляции — для сравнения «было → стало», не обещание для настоящего телефона.

   node tests/vitals.js [--pages=home,rk3] [--runs=1] [--site=папка готовой сборки] [--json=файл] [--rate=4] */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), os = require('os'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const arg = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : null; };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const PAGES = { home: '/new/', rk3: '/new/#/ng/rk3', dz: '/new/#/dz', tet: '/new/#/tet' };

function build(o = {}) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'nch-site-'));
  execSync(`tar --exclude=./server --exclude=./.github --exclude=./node_modules --exclude=./.git --exclude=./_site \
    --exclude=./docs --exclude=./tests --exclude=./tools --exclude=./lk/tests --exclude=./lk/tools \
    --exclude=./README.md --exclude=./eyes-eval.json --exclude=./ceo-deploy.yml -cf - . | tar -xf - -C ${out}`, { cwd: ROOT, stdio: 'inherit', shell: '/bin/bash' });
  execSync(`node ${path.join(ROOT, 'tools', 'site-build.js')} ${out}`, { cwd: ROOT, stdio: 'ignore', env: Object.assign({}, process.env, o.critical === false ? { NO_CRITICAL: '1' } : {}) });
  return out;
}

/* как GitHub Pages: gzip для текста, кэш 10 минут, ETag/304 */
function serve(site) {
  const gzCache = new Map();
  const srv = http.createServer((q, r) => {
    let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html';
    let p = path.join(site, f);
    if (!p.startsWith(site)) { r.writeHead(403); return r.end(); }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) { r.writeHead(301, { location: f + '/' }); return r.end(); }
    if (!fs.existsSync(p)) { r.writeHead(404, { 'content-type': 'text/html' }); return r.end('404'); }
    const st = fs.statSync(p), etag = '"' + st.size.toString(16) + '-' + st.mtimeMs.toString(16) + '"';
    const type = TYPES[path.extname(p)] || 'application/octet-stream';
    const h = { 'content-type': type, 'cache-control': 'max-age=600', etag, 'last-modified': st.mtime.toUTCString(), vary: 'Accept-Encoding' };
    if (q.headers['if-none-match'] === etag) { r.writeHead(304, h); return r.end(); }
    let body = fs.readFileSync(p);
    if (/text|javascript|json|svg|manifest/.test(type) && /gzip/.test(q.headers['accept-encoding'] || '')) {
      if (!gzCache.has(p + etag)) gzCache.set(p + etag, zlib.gzipSync(body, { level: 6 }));
      body = gzCache.get(p + etag); h['content-encoding'] = 'gzip';
    }
    h['content-length'] = body.length; r.writeHead(200, h); r.end(q.method === 'HEAD' ? undefined : body);
  });
  return new Promise(res => srv.listen(0, '127.0.0.1', () => res(srv)));
}

const OBS = () => {
  window.__v = { lcp: 0, cls: 0, fcp: 0, lt: [] };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) { window.__v.lcp = e.startTime; const n = e.element; window.__v.lcpEl = n ? n.tagName.toLowerCase() + '.' + String(n.className).split(' ')[0] + ' «' + (n.textContent || '').trim().slice(0, 30) + '»' : e.url; } }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch (e) {}
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) { window.__v.cls += e.value;
    if (e.value > 0.002) (window.__v.shifts = window.__v.shifts || []).push(Math.round(e.startTime) + 'мс ' + e.value.toFixed(3) + ' ' + e.sources.map(x => { const n = x.node && (x.node.nodeType === 1 ? x.node : x.node.parentElement); return n ? n.tagName.toLowerCase() + '.' + String(n.className).split(' ')[0] : '?'; }).join(',')); } }).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__v.fcp = e.startTime; }).observe({ type: 'paint', buffered: true }); } catch (e) {}
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__v.lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
};

async function visit(ctx, url, rate) {
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  let bytes = 0, reqs = 0; const seen = new Set();
  cdp.on('Network.requestWillBeSent', e => { if (/^https?:\/\/127\.0\.0\.1[:/]/.test(e.request.url) && !seen.has(e.requestId)) { seen.add(e.requestId); reqs++; } });   /* только сам сайт: сторонние запросы в замере обрываются */
  cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength || 0; });
  const errors = []; page.on('pageerror', e => errors.push(String(e.message).slice(0, 160)));
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  /* ждём затишья: 5 с без долгих задач (не дольше 30 с после load) */
  const t0 = Date.now(); let lastN = -1, quietSince = Date.now();
  while (Date.now() - t0 < 30000) {
    await page.waitForTimeout(500);
    const n = await page.evaluate(() => window.__v.lt.length);
    if (n !== lastN) { lastN = n; quietSince = Date.now(); } else if (Date.now() - quietSince > 5000) break;
  }
  const v = await page.evaluate(() => {
    const fcp = window.__v.fcp || 0, nav = performance.getEntriesByType('navigation')[0];
    const tbt = window.__v.lt.filter(([s]) => s >= fcp).reduce((a, [, d]) => a + Math.max(0, d - 50), 0);
    return { lcpEl: window.__v.lcpEl || '', shifts: window.__v.shifts || [], lcp: Math.round(window.__v.lcp), fcp: Math.round(fcp), cls: +window.__v.cls.toFixed(3), tbt: Math.round(tbt), dcl: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd) };
  });
  await page.close();
  return Object.assign(v, { kb: Math.round(bytes / 1024), reqs, errors });
}

async function run() {
  const rate = +arg('rate') || 4, runs = +arg('runs') || 1;
  const names = (arg('pages') || 'home,rk3').split(',');
  const site = arg('site') ? path.resolve(arg('site')) : build();
  const srv = await serve(site), base = 'http://127.0.0.1:' + srv.address().port;
  const { chromium, devices } = require('playwright'); const br = await chromium.launch();
  const res = {};
  try {
    for (const name of names) {
      const acc = { first: [], repeat: [] };
      for (let i = 0; i < runs; i++) {
        const ctx = await br.newContext(devices['Pixel 5']);
        await ctx.route(u => !u.href.startsWith(base) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), r => r.abort());
        await ctx.addInitScript(OBS);
        acc.first.push(await visit(ctx, base + PAGES[name], rate));
        await new Promise(r => setTimeout(r, 2000));
        acc.repeat.push(await visit(ctx, base + PAGES[name], rate));
        await ctx.close();
      }
      const med = a => { const o = {}; for (const k of ['lcp', 'fcp', 'tbt', 'cls', 'kb', 'reqs', 'dcl', 'load']) { const s = a.map(x => x[k]).sort((x, y) => x - y); o[k] = s[s.length >> 1]; } o.errors = [...new Set(a.flatMap(x => x.errors))]; return o; };
      res[name] = { first: med(acc.first), repeat: med(acc.repeat) };
      for (const w of ['first', 'repeat']) {
        const r = res[name][w];
        console.log(`${name.padEnd(4)} ${w === 'first' ? 'первый  ' : 'повторный'}  LCP ${(r.lcp / 1000).toFixed(1)} с · FCP ${(r.fcp / 1000).toFixed(1)} с · TBT ${(r.tbt / 1000).toFixed(2)} с · CLS ${r.cls} · ${r.kb} КБ · ${r.reqs} запросов` + (r.errors.length ? ' · ошибки JS: ' + r.errors.join(' | ') : ''));
        if (process.argv.includes('--debug')) acc[w].forEach((x, i) => console.log('   прогон ' + (i + 1) + ': CLS ' + x.cls + ' LCP ' + x.lcp + ' ' + x.lcpEl + (x.shifts.length ? ' · сдвиги: ' + x.shifts.join(' | ') : '')));
      }
    }
  } finally { await br.close(); srv.close(); if (!arg('site')) fs.rmSync(site, { recursive: true, force: true }); }
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(res, null, 1));
  return res;
}
if (require.main === module) run().catch(e => { console.error(e); process.exit(1); });
module.exports = { run, build, serve };
