/* ═══════════ Защита точек ДЗ 5 и ДЗ 6 (new/igpt.js, копия /new/) ═══════════
   Решатель на всех вариантах: каждый тип точек варианта даёт задачу; данная проекция — первая точка детали на луче взгляда;
   ответ лежит на поверхности (или в толще материала — для штриховки); видимость сверена отдельным лучом (cross),
   а не тем же vis(); в текстах нет undefined/NaN. Проверка ответа: верный → «защищено», зеркальный (перёд/зад) → mirror,
   сдвиг по линии связи → link, неверная видимость и неверный способ ловятся. Интерфейс на телефоне: вкладка «Защита точек»,
   полная защита нажатиями → «Защищено!», Разбор, Тренировка, Поставь сам; агент по «научи защищать точки» открывает вкладку; без ошибок JS и горизонтальной прокрутки.
   node tests/igpt.js [--quick] — отдельно; в run.js — блок igpt. */
const http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
async function run(o) {
  o = o || {}; const quick = o.quick || process.argv.includes('--quick');
  const bad = [], B = (rule, msg) => bad.push({ name: 'Защита точек', rule, msg: String(msg).slice(0, 400) }), info = [];
  const srv = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const p = path.join(ROOT, f);
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
  await new Promise(res => srv.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + srv.address().port;
  const { chromium, devices } = require('playwright'), br = await chromium.launch();
  try {
    const c = await br.newContext(devices['iPhone 13']);
    await c.route(u => !u.href.startsWith(base), r => r.abort());
    await c.addInitScript(() => { try { localStorage.setItem('nch-preview-ok', '1'); localStorage.setItem('nch_consent', '1'); localStorage.setItem('mm_off', '1'); } catch (e) {} });
    const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(base + '/new/#/ig6/9/pt', { waitUntil: 'load' });
    await p.waitForFunction(() => document.querySelector('#igPt .igpt'), null, { timeout: 60000 }).catch(() => B('вкладка', '#/ig6/9/pt: «Защита точек» не открылась'));

    /* 1. решатель на вариантах */
    const N = await p.evaluate(() => { const L = d => Object.keys(DZR.get(d).parts()).map(Number).filter(n => n > 0 && DZR.get(d).part(n)); return { ig5: L('ig5'), ig6: L('ig6') }; });
    for (const dz of ['ig5', 'ig6']) {
      const ns = quick ? [1, 7, 16, 25].filter(n => N[dz].includes(n)) : N[dz];
      const r = await p.evaluate(({ dz, ns }) => {
        const out = { bad: [], tasks: 0, cells: 0, mir: 0, mirOk: 0 }, d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        const IMG = (v, p) => v === 'F' ? [p[0], p[2]] : v === 'T' ? [p[0], p[1]] : [p[1], p[2]];
        for (const n of ns) { let C; try { C = IGPT.ctx(dz, n); } catch (e) { out.bad.push(n + ': ctx ' + e.message); continue; }
          const cat = IGPT.catalog(C); out.cells += cat.length;
          if (cat.length < 5) out.bad.push(n + ': мало типов точек — ' + cat.join(','));
          for (const key of cat) { let t = null; for (let sd = 3; sd < 9 && !t; sd++) t = IGPT.task(C, { key }, sd); if (!t) { out.bad.push(n + ' ' + key + ': нет задачи'); continue; } out.tasks++;
            let pl; try { pl = IGPT.solve(C, t); } catch (e) { out.bad.push(n + ' ' + key + ': solve ' + e.message); continue; }
            const tag = dz + '-' + n + ' ' + key + ' ';
            /* данная проекция — первая точка на луче (с учётом разреза) */
            const ab = IMG(pl.v, pl.p), X = IGPT.cross(C, pl.v, ab[0], ab[1]).filter(x => x.into)[0];
            if (pl.cls !== 'out' && (!X || d3(X.p, pl.p) > 0.6)) out.bad.push(tag + 'данная проекция не первая на луче');
            /* ответ: на поверхности (кроме штриховки — там внутри материала) */
            const j = C.J.T(...pl.p); if (pl.cls === 'cutp' ? j > 0.05 : Math.abs(j) > 0.08) out.bad.push(tag + 'точка не на детали, J=' + j.toFixed(3));
            /* видимость — отдельной проверкой по первому пересечению */
            /* поверхность, видимая на виде ребром (линией), и ребро: там видимость — по стороне грани, лучом не сверить */
            const nr = pl.cls === 'cutp' ? null : IGPT._normal(C, pl.p), DIR = { F: [0, 1, 0], T: [0, 0, -1], L: [1, 0, 0] };
            for (const w of pl.order) { if (pl.cls === 'edge' || pl.cls === 'out' || (nr && Math.abs(nr[0] * DIR[w][0] + nr[1] * DIR[w][1] + nr[2] * DIR[w][2]) < 0.15)) continue; const ab2 = IMG(w, pl.p), Y = IGPT.cross(C, w, ab2[0], ab2[1]).filter(x => x.into)[0], first = Y && d3(Y.p, pl.p) < 0.6;
              const want = pl.vis[w] === 'v'; if (pl.cls !== 'cutp' && want !== !!first && pl.cls !== 'out') out.bad.push(tag + w + ': видимость ' + pl.vis[w] + ', а первая на луче — ' + (first ? 'она' : 'другая'));
              if (pl.cls === 'cutp' && want) out.bad.push(tag + w + ': точка в толще материала видна'); }
            /* тексты */
            const txt = pl.say + pl.steps.map(s => s.title + s.html).join('');
            if (/undefined|NaN|null|\[object/.test(txt)) out.bad.push(tag + 'в тексте: ' + txt.match(/.{0,30}(undefined|NaN|null|\[object).{0,20}/)[0]);
            if (pl.steps.length < 3) out.bad.push(tag + 'шагов ' + pl.steps.length);
            /* проверка ответа */
            const m = {}; pl.order.forEach(w => m[w] = { q: pl.proj[w], s: pl.vis[w] === 'v' ? 'v' : 'h' });
            const tol = 9, ok = IGPT.check(pl, m, tol, pl.ok[0]); if (!ok.ok) out.bad.push(tag + 'верный ответ не принят');
            const w0 = pl.order[0], wv = JSON.parse(JSON.stringify(m)); wv[w0].s = wv[w0].s === 'v' ? 'h' : 'v'; if (IGPT.check(pl, wv, tol, pl.ok[0]).per[w0].vOk) out.bad.push(tag + 'неверная видимость принята');
            const wrongHow = ['flat', 'par', 'sec', 'axis'].find(x => !pl.ok.includes(x)); if (IGPT.check(pl, m, tol, wrongHow).ok) out.bad.push(tag + 'неверный способ принят');
            const wl = pl.order.find(w => [pl.v, w].sort().join('') === 'FT' || [pl.v, w].sort().join('') === 'FL');
            if (wl) { const sh = JSON.parse(JSON.stringify(m)), FT = [pl.v, wl].sort().join('') === 'FT'; sh[wl].q = FT ? [sh[wl].q[0] + 30, sh[wl].q[1]] : [sh[wl].q[0], sh[wl].q[1] + 30];
              const e = IGPT.check(pl, sh, tol, pl.ok[0]).per[wl]; if (e.at || (e.err !== 'link' && !e.cq)) out.bad.push(tag + 'сдвиг с линии связи: ' + e.err); }
            const mw = pl.order.find(w => w !== 'F' && Math.abs(pl.p[1]) >= 3);
            if (mw) { out.mir++; const cm = (pl.cands[mw] || []).find(x => x.err === 'mirror'); if (cm) { const mm = JSON.parse(JSON.stringify(m)); mm[mw].q = cm.q; const e = IGPT.check(pl, mm, tol, pl.ok[0]).per[mw]; if (e.err === 'mirror') out.mirOk++; else out.bad.push(tag + 'зеркальная точка не распознана: ' + e.err); } else out.bad.push(tag + 'нет зеркального кандидата'); }
          } }
        return out; }, { dz, ns });
      info.push(`${dz}: вариантов ${ns.length}, типов точек ${r.cells}, задач ${r.tasks}, зеркальных ошибок распознано ${r.mirOk}/${r.mir}`);
      r.bad.slice(0, 25).forEach(x => B('решатель ' + dz, x)); if (r.bad.length > 25) B('решатель ' + dz, '…и ещё ' + (r.bad.length - 25));
    }

    /* 2. интерфейс: защита нажатиями */
    for (const [dz, n] of [['ig5', 7], ['ig6', 9]]) {
      await p.goto(base + '/new/#/' + dz + '/' + n + '/pt', { waitUntil: 'load' });
      if (!(await p.waitForFunction(k => { const h = document.querySelector('#igPt'); return h && h.igpt && h.igpt.C.dz + '-' + h.igpt.C.n === k; }, dz + '-' + n, { timeout: 60000 }).catch(() => null))) { B('вкладка', dz + '-' + n + ': не открылась'); continue; }
      await p.evaluate(() => document.querySelector('#igPt').igpt.setMode('def')); await p.waitForTimeout(300);
      const res = await p.evaluate(async () => {
        const H = document.querySelector('#igPt'), pl = H.igpt.plan, svg = H.querySelector('#igptPic svg'), wait = t => new Promise(r => setTimeout(r, t));
        if (!pl) return 'нет задачи';
        for (const w of pl.order) { const pt = svg.createSVGPoint(); pt.x = pl.proj[w][0]; pt.y = pl.proj[w][1]; const q = pt.matrixTransform(svg.getScreenCTM());
          svg.dispatchEvent(new MouseEvent('click', { clientX: q.x, clientY: q.y, bubbles: true })); await wait(30);
          const b = H.querySelector(`[data-vw="${w}"][data-s="${pl.vis[w] === 'v' ? 'v' : 'h'}"]`); if (!b || b.disabled) return 'кнопка видимости ' + w; b.click(); await wait(30); }
        const hb = H.querySelector(`[data-how="${pl.ok[0]}"]`); if (!hb) return 'нет верного способа среди вариантов'; hb.click(); await wait(30);
        const go = H.querySelector('[data-a="go"]'); if (go.disabled) return '«Проверить» не включилась'; go.click(); await wait(50);
        return H.querySelector('#igptRes').innerText; });
      if (!/Защищено/.test(res)) B('защита', dz + '-' + n + ': ' + res.slice(0, 200));
      /* разбор, тренировка, поставь сам */
      const ui = await p.evaluate(async () => { const H = document.querySelector('#igPt'), wait = t => new Promise(r => setTimeout(r, t)), o = [];
        H.igpt.setMode('ex'); await wait(100); const nx = H.querySelector('#igptPl [data-a="1"]'); if (!H.querySelectorAll('.igpt-tabs button').length || !nx) o.push('разбор пуст'); else { for (let i = 0; i < 8 && !nx.disabled; i++) { H.querySelector('#igptPl [data-a="1"]').click(); await wait(20); } if (!H.querySelector('.igpt-say')) o.push('в конце разбора нет «Скажи преподавателю»'); }
        H.igpt.setMode('tr'); await wait(100); if (!H.querySelector('[data-w],[data-h]')) o.push('тренировка без вопросов');
        H.igpt.setMode('own'); await wait(50); const svg = H.querySelector('#igptPic svg'), C = H.igpt.C, tk = IGPT.task(C, { v: 'F' }, 11), P = C.prj.F(tk.p);
        const pt = svg.createSVGPoint(); pt.x = P[0]; pt.y = P[1]; const q = pt.matrixTransform(svg.getScreenCTM()); svg.dispatchEvent(new MouseEvent('click', { clientX: q.x, clientY: q.y, bubbles: true })); await wait(50);
        if (!H.querySelector('[data-a="me"]')) o.push('«Поставь сам»: точка не разобрана — ' + H.querySelector('#igptP').innerText.slice(0, 120));
        if (document.documentElement.scrollWidth > innerWidth + 1) o.push('горизонтальная прокрутка ' + document.documentElement.scrollWidth);
        return o; });
      ui.forEach(x => B('интерфейс ' + dz + '-' + n, x));
    }
    /* вкладка на странице варианта без /pt: переключатель есть, по шагам — по умолчанию */
    await p.goto(base + '/new/#/ig5/3', { waitUntil: 'load' }); await p.waitForTimeout(2500);
    if (!(await p.locator('.igx-ptabs [data-t="pt"]').count())) B('вкладка', '#/ig5/3: нет переключателя «Защита точек»');
    await p.goto(base + '/new/#/ig4/3', { waitUntil: 'load' }); await p.waitForFunction(() => /ДЗ №4/.test(document.querySelector('#view').innerText), null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1500);
    if (await p.locator('.igx-ptabs').count()) B('вкладка', 'на ДЗ 4 переключателя быть не должно');
    /* агент: «научи защищать точки» открывает вкладку; вопросы начерта не перехватываются */
    await p.goto(base + '/new/#/ig5/7', { waitUntil: 'load' }); await p.waitForTimeout(2500);
    const ag = await p.evaluate(async () => { await MM.ready; const o = [], A = q => MM.ask(q) || {};
      const a = A('научи защищать точки'); if (!a.auto || a.auto.t !== 'pt') o.push('на варианте: ' + JSON.stringify(a.auto || null));
      else { MM.run(a.auto); await new Promise(r => setTimeout(r, 300)); if (!document.querySelector('.igx-ptabs [data-t="pt"]').classList.contains('on')) o.push('вкладка не открылась'); }
      const b = A('защита точек дз 6 вариант 7'); if (!b.auto || b.auto.href !== '#/ig6/7/pt') o.push('дз 6 вариант 7: ' + JSON.stringify(b.auto || null));
      for (const q of ['как найти проекцию точки на плоскость', 'как построить точку на сфере', 'что такое разрез']) if (/Защита точек/.test(A(q).t || '')) o.push('перехватил «' + q + '»');
      return o; });
    ag.forEach(x => B('агент', x));
    errs.slice(0, 5).forEach(e => B('ошибка JS', e));
    const st = await p.evaluate(() => { try { return Object.keys(JSON.parse(localStorage.getItem('igpt_v1') || '{}')); } catch (e) { return 'битый ' + e.message; } });
    if (!Array.isArray(st) || !st.length) B('хранение', 'igpt_v1: ' + JSON.stringify(st));
  } finally { await br.close(); srv.close(); }
  return { bad, info };
}
module.exports = { run };
if (require.main === module) run().then(({ bad, info }) => { info.forEach(x => console.log('·', x)); bad.forEach(x => console.log('✖', x.rule, '—', x.msg)); console.log(bad.length ? 'Защита точек: замечаний ' + bad.length : 'Защита точек: ошибок нет'); process.exit(bad.length ? 1 : 0); });
