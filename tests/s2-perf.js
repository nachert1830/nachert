/* Замер смены шага для отчёта S2 (docs/reports/night-2026-12-07/s2/REPORT.md): node tests/s2-perf.js <корень репозитория> — iPhone 13, CPU ×4; NOCAM=1 — без камеры */
// node perf.js <root> -> JSON: step-change timing + long tasks, iPhone 13, CPU x4
const root=process.argv[2]||require('path').join(__dirname,'..'); const {setup}=require(root+'/tests/s2-harness.js');
(async()=>{ const {chromium,devices}=require('playwright'); const br=await chromium.launch(); const out={};
 const H=await setup(br,devices['iPhone 13']); const p=H.page; const cdp=await p.context().newCDPSession(p);
 const run=async(hash,sel,n,key)=>{ await p.goto(H.URL+'new/'+hash); await p.waitForTimeout(2000); if(process.env.NOCAM) await p.evaluate(()=>{ if(window.CAM) CAM.step=()=>{}; }); await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
   await p.evaluate(()=>{ window.__lt=[]; try{ new PerformanceObserver(l=>l.getEntries().forEach(e=>__lt.push(e.duration))).observe({type:'longtask',buffered:false}); }catch(e){} });
   const T=[]; for(let i=0;i<n;i++){ const t=await p.evaluate(s=>new Promise(res=>{ const b=document.querySelector(s); if(!b) return res(-1); const t0=performance.now(); b.click(); requestAnimationFrame(()=>setTimeout(()=>res(performance.now()-t0),0)); }),sel); if(t<0) break; T.push(t); await p.waitForTimeout(700); }
   const lt=await p.evaluate(()=>__lt); await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
   T.sort((a,b)=>a-b); out[key]={n:T.length,median:Math.round(T[T.length>>1]),max:Math.round(T[T.length-1]),longtasks:lt.length,longMax:Math.round(Math.max(0,...lt))}; };
 await run('#/ng/tasks/38','.pl-main.pl-next,.pl-main.pl-nextpart',9,'тетрадь №38');
 await run('#/ng/tasks/44','.pl-main.pl-next,.pl-main.pl-nextpart',9,'тетрадь №44');
 await run('#/ng/rk3/p/csph','#rk3Sol [data-sstep="1"]',9,'РК3 сферы (csph)');
 await run('#/ng/rk3/p/fig','#rk3Sol [data-sstep="1"]',6,'РК3 фигура (fig)');
 console.log(JSON.stringify(out)); await H.close(); await br.close(); })();
