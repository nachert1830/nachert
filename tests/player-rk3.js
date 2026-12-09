/* ═══════════ Плеер шагов и РК3 на телефоне (ночь 07.12, S2): баги владельца — проверка поведения ═══════════
   iPhone 13 (Playwright, тач) и компьютер 1366×900. Сервер РК3 — настоящий серверный код в процессе (tests/s2-harness.js).
   1. Размер листа: при листании шагов и задач (тетрадь начерта, РК3, ИГ ДЗ №4, IGL) рамка листа не меняется ни на пиксель.
   2. РК3: страница шага рисуется один раз (один .wrap.page, без второй анимации появления); пока задача грузится,
      «Потренироваться ещё» не видно (баг «мелькает синий текст»).
   3. РК3: «Дальше» всегда показывает другой шаг (в «реши сам» — сверку того же шага), двойное касание — масштаб, а не два шага.
   4. Назад: шаг и прошлая задача (кнопка, ← на клавиатуре, свайп вправо), та же задача и тот же шаг при возврате.
   5. Жесты: щипок увеличивает, один палец при увеличении сдвигает, двойное касание возвращает; кнопки «двигать» нет.
   6. Прошлые шаги блеклые (прозрачность < 0,5), текущий — яркий.
   7. CAM: focus / reset / highlight / drawIn есть и работают в плеере и в РК3.
   Плюс время смены шага (мс) — в отчёт.  node tests/player-rk3.js [--shots=папка] */
