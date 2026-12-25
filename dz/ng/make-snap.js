/* ═══════════ ДЗ №1–5 · снимки первого шага вариантов (25.12, скорость) ═══════════
   Страница варианта (#/ng4/9) сразу показывает готовый первый экран — условие и чертёж «дано», — пока докачивается код
   сайта (≈ 1,6 МБ) и считается решение; затем приложение рисует тот же экран заново, уже живой. Снимок — разметка #view
   настоящей страницы на телефоне: dz/ng/snap/ng4-9.html, грузится только нужный (скрипты со словом DZSNAP в new/index.html).
     node dz/ng/make-snap.js            — переснять все варианты (после правок данных, чертежей «дано», плеера или шапки ДЗ)
     node dz/ng/make-snap.js --check    — только сверить с живой страницей; разошлось — код выхода 1
     … --only=ng4/9,ng1/3               — отдельные варианты
   Сверка нескольких вариантов входит в проверку сайта: блок dzvar в tests/run.js. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..'), DIR = path.join(__dirname, 'snap');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const file = id => path.join(DIR, id.replace('/', '-') + '.html');
const serve = () => new Promise(ok => { const s = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const p = path.join(ROOT, f);
  if (!p.startsWith(ROOT) || p.startsWith(DIR) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }   /* сам снимок не отдаём: снимается живая страница */
  r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p)); }).listen(0, '127.0.0.1', () => ok(s)); });
/* разметка без отступов; скрытое пояснение и служебные id не меняются */
const clean = h => h.replace(/>\s*\n\s*/g, '>').replace(/\n\s*</g, '<').trim() + '\n';
/* для сверки: размеры, которые плеер подбирает под экран, — не содержание */
const norm = h => clean(h).replace(/--lf: ?[\d.]+px;?/g, '').replace(/(class="pl-side") style="[^"]*"/g, '$1').replace(/\s+/g, ' ');

async function run({ check = false, only = null, jobs = 3 } = {}) {
  const srv = await serve(), base = 'http://127.0.0.1:' + srv.address().port, { chromium, devices } = require('playwright'), br = await chromium.launch(), diff = []; let bytes = 0;
  try {
    const open = async () => { const ctx = await br.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, serviceWorkers: 'block', reducedMotion: 'reduce' });
      await ctx.route(u => !u.href.startsWith(base) && !/^(data|blob):/.test(u.href), r => r.abort());
      await ctx.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('nch2_ck', 'n'); } catch (e) {} });
      const p = await ctx.newPage(); await p.goto(base + '/new/#/dz'); await p.waitForFunction(() => window.DZR && DZR.get('ng5') && document.getElementById('view').children.length, null, { timeout: 30000 });
      await p.evaluate(() => Promise.all([...document.fonts].map(f => f.load().catch(() => 0))));   /* подписи раскладываются по их ширине — шрифт чертежа должен быть уже загружен */
      return p; };
    const pages = await Promise.all(Array.from({ length: jobs }, open));
    const ids = only || await pages[0].evaluate(() => DZR.list('ng').flatMap(d => DZR.numbers(d.id).map(n => d.id + '/' + n)));
    if (!check) fs.mkdirSync(DIR, { recursive: true });
    let i = 0;
    await Promise.all(pages.map(async p => { while (i < ids.length) { const id = ids[i++];
      const h = await p.evaluate(async id => { const wait = ms => new Promise(r => setTimeout(r, ms)), v = document.getElementById('view');
        localStorage.removeItem('plpos'); location.hash = '#/' + id; const lbl = id.split('/')[1];
        for (let k = 0; k < 400; k++) { await wait(25); if (location.hash === '#/' + id && v.querySelector('#dzPl .pl-paper svg') && (v.querySelector('.dzx-tn') || {}).textContent === 'вариант ' + lbl) break; }
        /* плеер подгоняет размеры в ближайших кадрах — ждём, пока разметка перестанет меняться */
        let a = '', same = 0; for (let k = 0; k < 80 && same < 6; k++) { await wait(40); const b = v.innerHTML; same = b === a ? same + 1 : 0; a = b; }
        return v.querySelector('#dzPl .pl-paper svg') ? a : ''; }, id);
      if (!h) { diff.push(id + ' — страница не нарисовалась'); continue; }
      bytes += Buffer.byteLength(clean(h));
      if (check) { const old = fs.existsSync(file(id)) ? fs.readFileSync(file(id), 'utf8') : ''; if (norm(old) !== norm(h)) diff.push(id + (old ? ' — снимок разошёлся со страницей' : ' — нет снимка')); }
      else fs.writeFileSync(file(id), clean(h)); } }));
    return { n: ids.length, bytes, diff };
  } finally { await br.close(); srv.close(); }
}
if (require.main === module) { const o = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
  run({ check: process.argv.includes('--check'), only: o ? o.split(',') : null }).then(r => {
    console.log('снимки вариантов ДЗ: ' + r.n + ', ' + Math.round(r.bytes / 1024) + ' КБ' + (r.diff.length ? '\n  ' + r.diff.join('\n  ') + '\nпереснять: node dz/ng/make-snap.js' : ''));
    process.exit(r.diff.length ? 1 : 0); }).catch(e => { console.error(e); process.exit(1); }); }
module.exports = { run };
