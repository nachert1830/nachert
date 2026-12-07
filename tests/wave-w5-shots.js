/* Снимки W5 (e9-bank «Копилка ошибок»): страница раздела РК3 (#/ng/rk3) с накопленными ошибками в ветвях off / on
   и экран неверной сверки «Решу сам» (карточка H1) — там блока нет. Телефон 390×844 и компьютер 1280×800, deviceScaleFactor 1.
   Ошибки копятся по-настоящему: шаг perp, «Решу сам», ответ числом мимо допуска (addRes → копилка), затем ещё одна тема —
   через BANK.res (на исходной ветке без bank.js — ничего). Math.random — с зерном: варианты те же на любой ветке.
   node tests/wave-w5-shots.js <папка снимков> [корень репозитория — по умолчанию этот] [--arms=off,on] [--pfx=]
   Печатает JSON по снимкам; код 1, если: в on блок не виден (display, размер, правила display:none, в пределах экрана),
   в off блок есть, на экране ошибки блок есть, «Повторить» не открыл новый вариант той же темы в «Решу сам», ошибки консоли. */
'use strict';
const path=require('path'), fs=require('fs');
const OUT=process.argv[2], ROOT=path.resolve(process.argv[3]&&!process.argv[3].startsWith('--')?process.argv[3]:path.join(__dirname,'..'));
const arg=k=>(process.argv.find(a=>a.startsWith('--'+k+'='))||'').slice(k.length+3);
const ARMS=(arg('arms')||'off,on').split(','), PFX=arg('pfx');
const {setup}=require(path.join(ROOT,'tests','s2-harness.js'));
const VIEWS={phone:{viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true},desktop:{viewport:{width:1280,height:800},deviceScaleFactor:1}};
const seeded=()=>{ let h=20261207; Math.random=()=>{ h=Math.imul(h^(h>>>15),2246822507)>>>0; h=Math.imul(h^(h>>>13),3266489909)>>>0; h^=h>>>16; return (h>>>0)/4294967296; }; };
const bad=[];
async function run(br,view,arm){ const H=await setup(br,VIEWS[view]), p=H.page, errs=[], R={};
  p.on('pageerror',e=>errs.push('pageerror: '+e)); p.on('console',m=>{ if(m.type()==='error') errs.push('console: '+m.text()); });
  const snap=async name=>{ if(!OUT) return; fs.mkdirSync(OUT,{recursive:true}); await p.mouse.move(0,0); await p.waitForTimeout(400);
    await p.screenshot({path:path.join(OUT,(PFX||arm)+'-'+name+'-'+view+'.png'),animations:'disabled'}); };
  try{
    await p.addInitScript(seeded);
    await p.addInitScript(a=>{ try{ localStorage.setItem('lab_force_e9-bank',a); localStorage.removeItem('bnk_v1'); localStorage.setItem('rk3x','0'); }catch(e){} },arm);
    /* 1) неверная сверка «Решу сам» на шаге perp */
    await p.goto(H.URL+'new/#/ng/rk3/p/perp'); await p.reload(); await p.waitForTimeout(1800);
    await p.waitForFunction(()=>window.RK3P&&RK3P._.cur()&&RK3P._.cur().sq,null,{timeout:15000});
    if(await p.evaluate(()=>RK3P._.cur().mode!=='try')){ await p.click('#rk3Sol [data-smode="try"]'); await p.waitForTimeout(600); }
    for(let i=0;i<40&&!(await p.$('#rk3Sol [data-snum]'));i++){ await p.evaluate(()=>{ const b=document.querySelector('#rk3Sol [data-sstep="1"]'); if(b) b.click(); }); await p.waitForTimeout(180); }
    const bad1=await p.evaluate(()=>{ const C=RK3P._.cur(); return String(Math.round((C.sq.ans+RK3P._.TOL+3)*10)/10).replace('.',','); });
    const sd0=await p.evaluate(()=>RK3P._.cur().seed);
    await p.fill('#rk3Sol [data-snum] input',bad1); await p.click('#rk3Sol [data-snum] button[type=submit]'); await p.waitForTimeout(900);
    R.fail=await p.evaluate(()=>({h1:!!document.querySelector('[data-labfail]'),bnk:!!document.querySelector('[data-bnk],.bnk-card'),self:RK3P._.cur().self,
      res:(LABC.sent||[]).filter(x=>x.e==='res').map(x=>x.ok),bankEv:(LABC.sent||[]).filter(x=>x.e==='bank').length}));
    if(R.fail.bnk) bad.push(view+' '+arm+': блок на экране ошибки');
    if(R.fail.bankEv) bad.push(view+' '+arm+': событие bank на экране ошибки');
    if(arm==='on'){ await p.evaluate(()=>{ const f=document.querySelector('[data-labfail]')||document.querySelector('#rk3Sol'); if(f) f.scrollIntoView({block:'center'}); }); await snap('fail'); }
    /* 2) вторая тема в копилке (на исходной ветке BANK нет — ничего) и страница раздела */
    R.t2=await p.evaluate(()=>{ const T=RK3P.MAIN[5]; try{ if(window.BANK) BANK.res(T.id,false,1,{sd:'zz'}); }catch(e){} return T.id; });
    await p.evaluate(()=>{ location.hash='#/ng/rk3'; }); await p.waitForTimeout(2500);
    await p.waitForSelector('.rkq-hero .rkp-go',{timeout:15000});
    await p.evaluate(()=>{ const h=document.querySelector('.rkq-hero'); h.scrollIntoView({block:'start'}); document.activeElement&&document.activeElement.blur&&document.activeElement.blur(); });
    await p.waitForTimeout(500);
    R.hub=await p.evaluate(()=>{ const x=document.querySelector('.bnk-card'), o={store:localStorage.getItem('bnk_v1'),on:window.LABC&&LABC.on?LABC.on('e9-bank'):null,
        ev:(LABC.sent||[]).filter(x=>x.e==='bank').map(x=>JSON.stringify(x))};
      if(!x) return o; const cs=getComputedStyle(x), b=x.getBoundingClientRect(), go=document.querySelector('.rkq-hero .rkp-go').getBoundingClientRect(), hide=[];
      for(const ss of document.styleSheets){ try{ for(const r of ss.cssRules){ if(r.selectorText&&r.style&&r.style.display==='none'){ for(const el of [x,...x.querySelectorAll('*')]){ try{ if(el.matches(r.selectorText)) hide.push(r.selectorText); }catch(_){} } } } }catch(_){} }
      Object.assign(o,{display:cs.display,visibility:cs.visibility,opacity:cs.opacity,size:[Math.round(b.width),Math.round(b.height)],box:[Math.round(b.top),Math.round(b.bottom)],
        belowGo:b.top>=go.bottom-0.5,inView:b.left>=0&&b.right<=innerWidth&&b.top<innerHeight,hideRules:[...new Set(hide)],text:x.innerText.replace(/\s+/g,' '),
        rows:[...x.querySelectorAll('.bnk-a')].map(a=>{ const r=a.getBoundingClientRect(); return [a.getAttribute('data-bnk-t'),getComputedStyle(a).display,Math.round(r.width),Math.round(r.height)]; })});
      return o; });
    await snap('hub');
    const vis=R.hub.display&&R.hub.display!=='none'&&R.hub.visibility!=='hidden'&&+R.hub.opacity>0&&R.hub.size[0]>0&&R.hub.size[1]>0&&!R.hub.hideRules.length&&R.hub.inView&&R.hub.belowGo;
    if(arm==='on'&&!vis) bad.push(view+' on: блок не виден '+JSON.stringify(R.hub));
    if(arm==='on'&&!(R.hub.rows||[]).some(r=>r[0]==='perp')) bad.push(view+' on: нет темы perp в блоке');
    if(arm==='on'&&!R.hub.ev.some(e=>/"n":2/.test(e)&&!/"a"/.test(e))) bad.push(view+' on: нет события показа bank {n:2}');
    if(arm==='off'&&R.hub.display) bad.push(view+' off: блок есть');
    if(arm==='off'&&R.hub.ev.length) bad.push(view+' off: событие bank');
    /* 3) «Повторить» по теме perp — новый вариант той же темы в «Решу сам» */
    if(arm==='on'&&R.hub.display){ await p.click('.bnk-a[data-bnk-t="perp"]'); await p.waitForTimeout(2500);
      R.go=await p.evaluate(s0=>{ const C=RK3P._.cur(); return {hash:location.hash,id:C&&C.id,mode:C&&C.mode,newSeed:!!C&&C.seed!==s0,
        ev:(LABC.sent||[]).filter(x=>x.e==='bank'&&x.a==='go').map(x=>JSON.stringify(x))}; },sd0);
      if(!(R.go.hash==='#/ng/rk3/p/perp'&&R.go.id==='perp'&&R.go.mode==='try'&&R.go.newSeed)) bad.push(view+' on: «Повторить» — не новый вариант в «Решу сам» '+JSON.stringify(R.go));
      if(!R.go.ev.some(e=>/"a":"go"/.test(e)&&/"t":"perp"/.test(e))) bad.push(view+' on: нет события bank a:go');
      /* назад на страницу раздела — новый заход, новый показ */
      await p.evaluate(()=>{ location.hash='#/ng/rk3'; }); await p.waitForTimeout(1500);
      R.back=await p.evaluate(()=>(LABC.sent||[]).filter(x=>x.e==='bank'&&!x.a).length); }
    const real=errs.filter(e=>!/Failed to load resource|net::ERR_/.test(e)); R.errs=real; R.netErrs=errs.length-real.length;
    if(real.length) bad.push(view+' '+arm+': ошибки консоли '+JSON.stringify(real));
    return R;
  } finally { await H.close(); } }
(async()=>{ const {chromium}=require('playwright'), br=await chromium.launch(), R={};
  try{ for(const view of Object.keys(VIEWS)) for(const arm of ARMS) R[(PFX||arm)+'-'+view]=await run(br,view,arm); }
  finally{ await br.close(); }
  console.log(JSON.stringify(R,null,1));
  if(bad.length){ console.error('НЕ ПРОШЛО:',bad); process.exit(1); } console.log('ок'); })().catch(e=>{ console.error(e); process.exit(1); });
