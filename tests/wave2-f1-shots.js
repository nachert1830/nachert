/* Снимки F1 (e11-fade «Пример с пропусками»): условие задачи темы «perp» в ветвях off / on, телефон 390×844 и компьютер 1280×900, светлая и тёмная тема,
   плюс on-go — после нажатия (первые k шагов показаны, шаг 1). deviceScaleFactor 2, Math.random с зерном (вариант задачи тот же).
   node tests/wave2-f1-shots.js <папка> — по умолчанию docs/launch/shots/f1. Печатает JSON: размер и видимость кнопки по каждому снимку. */
'use strict';
const path=require('path'), fs=require('fs'), ROOT=path.join(__dirname,'..'), OUT=process.argv[2]||path.join(ROOT,'docs','launch','shots','f1');
const {setup}=require('./s2-harness.js');
const VIEWS={phone:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true},desktop:{viewport:{width:1280,height:900},deviceScaleFactor:2}};
const seeded=()=>{ let h=20261208; Math.random=()=>{ h=Math.imul(h^(h>>>15),2246822507)>>>0; h=Math.imul(h^(h>>>13),3266489909)>>>0; h^=h>>>16; return (h>>>0)/4294967296; }; };
async function one(br,view,arm,theme,go){ const H=await setup(br,VIEWS[view]), p=H.page, errs=[]; p.on('pageerror',e=>errs.push(''+e));
  try{ await p.addInitScript(seeded);
    await p.addInitScript(([a,t])=>{ try{ localStorage.setItem('lab_force_e11-fade',a); localStorage.setItem('rk3x','0'); localStorage.setItem('nch2_theme',JSON.stringify(t)); localStorage.removeItem('f1-n-perp'); document.documentElement.setAttribute('data-theme',t);
      new MutationObserver(()=>{ if(document.documentElement.getAttribute('data-theme')!==t) document.documentElement.setAttribute('data-theme',t); }).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']}); }catch(e){} },[arm,theme]);
    await p.goto(H.URL+'new/#/ng/rk3/p/perp'); await p.reload(); await p.waitForTimeout(1800);
    await p.waitForFunction(()=>window.RK3P&&RK3P._.cur()&&RK3P._.cur().sq,null,{timeout:15000}); await p.waitForTimeout(700);
    if(go){ await p.click('.f1-go'); await p.waitForTimeout(700); }
    const info=await p.evaluate(()=>{ const b=document.querySelector('.f1-go'); if(!b) return {button:false}; const r=b.getBoundingClientRect(), cs=getComputedStyle(b); return {button:true,size:[Math.round(r.width),Math.round(r.height)],display:cs.display,visibility:cs.visibility,sub:b.querySelector('small').textContent}; });
    fs.mkdirSync(OUT,{recursive:true}); const name=[arm==='on'&&go?'on-go':arm,view,theme].join('-')+'.png';
    await p.screenshot({path:path.join(OUT,name),animations:'disabled'}); info.errs=errs; return [name,info]; } finally{ await H.close(); } }
(async()=>{ const {chromium}=require('playwright'), br=await chromium.launch(), R={};
  try{ for(const view of Object.keys(VIEWS)) for(const theme of ['light','dark']){ for(const arm of ['off','on']){ const [n,i]=await one(br,view,arm,theme,false); R[n]=i; }
      const [n,i]=await one(br,view,'on',theme,true); R[n]=i; } } finally{ await br.close(); }
  console.log(JSON.stringify(R,null,1)); })().catch(e=>{ console.error(e); process.exit(1); });
