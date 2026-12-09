/* Снимки второго прохода отрисовки РК3 (этап 3, проход 2): сид 82757, телефон 412×915 и ноутбук 1366×820.
   По каждой теме — два шага с линией пересечения и финал; плюс лист пробного РК3 с открытыми ответами.
   node tools/rk3-draw2-shots.js [метка=draw2] [dsf=2] [тема ...]  → docs/launch/shots/<метка>/ */
'use strict';
const path=require('path'), fs=require('fs'), {setup}=require('../tests/s2-harness.js');
const TAG=process.argv[2]||'draw2', DSF=+(process.argv[3]||2), SEED=82757;
const ALL=['csph','esph','pl','monge','lsurf','proj','lsx','sheet'], LIST=process.argv.slice(4).length?process.argv.slice(4):ALL;
const OUT=TAG.startsWith('/')?TAG:path.join(__dirname,'..','docs','launch','shots',TAG); fs.mkdirSync(OUT,{recursive:true});
(async()=>{ const {chromium}=require('playwright'), br=await chromium.launch();
  for(const [nm,dev] of [['phone',{viewport:{width:412,height:915},deviceScaleFactor:DSF,isMobile:true,hasTouch:true}],['laptop',{viewport:{width:1366,height:820},deviceScaleFactor:DSF}]]){
    const H=await setup(br,dev), p=H.page; p.on('pageerror',e=>console.log('ERR',String(e)));
    for(const id of LIST){
      if(id==='sheet'){ await p.goto(H.URL+'new/#/ng/rk3/x'); await p.waitForTimeout(1500); await p.click('[data-go]'); await p.waitForTimeout(3500);
        const b=await p.$('[data-open]'); if(b){ await b.click(); await p.waitForTimeout(1200); }
        const figs=await p.$$('.rkp-xq .rk3-fig'); for(let i=0;i<figs.length;i++){ await figs[i].scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await figs[i].screenshot({path:path.join(OUT,nm+'-sheet-'+(i+1)+'.png')}); }
        console.log(nm,'sheet',figs.length); continue; }
      await p.goto(H.URL+'new/#/ng/rk3/p/'+id); await p.waitForTimeout(1600);
      const n=await p.evaluate(async([id,seed])=>{ const A=String(self.CLUB_API||'').replace(/\/$/,''), t=localStorage.getItem('lk_tok');
        const d=await (await fetch(A+'/api/rk3/task?id='+id+'&seed='+seed+'&hard=0',{headers:{authorization:'Bearer '+t}})).json();
        const C=RK3P._.cur(); C.sq=d.q; C.Q=d.Q; C.seed=+seed; C.mode='watch'; C.k=-1; C.rev={}; C.redraw(); return d.q.steps.length; },[id,SEED]);
      const ks=[...new Set([Math.max(0,n-3),n-2,n-1])];
      for(const k of ks){ await p.evaluate(k=>{ if(window.LABUI) LABUI.gate=()=>false; const C=RK3P._.cur(); C.k=k-1; C.rev={}; C.redraw(); },k); await p.waitForTimeout(400);
        await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1300);
        const el=await p.$('#rk3Sol .rk3-fig'); await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(200);
        const f=path.join(OUT,nm+'-'+id+'-s'+String(k+1).padStart(2,'0')+'of'+n+'.png');
        if(nm==='phone'){ await p.evaluate(()=>window.scrollTo(0,0)); await p.waitForTimeout(150); await p.screenshot({path:f,clip:{x:0,y:0,width:412,height:620}}); } else await el.screenshot({path:f}); }
      console.log(nm,id,n,ks.map(k=>k+1).join(',')); }
    await H.close(); }
  await br.close(); })();
