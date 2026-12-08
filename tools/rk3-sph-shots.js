/* Снимки всех шагов тем «Сферы с постоянным / переменным центром» (РК3): телефон и ноутбук, deviceScaleFactor 2.
   Задачи — с фиксированными номерами (сервер РК3 в процессе — tests/s2-harness.js). Пишет JPEG в docs/launch/shots/spheres/<метка>/.
   node tools/rk3-sph-shots.js <метка> [id:seed ...]   — по умолчанию csph:3 csph:1 esph:5 esph:2 */
'use strict';
const path=require('path'), fs=require('fs'), {setup}=require('../tests/s2-harness.js');
const TAG=process.argv[2]||'after', LIST=(process.argv.slice(3).length?process.argv.slice(3):['csph:3','csph:1','esph:5','esph:2']).map(x=>x.split(':'));
const OUT=path.join(__dirname,'..','docs','launch','shots','spheres',TAG); fs.mkdirSync(OUT,{recursive:true});
(async()=>{ const {chromium,devices}=require('playwright'), br=await chromium.launch();
  for(const [nm,dev] of [['phone',Object.assign({},devices['iPhone 13'],{deviceScaleFactor:2})],['laptop',{viewport:{width:1366,height:860},deviceScaleFactor:2}]]){
    const H=await setup(br,dev), p=H.page; p.on('pageerror',e=>console.log('ERR',String(e)));
    for(const [id,seed] of LIST){ await p.goto(H.URL+'new/#/ng/rk3/p/'+id); await p.waitForTimeout(1800);
      const n=await p.evaluate(async([id,seed])=>{ const A=String(self.CLUB_API||'').replace(/\/$/,''), t=localStorage.getItem('lk_tok');
        const d=await (await fetch(A+'/api/rk3/task?id='+id+'&seed='+seed+'&hard=0',{headers:{authorization:'Bearer '+t}})).json();
        const C=RK3P._.cur(); C.sq=d.q; C.Q=d.Q; C.seed=+seed; C.mode='watch'; C.k=-1; C.rev={}; C.redraw(); return d.q.steps.length; },[id,seed]);
      for(let k=-1;k<n;k++){ await p.evaluate(k=>{ const C=RK3P._.cur(); C.k=k; C.rev={}; C.redraw(); },k); await p.waitForTimeout(700);
        await p.evaluate(()=>{ const z=window.PZ&&PZ.active(); if(z) z.reset(0); document.querySelectorAll('.rkp-solt details').forEach(d=>d.open=false); });
        await p.waitForTimeout(250);
        const el=await p.$('#rk3Sol'); await el.screenshot({path:path.join(OUT,id+seed+'-'+nm+'-'+String(k+1).padStart(2,'0')+'.jpg'),type:'jpeg',quality:72}); }
      console.log(nm,id,seed,n+' шагов'); }
    await H.close(); }
  await br.close(); })();
