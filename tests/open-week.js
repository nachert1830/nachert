/* ═══ «Неделя открытых шагов перед РК3» и подарки заплатившим (08.12): проверка страниц и скриншоты ═══
   node tests/open-week.js [--shots]  — сервер тот же, что в облаке (createApp, хранилище в памяти, часы — 09.12), запросы к шлюзу
   перехватывает Playwright. Проверяет: бесплатный со входом открывает шаг 2; экран РК3 без новых плашек; в окне кнопки «РК3» (горит, пока не открыли) — анонс и сравнение, у платного яркая плашка
   с 3 кодами (размер > 0, не скрыта глобальными display:none), копирование кода и ссылки; ссылка друга подставляет код;
   окно наставника — «расширенный наставник» у платного. --shots — скриншоты в docs/launch/shots/open-week/. */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path');
let chromium; try{ ({chromium}=require('playwright')); }catch(e){ ({chromium}=require('/opt/node-tools/node_modules/playwright')); }
const ROOT=path.join(__dirname,'..'), SHOTS=process.argv.includes('--shots'), OUT=path.join(ROOT,'docs','launch','shots','open-week');
const API_HOST=(/connect-src 'self' (https:\/\/[^ ;"]*apigw\.yandexcloud\.net)/.exec(fs.readFileSync(path.join(ROOT,'new','index.html'),'utf8'))||[])[1]||'https://rk3-test.apigw.yandexcloud.net';
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
function serve(){ return new Promise(res=>{ const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html';
    const p=path.join(ROOT,f); if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end('нет'); }
    r.writeHead(200,{'Content-Type':TYPES[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); }).listen(0,'127.0.0.1',()=>res(srv)); }); }

async function server(UA,site){ const {club}=require('../server/test/helpers'), RK3=require('../server/lib/rk3'), PAY=require('../server/lib/pay'), T=require('../server/lib/rk3/tutor');
  const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv({}),pay:PAY.fromEnv({YOOKASSA_SHOP_ID:'1',YOOKASSA_SECRET:'s'}),fronts:['http://localhost:8787',site]}});
  c.clock.t=Date.parse('2026-12-09T09:00:00Z'); await c.owner();
  const free=(await c.yandex({id:'5001',first_name:'Аня'},{who:'free',ua:UA})).data.session;
  const paid=(await c.yandex({id:'5002',first_name:'Боря'},{who:'paid',ua:UA})).data.session;
  const code=(await c.call('POST','/api/admin/rk3/codes',{seats:1},{as:'owner'})).data.codes[0].code;
  await c.call('POST','/api/rk3/redeem',{code},{as:'paid'});
  const st=(await c.call('GET','/api/rk3/status',undefined,{as:'paid'})).data;
  /* один подарочный код уже активировал друг — статус «активирован ДД.ММ» */
  await c.yandex({id:'5003',first_name:'Гоша'},{who:'fr',ua:UA}); await c.call('POST','/api/rk3/redeem',{code:st.gift[2].code},{as:'fr'});
  const friend=(await c.yandex({id:'5004',first_name:'Вика'},{who:'fr2',ua:UA})).data.session;
  return {c,free,paid,friend,gift:st.gift}; }

