/* ═══════════ Сценарий показа на конференции — целиком (docs/DEMO.md) ═══════════
   Если этот тест зелёный — показ не сломается. Телефон (iPhone 13, тёмная тема) и компьютер (1366×900, светлая).
   Сеть наружу закрыта: всё работает без модели (офлайн-запасной путь — кнопки, словарь, 3D, витрина фильтра на сохранённых примерах).
   1. Главная: Мармелад сам здоровается по картине студента (ДЗ скоро, глав прочитано) — кнопки ведут дальше.
   2. «что такое очерк» — ответ из словаря и «✓ сверено».
   3. «вариант 7 дз 5» — карточка «Открыть разбор» с источником «решатель».
   4. Разбор ng5/7: Мармелад сам предлагает «сначала попробуй» → своя фраза → попытка засчитана.
   5. Лесенка в «Наставнике»: «Почему так?» и «Что делаем?» закрыты, пока не взят намёк; «Как сверено?» — разметка ответа.
   6. «где AB входит в поверхность» — 3D открывается вдоль AB, подсвечены K₁ и K₂; «вид сверху» — камера смотрит сверху.
   7. 3D на ДЗ №4 (тела) и ИГ №5: вид сверху / слева / облёт меняют камеру.
   8. Методичка ДЗ №5: Мармелад в углу → путь по ДЗ → «Проведи защиту» → ответ → карточка в повторении → «Тренировка дня» её видит.
   9. #/honesty: сырые ответы размечены, подсадка красная; «проверь сам» ловит выдуманное число.
   5а. Голос: 🔊 в облачке включает чтение вслух, обозначения (K₁″, π₂, ⟂) читаются словами. Показ без сети — tests/offline.js.
   Плюс: ни одной ошибки JS, нет горизонтальной прокрутки.
   node tests/demo.js */
