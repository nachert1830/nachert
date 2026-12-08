/* Снимки U1 «Сначала подумай» (new/think.js): разделы × ветви выкл/вкл, телефон и ноутбук, deviceScaleFactor 2.
   node tests/think-shots.js <папка снимков> [--only=tasks,dz,rk3]
   Для каждого раздела: off — страница; «выкл пиксель в пиксель»: снимок с заблокированным think.js и снимок ветви off сравниваются побайтно (разница — в отчёт и код 1);
   on — страница, блок «Какой первый шаг?», после «Показать» (решение открылось).
   Записи e18-think в lk/lib/lab.js может ещё не быть (её даёт регистратор): тогда подставляется заглушка off/on, ветвь — lab_force_e18-think. */
'use strict';
const path=require('path'), fs=require('fs');
const OUT=process.argv[2]; const arg=k=>(process.argv.find(a=>a.startsWith('--'+k+'='))||'').slice(k.length+3);
const ONLY=(arg('only')||'tasks,dz,rk3').split(',');
const {setup}=require(path.join(__dirname,'s2-harness.js'));
const VIEWS={phone:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true},desktop:{viewport:{width:1280,height:800},deviceScaleFactor:2}};
/* раздел → адрес, кнопка-«открывалка», ожидание готовности */
const SECS={tasks:{h:'#/ng/tasks/7',sel:'.pl.k0 .pl-main',ready:'.pl.k0 .pl-main',after:'.pl:not(.k0)'},
  surf:{h:'#/ng/tasks/73',sel:'.pl.k0 .pl-main',ready:'.pl.k0 .pl-main',after:'.pl:not(.k0)'},
  dz:{h:'#/ng2/3',sel:'.pl.k0 .pl-main',ready:'.pl.k0 .pl-main',after:'.pl:not(.k0)'},
  rk3:{h:'#/ng/rk3/p/perp',sel:'#rk3Sol [data-sstep="1"]',ready:'#rk3Sol [data-sstep="1"]',after:'#rk3Sol .rk3-sb [data-sstep="-1"]:not([disabled]),#rk3Sol .pdz-st,#rk3Sol .rkp-solt'}};
const STUB=()=>{ const L=window.LAB; if(!L) return; if(!L.byId('e18-think')) L.EXPS.push({id:'e18-think',start:'2026-12-08',stop:'2026-12-13',arms:['off','on'],control:'off',was:'off'});
  ['think','xself'].forEach(e=>{ if(L.EVENTS.indexOf(e)<0) L.EVENTS.push(e); }); };
const bad=[], errs=[];
async function open(br,view,sec,arm,block){ const H=await setup(br,VIEWS[view],{rk3:false}), p=H.page; const S=SECS[sec];
  p.on('pageerror',e=>errs.push(view+' '+sec+' '+arm+' pageerror: '+e)); p.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource/.test(m.text())) errs.push(view+' '+sec+' '+arm+' console: '+m.text()); });
  if(block) await p.route(/think\.js/,r=>r.abort());
  await p.addInitScript(()=>{ let h=20261208; Math.random=()=>{ h=Math.imul(h^(h>>>15),2246822507)>>>0; h=Math.imul(h^(h>>>13),3266489909)>>>0; h^=h>>>16; return (h>>>0)/4294967296; }; });   /* варианты задач — те же на любой ветви */
  await p.addInitScript(a=>{ try{ localStorage.setItem('lab_force_e18-think',a); sessionStorage.clear(); localStorage.setItem('rk3x','0'); }catch(e){} },arm);
  await p.goto(H.URL+'new/'); await p.waitForTimeout(1500); await p.evaluate(STUB);
  await p.evaluate(h=>{ location.hash=h; },S.h); await p.waitForSelector(S.ready,{timeout:20000}); await p.waitForTimeout(1200); return {H,p,S}; }
const shot=async(p,name)=>{ fs.mkdirSync(OUT,{recursive:true}); await p.mouse.move(0,0); await p.waitForTimeout(500); const f=path.join(OUT,name+'.png'); const b=await p.screenshot({path:f,animations:'disabled'}); return b; };
(async()=>{ if(!OUT){ console.error('нужна папка снимков'); process.exit(2); } const {chromium}=require('playwright'), br=await chromium.launch(), rep=[];
  for(const view of Object.keys(VIEWS)) for(const sec of ONLY){ if(!SECS[sec]) continue; const R={view,sec};
    /* выкл пиксель в пиксель: без think.js и с think.js, ветвь off */
    /* чертёж ДЗ раскладывает подписи по таймеру — два снимка одной страницы бывают разными (проверено на двух пустых think.js), поэтому до 4 пар: достаточно одной точной */
    let B=null, off=null; R.offEq=false; R.tries=0;
    for(let t=0;t<4&&!R.offEq;t++){ R.tries++; const A=await open(br,view,sec,'off',true); const base=await A.p.screenshot({animations:'disabled'}); await A.H.close();
      if(B) await B.H.close(); B=await open(br,view,sec,'off',false); off=await shot(B.p,sec+'-off-'+view); R.offEq=Buffer.compare(base,off)===0; }
    if(!R.offEq) bad.push(view+' '+sec+': off не совпал с сайтом без think.js (4 пары)');
    R.offGate=await B.p.evaluate(()=>!!document.querySelector('.think')); await B.p.click(B.S.sel).catch(()=>{}); await B.p.waitForTimeout(700); R.offBlock=await B.p.evaluate(()=>!!document.querySelector('.think')); if(R.offBlock) bad.push(view+' '+sec+': блок в off');
    R.offOpened=await B.p.evaluate(s=>!!document.querySelector(s),B.S.after); if(!R.offOpened) bad.push(view+' '+sec+': off не открыл решение'); await B.H.close();
    const C=await open(br,view,sec,'on',false); await shot(C.p,sec+'-on-'+view);
    await C.p.click(C.S.sel); await C.p.waitForTimeout(700); R.onBlock=await C.p.evaluate(()=>!!document.querySelector('.think')); if(!R.onBlock) bad.push(view+' '+sec+': нет блока в on');
    R.hid=await C.p.evaluate(s=>{ const b=document.querySelector(s); return !b||getComputedStyle(b).display==='none'; },C.S.sel); await shot(C.p,sec+'-on-think-'+view);
    await C.p.click('[data-thgo]'); await C.p.waitForTimeout(900); R.onOpened=await C.p.evaluate(s=>!!document.querySelector(s),C.S.after); if(!R.onOpened) bad.push(view+' '+sec+': после «Показать» решение не открылось');
    R.ev=await C.p.evaluate(()=>(LABC.sent||[]).filter(e=>e.e==='think').map(e=>e.a+':'+e.sec)); await shot(C.p,sec+'-on-after-'+view);
    /* второй раз на той же задаче — без блока */
    await C.H.close(); rep.push(R); }
  await br.close(); console.log(JSON.stringify({bad,errs,rep},null,1)); process.exit(bad.length||errs.length?1:0); })();
