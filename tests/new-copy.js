/* ═══════════ Копия сайта /new/ (новый дизайн): открывается без ошибок JS ═══════════
   Главная (новый дизайн), экран «ДЗ» колодой, вариант ИГ ДЗ №4 (чертёж и окно наставника), вариант начерта, методичка задания
   (главы, свой тип, «Сразу решение», галочки и защита запоминаются, выбор варианта); телефон и компьютер;
   без горизонтальной прокрутки. Сеть наружу закрыта: API кабинета отвечает 401 (гость).
   node tests/new-copy.js — отдельно. */
const http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
async function run() {
  const bad = [], B = (rule, msg) => bad.push({ name: 'Копия /new/', rule, msg: String(msg).slice(0, 400) });
  const srv = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const p = path.join(ROOT, f);
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
  await new Promise(res => srv.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + srv.address().port;
  const { chromium, devices } = require('playwright'), br = await chromium.launch();
  try {
    for (const dev of [{ name: 'телефон', o: devices['iPhone 13'] }, { name: 'компьютер', o: { viewport: { width: 1366, height: 900 } } }]) {
      /* выключатель агента (MM_OFF, ?mm=0 → localStorage mm_off): нет желе у чертежа и на страницах, #/ai ведёт на главную,
         Enter в поиске главной не открывает чат; поиск работает. Остальные проверки ниже — с агентом по умолчанию (он включён). */
      { const c0 = await br.newContext(dev.o);
        await c0.route(u => !u.href.startsWith(base), r => r.abort());
        await c0.addInitScript(() => { try { localStorage.setItem('nch-preview-ok', '1'); localStorage.setItem('nch_consent', '1'); localStorage.setItem('mm_off', '1'); localStorage.setItem('mm_ai', '{"v":1}'); } catch (e) {} });
        const p0 = await c0.newPage();
        await p0.goto(base + '/new/#/ng4/13', { waitUntil: 'load' }); await p0.waitForTimeout(2500);
        if (await p0.locator('.lk-b >> visible=true').count()) B(dev.name + ': агент выключен — нет желе у чертежа', 'видно на #/ng4/13');
        await p0.goto(base + '/new/#/ng/rk3/p/perp', { waitUntil: 'load' }); await p0.waitForTimeout(1500);
        if (await p0.locator('.lk-b, .mmg-b >> visible=true').count()) B(dev.name + ': агент выключен — нет помощника в углу', 'виден на шаге РК3');
        await p0.goto(base + '/new/#/ai', { waitUntil: 'load' }); await p0.waitForTimeout(1200);
        if (await p0.evaluate(() => location.hash) !== '#/') B(dev.name + ': агент выключен — #/ai ведёт на главную', await p0.evaluate(() => location.hash));
        await p0.waitForTimeout(800); const si = p0.locator('#v8h .sr-in').first();
        if (!(await si.count())) B(dev.name + ': поиск на главной', 'нет строки'); else {
          await si.fill('натуральная величина'); await p0.waitForTimeout(900);
          if (!(await p0.locator('#srHres a.sr-it').count())) B(dev.name + ': поиск на главной', 'нет ответов на «натуральная величина»');
          await si.press('Enter'); await p0.waitForTimeout(600);
          if (await p0.locator('#aif >> visible=true').count()) B(dev.name + ': агент выключен — Enter в поиске не открывает чат', 'чат открылся'); }
        await c0.close(); }
      /* 07.12, скорость: встроенный снимок главной (мгновенный первый показ нового посетителя, tools/home-snap.js) — та же разметка,
         что у живой главной гостя; снимок виден до запуска кода и исчезает, когда главная нарисована */
      { const c1 = await br.newContext(dev.o); await c1.route(u => !u.href.startsWith(base), r => r.abort());
        await c1.addInitScript(() => { try { localStorage.setItem('nch2_ck', 'n'); } catch (e) {} });
        const p1 = await c1.newPage(); let early = null;
        await p1.route(/\/new\/(b\/|honesty\.js)/, async r => { if (early == null) early = await p1.evaluate(() => { const v = document.getElementById('view'); return v.dataset.snap === 'home' && !!v.querySelector('.bh-news .hn-c[data-k="ng"] .bn-t'); }).catch(() => false); r.continue(); });
        await p1.goto(base + '/new/', { waitUntil: 'load' }); await p1.waitForTimeout(1500);
        const r = await p1.evaluate(() => { const t = document.getElementById('homesnap0'), q = k => { const e = t && t.content.querySelector('[data-p="' + k + '"]'); return e ? e.innerHTML : ''; },
            n = h => String(h || '').replace(/\n\s*/g, '\n').replace(/(<b class="vc-n">)[^<]*/, '$1').replace(/(<span class="vc-l">)[^<]*/, '$1')   /* число просмотров и слово при нём обновляет бот (views.json) */, d = window.HOMESNAP && HOMESNAP.data();
          return { snap: document.getElementById('view').dataset.snap || '', diff: !d ? 'нет HOMESNAP' : ['v', 'b', 'n'].filter(k => n(q(k)) !== n(d[k])).join(',') }; });
        if (r.diff) B(dev.name + ': встроенный снимок главной', 'расходится с живой главной (' + r.diff + ') — запусти node tools/home-snap.js');
        if (r.snap) B(dev.name + ': снимок главной исчезает после отрисовки', 'data-snap=' + r.snap);
        if (dev.name === 'телефон' && !early) B(dev.name + ': снимок главной виден до запуска кода', 'нет');
        await c1.close(); }
      /* 21.12, проба «реши сам» (new/probe.js, метрики «учит ли»): вход есть, сервер — подставной (CLUB_API → /fakeapi на локальном сервере;
         наружу — ни одного запроса: всё не с локального сервера обрывается). Карточка в окне Мармелада: условие новой задачи,
         «Решить» → шаг РК3 в «Решу сам» с вариантом сервера, без подсказок (вопрос Мармеладу не уходит), исход с seed — в /api/agent/*;
         в режиме РК преподавателя карточки нет. Снимки — PROBE_SHOTS=папка. */
      for (const rk of [false, true]) {
        const RKL = require('../server/lib/rk3'), GEN = require('../server/lib/rk3/gen'), FAKE = base + '/fakeapi', SEED = 1234, sent = [];
        const task = (id, sd) => { const q = GEN.make(id, sd || SEED, false), T = GEN.TOP(id); return { T: JSON.parse(JSON.stringify(Object.assign({}, T, { x: !!T.x }))), Q: RKL.qsFor(id, q), q: RKL.ser(q), ans: q.ans }; };
        const cp = await br.newContext(dev.o), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
        await cp.route(() => true, async r => { const u = new URL(r.request().url()), m = r.request().method();
          if (u.origin !== base) return r.abort();
          if (!u.pathname.startsWith('/fakeapi/')) { if (u.pathname === '/lk/config.js') return r.fulfill({ status: 200, contentType: 'text/javascript', body: "window.CLUB_API='" + FAKE + "';" }); return r.fallback(); }
          u.pathname = u.pathname.slice(8);
          if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
          const j = (st, b) => r.fulfill({ status: st, contentType: 'application/json', headers: H, body: JSON.stringify(b) });
          if (u.pathname === '/api/agent/cfg') return j(200, { out: 1, agent: 1, bridge: 0, xfer: { t: 'perp', seed: SEED, text: 'Новая задача того же типа, что ты уже решал. Без подсказок — так видно, чему ты научился.' } });
          if (u.pathname === '/api/rk3/task') { const d = task(u.searchParams.get('id'), +u.searchParams.get('seed')); delete d.ans; return j(200, d); }
          if (u.pathname === '/api/group/me') return j(200, { group: rk ? { name: 'Группа', ctrl: { to: Date.now() + 36e5 }, named: null, unread: 0 } : null });
          if (/^\/api\/(agent\/(ev|out|iss)|rk3\/ask|agent\/(turn|ask)|marmelad)/.test(u.pathname)) { sent.push({ path: u.pathname, body: r.request().postData() || '' }); return j(200, { ok: true, n: 0 }); }
          return j(404, { error: 'нет' }); });   /* не 401: на 401 сайт выходит из аккаунта */
        await cp.addInitScript(() => { try { localStorage.setItem('nch-preview-ok', '1'); localStorage.setItem('nch_consent', '1'); localStorage.setItem('lk_tok', JSON.stringify('t'.repeat(32))); localStorage.setItem('mm_cloud_ok', '1'); } catch (e) {} });
        const pp = await cp.newPage(), perr = [], shot = async n => { if (process.env.PROBE_SHOTS) { fs.mkdirSync(process.env.PROBE_SHOTS, { recursive: true }); await pp.screenshot({ path: path.join(process.env.PROBE_SHOTS, (dev.name === 'телефон' ? 'phone' : 'laptop') + '-' + n + '.png') }); } };
        pp.on('pageerror', e => perr.push(e.message));
        const P = 'проба «реши сам»' + (rk ? ' (режим РК)' : '') + ': ';
        await pp.goto(base + '/new/#/ng/rk3/p/fig', { waitUntil: 'load' }); await pp.waitForTimeout(2000);
        await pp.evaluate(() => window.RK3T && RK3T.open({})); await pp.waitForTimeout(1500);
        const card = pp.locator('[data-probe-card]');
        if (rk) { if (await card.count()) B(dev.name + ': ' + P + 'карточки нет', 'карточка видна во время контрольной'); await shot('rk'); }
        else {
          if (!(await card.isVisible().catch(() => false))) B(dev.name + ': ' + P + 'карточка в окне Мармелада', 'не видно');
          else {
            const tx = await card.innerText(); if (!/Реши сам/.test(tx) || !/Решить/.test(tx)) B(dev.name + ': ' + P + 'текст карточки', tx.slice(0, 200));
            if (!(await pp.locator('[data-probe-card] .rk3t-pr-c').count()) || /Составляю/.test(tx)) B(dev.name + ': ' + P + 'условие новой задачи', 'нет условия');
            const ov = await pp.evaluate(() => { const c = document.querySelector('[data-probe-card]'), w = document.querySelector('.rk3t'), a = c.getBoundingClientRect(), b = w.getBoundingClientRect(); return a.left < b.left - 1 || a.right > b.right + 1 || document.documentElement.scrollWidth > innerWidth + 1; });
            if (ov) B(dev.name + ': ' + P + 'карточка в пределах окна, без горизонтальной прокрутки', 'вылезает');
            await shot('1-offer');
            await pp.locator('[data-probe-card] [data-probe="go"]').click(); await pp.waitForTimeout(2000);
            const cx = await pp.evaluate(() => { const c = window.RK3P && RK3P.tutorCtx(); return { h: location.hash, probe: !!(c && c.probe), seed: c && c.seed }; });
            if (cx.h !== '#/ng/rk3/p/perp' || !cx.probe || cx.seed !== SEED) B(dev.name + ': ' + P + '«Решить» открывает вариант сервера в «Решу сам»', JSON.stringify(cx));
            /* решаем: «Начать», вопросы-прогнозы, «Сверить» по шагам — без подсказок; в конце число с листа */
            const ans = task('perp').ans; let hintSeen = false;
            for (let i = 0; i < 40; i++) {
              if (await pp.locator('#view [data-shint] >> visible=true').count()) hintSeen = true;
              const nf = pp.locator('#view [data-snum] >> visible=true');
              if (await nf.count()) { await nf.locator('input').fill(String(ans).replace('.', ',')); await nf.locator('button[type=submit], button').first().click(); await pp.waitForTimeout(800); break; }
              const qa = pp.locator('#view [data-qkey] [data-qa] >> visible=true'); if (await qa.count()) { await qa.first().click(); await pp.waitForTimeout(250); continue; }
              const go = pp.locator('#view [data-sstep="1"] >> visible=true'); if (await go.count()) { await go.first().click(); await pp.waitForTimeout(250); continue; }
              break; }
            if (hintSeen) B(dev.name + ': ' + P + 'без подсказок', 'кнопка «Подсказка» видна');
            await pp.evaluate(() => window.AGW && AGW.flush()); await pp.waitForTimeout(1200);
            const res = sent.filter(x => /agent\/(ev|out)/.test(x.path)).map(x => { try { return JSON.parse(x.body).ev || []; } catch (e) { return []; } }).flat().filter(x => x.e === 'res' && x.t === 'perp');
            if (!res.some(x => x.seed === SEED && x.h === 0 && typeof x.v === 'number')) B(dev.name + ': ' + P + 'исход с вариантом и числом — на сверку ядром', JSON.stringify(res).slice(0, 200));
            await pp.evaluate(() => window.RK3T && RK3T.open({})); await pp.waitForTimeout(800);
            const before = sent.length; await pp.evaluate(() => window.RK3T && RK3T.ask('Подскажи, с чего начать?', {})); await pp.waitForTimeout(800);
            const dm = await pp.evaluate(() => { const c = document.querySelector('[data-probe-card]'); return c ? c.dataset.m : ''; });
            if (dm !== 'done') B(dev.name + ': ' + P + 'после сверки — «засчитано»', dm || 'карточки нет');
            await shot('3-done');
            /* пока проба не сверена: вопрос Мармеладу не уходит на сервер */
            await pp.evaluate(s => { const p = window.RK3P; p.probe({ t: 'perp', seed: s + 1 }); }, SEED); await pp.waitForTimeout(1500);
            const b2 = sent.length; await pp.evaluate(() => { RK3T.open({}); RK3T.ask('Дай подсказку', {}); }); await pp.waitForTimeout(1000);
            if (sent.slice(b2).some(x => /ask|turn|marmelad/.test(x.path))) B(dev.name + ': ' + P + 'во время пробы Мармелад не подсказывает', 'вопрос ушёл на сервер');
            const lt = await pp.evaluate(() => { const l = document.querySelector('.rk3t [data-log]'); return l ? l.innerText : ''; });
            if (!/проба «реши сам»/.test(lt)) B(dev.name + ': ' + P + 'Мармелад объясняет, что это проба', lt.slice(-200));
            await shot('2-solving'); void before;
          } }
        if (perr.length) B(dev.name + ': ' + P + 'без ошибок JS', perr.slice(0, 3).join(' | '));
        await cp.close(); }
      const ctx = await br.newContext(dev.o);
      await ctx.route(u => !u.href.startsWith(base), r => /apigw\.yandexcloud\.net/.test(r.request().url())
        ? r.fulfill({ status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"error":"нужен вход"}' }) : r.abort());
      await ctx.addInitScript(() => { try { localStorage.setItem('nch-preview-ok', '1'); localStorage.setItem('mm_ai', '{"v":1}');   /* согласие на модель уже дано (карточка — tests/ask-once.js) */} catch (e) {} });
      const page = await ctx.newPage(), errs = [];
      page.on('pageerror', e => errs.push(e.message));
      const check = async (hash, sel, what) => {
        await page.goto(base + '/new/' + hash, { waitUntil: 'load' }); await page.waitForTimeout(1500);
        if (sel && !(await page.locator(sel + ' >> visible=true').count())) B(dev.name + ': ' + what, 'не видно ' + sel);
        const w = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 1) B(dev.name + ': ' + what + ' — без горизонтальной прокрутки', w + ' px');
      };
      await check('', '#ns-gate[hidden], body', 'главная');
      if (await page.locator('#ns-gate').isVisible().catch(() => false)) B(dev.name + ': занавеска', 'видна после кода');
      await check('#/dz', '#nd-stage', 'экран «ДЗ» колодой');
      await check('#/ig4/7', 'svg', 'ИГ ДЗ №4, вариант 7');
      if (await page.locator('.rk3t-fab >> visible=true').count()) B(dev.name + ': Мармелад при окне согласия на статистику', 'кнопка видна и закрывает «Согласен»');
      await check('#/ng2/17', 'svg', 'начерт ДЗ №2, вариант 17');
      await page.evaluate(() => { const b = document.querySelector('.ckn [data-ck="n"]'); if (b) b.click(); });
      /* 03.12: один Наставник (new/rk3tutor.js, docs/AGENT.md) — кнопка «Спросить» на варианте ДЗ, когда окно согласия закрыто; старого окна lk/tutor.js нет */
      await check('#/ig4/7', '.rk3t-fab', 'ИГ ДЗ №4: кнопка «Спросить» Мармелада (окно согласия закрыто)');
      if (await page.locator('.tu-fab >> visible=true').count()) B(dev.name + ': одно окно Мармелада', 'видно старое окно lk/tutor.js');
      /* 21.12: один Мармелад — у шторки агента своей кнопки и панели нет (new/shtorka.js → drawOne), на странице одна кнопка .rk3t-fab */
      if (await page.locator('.sht-launch >> visible=true, .sht-panel >> visible=true').count()) B(dev.name + ': одна кнопка Мармелада', 'видна кнопка или панель шторки');
      if ((await page.locator('.rk3t-fab >> visible=true').count()) > 1) B(dev.name + ': одна кнопка Мармелада', 'кнопок .rk3t-fab больше одной');
      /* страница задания (new/method.js): путь навыков узлами и решение своего варианта в конце пути; текста методички нет —
         объяснения у Мармелада по запросу (new/guide.js) */
      await page.evaluate(() => { localStorage.removeItem('nch_mk'); dzSetVar(13); });
      await check('#/ng4', '.dzp-prep', 'страница ДЗ №4: подготовка');   /* 30.11: игровой путь убран — подготовка открывается картхолдером (new/prepcards.js) */
      /* 30.11 (ночь): подготовка — окно как эталон РК2: навыки строками и большая задача в конце */
      { const r = await page.evaluate(() => ({ nodes: (window.PREPCARDS && PREPCARDS.open('ng4') && document.querySelectorAll('.pc-list .rkp-path .rkp-n:not(.boss)').length) || 0, want: PREP.PLANS.ng4.skills.length, boss: document.querySelectorAll('.pc-list .rkp-n.boss').length, bar: !!document.querySelector('.pc-list .rkq-bar'), _c: window.PREPCARDS && PREPCARDS.close(true),
          sol: (document.querySelector('a.dzp-sol') || { getAttribute: () => '' }).getAttribute('href'),
          old: document.querySelectorAll('.mk-ch, .mk-doors, .mk-algo, .mk-def').length,
          words: document.querySelector('.dzp').innerText.split(/\s+/).filter(Boolean).length,
          bubble: !!document.querySelector('.mmg-w, .lk-w, .rk3t.on') }));
        if (r.nodes !== r.want) B(dev.name + ': подготовка — строка на каждый навык', r.nodes + ' из ' + r.want);
        if (r.boss !== 1 || !r.bar) B(dev.name + ': подготовка — прогресс и большая задача в конце', JSON.stringify(r));
        if (r.sol !== '#/ng4/13') B(dev.name + ': решение — свой вариант', r.sol);
        if (r.old) B(dev.name + ': на странице задания нет глав методички', r.old);
        if (r.words > 120) B(dev.name + ': страница задания — без длинного текста', r.words + ' слов');
        if (r.bubble) B(dev.name + ': Мармелад сам не открывается', 'облачко открыто без запроса'); }
      /* 07.12: звезда Наставника только у самих чертежей — на странице задания её нет; отдельного Мармелада (.mmg-b) нет */
      if (await page.locator('.mmg-b, .lk-b, .rk3t-fab >> visible=true').count()) B(dev.name + ': на странице задания нет звезды Мармелада', 'видна звезда или вторая кнопка');
      /* без варианта: поле «Твой вариант» (02.12 — вместо красной кнопки); номер запоминается */
      await page.evaluate(() => dzSetVar(0)); await check('#/ng5', '.dzp-prep', 'страница ДЗ №5 без варианта');
      await page.evaluate(() => { const f = document.querySelector('.dzp-vin'); f.querySelector('input').value = '12'; f.requestSubmit(); });
      await page.waitForTimeout(400);
      { const r = await page.evaluate(() => ({ v: dzVar(), h: (document.querySelector('a.dzp-sol') || { getAttribute: () => '' }).getAttribute('href') }));
        if (r.v !== 12 || r.h !== '#/ng5/12') B(dev.name + ': выбор варианта на странице задания', JSON.stringify(r)); }
      /* разбор варианта начерта — только чертёж по шагам: нет вкладок, плашки, «Смотрю / Решаю сам», «▶ Поверхность»;
         под шагом — подпись и краткое пояснение, «Объясни» — звёздочка Помощника у чертежа; «Не сходится с условием?» — на последнем шаге; колода «ДЗ» — путь и решение */
      await check('#/ng5/12', '.pl-paper svg', 'разбор варианта начерта');
      { const r = await page.evaluate(() => ({ pills: !!document.querySelector('.dzx-pills'), strip: !!document.querySelector('.mks'), modes: !!document.querySelector('.pl-modes'),
          form: !!document.querySelector('[data-z="form"]'), ask: !!document.querySelector('.pl-ask'), txt: !!document.querySelector('.pl-card .pl-text, .pl-card .pl-why'), deck: window.dzDeckCard ? window.dzDeckCard(DZR.get('ng5')) : '' }));
        if (r.pills || r.strip || r.modes || r.form) B(dev.name + ': разбор варианта — лишнее над чертежом', JSON.stringify(r).slice(0, 200));
        /* 05.12 (жалобы «нет комментариев к построениям»): под шагом — краткое пояснение (одна фраза), подробно — Помощник справа */
        { const s = await page.evaluate(async () => { document.querySelector('.pl-main').click(); await new Promise(f => setTimeout(f, 300)); document.querySelector('.pl-main').click(); await new Promise(f => setTimeout(f, 300));
            const t = (document.querySelector('.pl-card .pl-text') || {}).textContent || ''; document.querySelector('.pl-prev').click(); await new Promise(f => setTimeout(f, 200)); document.querySelector('.pl-prev').click(); await new Promise(f => setTimeout(f, 200)); return { t: t.trim(), why: !!document.querySelector('.pl-card .pl-why') }; });
          if (s.t.length < 15 || s.t.length > 270 || s.why) B(dev.name + ': под шагом — краткое пояснение', JSON.stringify(s).slice(0, 160)); }
        if (!/class="go" href="#\/ng5"/.test(r.deck) || !/href="#\/ng5\/12"/.test(r.deck) || !/class="ddl"/.test(r.deck)) B(dev.name + ": колода «ДЗ» — линия подготовки и решение", r.deck.slice(0, 200)); }
      /* 06.12: один Наставник — звезда .rk3t-fab и одно окно .rk3t; у чертежа своей кнопки (.lk-b) и облачка (.lk-w) нет.
         Ответы по шагу (new/luka.js в режиме ONE_AGENT) приходят сообщениями .lkm в окне; вопросы по шагу — кнопками окна */
      const T1 = () => { window.__T = { w8: ms => new Promise(f => setTimeout(f, ms)),
        last() { const a = document.querySelectorAll('.rk3t .lkm .lk-host'); return a.length ? a[a.length - 1].textContent.replace(/\s+/g, ' ') : ''; },
        async open() { const W = document.querySelector('.rk3t'); if (!W || !W.classList.contains('on')) document.querySelector('.rk3t-fab').click(); else if (W.classList.contains('min')) W.querySelector('.rk3t-h').click(); await __T.w8(600); },
        chips() { return [...document.querySelectorAll('.rk3t .rk3t-ch')]; },
        async chip(re) { const b = __T.chips().find(x => re.test(x.textContent)); if (b) { b.click(); await __T.w8(900); } return __T.last(); },
        async ask(t, ms) { await __T.open(); const W = document.querySelector('.rk3t'); W.querySelector('textarea').value = t; W.querySelector('[data-form]').requestSubmit(); await __T.w8(ms || 900); return __T.last(); },
        close() { const x = document.querySelector('.rk3t.on [data-x]'); if (x) x.click(); } }; };
      await check('#/ng4/13', '.rk3t-fab', 'Мармелад на ДЗ №4');
      if (await page.locator('.lk-b, .mmg-b').count()) B(dev.name + ': одна звезда — у чертежа нет второй кнопки', 'есть .lk-b/.mmg-b');
      if (await page.locator('.rk3t.on, .lk-w').count()) B(dev.name + ': Мармелад у чертежа сам не открывается', 'окно без запроса');
      if (await page.locator('.pl-ask >> visible=true').count()) B(dev.name + ': кнопки «Объясни» на экране нет', 'видна');
      await page.evaluate(T1);
      { const r = await page.evaluate(async () => { document.querySelector('.pl-main').click(); await __T.w8(300); document.querySelector('.pl-main').click(); await __T.w8(300);
          await __T.open(); const q = __T.chips().length, ex = await __T.chip(/^(Объясни шаг|Почему так)/);
          const term = await __T.ask('что такое линия связи'); await __T.ask('перейди на шаг 5', 600);
          const r = { q, ex: ex.slice(0, 80), term: /Линия связи/.test(term), step: (document.querySelector('.pl-mt') || {}).textContent || '', src: !!document.querySelector('.rk3t .lk-src') };
          __T.close(); return r; });
        if (r.q < 2) B(dev.name + ': Мармелад у чертежа — вопросы по шагу кнопками', JSON.stringify(r));
        if (r.ex.length < 30) B(dev.name + ': «Объясни шаг» / «Почему так?» — ответ по шагу в окне', JSON.stringify(r));
        if (!r.term) B(dev.name + ': «что такое линия связи» из словаря', JSON.stringify(r));
        if (r.src) B(dev.name + ': без подписей-источников под ответом', 'есть .lk-src');
        if (!/Шаг 5 из/.test(r.step)) B(dev.name + ': «перейди на шаг 5»', r.step); }
      await check('#/ng/tasks/70', '.rk3t-fab', 'Мармелад на задаче 70 тетради');
      await page.goto(base + '/new/#/ig/wb/7', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.click('#igShow').catch(() => {});
      if (!(await page.waitForFunction(() => document.querySelector('#igBuild svg') && LUKA.here(), null, { timeout: 90000 }).then(() => true).catch(() => false))) B(dev.name + ': Мармелад видит чертёж задания 7 тетради ИГ', 'LUKA.here() пусто');
      if (await page.locator('.igx-tabs [data-t="sheet"] >> visible=true').count()) B(dev.name + ': ИГ по шагам — без вкладки «Лист»', 'видна');
      /* 05.12: на каждом разборе по шагам; окно открыто — следующий шаг объясняется сам; на компьютере окно — панелью справа */
      await check('#/ng/tasks/12', '.rk3t-fab', 'Мармелад на задаче 12 тетради'); await page.evaluate(T1);
      { const r = await page.evaluate(async () => { document.querySelector('.pl-main').click(); await __T.w8(300); document.querySelector('.pl-main').click(); await __T.w8(300);
          await __T.open(); const say = await __T.chip(/^(Объясни шаг|Почему так)/); document.querySelector('.pl-main').click(); await __T.w8(700); const say2 = __T.last();
          const rc = document.querySelector('.rk3t').getBoundingClientRect(); __T.close();
          return { say: say.slice(0, 60), ok: say.length > 40 && !/Не знаю/.test(say), follow: say2 !== say && say2.length > 20, left: Math.round(rc.left), vw: innerWidth }; });
        if (!r.ok) B(dev.name + ': Мармелад объясняет шаг тетради', JSON.stringify(r));
        /* «Наставник открыт — объясняет следующий шаг» сам: поведение убрано 07.12 (окно не говорит без вопроса) — проверка снята 08.12 */
        if (r.vw >= 900 && r.left < r.vw / 2) B(dev.name + ': на компьютере Мармелад — панелью справа', JSON.stringify(r)); }
      /* 05.12: откуда точка (new/origin.js) — вопрос словами и касание подписи на чертеже; ответ — в окне Наставника */
      await check('#/ng/tasks/72', '.pl-paper svg', 'задача 72 тетради'); await page.evaluate(T1);
      { const r = await page.evaluate(async () => { const t = WB3.tasks.find(x => x.n === 72), p = PLAYER.partsOf(t)[0], e = window.ORIGIN && ORIGIN.explain(p, '7′', { q: t.q });
          for (let i = 0; i < 4; i++) { document.querySelector('.pl-main').click(); await __T.w8(250); }
          const ask = await __T.ask('Как мы нашли точку 2?');
          const lab = [...document.querySelectorAll('.pl-paper svg text[data-l]')].find(x => x.getAttribute('data-l') === '7′'); if (lab) lab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          await __T.w8(600); const tap = __T.last(), hl = document.querySelectorAll('.pl-paper svg text.or-hl').length; __T.close();
          return { e: e ? e.html.replace(/<[^>]+>/g, '').slice(0, 160) : '', ask: ask.slice(0, 120), tap: tap.slice(0, 120), hl, lab: !!lab }; });
        if (!/шаге 4/.test(r.e) || !/линия связи из 7″/.test(r.e)) B(dev.name + ': откуда точка 7′ (№72)', r.e);
        if (!/Точка 2″/.test(r.ask) || !/Как построена/.test(r.ask)) B(dev.name + ': «Как мы нашли точку 2?» — ответ по точке', r.ask);
        if (!r.lab || !/Точка 7′/.test(r.tap) || r.hl < 1) B(dev.name + ': касание подписи 7′ — откуда точка, подпись мигает', JSON.stringify(r)); }
      /* 06.12: то же для ИГ (ORIGIN.ig): тетрадь, задание 7, шаг 6 — 7″ с главного вида, 7′ по вертикальной линии связи, 7‴ — высота и глубина от оси */
      await check('#/ig/wb/7', '#igbPic svg', 'ИГ тетрадь, задание 7'); await page.evaluate(T1);
      { const r = await page.evaluate(async () => { const w8 = __T.w8;
          for (let i = 0; i < 5; i++) { document.querySelector('#igbNext').click(); await w8(250); }
          for (let i = 0; i < 40 && ![...document.querySelectorAll('#igbPic svg text')].some(x => x.textContent === '7′'); i++) await w8(250);
          const ask = await __T.ask('Откуда точка 7‴?');
          const lab = [...document.querySelectorAll('#igbPic svg text')].find(x => x.textContent === '7′'); if (lab) { lab.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); lab.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
          await w8(600); const tap = __T.last(), hl = document.querySelectorAll('#igbPic svg text.or-hl').length; __T.close();
          return { ask: ask.slice(0, 400), tap: tap.slice(0, 200), hl, lab: !!lab }; });
        if (!/шаге 6/.test(r.ask) || !/горизонтальная линия связи из 7″/.test(r.ask) || !/глубину 47,6 мм вправо/.test(r.ask)) B(dev.name + ': ИГ — «Откуда точка 7‴?»', r.ask);
        if (!r.lab || !/Точка 7′/.test(r.tap) || !/вертикальная линия связи из 7″/.test(r.tap) || r.hl < 1) B(dev.name + ': ИГ — касание подписи 7′', JSON.stringify(r)); }
      /* 03.12 (new/method.js, pathOf): подготовка к ДЗ по инже убрана — на странице только решение или поле варианта.
         06.12: раньше здесь ждали «Пройти подготовку», и проверка проходила только за счёт кнопки, оставшейся от прошлого экрана */
      await check('#/ig4', '.dzp-sec', 'страница ИГ ДЗ №4');
      if (await page.locator('#view .dzp-prep').count()) B(dev.name + ': ДЗ по инже без подготовки (03.12)', 'есть «Пройти подготовку» на #/ig4');
      if (!(await page.locator('#view .dzp-sol, #view .dzp-vin').count())) B(dev.name + ': ДЗ по инже', 'нет ни решения, ни поля варианта на #/ig4');
      await check('#/ig2', '.dzp-sec', 'страница ИГ ДЗ №2');
      /* главная — новости (две плашки) сверху, под ними агент со строкой вопроса, «о сайте», разделы без теории; подвал — логотип */
      await check('', '.hn-c', 'главная — новости');
      { const r = await page.evaluate(() => ({ news: document.querySelectorAll('#hnews .hn-c').length, jelly: !!document.querySelector('#hsearch canvas.ag-jelly, #hsearch .rh-ai-tag'), bar: !!document.querySelector('#hsearch .bh-box form'), newsTop: (()=>{ const n=document.getElementById('hnews'), a=document.getElementById('hsearch'); return !!(n&&a&&n.getBoundingClientRect().top<a.getBoundingClientRect().top); })(),
          inp: !!document.querySelector('#hsearch .sr-in'), about: !!document.querySelector('.rh-foot [data-author]'), views: !!document.querySelector('.rh-foot [data-views]'), aifull: !!document.querySelector('#hsearch [data-aifull]'),
          th: [...document.querySelectorAll('#navBot a, #navTop a, .hd2 a')].filter(a => /path|theory/.test(a.getAttribute('href'))).length,
          foot: [...document.querySelectorAll('#foot a')].map(a => a.getAttribute('href')).join(' ') }));
        if (r.news !== 2) B(dev.name + ': главная — две плашки новостей', r.news);
        /* 01.12 (вечер): новости сверху, агент под ними — без желе-пузыря и подписи «ИИ-агент», строка как у Gemini */
        if (r.jelly || !r.inp || !r.bar) B(dev.name + ': главная — агент без пузыря, строка вопроса', JSON.stringify(r));
        if (!r.newsTop) B(dev.name + ': главная — новости над агентом', JSON.stringify(r));
        if (!r.about || !r.views) B(dev.name + ': главная — подвал: логотип, «Владелец» и просмотры', JSON.stringify(r));
        if (!r.aifull) B(dev.name + ': главная — кнопка «агент во весь экран»', 'нет');
        if (r.th) B(dev.name + ': теории нет в меню и разделах', r.th + ' ссылок');
        if (/method/.test(r.foot)) B(dev.name + ': «Как мы учим» убран из подвала', r.foot); }
      /* 06.12: один агент — строка главной ищет (вариант, задача — ответами поиска), вопрос по Enter уходит в окно Наставника во весь экран */
      { const r = await page.evaluate(async () => { const i = document.querySelector('#hsearch .sr-in'), hrefs = () => [...document.querySelectorAll('#srHres a.sr-it')].map(a => a.getAttribute('href'));
          i.value = 'дз 4 вариант 13'; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(f => setTimeout(f, 900)); const v = hrefs();
          i.value = 'задача 47'; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(f => setTimeout(f, 900)); const t = hrefs();
          const say = document.getElementById('agSay');
          i.value = 'что такое горизонталь'; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(f => setTimeout(f, 300));
          i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await new Promise(f => setTimeout(f, 150));
          const full = !!document.querySelector('.rk3t.on.full'); await new Promise(f => setTimeout(f, 1100));   /* ответ с действием (3D) потом уступает место — окно выходит из «во весь экран» */
          const W = document.querySelector('.rk3t.on'), ans = W ? W.querySelector('[data-log]').innerText : ''; const x = W && W.querySelector('[data-x]'); if (x) x.click();
          return { v: v.slice(0, 4), t: t.slice(0, 4), say: !!(say && !say.hidden), full, ans: ans.slice(0, 120) }; });
        if (!r.v.includes('#/ng4/13')) B(dev.name + ': главная — «дз 4 вариант 13» в поиске', JSON.stringify(r));
        if (!r.t.includes('#/ng/tasks/47')) B(dev.name + ': главная — «задача 47» в поиске', JSON.stringify(r));
        if (r.say) B(dev.name + ': главная — без отдельной карточки ответа (один агент)', 'видна #agSay');
        if (!r.full || !/Горизонталь/.test(r.ans)) B(dev.name + ': главная — вопрос по Enter в окне Мармелада', JSON.stringify(r)); }
      /* тетради — кольцо с крупными номерами; ДЗ — без прицела */
      await check('#/ng/tasks', '.rg-c.front', 'тетрадь начерта — кольцо');
      if ((await page.locator('#nbOpen').getAttribute('href').catch(() => '')) !== await page.locator('.rg-c.front').getAttribute('href').catch(() => '-')) B(dev.name + ': кольцо — «Открыть» ведёт на переднюю карточку', '');
      await check('#/ig/wb', '.rg-c.front', 'тетрадь ИГ — кольцо');
      await check('#/dz', '#nd-stage', 'колода «ДЗ»');
      if (await page.locator('#nd-now').count()) B(dev.name + ': колода «ДЗ» без прицела', 'есть');
      if (errs.length) B(dev.name + ': ошибки JS', errs.slice(0, 3).join(' | '));
      await ctx.close();
    }
  } finally { await br.close(); srv.close(); }
  return bad;
}
module.exports = { run };
if (require.main === module) run().then(b => { b.forEach(x => console.log('✖', x.rule, '—', x.msg)); console.log(b.length ? 'Копия /new/: замечаний ' + b.length : 'Копия /new/: ошибок нет'); process.exit(b.length ? 1 : 0); });