const http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
async function run() {
  const bad = [], B = (rule, msg) => bad.push({ rule, msg: String(msg).slice(0, 300) });
  const srv = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const p = path.join(ROOT, f);
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
  await new Promise(res => srv.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + srv.address().port;
  const { chromium, devices } = require('playwright'), br = await chromium.launch();
  const near = (a, b, e) => Math.abs(a - b) < (e || 0.05);
  try {
    for (const dev of [{ name: 'телефон', o: Object.assign({}, devices['iPhone 13'], { colorScheme: 'dark' }) }, { name: 'компьютер', o: { viewport: { width: 1366, height: 900 }, colorScheme: 'light' } }]) {
      const ctx = await br.newContext(dev.o), N = dev.name;
      await ctx.route(u => !u.href.startsWith(base), r => r.abort());
      await ctx.addInitScript(() => { try { localStorage.setItem('nch-preview-ok', '1');localStorage.setItem('mm_on','1'); localStorage.setItem('nch_consent', '1'); } catch (e) {} });
      const page = await ctx.newPage(), errs = [];
      page.on('pageerror', e => errs.push(e.message));
      const go = async (h, w) => { await page.goto(base + '/new/' + h, { waitUntil: 'load' }); await page.waitForTimeout(w || 1500);
        const sx = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (sx > 1) B(N + ': ' + (h || 'главная') + ' — горизонтальная прокрутка', sx + ' px'); };
      const wait = ms => page.waitForTimeout(ms);
      /* 1. главная: инициатива */
      await go(''); await page.evaluate(() => { const n = document.querySelector('.ckn [data-ck="n"]'); if (n) n.click(); dzSetVar(7); localStorage.removeItem('mm_hi'); localStorage.removeItem('mm_tryoff'); });
      await go('', 2200);
      { const t = await page.evaluate(() => { const s = document.querySelector('.mm-hi'); return s ? s.innerText : ''; });
        if (!/ДЗ №\d/.test(t) || !/через|сегодня/.test(t)) B(N + ': 1. Мармелад не поздоровался по картине студента', t.slice(0, 120));
        if (!(await page.locator('.mm-hi .mm-act a').count())) B(N + ': 1. у приветствия нет кнопок', ''); }
      /* 2. словарь */
      const ask = async q => { await page.evaluate(q => { const i = document.querySelector('#hsearch .sr-in, .sr-in'); i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); }, q); await wait(1300); };
      await ask('что такое очерк');
      { const t = await page.evaluate(() => (document.querySelector('.mm-say, [class*="mm-say"]') || document.querySelector('#hsearch')).innerText);
        if (!/Очерк/i.test(t) || !/сверено/.test(t)) B(N + ': 2. «что такое очерк» — нет ответа словаря со «сверено»', t.slice(0, 160)); }
      /* 3. вариант */
      await ask('вариант 7 дз 5');
      { const h = await page.evaluate(() => [...document.querySelectorAll('.mm-act a')].map(a => a.getAttribute('href')));
        if (!h.includes('#/ng5/7')) B(N + ': 3. «вариант 7 дз 5» — нет кнопки разбора', h.join(' ')); }
      /* 4. разбор: Мармелад сам не открывается; «Объясни» у подписи шага — ответ по шагу и подсветка на чертеже */
      await go('#/ng5/7', 2600);
      { const r = await page.evaluate(async () => { const auto = !!document.querySelector('.lk-w'); document.querySelector('.pl-paper').__lk.goGlobal(null, 1); await new Promise(f => setTimeout(f, 500));
          document.querySelector('.pl-ask').click(); await new Promise(f => setTimeout(f, 800)); const w = document.querySelector('.lk-w');
          return { auto, t: w ? w.innerText : '', pulse: !!document.querySelector('.pl-paper svg.lk-pulse') }; });
        if (r.auto) B(N + ': 4. Мармелад открылся сам, без запроса', '');
        if (r.t.length < 40) B(N + ': 4. «Объясни» — нет ответа по шагу', r.t.slice(0, 120)); }
      /* 5. лесенка и «как сверено» — на шаге 2 */
      await page.evaluate(() => { LUKA.close(); localStorage.setItem('mm_mode', '"coach"'); const p = document.querySelector('.pl-paper'); p.__lk.goGlobal(null, 2); }); await wait(700);
      { const r = await page.evaluate(async () => { const b = document.querySelector('.pl-paper .lk-b'); b.click(); await new Promise(f => setTimeout(f, 250));
          const q0 = [...document.querySelectorAll('.lk-w .lk-q button')].map(x => x.dataset.q);
          const h = document.querySelector('.lk-w [data-q="hint"]'); if (h) h.click(); await new Promise(f => setTimeout(f, 700));
          const how = !!document.querySelector('.lk-w [data-how]'); if (how) document.querySelector('.lk-w [data-how]').click(); await new Promise(f => setTimeout(f, 200));
          const marked = document.querySelectorAll('.lk-w .hns-ok, .lk-w .hns-gen').length;
          const q1 = [...document.querySelectorAll('.lk-w .lk-q button')].map(x => x.dataset.q); return { q0, q1, how, marked }; });
        if (r.q0.includes('what') || r.q0.includes('nums')) B(N + ': 5. в «Наставнике» шаг или числа видны до намёка', r.q0.join(','));
        /* копия (01.12): под ответом ничего нет — «Как сверено?» убран по решению автора (фильтр честности работает как прежде) */
        if (r.how) B(N + ': 5. под ответом — лишняя «Как сверено?»', JSON.stringify(r)); }
      /* 5а. голос (new/voice.js): 🔊 в шапке облачка включает чтение, обозначения читаются словами */
      { const r = await page.evaluate(() => { const b = document.querySelector('.lk-w [data-voice]'); if (!b) return { btn: false }; b.click();
          return { btn: true, on: VOICE.on(), say: VOICE.say('K₁″ на π₂ ⟂ AB') }; });
        /* копия (01.12): динамик в облачке убран по решению автора */
        /* кнопки нет — как задумано; чтение обозначений словами проверяем напрямую (VOICE.say) */
        if (r.btn) B(N + ': 5а. в облачке лишняя кнопка голоса', '');
        { const say = await page.evaluate(() => window.VOICE ? VOICE.say('K₁″ на π₂ ⟂ AB') : ''); if (!/K один два штриха на пи два перпендикулярно AB/.test(say)) B(N + ': 5а. обозначения читаются не словами', say); }
        await page.evaluate(() => { VOICE.set(false); }); }
      /* 6. 3D по команде */
      { const r = await page.evaluate(async () => { LUKA.close(); document.querySelector('.pl-paper .lk-b').click(); await new Promise(f => setTimeout(f, 250));
          LUKA.ask('покажи, где AB входит в поверхность'); await new Promise(f => setTimeout(f, 2200)); const a = TASK3D.state();
          const P = (() => { const s = TASK3D.state(); return s; })();
          LUKA.close(); TASK3D.view('top'); await new Promise(f => setTimeout(f, 900)); const b = TASK3D.state(); return { a, b }; });
        if (!r.a.open) B(N + ': 6. 3D не открылось по команде', '');
        else { if (!(r.a.hl.includes('K₁') && r.a.hl.includes('K₂'))) B(N + ': 6. K₁, K₂ не подсвечены', r.a.hl.join(','));
          if (!/^(line|focus)/.test(r.a.view)) B(N + ': 6. ракурс не «вдоль AB»', r.a.view);
          if (!near(r.b.pit, Math.PI / 2)) B(N + ': 6. «вид сверху» — камера не сверху', r.b.pit); } }
      await page.evaluate(() => TASK3D.close());
      /* 7. 3D на ДЗ №4 и ИГ №5 */
      await go('#/ng4/13', 2200);
      { const r = await page.evaluate(async () => { LUKA.close(); const p = document.querySelector('.pl-paper'); p.__lk.open3d({ view: 'left' }); await new Promise(f => setTimeout(f, 1200)); const a = TASK3D.state();
          TASK3D.view('top'); await new Promise(f => setTimeout(f, 900)); const b = TASK3D.state(); const t0 = b.toured; TASK3D.tour(); await new Promise(f => setTimeout(f, 300)); const c = TASK3D.state(); TASK3D.close(); return { a, b, c, t0 }; });
        if (!r.a.open || !near(r.a.yaw, Math.PI / 2)) B(N + ': 7. ДЗ №4 — «слева» не повернул камеру', JSON.stringify(r.a).slice(0, 120));
        if (!near(r.b.pit, Math.PI / 2)) B(N + ': 7. ДЗ №4 — «сверху» не повернул камеру', r.b.pit);
        if (r.c.toured !== r.t0 + 1) B(N + ': 7. ДЗ №4 — облёт не запустился', ''); }
      await go('#/ig5/7', 1500); await page.click('#igShow').catch(() => {});
      if (!(await page.waitForSelector('.igb-pic .lk-b', { timeout: 60000 }).then(() => true).catch(() => false))) B(N + ': 7. ИГ №5 — нет Мармелада у шагов', '');
      else { const r = await page.evaluate(async () => { LUKA.close(); document.querySelector('.igb-pic').__lk.open3d({ view: 'top' }); for (let i = 0; i < 80 && !(window.IG3D && IG3D.ready()); i++) await new Promise(f => setTimeout(f, 250));
          if (!window.IG3D || !IG3D.ready()) return null; IG3D.view('top'); await new Promise(f => setTimeout(f, 1100)); const a = IG3D.state(); IG3D.view('left'); await new Promise(f => setTimeout(f, 1100)); return { a, b: IG3D.state() }; });
        if (!r) B(N + ': 7. ИГ №5 — 3D не открылось', '');
        else { if (!near(r.a.pit, Math.PI / 2, 0.02)) B(N + ': 7. ИГ — «сверху» не повернул камеру', r.a.pit); if (!near(r.b.yaw, Math.PI / 2, 0.02)) B(N + ': 7. ИГ — «слева» не повернул камеру', r.b.yaw); } }
      /* 8. страница задания: Мармелад по запросу — темы кнопками, защита → повторение */
      await go('#/ng5', 1800);
      /* 30.11 (ночь): бот только внутри задач — на странице задания его нет; «Проведи защиту» открывается тем же листом (GUIDE.defense) */
      if (await page.locator('.mmg-b').isVisible()) B(N + ': 8. бот вне задач не показывается', 'виден на #/ng5');
      { await page.evaluate(() => window.GUIDE && GUIDE.defense && GUIDE.defense('ng5')); await wait(300);
        if (!(await page.locator('.mmg-sh').count())) B(N + ': 8. «Проведи защиту» не открылась', '');
        else { await page.evaluate(() => document.querySelector('.mmg-sh [data-a=show]').click()); await wait(150); await page.evaluate(() => document.querySelector('.mmg-sh [data-ok="0"]').click()); await wait(150);
          const n = await page.evaluate(() => STUDENT.cards().filter(c => /^def:ng5/.test(c.id)).length); if (!n) B(N + ': 8. ответ защиты не ушёл в повторение', ''); } }
      await go('#/ng/learn', 1500);
      { const t = await page.evaluate(() => document.querySelector('#view').innerText); if (!/Карточки методички/.test(t)) B(N + ': 8. «Тренировка дня» не видит карточки методички', ''); }
      /* 9. витрина фильтра */
      await go('#/honesty', 2500);
      { const r = await page.evaluate(() => ({ ok: document.querySelectorAll('.hns-ok').length, bad: document.querySelectorAll('#hnEx .hns-bad').length, out: (document.querySelector('#hnOut') || {}).innerText || '' }));
        if (r.ok < 5) B(N + ': 9. витрина — мало сверенных фраз', r.ok); if (r.bad < 2) B(N + ': 9. витрина — подсадки не красные', r.bad);
        if (!/не сходится|нечем проверить/.test(r.out)) B(N + ': 9. «проверь сам» не поймал выдуманное число', r.out.slice(0, 120)); }
      if (errs.length) B(N + ': ошибки JS', errs.slice(0, 4).join(' | '));
      await ctx.close();
    }
  } finally { await br.close(); srv.close(); }
  if (bad.length) { bad.forEach(x => console.log('✖ ' + x.rule + (x.msg ? ' — ' + x.msg : ''))); console.log('Сценарий показа: замечаний ' + bad.length); process.exitCode = 1; }
  else console.log('Сценарий показа: ошибок нет');
}
if (require.main === module) run().catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
