/* Снимки U3 «Объясни себе» (new/explain-self.js): последний шаг разбора, ветви выкл/вкл, телефон и ноутбук, deviceScaleFactor 2.
   node tests/explain-shots.js <папка снимков> [--only=tasks,dz]
   off — побайтно равен сайту без explain-self.js; on — блок «Почему этот шаг?», после тапа верный подсвечен. U1 выключен (e18-think = off), чтобы дойти до последнего шага.
   Записей e18/e19 в lk/lib/lab.js может ещё не быть: тогда заглушки off/on, ветвь — lab_force_<id>. */
'use strict';
const path=require('path'), fs=require('fs');
const OUT=process.argv[2]; const arg=k=>(process.argv.find(a=>a.startsWith('--'+k+'='))||'').slice(k.length+3);
const ONLY=(arg('only')||'tasks,dz').split(',');
const {setup}=require(path.join(__dirname,'s2-harness.js'));
const VIEWS={phone:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true},desktop:{viewport:{width:1280,height:800},deviceScaleFactor:2}};
const SECS={tasks:'#/ng/tasks/7',dz:'#/ng2/3'};
const STUB=()=>{ const L=window.LAB; if(!L) return; [['e18-think'],['e19-explain']].forEach(([id])=>{ if(!L.byId(id)) L.EXPS.push({id,start:'2026-12-08',stop:'2026-12-13',arms:['off','on'],control:'off',was:'off'}); });
  ['think','xself'].forEach(e=>{ if(L.EVENTS.indexOf(e)<0) L.EVENTS.push(e); }); };
const bad=[], errs=[];
async function toLast(br,view,sec,arm,block){ const H=await setup(br,VIEWS[view],{rk3:false}), p=H.page;
  p.on('pageerror',e=>errs.push(view+' '+sec+' '+arm+' pageerror: '+e)); p.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource/.test(m.text())) errs.push(view+' '+sec+' '+arm+' console: '+m.text()); });
  if(block) await p.route(/explain-self\.js/,r=>r.abort());
  await p.addInitScript(()=>{ let h=20261208; Math.random=()=>{ h=Math.imul(h^(h>>>15),2246822507)>>>0; h=Math.imul(h^(h>>>13),3266489909)>>>0; h^=h>>>16; return (h>>>0)/4294967296; }; });
  await p.addInitScript(a=>{ try{ localStorage.setItem('lab_force_e19-explain',a); localStorage.setItem('lab_force_e18-think','off'); sessionStorage.clear(); localStorage.setItem('rk3x','0'); }catch(e){} },arm);
  await p.goto(H.URL+'new/'); await p.waitForTimeout(1500); await p.evaluate(STUB);
  await p.evaluate(h=>{ location.hash=h; },SECS[sec]); await p.waitForSelector('.pl.k0 .pl-main',{timeout:20000}); await p.waitForTimeout(900);
  for(let i=0;i<40&&!(await p.$('.pl.is-last'));i++){ await p.click('.pl .pl-main'); await p.waitForTimeout(350); }
  await p.waitForTimeout(1500); return {H,p}; }
const shot=async(p,name,keep)=>{ fs.mkdirSync(OUT,{recursive:true}); await p.mouse.move(0,0); await p.waitForTimeout(500); return p.screenshot({path:keep?path.join(OUT,name+'.png'):undefined,animations:'disabled'}); };
(async()=>{ if(!OUT){ console.error('нужна папка снимков'); process.exit(2); } const {chromium}=require('playwright'), br=await chromium.launch(), rep=[];
  for(const view of Object.keys(VIEWS)) for(const sec of ONLY){ const R={view,sec};
    const A=await toLast(br,view,sec,'off',true); const base=await shot(A.p,'x',false); await A.H.close();
    const B=await toLast(br,view,sec,'off',false); const off=await shot(B.p,sec+'-off-last-'+view,true); R.offEq=Buffer.compare(base,off)===0; if(!R.offEq) bad.push(view+' '+sec+': off не совпал с сайтом без explain-self.js');
    R.offBlock=await B.p.evaluate(()=>!!document.querySelector('.xself')); if(R.offBlock) bad.push(view+' '+sec+': блок в off'); await B.H.close();
    const C=await toLast(br,view,sec,'on',false); R.onBlock=await C.p.evaluate(()=>!!document.querySelector('.xself')); if(!R.onBlock) bad.push(view+' '+sec+': нет блока в on');
    await C.p.evaluate(()=>{ const b=document.querySelector('.xself'); if(b) b.scrollIntoView({block:'center'}); }); await shot(C.p,sec+'-on-last-'+view,true);
    await C.p.click('.xself [data-xs="1"]'); await C.p.waitForTimeout(500); await shot(C.p,sec+'-on-tapped-'+view,true);
    R.ev=await C.p.evaluate(()=>(LABC.sent||[]).filter(e=>e.e==='xself').map(e=>[e.sec,e.ok])); if(R.ev.length!==1) bad.push(view+' '+sec+': xself '+JSON.stringify(R.ev)); await C.H.close(); rep.push(R); }
  await br.close(); console.log(JSON.stringify({bad,errs,rep},null,1)); process.exit(bad.length||errs.length?1:0); })();