'use strict';
const {setup}=require('./s2-harness.js');
const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')); return a?a.split('=')[1]:null; };
async function run(){ const {chromium,devices}=require('playwright'), br=await chromium.launch(), bad=[], info=[];
  const add=(n,m)=>bad.push(n+': '+m);
  try{
    const H=await setup(br,devices['iPhone 13']), p=H.page, errs=[]; p.on('pageerror',e=>errs.push(String(e)));
    const cdp=await p.context().newCDPSession(p);
    const touch=async(pts,type)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],i)=>({x,y,id:i}))});
    const tap=async(x,y)=>{ await touch([[x,y]],'touchStart'); await p.waitForTimeout(40); await touch([],'touchEnd'); };
    const box=async s=>{ const e=await p.$(s); return e&&e.boundingBox(); };
    /* ── 1. тетрадь: размер листа ── */
    for(const n of [5,38,44,60]){ await p.goto(H.URL+'new/#/ng/tasks/'+n); await p.waitForTimeout(900); const S=new Set(), T=[];
      for(let i=0;i<7;i++){ S.add(await p.evaluate(()=>{ const q=document.querySelector('.pl-paper'); if(!q) return 'none'; const r=q.getBoundingClientRect(); return Math.round(r.width)+'x'+Math.round(r.height); }));
        const t=await p.evaluate(()=>new Promise(res=>{ const b=document.querySelector('.pl-main.pl-next,.pl-main.pl-nextpart'); if(!b) return res(-1); const t0=performance.now(); b.click(); requestAnimationFrame(()=>res(performance.now()-t0)); }));
        if(t<0) break; T.push(t); await p.waitForTimeout(250); }
      if(S.size>1) add('Тетрадь №'+n,'лист меняет размер: '+[...S].join(', ')); info.push('тетрадь №'+n+': смена шага '+(T.length?Math.round(Math.max(...T)):'-')+' мс (макс.)'); }
    /* прошлые шаги — блеклые */
    await p.goto(H.URL+'new/#/ng/tasks/38'); await p.waitForTimeout(800); for(let i=0;i<3;i++){ await p.evaluate(()=>document.querySelector('.pl-main').click()); await p.waitForTimeout(250); }
    { const o=await p.evaluate(()=>{ const a=document.querySelector('.pl-paper svg.dwg .g-old line, .pl-paper svg.dwg .g-old path'), b=document.querySelector('.pl-paper svg.dwg .g-new line, .pl-paper svg.dwg .g-new path'), op=e=>+getComputedStyle(e).opacity*+getComputedStyle(e).strokeOpacity; return [a?op(a):null,b?op(b):null]; });
      if(!(o[0]!=null&&o[0]<.5)) add('Тетрадь','прошлые шаги не блеклые: opacity '+o[0]); if(!(o[1]==null||o[1]>.9)) add('Тетрадь','текущий шаг не яркий: '+o[1]); }
    /* CAM в плеере */
    { const r=await p.evaluate(async()=>{ if(!window.CAM||!window.PZ) return 'нет CAM/PZ'; const z=PZ.active(); if(!z) return 'нет активного чертежа';
        if(!CAM.focus('new',{ms:0})) return 'focus(new) не сработал'; await new Promise(r=>setTimeout(r,250)); const s1=z.Z.s; CAM.reset(0); await new Promise(r=>setTimeout(r,250));
        const n=CAM.highlight('new',300), d=CAM.drawIn('new',300); return s1>=1&&z.Z.s===1&&n>0&&d>=0?null:'s1='+s1+' s='+z.Z.s+' hl='+n; });
      if(r) add('CAM (тетрадь)',r); }
    /* жесты в плеере: щипок, сдвиг, двойное касание */
    { const b=await box('.pl-paper'); const cx=b.x+b.width/2, cy=b.y+b.height/2;
      await touch([[cx-30,cy],[cx+30,cy]],'touchStart'); for(let i=1;i<=8;i++){ await touch([[cx-30-i*12,cy],[cx+30+i*12,cy]],'touchMove'); await p.waitForTimeout(16); } await touch([],'touchEnd'); await p.waitForTimeout(300);
      const s1=await p.evaluate(()=>PZ.active().Z.s); if(!(s1>1.5)) add('Жесты (тетрадь)','щипок не увеличил: s='+s1);
      const x0=await p.evaluate(()=>PZ.active().Z.cx);   /* 09.12 (fix1): состояние — точка листа в центре (cx, cy); палец вправо — центр левее */ await touch([[cx,cy]],'touchStart'); for(let i=1;i<=6;i++){ await touch([[cx+i*10,cy]],'touchMove'); await p.waitForTimeout(16); } await touch([],'touchEnd'); await p.waitForTimeout(200);
      const x1=await p.evaluate(()=>PZ.active().Z.cx); if(!(x1<x0-2)) add('Жесты (тетрадь)','палец не сдвинул увеличенный чертёж: '+x0+' → '+x1);
      const k0=await p.evaluate(()=>document.querySelector('.pl-mt').textContent);
      await tap(cx,cy); await p.waitForTimeout(90); await tap(cx,cy); await p.waitForTimeout(500);
      const s2=await p.evaluate(()=>PZ.active().Z.s), k1=await p.evaluate(()=>document.querySelector('.pl-mt').textContent);
      if(s2!==1) add('Жесты (тетрадь)','двойное касание не вернуло масштаб: '+s2); if(k0!==k1) add('Жесты (тетрадь)','двойное касание сменило шаг'); }
    /* ── 2–5. РК3 ── */
    await p.route(/\/api\/rk3\/task/,async r=>{ await new Promise(z=>setTimeout(z,700)); await r.fallback(); });
    await p.goto(H.URL+'new/#/ng/rk3'); await p.waitForTimeout(1500);
    await p.evaluate(()=>{ window.__o={pages:new Set(),more:0,anim:0}; const t0=performance.now(); const tick=()=>{ const w=document.querySelector('#view .wrap.page.rk3-page.rkp-one'); if(w){ if(!w.dataset.t) w.dataset.t=Math.random().toString(36).slice(2,7); __o.pages.add(w.dataset.t); if(getComputedStyle(w).opacity<.99) __o.anim++; }
      const m=document.querySelector('.rk3-more'), sv=document.querySelector('.rk3-fig svg.dwg'); if(m&&!sv) __o.more++; if(performance.now()-t0<2600) requestAnimationFrame(tick); }; tick(); location.hash='#/ng/rk3/p/fig'; });
    await p.waitForTimeout(2800);
    { const o=await p.evaluate(()=>({pages:__o.pages.size,more:__o.more,anim:__o.anim}));
      if(o.pages!==1) add('РК3','страница шага собрана '+o.pages+' раза'); if(o.more) add('РК3','«Потренироваться ещё» видно, пока задача грузится ('+o.more+' кадров)'); if(o.anim) add('РК3','страница появляется с анимацией ('+o.anim+' кадров)'); }
    if(await p.$('[data-rk3pan],.rk3-panb')) add('РК3','кнопка «двигать чертёж» осталась');
    const fsz=()=>p.evaluate(()=>{ const f=document.querySelector('#rk3Sol .rk3-fig'); const r=f.getBoundingClientRect(); return Math.round(r.width)+'x'+Math.round(r.height); });
    const st=()=>p.evaluate(()=>{ const C=RK3P._.cur(); return {k:C.k,mode:C.mode,rev:!!C.rev[C.k],em:(document.querySelector('#rk3Sol .gp-bar em')||{}).textContent,id:C.id}; });
    { const S=new Set([await fsz()]), T=[]; const N=await p.evaluate(()=>RK3P._.cur().sq.steps.length);
      for(let i=0;i<N;i++){ const t=await p.evaluate(()=>new Promise(res=>{ const b=document.querySelector('#rk3Sol [data-sstep="1"]'); const t0=performance.now(); b.click(); requestAnimationFrame(()=>res(performance.now()-t0)); })); T.push(t); await p.waitForTimeout(200); S.add(await fsz()); }
      if(S.size>1) add('РК3','лист меняет размер: '+[...S].join(', ')); info.push('РК3 «фигура на прямой»: смена шага '+Math.round(Math.max(...T))+' мс (макс.), '+Math.round(T.reduce((a,b)=>a+b,0)/T.length)+' мс в среднем');
      for(const t of ['perp','tsph','csph']){ await p.goto(H.URL+'new/#/ng/rk3/p/'+t); await p.waitForTimeout(1500); S.add(await fsz()); await p.evaluate(()=>document.querySelector('#rk3Sol [data-sstep="1"]').click()); await p.waitForTimeout(250); S.add(await fsz()); }
      if(S.size>1) add('РК3','лист разный у разных задач: '+[...S].join(', ')); }
    /* касание — следующий шаг; двойное касание — масштаб, шаг тот же */
    await p.goto(H.URL+'new/#/ng/rk3/p/fig'); await p.waitForTimeout(1500); await p.evaluate(()=>{ const C=RK3P._.cur(); C.mode='watch'; C.k=0; C.rev={}; C.redraw(); }); await p.waitForTimeout(300);
    { const b=await box('#rk3Sol .rk3-fig'), cx=b.x+b.width/2, cy=b.y+b.height*.4; const a=await st(); if(process.env.DBG) console.log('DBG',JSON.stringify(b),JSON.stringify(a),await p.evaluate(([x,y])=>{ const e=document.elementFromPoint(x,y); return e&&(e.tagName+' '+(e.className.baseVal!=null?e.className.baseVal:e.className)); },[cx,cy]));
      await tap(cx,cy); await p.waitForTimeout(550); const c=await st(); if(c.k!==a.k+1) add('РК3','касание чертежа: шаг '+a.k+' → '+c.k);
      await tap(cx,cy); await p.waitForTimeout(80); await tap(cx,cy); await p.waitForTimeout(600); const d=await st(), s=await p.evaluate(()=>PZ.active().Z.s);
      if(d.k!==c.k) add('РК3','двойное касание сменило шаг: '+c.k+' → '+d.k); if(!(s>1.5)) add('РК3','двойное касание не приблизило: s='+s);
      await tap(cx,cy); await p.waitForTimeout(80); await tap(cx,cy); await p.waitForTimeout(600); if(await p.evaluate(()=>PZ.active().Z.s)!==1) add('РК3','повторное двойное касание не вернуло масштаб');
      /* свайп влево — дальше, вправо — назад */
      const sw=async dir=>{ await touch([[cx-dir*90,cy]],'touchStart'); for(let i=1;i<=6;i++){ await touch([[cx-dir*90+dir*i*30,cy]],'touchMove'); await p.waitForTimeout(16); } await touch([],'touchEnd'); await p.waitForTimeout(450); };
      const e0=await st(); await sw(-1); const e1=await st(); if(e1.k!==e0.k+1) add('РК3','свайп влево: '+e0.k+' → '+e1.k); await sw(1); const e2=await st(); if(e2.k!==e0.k) add('РК3','свайп вправо: '+e1.k+' → '+e2.k); }
    /* «реши сам»: «Дальше» на несверенном шаге = сверка этого шага, а не тот же чертёж под другим номером */
    { await p.evaluate(()=>{ const C=RK3P._.cur(); C.mode='try'; C.k=0; C.rev={}; C.redraw(); }); await p.waitForTimeout(300);
      const a=await st(); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300); const b=await st();
      if(!(b.k===a.k&&b.rev)) add('РК3','«реши сам», → на несверенном шаге: '+JSON.stringify(a)+' → '+JSON.stringify(b));
      await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300); const c=await st(); if(c.k!==a.k+1) add('РК3','«реши сам», → после сверки: '+JSON.stringify(c)); }
    /* назад: с условия — прошлая задача, та же задача и тот же шаг */
    { await p.goto(H.URL+'new/#/ng/rk3/p/perp'); await p.waitForTimeout(1500); for(let i=0;i<3;i++){ await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); }
      const a=await p.evaluate(()=>({seed:RK3P._.cur().seed,k:RK3P._.cur().k})); await p.goto(H.URL+'new/#/ng/rk3/p/fig'); await p.waitForTimeout(1500);
      const prevB=await p.$('#rk3Sol [data-sstep="-1"]'); if(!prevB) add('РК3','на условии нет кнопки «назад» на прошлую задачу');
      await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(1200); const b=await p.evaluate(()=>({h:location.hash,seed:RK3P._.cur().seed,k:RK3P._.cur().k}));
      if(b.h!=='#/ng/rk3/p/perp') add('РК3','← на условии не открыла прошлую задачу: '+b.h); else if(b.seed!==a.seed||b.k!==a.k) add('РК3','назад открыл другую задачу/шаг: '+JSON.stringify(a)+' → '+JSON.stringify(b)); }
    /* CAM в РК3 */
    { const r=await p.evaluate(async()=>{ const z=PZ.active(); if(!z||!z.box.closest('#rk3Sol')) return 'активный чертёж — не РК3'; const ok=CAM.focus('new',{ms:0}); await new Promise(r=>setTimeout(r,200)); CAM.reset(0); return ok?null:'focus не сработал'; }); if(r) add('CAM (РК3)',r); }
    if(errs.length) add('Ошибки JS',errs.slice(0,3).join(' | '));
    /* ── ИГ ── */
    for(const [h,nx,pic] of [['#/ig4/5','#igbNext','#igbPic'],['#/ig/learn','#iglSteps [data-a="1"]','#iglPic']]){ await p.goto(H.URL+'new/'+h); await p.waitForTimeout(2500); const S=new Set();
      for(let i=0;i<14;i++){ S.add(await p.evaluate(s=>{ const e=document.querySelector(s); if(!e) return 'none'; const r=e.getBoundingClientRect(); return Math.round(r.width)+'x'+Math.round(r.height); },pic));
        if(!await p.evaluate(s=>{ const b=document.querySelector(s); if(!b||b.disabled) return false; b.click(); return true; },nx)) break; await p.waitForTimeout(250); }
      if(S.size>1) add('ИГ '+h,'лист меняет размер: '+[...S].join(', ')); }
    await H.close();
    /* ── компьютер ── */
    const D=await setup(br,{viewport:{width:1366,height:900}}), q=D.page;
    for(const h of ['#/ng/tasks/38','#/ng/rk3/p/fig']){ await q.goto(D.URL+'new/'+h); await q.waitForTimeout(1500); const S=new Set();
      for(let i=0;i<6;i++){ S.add(await q.evaluate(()=>{ const e=document.querySelector('.pl-paper,#rk3Sol .rk3-fig'); const r=e.getBoundingClientRect(); return Math.round(r.width)+'x'+Math.round(r.height); }));
        await q.keyboard.press('ArrowRight'); await q.waitForTimeout(250); }
      if(S.size>1) add('Компьютер '+h,'лист меняет размер: '+[...S].join(', '));
      const b=await (await q.$('.pl-paper,#rk3Sol .rk3-fig')).boundingBox(); await q.mouse.move(b.x+b.width/2,b.y+b.height/2);
      /* 09.12 (fix1): без увеличения колесо листает страницу; масштаб — Ctrl+колесо (и щипок трекпада — это тоже wheel с ctrlKey) */
      await q.keyboard.down('Control'); await q.mouse.wheel(0,-400); await q.keyboard.up('Control'); await q.waitForTimeout(250);
      const s=await q.evaluate(()=>PZ.active()&&PZ.active().Z.s); if(!(s>1.2)) add('Компьютер '+h,'Ctrl+колесо не увеличило: '+s);
      const lf=await q.evaluate(()=>{ const t=PZ.active().layer().querySelector('text.lbl'); return t?t.getBoundingClientRect().height:0; }); await q.evaluate(()=>PZ.active().reset(0)); await q.waitForTimeout(250);
      const lf0=await q.evaluate(()=>{ const t=PZ.active().layer().querySelector('text.lbl'); return t?t.getBoundingClientRect().height:0; }); if(lf&&lf0&&Math.abs(lf-lf0)>1.5) add('Компьютер '+h,'подписи меняют размер при увеличении: '+lf0.toFixed(1)+' → '+lf.toFixed(1)+' px'); }
    await D.close();
  } finally { await br.close(); }
  return {bad,info}; }
if(require.main===module) run().then(({bad,info})=>{ info.forEach(x=>console.log('·',x)); bad.forEach(x=>console.log('✗',x)); console.log('Плеер и РК3: '+bad.length+' замечаний'); process.exit(bad.length?1:0); }).catch(e=>{ console.error(e); process.exit(1); });
module.exports={run};
