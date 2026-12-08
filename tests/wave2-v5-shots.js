/* Снимки V5 e12-explain «Объясни одной фразой» (ветвь шага on — lab_force_e12-explain=on): «Решу сам», тема perp, ключевой шаг 1.
   1) glow — шаг сверен, кнопка наставника мягко горит (снимок на пике первого пульса) (телефон — главная кнопка строки под шагом, компьютер — звезда в углу);
   2) ask — окно наставника: вопрос «почему» и три объяснения его кнопками; 3) answer — неверный ответ и «Вот почему так: …».
   Телефон 390×844 и компьютер 1280×900, светлая и тёмная тема, deviceScaleFactor 1.
   node tests/wave2-v5-shots.js docs/launch/shots/v5   — печатает JSON; код 1, если не загорелось, нет трёх вариантов, ошибки страницы. */
'use strict';
const path=require('path'), fs=require('fs');
const OUT=process.argv[2]; const {setup}=require('./s2-harness.js');
const VIEWS={phone:{viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true},desktop:{viewport:{width:1280,height:900},deviceScaleFactor:1}};
const seeded=()=>{ let h=20261208; Math.random=()=>{ h=Math.imul(h^(h>>>15),2246822507)>>>0; h=Math.imul(h^(h>>>13),3266489909)>>>0; h^=h>>>16; return (h>>>0)/4294967296; }; };
const bad=[], out={};
async function run(br,view,theme){ const H=await setup(br,VIEWS[view]), p=H.page, errs=[], R={}; const tag=view+'-'+theme;
  p.on('pageerror',e=>errs.push('pageerror: '+e)); p.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource/.test(m.text())) errs.push('console: '+m.text()); });
  const snap=async(name,anim)=>{ if(!OUT) return; fs.mkdirSync(OUT,{recursive:true}); await p.mouse.move(0,0); if(!anim) await p.waitForTimeout(300);
    await p.screenshot({path:path.join(OUT,name+'-'+tag+'.png'),animations:anim?'allow':'disabled'}); };
  try{
    await p.addInitScript(seeded);
    await p.addInitScript(t=>{ try{ localStorage.setItem('lab_force_e12-explain','on'); localStorage.removeItem('tg_seen'); localStorage.setItem('rk3x','0'); localStorage.setItem('nch2_theme',JSON.stringify(t)); }catch(e){} },theme);
    await p.goto(H.URL+'new/#/ng/rk3/p/perp'); await p.reload(); await p.waitForTimeout(1800);
    await p.waitForFunction(()=>window.RK3P&&RK3P.tutorCtx&&RK3P.tutorCtx(),null,{timeout:15000});
    await p.evaluate(()=>{ const b=document.querySelector('.ckn [data-ck="n"]'); if(b) b.click(); });
    await p.evaluate(()=>{ const C=RK3P.tutorCtx(); if(C.mode!=='try') document.querySelector('[data-smode="try"]').click(); else if(C.k<0) document.querySelector('#rk3Sol [data-sstep="1"]').click(); }); await p.waitForTimeout(700);
    await p.click('#rk3Sol [data-sreveal]'); await p.waitForTimeout(900);
    R.glow=await p.evaluate(()=>{ const g=document.querySelector('.tg-glow'); if(!g) return null; g.scrollIntoView({block:'center'}); const r=g.getBoundingClientRect();
      return {cls:g.className,txt:g.innerText.trim(),box:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)],active:TUTORGLOW.active}; });
    if(!R.glow) bad.push(tag+': не загорелось');
    await p.waitForTimeout(550);   /* пик первого пульса (1,7 с на пульс; дальше — тихий ореол) */
    await snap('glow',true);
    await p.evaluate(()=>document.querySelector('.tg-glow').click()); await p.waitForTimeout(600);
    await p.click('.rk3t [data-tg="go"]'); await p.waitForTimeout(600);
    R.opts=await p.evaluate(()=>[...document.querySelectorAll('.rk3t [data-ex]')].map(b=>{ const r=b.getBoundingClientRect(); return {i:+b.dataset.ex,t:b.textContent,w:Math.round(r.width),h:Math.round(r.height),fit:r.left>=0&&r.right<=innerWidth}; }));
    if(R.opts.length!==3) bad.push(tag+': вариантов '+R.opts.length);
    if(R.opts.some(o=>!o.fit)) bad.push(tag+': вариант вылезает за экран');
    await snap('ask');
    await p.click('.rk3t [data-ex="1"]'); await p.waitForTimeout(600);
    R.answer=await p.evaluate(()=>[...document.querySelectorAll('.rk3t .rk3t-m')].slice(-2).map(m=>m.innerText.trim()));
    if(!/^Вот почему так: /.test(R.answer[1]||'')) bad.push(tag+': нет пояснения');
    await snap('answer');
    R.ev=await p.evaluate(()=>LABC.sent.filter(x=>x.e==='stp'||x.e==='expl').map(x=>JSON.stringify(x)));
  }catch(e){ bad.push(tag+': '+e.message.split('\n')[0]); }
  if(errs.length) bad.push(tag+': '+errs.join('; '));
  out[tag]=R; await H.close(); }
(async()=>{ const {chromium}=require('playwright'); const br=await chromium.launch();
  for(const v of ['phone','desktop']) for(const t of ['light','dark']) await run(br,v,t);
  await br.close(); console.log(JSON.stringify({bad,out},null,1)); process.exit(bad.length?1:0); })();
