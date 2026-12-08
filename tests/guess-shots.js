/* Снимки «Угадай шаг» (new/guess.js) и e20 «Почему не так»: разделы × ветви, телефон и ноутбук, deviceScaleFactor 2.
   node tests/guess-shots.js <папка снимков> [--only=tasks,surf,dz,prep]
   Для каждого раздела: off — страница на шаге 1 (побайтно равна сайту без guess.js; до 4 пар — чертёж ДЗ раскладывает подписи по таймеру), on-before — вопрос
   «Что строим дальше?», on-right — тап по верному (зелёная подсветка), on-wrong — тап мимо (мягко, верный зелёный), on-why — открывшийся шаг со строкой e20 «почему так».
   Записей i2-guess / e20-why в lk/lib/lab.js может ещё не быть: тогда заглушки off/on, ветвь — lab_force_<id>. */
'use strict';
const path=require('path'), fs=require('fs');
const OUT=process.argv[2]; const arg=k=>(process.argv.find(a=>a.startsWith('--'+k+'='))||'').slice(k.length+3);
const ONLY=(arg('only')||'tasks,surf,dz,prep').split(',');
const {setup}=require(path.join(__dirname,'s2-harness.js'));
const VIEWS={phone:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true},desktop:{viewport:{width:1280,height:800},deviceScaleFactor:2}};
const SECS={tasks:{h:'#/ng/tasks/7',ready:'.pl.k0 .pl-main',start:'.pl .pl-main'},surf:{h:'#/ng/tasks/73',ready:'.pl.k0 .pl-main',start:'.pl .pl-main'},dz:{h:'#/ng2/3',ready:'.pl.k0 .pl-main',start:'.pl .pl-main'},
  prep:{h:'#/prep/ng2/s3',ready:'.pdz-svg [data-role]',start:null}};
const STUB=()=>{ const L=window.LAB; if(!L) return; [['i2-guess','on','off'],['e20-why','on','off'],['e18-think','on','off']].forEach(([id])=>{ if(!L.byId(id)) L.EXPS.push({id,start:'2026-12-08',stop:'2026-12-13',arms:['off','on'],control:'off',was:'off'}); });
  ['gs','why','think'].forEach(e=>{ if(L.EVENTS.indexOf(e)<0) L.EVENTS.push(e); }); };
const bad=[], errs=[];
async function open(br,view,sec,g,w,block){ const H=await setup(br,VIEWS[view],{rk3:false}), p=H.page, S=SECS[sec];
  p.on('pageerror',e=>errs.push(view+' '+sec+' pageerror: '+e)); p.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource/.test(m.text())) errs.push(view+' '+sec+' console: '+m.text()); });
  if(block) await p.route(/guess\.js/,r=>r.abort());
  await p.addInitScript(()=>{ let h=20261208; Math.random=()=>{ h=Math.imul(h^(h>>>15),2246822507)>>>0; h=Math.imul(h^(h>>>13),3266489909)>>>0; h^=h>>>16; return (h>>>0)/4294967296; }; });
  await p.addInitScript(([g,w])=>{ try{ localStorage.setItem('lab_force_i2-guess',g); localStorage.setItem('lab_force_e20-why',w); localStorage.setItem('lab_force_e18-think','off'); localStorage.setItem('lab_force_e16-dzq','none'); localStorage.setItem('lab_force_e15-dzstuck','off'); sessionStorage.clear(); localStorage.setItem('rk3x','0'); }catch(e){} },[g,w]);
  await p.goto(H.URL+'new/'); await p.waitForTimeout(1500); await p.evaluate(STUB);
  await p.evaluate(h=>{ location.hash=h; },S.h); await p.waitForSelector(S.ready,{state:'attached',timeout:20000}); await p.waitForTimeout(1200);
  if(S.start){ await p.click(S.start); await p.waitForTimeout(900); } await p.waitForTimeout(500); return {H,p,S}; }
const shot=async(p,name,keep)=>{ fs.mkdirSync(OUT,{recursive:true}); await p.mouse.move(0,0); await p.waitForTimeout(200); return p.screenshot({path:keep?path.join(OUT,name+'.png'):undefined,animations:'disabled'}); };
(async()=>{ if(!OUT){ console.error('нужна папка снимков'); process.exit(2); } const {chromium}=require('playwright'), br=await chromium.launch(), rep=[];
  for(const view of Object.keys(VIEWS)) for(const sec of ONLY){ const R={view,sec};
    let B=null, off=null; R.offEq=false; R.tries=0;
    for(let t=0;t<4&&!R.offEq;t++){ R.tries++; const A=await open(br,view,sec,'off','off',true); const base=await A.p.screenshot({animations:'disabled'}); await A.H.close();
      if(B) await B.H.close(); B=await open(br,view,sec,'off','off',false); off=await shot(B.p,sec+'-off-'+view,true); R.offEq=Buffer.compare(base,off)===0; }
    if(!R.offEq) bad.push(view+' '+sec+': off не совпал с сайтом без guess.js (4 пары)'); R.offQ=await B.p.evaluate(()=>!!document.querySelector('[data-gs]')); if(R.offQ) bad.push(view+' '+sec+': вопрос в off'); await B.H.close();
    for(const kind of ['right','wrong']){ const C=await open(br,view,sec,'on',kind==='wrong'?'on':'off',false);
      R[kind+'Q']=await C.p.evaluate(()=>!!document.querySelector('[data-gs]')); if(!R[kind+'Q']){ bad.push(view+' '+sec+': нет вопроса в on'); await C.H.close(); continue; }
      if(kind==='right') await shot(C.p,sec+'-on-before-'+view,true);
      const pick=await C.p.evaluate(k=>{ const c=GUESS._.last.c; return k==='right'?c:(c+1)%3; },kind);
      const nxtBefore=await C.p.evaluate(()=>(document.querySelector('.pl-cap,.pdz-st')||{}).textContent);
      await C.p.click('[data-gso="'+pick+'"]'); await C.p.waitForTimeout(220); await shot(C.p,sec+'-on-'+kind+'-'+view,true);
      await C.p.waitForTimeout(1100); R[kind+'Moved']=await C.p.evaluate(b=>((document.querySelector('.pl-cap,.pdz-st')||{}).textContent)!==b,nxtBefore); if(!R[kind+'Moved']) bad.push(view+' '+sec+' '+kind+': тап не открыл следующий шаг');
      R[kind+'Ev']=await C.p.evaluate(()=>(LABC.sent||[]).filter(e=>/^(gs|why)$/.test(e.e)).map(e=>e.e+':'+(e.ok!=null?e.ok:'')));
      if(kind==='wrong'){ R.why=await C.p.evaluate(()=>(document.querySelector('.gs-why')||{}).textContent||''); await shot(C.p,sec+'-on-why-'+view,true); if(!R.why) R.whyNote='у этого шага нет второй части подписи (e20 молчит)'; }
      await C.H.close(); }
    rep.push(R); }
  await br.close(); console.log(JSON.stringify({bad,errs,rep},null,1)); process.exit(bad.length||errs.length?1:0); })();