(async()=>{
  const srv=await serve(), BASE='http://127.0.0.1:'+srv.address().port+'/', URL=BASE;
  const browser=await chromium.launch({executablePath:fs.existsSync('/opt/pw-browsers/chromium')?'/opt/pw-browsers/chromium':undefined}).catch(()=>chromium.launch());
  const bad=[], B=(n,m)=>bad.push(n+' · '+String(m).slice(0,300));
  if(SHOTS) fs.mkdirSync(OUT,{recursive:true});
  const DEV=[{name:'телефон',o:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}},{name:'компьютер',o:{viewport:{width:1280,height:900},deviceScaleFactor:2}}];
  for(const dev of DEV) for(const theme of ['light','dark']){ const tag=(dev.name==='телефон'?'phone':'desktop')+'-'+theme, N=dev.name+', '+(theme==='dark'?'тёмная':'светлая');
    const ctx=await browser.newContext(Object.assign({permissions:['clipboard-read','clipboard-write']},dev.o)), page=await ctx.newPage();
    const errs=[]; page.on('pageerror',e=>errs.push(String(e)));
    await ctx.addInitScript(th=>{ try{ localStorage.setItem('nch-preview-ok','1'); localStorage.setItem('nch2_theme',JSON.stringify(th)); if(navigator.serviceWorker) navigator.serviceWorker.register=()=>new Promise(()=>{}); }catch(e){} },theme);
    await page.goto(URL+'new/'); const UA=await page.evaluate(()=>navigator.userAgent);
    const S=await server(UA,URL);
    await ctx.route(u=>!u.href.startsWith(URL)&&!u.href.startsWith(API_HOST),r=>r.abort());
    await ctx.route(u=>u.pathname.endsWith('/lk/config.js'),r=>r.fulfill({status:200,contentType:'text/javascript',body:"window.CLUB_API='"+API_HOST+"';"}));
    await ctx.route(API_HOST+'/**',async r=>{ const q=r.request(), u=new globalThis.URL(q.url()), h={}; Object.entries(q.headers()).forEach(([k,v])=>{ h[k.toLowerCase()]=v; });
      const res=await S.c.app.handle({method:q.method(),path:u.pathname,query:Object.fromEntries(u.searchParams),headers:h,body:q.postData()||'',ip:'10.9.9.9',cookies:{}});
      await r.fulfill({status:res.statusCode,headers:res.headers,body:res.body}); });
    const as=async(tok,hash)=>{ await page.evaluate(t=>{ if(t) localStorage.setItem('lk_tok',t); else localStorage.removeItem('lk_tok'); sessionStorage.clear(); },tok);
      await page.goto(URL+'new/'+hash); await page.reload(); await page.waitForTimeout(1800); };
    const vis=sel=>page.evaluate(s=>{ const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(), cs=getComputedStyle(e); return {w:Math.round(r.width),h:Math.round(r.height),d:cs.display,v:cs.visibility,o:+cs.opacity}; },sel);
    const shown=async(sel,n)=>{ const r=await vis(sel); if(!r||r.w<=0||r.h<=0||r.d==='none'||r.v==='hidden'||r.o===0) B(N+': '+n,'не видно: '+JSON.stringify(r)); return r; };
    const shot=async(name,full)=>{ if(SHOTS){ await page.evaluate(()=>document.querySelectorAll('.ckn').forEach(x=>x.style.display='none')); await page.screenshot({path:path.join(OUT,name+'-'+tag+'.png'),fullPage:!!full}); } };
    /* 1. бесплатный со входом — шаг 2 открыт */
    await as(S.free,'#/ng/rk3/p/fig'); await page.waitForTimeout(1200);
    { const r=await page.evaluate(()=>({sheet:!!document.querySelector('#rk3Sol .rk3-fig svg, #rk3Sol svg'),lock:!!document.querySelector('.rk3-lock'),free:(document.querySelector('.rk3-free')||{}).textContent||''}));
      if(!r.sheet||r.lock) B(N+': бесплатный со входом — шаг 2 открыт',JSON.stringify(r));
      if(!/Шаги 1–6 — бесплатно до 13\.12/.test(r.free)) B(N+': подпись «Шаги 1–6 — бесплатно до 13.12»',r.free); }
    await shot('free-step2');
    { await page.goto(URL+'new/#/ng/rk3/p/csph'); await page.waitForTimeout(1500); const t=await page.evaluate(()=>document.querySelector('#view').innerText);
      if(!/доступ|Открыть|оплат/i.test(t)) B(N+': шаг 7 бесплатному — закрыт',t.slice(0,200)); }
    /* 2. страница оплаты: анонс и сравнение */
    await as(null,'#/ng/rk3'); await shot('guest-wall');
    await as(null,'#/ng/rk3/p/tsph'); { const ok=await page.evaluate(()=>!!document.querySelector('#rk3Sol svg')&&!document.querySelector('.rk3-lock')); if(!ok) B(N+': гость — шаг 4 открыт без входа','нет чертежа'); }
    await as(S.free,'#/ng/rk3/buy'); await shown('.rk3w','анонс недели на странице оплаты'); await shown('.rk3c','сравнение на странице оплаты');
    { const t=await page.evaluate(()=>document.querySelector('.rk3c').innerText);
      for(const k of ['Бесплатно, до 13.12','шаги 1–6','С оплатой','шаги 7–11','пробный РК3 с билетами','расширенный ИИ-наставник','3 промокода друзьям','доступ до']) if(!t.includes(k)) B(N+': сравнение — «'+k+'»',t); }
    await shot('buy',true);
    /* 3. экран РК3 — без новых плашек (решение автора 08.12: всё о неделе, подарке и промокодах — в окне кнопки «РК3» справа сверху) */
    const panel=async()=>{ await page.evaluate(()=>{ document.querySelectorAll('body>.rk3-jw').forEach(x=>x.remove()); const b=document.getElementById('rk3Hdr'); if(b) b.click(); }); await page.waitForTimeout(1300); };
    await as(S.free,'#/ng/rk3'); await shot('free-wall');
    { const r=await page.evaluate(()=>({n:document.querySelectorAll('#view .rk3w,#view .rk3c,#view .rk3g').length,hot:!!document.querySelector('#rk3Hdr.hot')}));
      if(r.n) B(N+': экран РК3 — без плашек недели и подарка',r.n); if(!r.hot) B(N+': кнопка «РК3» подсвечена, пока не открыли','нет .hot'); }
    await panel(); await shown('.rk3p .rk3w','окно «РК3»: анонс недели (бесплатный)'); await shown('.rk3p .rk3c','окно «РК3»: сравнение (бесплатный)');
    await shot('free-panel');
    await page.evaluate(()=>document.querySelectorAll('body>.rk3-jw').forEach(x=>x.remove()));
    if(await page.evaluate(()=>!!document.querySelector('#rk3Hdr.hot'))) B(N+': подсветка кнопки гаснет после открытия','всё ещё .hot');
    /* 4. платный: подарок с 3 кодами — в окне «РК3» */
    await as(S.paid,'#/ng/rk3');
    if(await page.evaluate(()=>document.querySelectorAll('#view .rk3g,#view .rk3w,#view .rk3c').length)) B(N+': экран РК3 платного — без плашек','есть');
    await page.evaluate(()=>localStorage.removeItem('rk3_panel_seen2')); await panel(); await shown('.rk3p .rk3g','окно «РК3»: «Подарок: 3 промокода»');
    { const r=await page.evaluate(()=>{ const g=document.querySelector('.rk3p .rk3g'); return {h:(g.querySelector('h2')||{}).textContent||'',n:g.querySelectorAll('.rk3g-cd').length,used:[...g.querySelectorAll('.rk3g-st')].map(x=>x.textContent),txt:g.innerText,
        btn:[...g.querySelectorAll('.rk3g-b .btn')].map(b=>{ const r=b.getBoundingClientRect(); return [b.textContent,Math.round(r.width),Math.round(r.height)]; }),over:g.scrollWidth>g.clientWidth+1}; });
      if(!/🎁 Подарок: 3 промокода для друзей/.test(r.h)||r.n!==3) B(N+': плашка — заголовок и 3 кода',JSON.stringify(r));
      if(!r.used.includes('свободен')||!r.used.some(x=>/^активирован \d\d\.\d\d$/.test(x))) B(N+': статус кодов',JSON.stringify(r.used));
      if(/Гоша|Вика/.test(r.txt)) B(N+': имя друга не показывать',r.txt);
      if(r.btn.length!==4||r.btn.some(b=>b[1]<60||b[2]<36)) B(N+': кнопки «Скопировать код / ссылку»',JSON.stringify(r.btn));
      if(r.over) B(N+': плашка — ничего не вылезает по ширине','scrollWidth > clientWidth'); }
    await shot('paid-panel');
    await page.click('.rk3p .rk3g [data-rk3gc]'); await page.waitForTimeout(300);
    { const t=await page.evaluate(()=>navigator.clipboard.readText().catch(()=>'')); if(t!==S.gift[0].code) B(N+': «Скопировать код»',t); }
    await page.click('.rk3p .rk3g [data-rk3gl]'); await page.waitForTimeout(300);
    { const t=await page.evaluate(()=>navigator.clipboard.readText().catch(()=>'')); if(t!=='https://nachert1830.ru/new/#/ng/rk3/buy/'+S.gift[0].code) B(N+': «Скопировать ссылку»',t);
      const b=await page.evaluate(()=>document.querySelector('.rk3p .rk3g [data-rk3gl]').textContent); if(!/Скопировано/.test(b)) B(N+': отклик «Скопировано»',b); }
    await page.evaluate(()=>document.querySelectorAll('body>.rk3-jw').forEach(x=>x.remove()));
    await shot('paid-hub');
    /* 5. наставник у платного — «расширенный (бета)» */
    await as(S.paid,'#/ng/rk3/p/csph'); await page.waitForTimeout(800);
    await page.evaluate(()=>{ try{ RK3T.open(); }catch(e){} }); await page.waitForTimeout(800);
    { const r=await vis('.rk3t-plus'); const t=await page.evaluate(()=>(document.querySelector('.rk3t-plus')||{}).innerText||'');
      if(!r||r.h<=0) B(N+': наставник — плашка «Расширенный ИИ-наставник (бета)»',JSON.stringify(r));
      if(!/Расширенный ИИ-наставник \(бета\) — подарок к РК3/.test(t)||!/нажми 👎, проверенные подсказки работают всегда/.test(t)) B(N+': текст плашки наставника',t); }
    await shot('paid-tutor');
    /* 6. ссылка друга: код подставлен */
    await as(S.friend,'#/ng/rk3/buy/'+S.gift[0].code);
    { const v=await page.evaluate(()=>{ const i=document.getElementById('rk3CodeIn'); return i?i.value:null; }); if(v!==S.gift[0].code) B(N+': ссылка друга — код подставлен',v); }
    await page.click('[data-rk3code] button'); await page.waitForTimeout(1500);
    { const ok=await page.evaluate(()=>/Готово|открыт/i.test(document.querySelector('#view').innerText)); if(!ok) B(N+': ссылка друга — активация',await page.evaluate(()=>document.querySelector('#view').innerText.slice(0,200))); }
    if(errs.length) B(N+': ошибки JS',errs.join(' | '));
    await ctx.close(); }
  await browser.close(); srv.close();
  console.log(bad.length?'Замечания ('+bad.length+'):\n'+bad.join('\n'):'Неделя открытых шагов и подарки: всё в порядке'+(SHOTS?' · скриншоты: '+path.relative(ROOT,OUT):''));
  process.exit(bad.length?1:0);
})().catch(e=>{ console.error(e); process.exit(2); });
