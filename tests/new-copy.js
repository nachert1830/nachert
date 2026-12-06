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
        await c0.addInitScript(() => { try { localStorage.setItem('nch-preview-ok', '1'); localStorage.setItem('nch_consent', '1'); localStorage.setItem('mm_off', '1'); } catch (e) {} });
        const p0 = await c0.newPage();
        await p0.goto(base + '/new/#/ng4/13', { waitUntil: 'load' }); await p0.waitForTimeout(2500);
        if (await p0.locator('.lk-b >> visible=true').count()) B(dev.name + ': агент выключен — нет желе у чертежа', 'видно на #/ng4/13');
        await p0.goto(base + '/new/#/ng/rk3/p/perp', { waitUntil: 'load' }); await p0.waitForTimeout(1500);
        if (await p0.locator('.lk-b >> visible=true').count() + await p0.locator('.mmg-b >> visible=true').count()) B(dev.name + ': агент выключен — нет помощника в углу', 'виден на шаге РК3');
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
        await p1.route(/\/new\/(b\/|honesty\.js)/, async r => { if (early == null) early = await p1.evaluate(() => { const v = document.getElementById('view'); return v.dataset.snap === 'home' && !!v.querySelector('.bh-news .bn-go'); }).catch(() => false); r.continue(); });
        await p1.goto(base + '/new/', { waitUntil: 'load' }); await p1.waitForTimeout(1500);
        const r = await p1.evaluate(() => { const t = document.getElementById('homesnap0'), q = k => { const e = t && t.content.querySelector('[data-p="' + k + '"]'); return e ? e.innerHTML : ''; },
            n = h => String(h || '').replace(/\n\s*/g, '\n').replace(/(<b class="vc-n">)[^<]*/, '$1').replace(/(<span class="vc-l">)[^<]*/, '$1')   /* число просмотров и слово при нём обновляет бот (views.json) */, d = window.HOMESNAP && HOMESNAP.data();
          return { snap: document.getElementById('view').dataset.snap || '', diff: !d ? 'нет HOMESNAP' : ['v', 'b', 'n'].filter(k => n(q(k)) !== n(d[k])).join(',') }; });
        if (r.diff) B(dev.name + ': встроенный снимок главной', 'расходится с живой главной (' + r.diff + ') — запусти node tools/home-snap.js');
        if (r.snap) B(dev.name + ': снимок главной исчезает после отрисовки', 'data-snap=' + r.snap);
        if (dev.name === 'телефон' && !early) B(dev.name + ': снимок главной виден до запуска кода', 'нет');
        await c1.close(); }
      const ctx = await br.newContext(dev.o);
      await ctx.route(u => !u.href.startsWith(base), r => /apigw\.yandexcloud\.net/.test(r.request().url())
        ? r.fulfill({ status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"error":"нужен вход"}' }) : r.abort());
      await ctx.addInitScript(() => { try { localStorage.setItem('nch-preview-ok', '1');} catch (e) {} });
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
      if (await page.locator('.rk3t-fab >> visible=true').count()) B(dev.name + ': наставник при окне согласия на статистику', 'кнопка видна и закрывает «Согласен»');
      await check('#/ng2/17', 'svg', 'начерт ДЗ №2, вариант 17');
      await page.evaluate(() => { const b = document.querySelector('.ckn [data-ck="n"]'); if (b) b.click(); });
      /* 03.12: один Наставник (new/rk3tutor.js, docs/AGENT.md) — кнопка «Спросить» на варианте ДЗ, когда окно согласия закрыто; старого окна lk/tutor.js нет */
      await check('#/ig4/7', '.rk3t-fab', 'ИГ ДЗ №4: кнопка «Спросить» наставника (окно согласия закрыто)');
      if (await page.locator('.tu-fab >> visible=true').count()) B(dev.name + ': одно окно наставника', 'видно старое окно lk/tutor.js');
      /* страница задания (new/method.js): путь навыков узлами и решение своего варианта в конце пути; текста методички нет —
         объяснения у Мармелада по запросу (new/guide.js) */
      await page.evaluate(() => { localStorage.removeItem('nch_mk'); dzSetVar(13); });
      await check('#/ng4', '.dzp-prep', 'страница ДЗ №4: подготовка');   /* 30.11: игровой путь убран — подготовка открывается картхолдером (new/prepcards.js) */
      /* 30.11 (ночь): подготовка — окно как эталон РК2: навыки строками и большая задача в конце */
      { const r = await page.evaluate(() => ({ nodes: (window.PREPCARDS && PREPCARDS.open('ng4') && document.querySelectorAll('.pc-list .rkp-path .rkp-n:not(.boss)').length) || 0, want: PREP.PLANS.ng4.skills.length, boss: document.querySelectorAll('.pc-list .rkp-n.boss').length, bar: !!document.querySelector('.pc-list .rkq-bar'), _c: window.PREPCARDS && PREPCARDS.close(true),
          sol: (document.querySelector('a.dzp-sol') || { getAttribute: () => '' }).getAttribute('href'),
          old: document.querySelectorAll('.mk-ch, .mk-doors, .mk-algo, .mk-def').length,
          words: document.querySelector('.dzp').innerText.split(/\s+/).filter(Boolean).length,
          bubble: !!document.querySelector('.mmg-w, .lk-w') }));
        if (r.nodes !== r.want) B(dev.name + ': подготовка — строка на каждый навык', r.nodes + ' из ' + r.want);
        if (r.boss !== 1 || !r.bar) B(dev.name + ': подготовка — прогресс и большая задача в конце', JSON.stringify(r));
        if (r.sol !== '#/ng4/13') B(dev.name + ': решение — свой вариант', r.sol);
        if (r.old) B(dev.name + ': на странице задания нет глав методички', r.old);
        if (r.words > 120) B(dev.name + ': страница задания — без длинного текста', r.words + ' слов');
        if (r.bubble) B(dev.name + ': Мармелад сам не открывается', 'облачко открыто без запроса'); }
      /* 30.11 (ночь): бот только внутри задач — на странице задания его нет */
      if (await page.locator('.mmg-b >> visible=true').count()) B(dev.name + ': бот вне задач не показывается', 'виден на #/ng4');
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
      /* Мармелад у чертежа (new/luka.js, бывший Лука): на ДЗ №4–5 и задачах тетради с 68-й; облачко с вопросами по шагу; разборщик своего вопроса */
      await check('#/ng4/13', '.lk-b', 'Лука на ДЗ №4');
      if (await page.locator('.lk-w').count()) B(dev.name + ': Мармелад у чертежа сам не открывается', 'облачко без запроса');
      /* «Объясни» — касание Мармелада у чертежа объясняет шаг (отдельной кнопки на экране нет) */
      if (await page.locator('.pl-ask >> visible=true').count()) B(dev.name + ': кнопки «Объясни» на экране нет', 'видна');
      { const r = await page.evaluate(async () => { document.querySelector('.pl-main').click(); await new Promise(f => setTimeout(f, 300));
          document.querySelector('.lk-b').click(); await new Promise(f => setTimeout(f, 700)); const w = document.querySelector('.lk-w');
          const t = w ? w.querySelector('.lk-say').textContent : ''; if (w) w.querySelector('.lk-x').click(); document.querySelector('.pl-prev') && document.querySelector('.pl-prev').click(); await new Promise(f => setTimeout(f, 300)); return t; });
        if (r.length < 30) B(dev.name + ': «Объясни» — ответ Мармелада по шагу', r.slice(0, 80)); }
      { const r = await page.evaluate(async () => { document.querySelector('.pl-main').click(); await new Promise(f => setTimeout(f, 300)); document.querySelector('.pl-main').click(); await new Promise(f => setTimeout(f, 300));
          document.querySelector('.lk-b').click(); await new Promise(f => setTimeout(f, 1000)); const w = document.querySelector('.lk-w'), q = w ? w.querySelectorAll('.lk-q button').length : 0;   /* касание = объяснение шага; под ним — вопросы кнопками */
          const inp = w && w.querySelector('.lk-in input'); if (inp) { inp.value = 'что такое линия связи'; w.querySelector('.lk-in').requestSubmit(); } await new Promise(f => setTimeout(f, 700));
          return { w: !!w, q, term: /Линия связи/.test((document.querySelector('.lk-say') || {}).textContent || '') }; });
        if (!r.w || r.q < 2) B(dev.name + ': Мармелад — облачко с вопросами по шагу', JSON.stringify(r)); if (!r.term) B(dev.name + ': Мармелад — «что такое линия связи» из словаря', JSON.stringify(r)); }
      /* один агент: у чертежа мини-Мармелад (canvas), не пингвин; у ответа — источник; «перейди на шаг 5» — переход */
      { const r = await page.evaluate(async () => { const b = document.querySelector('.lk-b'), cv = b && b.querySelector('canvas.lk-mz'), svg = b && b.querySelector('svg');
          const src = document.querySelector('.lk-w .lk-src') ? document.querySelector('.lk-w .lk-src').textContent : '';
          const w = document.querySelector('.lk-w'); if (w) { w.querySelector('.lk-in input').value = 'перейди на шаг 5'; w.querySelector('.lk-in').requestSubmit(); }
          await new Promise(f => setTimeout(f, 500)); return { cv: !!cv, svg: !!svg, src, step: (document.querySelector('.pl-mt') || {}).textContent || '' }; });
        if (!r.cv || r.svg) B(dev.name + ': у чертежа мини-Мармелад вместо пингвина', JSON.stringify(r));
        /* копия (01.12): подписи-источники под ответом убраны по решению автора — ответ проходит фильтр честности как прежде */
        if (r.src) B(dev.name + ': Мармелад — без подписей под ответом', r.src);
        if (!/Шаг 5 из/.test(r.step)) B(dev.name + ': Мармелад — «перейди на шаг 5»', r.step); }
      await check('#/ng/tasks/70', '.lk-b', 'Лука на задаче 70 тетради');
      /* Лука на ИГ: страница решения с Лукой — только «3D» и «По шагам», открывается на шагах, пингвин в углу чертежа шага */
      await page.goto(base + '/new/#/ig/wb/7', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.click('#igShow').catch(() => {});
      if (!(await page.waitForSelector('#igBuild .lk-b', { timeout: 90000 }).then(() => true).catch(() => false))) B(dev.name + ': Лука на задании 7 тетради ИГ', 'нет пингвина');
      if (await page.locator('.igx-tabs [data-t="sheet"] >> visible=true').count()) B(dev.name + ': ИГ с Лукой — без вкладки «Лист»', 'видна');
      /* 05.12: Помощник — на каждом разборе по шагам (было — только с 68-й задачи); касание объясняет весь шаг, под чертежом — кратко */
      await check('#/ng/tasks/12', '.pl-paper .lk-b', 'Помощник на задаче 12 тетради');
      { const r = await page.evaluate(async () => { document.querySelector('.pl-main').click(); await new Promise(f => setTimeout(f, 300)); document.querySelector('.pl-main').click(); await new Promise(f => setTimeout(f, 300));
          document.querySelector('.lk-b').click(); await new Promise(f => setTimeout(f, 700)); const say = (document.querySelector('.lk-w .lk-say') || {}).textContent || '';
          document.querySelector('.pl-main').click(); await new Promise(f => setTimeout(f, 500)); const say2 = (document.querySelector('.lk-w .lk-say') || {}).textContent || '';
          const w = document.querySelector('.lk-w'), rc = w ? w.getBoundingClientRect() : null; if (w) w.querySelector('.lk-x').click();
          return { say: say.slice(0, 60), ok: say.length > 40 && !/Не знаю/.test(say), follow: say2 !== say && say2.length > 20, right: rc ? Math.round(rc.left) : -1, vw: innerWidth }; });
        if (!r.ok) B(dev.name + ': Помощник объясняет шаг тетради', JSON.stringify(r));
        if (!r.follow) B(dev.name + ': Помощник открыт — объясняет следующий шаг', JSON.stringify(r));
        if (r.vw >= 900 && r.right < r.vw / 2) B(dev.name + ': на компьютере Помощник — панелью справа', JSON.stringify(r)); }
      /* 05.12: откуда точка (new/origin.js) — вопрос словами и касание подписи на чертеже; ответ — шаг и линии, через которые построена */
      await check('#/ng/tasks/72', '.pl-paper .lk-b', 'задача 72 тетради');
      { const r = await page.evaluate(async () => { const t = WB3.tasks.find(x => x.n === 72), p = PLAYER.partsOf(t)[0], e = window.ORIGIN && ORIGIN.explain(p, '7′', { q: t.q });
          for (let i = 0; i < 4; i++) { document.querySelector('.pl-main').click(); await new Promise(f => setTimeout(f, 250)); }
          document.querySelector('.lk-b').click(); await new Promise(f => setTimeout(f, 500)); const w = document.querySelector('.lk-w');
          w.querySelector('.lk-in input').value = 'Как мы нашли точку 2?'; w.querySelector('.lk-in').requestSubmit(); await new Promise(f => setTimeout(f, 600));
          const ask = (document.querySelector('.lk-w .lk-say') || {}).textContent || '';
          const lab = [...document.querySelectorAll('.pl-paper svg text[data-l]')].find(x => x.getAttribute('data-l') === '7′'); if (lab) lab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          await new Promise(f => setTimeout(f, 600)); const tap = (document.querySelector('.lk-w .lk-say') || {}).textContent || ''; const hl = document.querySelectorAll('.pl-paper svg text.or-hl').length;
          const x = document.querySelector('.lk-w .lk-x'); if (x) x.click();
          return { e: e ? e.html.replace(/<[^>]+>/g, '').slice(0, 160) : '', ask: ask.slice(0, 120), tap: tap.slice(0, 120), hl, lab: !!lab }; });
        if (!/шаге 4/.test(r.e) || !/линия связи из 7″/.test(r.e)) B(dev.name + ': откуда точка 7′ (№72)', r.e);
        if (!/Точка 2″/.test(r.ask) || !/Как построена/.test(r.ask)) B(dev.name + ': «Как мы нашли точку 2?» — ответ по точке', r.ask);
        if (!r.lab || !/Точка 7′/.test(r.tap) || r.hl < 1) B(dev.name + ': касание подписи 7′ — откуда точка, подпись мигает', JSON.stringify(r)); }
      /* 06.12: то же для ИГ (ORIGIN.ig): тетрадь, задание 7, шаг 6 — 7″ с главного вида, 7′ по вертикальной линии связи, 7‴ — высота и глубина от оси */
      await check('#/ig/wb/7', '#igbPic .lk-b', 'ИГ тетрадь, задание 7');
      { const r = await page.evaluate(async () => { const w8 = ms => new Promise(f => setTimeout(f, ms));
          for (let i = 0; i < 5; i++) { document.querySelector('#igbNext').click(); await w8(250); }
          for (let i = 0; i < 40 && ![...document.querySelectorAll('#igbPic svg text')].some(x => x.textContent === '7′'); i++) await w8(250);
          document.querySelector('#igbPic .lk-b').click(); await w8(500); const w = document.querySelector('.lk-w');
          w.querySelector('.lk-in input').value = 'Откуда точка 7‴?'; w.querySelector('.lk-in').requestSubmit(); await w8(600);
          const ask = (document.querySelector('.lk-w .lk-say') || {}).textContent || '';
          const lab = [...document.querySelectorAll('#igbPic svg text')].find(x => x.textContent === '7′'); if (lab) { lab.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); lab.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
          await w8(600); const tap = (document.querySelector('.lk-w .lk-say') || {}).textContent || ''; const hl = document.querySelectorAll('#igbPic svg text.or-hl').length;
          const x = document.querySelector('.lk-w .lk-x'); if (x) x.click();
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
      /* агент отвечает сам: термин — из словаря */
      { const r = await page.evaluate(async () => { const i = document.querySelector('#hsearch .sr-in'); i.value = 'что такое горизонталь'; i.dispatchEvent(new Event('input', { bubbles: true }));
          await new Promise(f => setTimeout(f, 800)); const s = document.getElementById('agSay'); return s && !s.hidden ? s.textContent : ''; });
        if (!/Горизонталь/.test(r)) B(dev.name + ': агент — «что такое горизонталь» из словаря', r.slice(0, 80)); }
      /* тот же движок: вариант ДЗ — карточка с кнопкой разбора и источником; номер задачи — «Открыть задачу» */
      { const r = await page.evaluate(async () => { const i = document.querySelector('#hsearch .sr-in'), say = () => document.getElementById('agSay');
          i.value = 'дз 4 вариант 13'; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(f => setTimeout(f, 900));
          const v = [...say().querySelectorAll('.mm-act a')].map(a => a.getAttribute('href')), src = (say().querySelector('.mm-src') || {}).textContent || '';
          i.value = 'задача 47'; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(f => setTimeout(f, 900));
          return { v, src, t: [...say().querySelectorAll('.mm-act a')].map(a => a.textContent + ' ' + a.getAttribute('href')).join(' ') }; });
        if (!r.v.includes('#/ng4/13') || !/решатель: ng4\/13/.test(r.src)) B(dev.name + ': главная — «дз 4 вариант 13» → разбор с источником', JSON.stringify(r));
        if (!/Открыть задачу №47 .*#\/ng\/tasks\/47/.test(r.t)) B(dev.name + ': главная — «задача 47» → «Открыть задачу №47»', r.t); }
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
