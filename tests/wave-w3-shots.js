/* Снимки W3 (e7-next): страница раздела РК3 (#/ng/rk3), главная кнопка в ветвях engine / course. Телефон 390×844, компьютер 1280×800.
   Прогресс: решены шаги 1, 2 и 4 — engine ведёт туда, куда решил движок, course — на шаг 3. Кнопка должна выглядеть одинаково
   (цвет, шрифт, размер, место, рамка).
   node tests/wave-w3-shots.js <папка снимков> */
'use strict';
const path=require('path'), fs=require('fs'); const OUT=process.argv[2];
const {setup}=require('./s2-harness.js');
const VIEWS={phone:{viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true},desktop:{viewport:{width:1280,height:800},deviceScaleFactor:1}};
const bad=[], R={};
(async()=>{ const {chromium}=require('playwright'), br=await chromium.launch();
  try{ for(const view of Object.keys(VIEWS)){ for(const arm of ['engine','course']){
    const H=await setup(br,VIEWS[view]), p=H.page, errs=[]; p.on('pageerror',e=>errs.push(String(e)));
    try{ await p.goto(H.URL+'new/#/ng/rk3'); const ids=await p.evaluate(()=>RK3P.MAIN.map(t=>t.id));
      const t={}; [0,1,3].forEach(i=>{ t[ids[i]]={ok:20000,sol:1,r:[[20000,1,0,0,30,1]]}; });
      await p.addInitScript(([a,pr])=>{ try{ localStorage.setItem('lab_force_e7-next',a); localStorage.setItem('nch2_rk3p',pr); }catch(e){} },[arm,JSON.stringify({t,x:{best:0,h:[]}})]);
      await p.reload(); await p.waitForSelector('.rkq-hero .rkp-go',{timeout:20000}); await p.waitForTimeout(1500);
      await p.evaluate(()=>{ document.querySelector('.rkq-hero').scrollIntoView({block:'start'}); document.activeElement&&document.activeElement.blur&&document.activeElement.blur(); });
      await p.mouse.move(0,0); await p.waitForTimeout(500);
      R[arm+'-'+view]=await p.evaluate(()=>{ const a=document.querySelector('.rkq-hero .rkp-go'), b=a.getBoundingClientRect(), cs=getComputedStyle(a);
        return {arm:LABC.pick('e7-next'),href:a.getAttribute('href'),text:a.textContent.trim(),box:[b.left,b.top,b.width,b.height].map(Math.round),
          css:[cs.color,cs.backgroundColor,cs.fontSize,cs.fontWeight,cs.borderRadius,cs.boxShadow].join('|')}; });
      if(OUT){ fs.mkdirSync(OUT,{recursive:true}); await p.screenshot({path:path.join(OUT,arm+'-'+view+'.png'),animations:'disabled'});
        await (await p.$('.rkq-hero .rkp-go')).screenshot({path:path.join(OUT,arm+'-button-'+view+'.png'),animations:'disabled'}); }
      if(errs.length) bad.push(view+' '+arm+': '+errs.join(';'));
    } finally { await H.close(); } }
    const E=R['engine-'+view], C=R['course-'+view];
    if(E.css!==C.css) bad.push(view+': стиль кнопки различается'); if(E.box.slice(0,2).join()!==C.box.slice(0,2).join()||E.box[3]!==C.box[3]) bad.push(view+': место/высота кнопки различаются '+E.box+' / '+C.box);
    if(!/\/p\/\w+$/.test(C.href)) bad.push(view+': course не ведёт на шаг'); } }
  finally{ await br.close(); }
  console.log(JSON.stringify(R,null,1)); if(bad.length){ console.error('НЕ ПРОШЛО:',bad); process.exit(1); } console.log('ок'); })().catch(e=>{ console.error(e); process.exit(1); });
