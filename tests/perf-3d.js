/* ═══════════ Скорость окна 3D задачи (TASK3D) на телефоне (07.12, ночь S3) ═══════════
   iPhone 13 в Playwright, процессор ×4 (CDP Emulation.setCPUThrottlingRate) — как слабый телефон.
   Для каждой задачи меряет:
     • open   — от вызова TASK3D.open до первого нарисованного кадра (мс);
     • step   — смена шага (→): от нажатия до кадра, медиана и худшая по всем шагам (мс);
     • rot    — вращение пальцем 2 с: кадров в секунду (по requestAnimationFrame), медиана и p95 длительности кадра;
     • idle   — кадров за 1 с покоя (рендер по требованию: должно быть 0);
     • heap   — память JS после листания всех шагов (МБ); svg — элементов SVG в окне; gl — вызовов draw за кадр.
   В headless-Chromium WebGL считает процессор (SwiftShader), поэтому числа GL здесь — с запасом хуже, чем на GPU телефона.
   node tests/perf-3d.js [--cpu=4] [--tasks=47,73,51] [--desktop] [--json=файл] [--shots=папка]
   Как модуль: require('./perf-3d.js').run({tasks,cpu}) → {задача: {...}}; блок проверки — check(res) → список нарушений. */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):null; };
function serve(){ return new Promise(res=>{ const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'content-type':TYPES[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); }).listen(0,'127.0.0.1',()=>res(srv)); }); }
/* задачи по умолчанию: № 47 — точки и прямые; № 51 — замена плоскостей (много построений); № 73 — конус (поверхность SURF3); № 89 — сфера/тор */
const DEF=[47,51,73,89];
async function one(page,cdp,n,opt){
  await page.evaluate(()=>{ try{ TASK3D.close(); }catch(e){} });
  /* счётчик вызовов отрисовки WebGL */
  await page.evaluate(()=>{ if(window.__glc) return; window.__glc={n:0}; for(const P of [WebGLRenderingContext.prototype,window.WebGL2RenderingContext&&WebGL2RenderingContext.prototype].filter(Boolean))
    for(const f of ['drawArrays','drawElements']){ const o=P[f]; P[f]=function(){ window.__glc.n++; return o.apply(this,arguments); }; } });
  const r=await page.evaluate(async n=>{ const raf=()=>new Promise(f=>requestAnimationFrame(()=>f())); const t=WB3.get(n); if(!t) return null;
    await raf(); const t0=performance.now(); TASK3D.open(t,0,0); await raf(); await raf(); const open=performance.now()-t0;
    const st=TASK3D.state(); return {open,n:st.n}; },n);
  if(!r) return null;
  await page.waitForTimeout(600);   /* режиссёр на «Дано» не поворачивает; даём окну встать */
  /* покой: кадров за секунду без действий */
  const idle=await page.evaluate(async()=>{ const g0=window.__glc.n; let k=0, on=true; const cnt=()=>{ if(!on) return; k++; requestAnimationFrame(cnt); };
    /* кадры, в которых окно 3D что-то рисует: считаем вызовы draw() по мутациям SVG и вызовам GL */
    let mut=0; const svg=document.querySelector('#t3Svg'); const mo=new MutationObserver(()=>mut++); svg&&mo.observe(svg,{childList:true,subtree:true,attributes:true});
    requestAnimationFrame(cnt); await new Promise(f=>setTimeout(f,1000)); on=false; mo.disconnect(); return {mut,gl:window.__glc.n-g0}; });
  /* смена шага: кнопка «→», от нажатия до кадра */
  const steps=await page.evaluate(async()=>{ const raf=()=>new Promise(f=>requestAnimationFrame(()=>f())); const out=[], js=[]; const b=document.querySelector('.t3d-b[data-d="1"]');
    TASK3D.auto(false);
    /* frame — от нажатия до второго кадра (с растеризацией); js — нажатие + расчёт и отрисовка первого кадра на главном потоке */
    for(let i=0;i<TASK3D.state().n;i++){ const d0=TASK3D.state().drawMs, t0=performance.now(); b.click(); const t1=performance.now(); await raf(); const d1=TASK3D.state().drawMs; await raf(); out.push(performance.now()-t0); js.push(t1-t0+(d1-d0)); await new Promise(f=>setTimeout(f,450)); }
    return {out,js}; });
  if(opt.shots){ await page.waitForTimeout(500); await page.screenshot({path:path.join(opt.shots,'t3d-'+n+'-'+(opt.tag||'x')+'.png')}); }
  /* вращение: палец тянет 2 с по 16 мс */
  const box=await page.evaluate(()=>{ const s=document.querySelector('.t3d-stage').getBoundingClientRect(); return [s.left+s.width/2,s.top+s.height/2]; });
  await page.evaluate(()=>{ window.__fr=[]; window.__on=true; let last=performance.now(); const f=now=>{ if(!window.__on) return; window.__fr.push(now-last); last=now; requestAnimationFrame(f); }; requestAnimationFrame(f); window.__g0=window.__glc.n; const st=TASK3D.state(); window.__d0=[st.draws||0,st.drawMs||0]; });
  const target=await page.evaluate(()=>{ const c=document.querySelector('.t3d-gl'); return c?'.t3d-gl':'#t3Svg'; });
  const touch=opt.touch;
  const T0=Date.now(); let i=0;
  if(touch){ await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box[0],y:box[1]}]}); }
  else { await page.mouse.move(box[0],box[1]); await page.mouse.down(); }
  while(Date.now()-T0<2000){ i++; const x=box[0]+Math.sin(i/12)*120, y=box[1]+Math.cos(i/17)*40;
    if(touch) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]}); else await page.mouse.move(x,y);
    await page.waitForTimeout(8); }
  if(touch) await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); else await page.mouse.up();
  const rot=await page.evaluate(()=>{ window.__on=false; const a=window.__fr.slice(2).sort((x,y)=>x-y), s=a.reduce((p,q)=>p+q,0); const st=TASK3D.state(), nd=(st.draws||0)-window.__d0[0]; return {fps:a.length/(s/1000),med:a[a.length>>1],p95:a[Math.floor(a.length*0.95)],frames:a.length,gl:window.__glc.n-window.__g0,moves:0,draws:nd,jsMs:nd?((st.drawMs||0)-window.__d0[1])/nd:0,dpr:st.dpr}; });
  rot.moves=i;
  const misc=await page.evaluate(()=>{ try{ window.gc&&gc(); }catch(e){} const el=document.querySelector('.t3d'); const svg=el?el.querySelectorAll('svg *').length:0; const cv=el&&el.querySelector('canvas');
    return {svg,canvas:cv?cv.width+'×'+cv.height:'—',heap:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576*10)/10:null}; });
  await page.evaluate(()=>{ try{ TASK3D.close(); }catch(e){} });
  const so=steps.out.slice().sort((a,b)=>a-b), sj=steps.js.slice().sort((a,b)=>a-b);
  return {open:Math.round(r.open),stepMed:Math.round(so[so.length>>1]),stepMax:Math.round(so[so.length-1]),stepJs:Math.round(sj[sj.length>>1]),stepJsMax:Math.round(sj[sj.length-1]),fps:Math.round(rot.fps),frMed:Math.round(rot.med),frP95:Math.round(rot.p95),glPerFrame:rot.draws?Math.round(rot.gl/rot.draws):0,draws:rot.draws,jsMs:Math.round(rot.jsMs*10)/10,dpr:rot.dpr,idleMut:idle.mut,idleGl:idle.gl,svg:misc.svg,canvas:misc.canvas,heap:misc.heap};
}
async function run(o){ o=o||{}; const tasks=o.tasks||DEF, cpu=o.cpu||4, desk=!!o.desktop;
  const srv=await serve(), base='http://127.0.0.1:'+srv.address().port, {chromium,devices}=require('playwright');
  const br=await chromium.launch({args:['--enable-precise-memory-info','--ignore-gpu-blocklist','--js-flags=--expose-gc']});
  const ctx=await br.newContext(desk?{viewport:{width:1366,height:900},deviceScaleFactor:1}:devices['iPhone 13']);
  await ctx.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); }catch(e){} });
  const page=await ctx.newPage(), cdp=await ctx.newCDPSession(page), errs=[]; page.on('pageerror',e=>errs.push(String(e)));
  await page.goto(base+'/new/#/ng/tasks/47'); for(let i=0;i<180&&!(await page.evaluate(()=>!!(window.TASK3D&&window.WB3&&WB3.get&&WB3.get(47))).catch(()=>false));i++) await page.waitForTimeout(500); await page.waitForTimeout(1500);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
  const res={};
  try{ for(const n of tasks){ res[n]=await one(page,cdp,n,{shots:o.shots,tag:o.tag,touch:!desk}); } }
  finally{ await br.close(); srv.close(); }
  res._errs=errs; return res; }
/* пороги: смена шага < 50 мс, вращение ≥ 50 кадров/с (на CPU ×4 с программным WebGL), в покое — ни одного кадра */
/* пороги (на CPU ×4): смена шага — расчёт и кадр на главном потоке < 50 мс; вращение — ≥ 50 кадров/с в SVG-сцене,
   а в сцене WebGL — расчёт кадра на главном потоке ≤ 8 мс (кадры здесь растеризует программный WebGL, на телефоне это делает видеокарта);
   в покое — ни одного кадра */
function check(res,lim){ lim=lim||{step:50,fps:50,js:8}; const bad=[]; Object.keys(res).filter(k=>k!=='_errs').forEach(n=>{ const r=res[n]; if(!r) return;
    if(r.stepJs>lim.step) bad.push('3D №'+n+': смена шага '+r.stepJs+' мс (норма < '+lim.step+')');
    if(r.dpr==null&&r.fps<lim.fps) bad.push('3D №'+n+': вращение '+r.fps+' кадров/с (норма ≥ '+lim.fps+')');
    if(r.dpr!=null&&r.jsMs>lim.js) bad.push('3D №'+n+': кадр вращения '+r.jsMs+' мс на главном потоке (норма ≤ '+lim.js+')');
    if(r.idleMut>0||r.idleGl>0) bad.push('3D №'+n+': в покое перерисовывается ('+r.idleMut+' изменений SVG, '+r.idleGl+' вызовов GL за 1 с)'); });
  (res._errs||[]).forEach(e=>bad.push('3D: ошибка JS · '+e.slice(0,160))); return bad; }
if(require.main===module){ const tasks=arg('tasks')?arg('tasks').split(',').map(Number):DEF, cpu=+(arg('cpu')||4), desktop=process.argv.includes('--desktop');
  run({tasks,cpu,desktop,shots:arg('shots'),tag:arg('tag')}).then(res=>{ const rows=Object.keys(res).filter(k=>k!=='_errs').map(n=>Object.assign({n:+n},res[n]));
    console.log((desktop?'Компьютер':'iPhone 13')+', CPU ×'+cpu); console.table(rows);
    if(arg('json')) fs.writeFileSync(arg('json'),JSON.stringify({cpu,desktop,res},null,1));
    const bad=check(res); if(bad.length){ console.log(bad.join('\n')); } }).catch(e=>{ console.error(e); process.exit(1); }); }
module.exports={run,check};
