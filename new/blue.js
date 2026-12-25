/* ═══════════ Копия /new/ — слой «Синий» (01.12.2026, вечер): поведение к blue.css ═══════════
   • BNART — живые рисунки новостных плашек главной, один стиль (белые тонкие линии по синему, красная — только образующая):
       heart — «образование поверхности»: образующая-сердце движется по направляющей и меняет размер, оставляя каркас
               циклической поверхности, потом поверхность медленно поворачивается и гаснет — и снова;
       hsph  — полый шар: четверть вынимается, видны полость и заштрихованные срезы (как изометрия с вырезом четверти).
     Рисуется только пока плашка на экране и вкладка открыта, не чаще 30 кадров в секунду; prefers-reduced-motion — один кадр.
   • Режим поиска на телефоне — как в Google: касание строки на главной закрепляет её наверху, ответы под ней; «‹» — назад. */
(function(){
'use strict';
const RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU=Math.PI*2;

/* ── проекция: поворот вокруг вертикали (a), наклон к зрителю (t); y — вверх, глубина z2 > 0 — к зрителю ── */
function proj(a,t,cx,cy,R){ const ca=Math.cos(a), sa=Math.sin(a), ct=Math.cos(t), st=Math.sin(t);
  const f=(x,y,z)=>{ const xr=x*ca-z*sa, zr=x*sa+z*ca, yr=y*ct-zr*st, zd=y*st+zr*ct; return [cx+xr*R,cy-yr*R,zd]; };
  f.view=[sa*ct,st,ca*ct]; return f; }
const ease=x=>x<0?0:x>1?1:x*x*(3-2*x);

/* ── сердце: циклическая поверхность, образующая — кривая-сердце ── */
const HN=72;
const heartPt=t=>{ const s=Math.sin(t); return [16*s*s*s/17,(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))/17+.1]; };
const HC=Array.from({length:HN+1},(_,i)=>heartPt(i/HN*TAU));
function heart(ctx,W,H,T,d){
  const per=9, ph=(T%per)/per, sweep=ease(ph/.48), alive=ph<.9?1:1-ease((ph-.9)/.1);
  const R=Math.min(W,H)*.34, cx=W/2, cy=H*.42, P=proj(.62*Math.sin(T*.42)+.15,.32,cx,cy,R), D=.42, NS=15;
  const sec=w=>{ const k=Math.sqrt(Math.max(0,1-w*w)); return HC.map(([u,v])=>P(u*k,v*k,w*D)); };
  ctx.lineCap='round'; ctx.lineJoin='round';
  /* направляющие: линии постоянного параметра образующей — тянутся за ней */
  const wNow=-1+2*sweep;
  for(let m=0;m<HN;m+=6){ const [u,v]=HC[m]; ctx.beginPath(); let st=false;
    for(let j=0;j<=40;j++){ const w=-1+2*j/40; if(w>wNow) break; const k=Math.sqrt(Math.max(0,1-w*w)), p=P(u*k,v*k,w*D); st?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]); st=true; }
    ctx.strokeStyle=`rgba(190,215,255,${.32*alive})`; ctx.lineWidth=1*d; ctx.stroke(); }
  /* каркас: сечения, уже пройденные образующей */
  for(let i=0;i<NS;i++){ const w=-1+2*(i+.5)/NS; if(w>wNow) break; const pts=sec(w), front=pts.reduce((s,p)=>s+p[2],0)/pts.length;
    ctx.beginPath(); pts.forEach((p,j)=>j?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));
    ctx.strokeStyle=`rgba(255,255,255,${(front>0?.8:.42)*alive})`; ctx.lineWidth=(front>0?1.4:1)*d; ctx.stroke(); }
  /* образующая — красная (единственный акцент) */
  if(ph<.62){ const g=ph<.48?1:1-ease((ph-.48)/.14), pts=sec(Math.min(.999,wNow));
    ctx.beginPath(); pts.forEach((p,j)=>j?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));
    ctx.shadowColor='rgba(255,90,74,.8)'; ctx.shadowBlur=10*d; ctx.strokeStyle=`rgba(255,82,66,${g})`; ctx.lineWidth=2.6*d; ctx.stroke(); ctx.shadowBlur=0; }
}

/* ── полый шар с вырезом четверти ── */
function sphere(ctx,W,H,T,d){
  const per=10, ph=(T%per)/per;
  /* 0–.12 целый; .12–.3 четверть уходит; .3–.85 открыт (штриховка прорисовывается); .85–1 четверть возвращается */
  const out=ph<.12?0:ph<.3?ease((ph-.12)/.18):ph<.85?1:1-ease((ph-.85)/.15), hatch=ph<.3?0:ph<.45?ease((ph-.3)/.15):ph<.85?1:1-ease((ph-.85)/.08);
  const R=Math.min(W,H)*.33, cx=W/2, cy=H*.42, a=Math.PI/4+.42*Math.sin(T*.33), P=proj(a,.38,cx,cy,R), V=P.view, r=.58;
  const inQ=(x,z)=>x>1e-3&&z>1e-3;
  ctx.lineCap='round'; ctx.lineJoin='round';
  /* тело */
  const g=ctx.createRadialGradient(cx-R*.35,cy-R*.4,R*.1,cx,cy,R); g.addColorStop(0,'rgba(255,255,255,.16)'); g.addColorStop(1,'rgba(255,255,255,.03)');
  ctx.fillStyle=g; ctx.beginPath(); ctx.arc(cx,cy,R,0,TAU); ctx.fill();
  const poly=(pts,close)=>{ ctx.beginPath(); pts.forEach((p,j)=>j?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); if(close) ctx.closePath(); };
  const semi=(rad,plane,rev)=>{ const L=[]; for(let i=0;i<=32;i++){ const f=-Math.PI/2+Math.PI*i/32, c=Math.cos(f)*rad, s=Math.sin(f)*rad; L.push(plane==='x'?P(0,s,c):P(c,s,0)); } return rev?L.reverse():L; };
  if(out>0){ ctx.save(); ctx.globalAlpha=out;
    /* полость: задняя часть внутренней сферы между срезами */
    poly(semi(r,'x').concat(semi(r,'z',true)),true); ctx.fillStyle='rgba(4,14,40,.55)'; ctx.fill();
    ctx.strokeStyle='rgba(190,215,255,.35)'; ctx.lineWidth=1*d;
    for(let k=1;k<4;k++){ const la=-Math.PI/2+Math.PI*k/4; poly(Array.from({length:17},(_,i)=>{ const f=Math.PI/2*i/16; return P(Math.cos(la)*Math.cos(f)*r,Math.sin(la)*r,Math.cos(la)*Math.sin(f)*r); })); ctx.stroke(); }
    /* срезы — полукольца в плоскостях x=0 и z=0, штриховка под 45° прорисовывается */
    ['x','z'].forEach(pl=>{ const pts=semi(1,pl).concat(semi(r,pl,true)); poly(pts,true); ctx.fillStyle='rgba(255,255,255,.14)'; ctx.fill();
      if(hatch>0){ ctx.save(); ctx.clip(); ctx.strokeStyle='rgba(255,255,255,.62)'; ctx.lineWidth=1*d; const sp=7*d, span=R*2.4, n=Math.ceil(span*2/sp), m=Math.floor(n*hatch);
        ctx.beginPath(); for(let i=0;i<m;i++){ const o=-span+i*sp; ctx.moveTo(cx+o-span,cy+span); ctx.lineTo(cx+o+span,cy-span); } ctx.stroke(); ctx.restore(); }
      poly(pts,true); ctx.strokeStyle='rgba(255,255,255,.95)'; ctx.lineWidth=1.6*d; ctx.stroke(); });
    ctx.restore(); }
  /* каркас внешней сферы: только лицевые линии и не в вынутой четверти (пока она вынута) */
  const wire=(skipQ,shift,alpha)=>{ ctx.beginPath();
    const seg=(A,B)=>{ ctx.moveTo(A[0],A[1]); ctx.lineTo(B[0],B[1]); };
    const vis=(x,y,z)=>x*V[0]+y*V[1]+z*V[2]>0;
    const line=f=>{ let prev=null, pv=false; for(let i=0;i<=48;i++){ const q=f(i/48), x=q[0], y=q[1], z=q[2], keep=vis(x,y,z)&&(skipQ===0?true:skipQ>0?!inQ(x,z):inQ(x,z));
        const p=P(x+shift[0],y+shift[1],z+shift[2]); if(keep&&pv&&prev) seg(prev,p); prev=p; pv=keep; } };
    for(let k=1;k<7;k++){ const la=-Math.PI/2+Math.PI*k/7, y=Math.sin(la), c=Math.cos(la); line(t=>[c*Math.cos(t*TAU),y,c*Math.sin(t*TAU)]); }
    for(let m=0;m<12;m++){ const lo=m*Math.PI/6; line(t=>{ const f=-Math.PI/2+Math.PI*t; return [Math.cos(f)*Math.cos(lo),Math.sin(f),Math.cos(f)*Math.sin(lo)]; }); }
    ctx.strokeStyle=`rgba(255,255,255,${alpha})`; ctx.lineWidth=1.2*d; ctx.stroke(); };
  wire(out>0.02?1:0,[0,0,0],.78);
  /* вынутая четверть — уходит по диагонали и бледнеет */
  if(out>0.02){ const s=out*.62; wire(-1,[s*.7,s*.18,s*.7],.78*(1-out*.8)); }
  /* очерк */
  ctx.beginPath(); ctx.arc(cx,cy,R,0,TAU); ctx.strokeStyle='rgba(255,255,255,.9)'; ctx.lineWidth=1.6*d;
  if(out>0.02){ ctx.save(); ctx.globalAlpha=1-out*.55; ctx.stroke(); ctx.restore(); } else ctx.stroke();
}

const ART={heart,hsph:sphere};
/* пока страницу листают или ведут пальцем — кадры не рисуем: прокрутка на слабом телефоне не дёргается */
let busy=0; const mark=()=>{ busy=performance.now(); }; ['scroll','touchmove','wheel'].forEach(e=>addEventListener(e,mark,{passive:true,capture:true}));
function mount(cv){ if(cv.dataset.on) return; cv.dataset.on='1'; const f=ART[cv.dataset.bnart]; if(!f) return;
  const ctx=cv.getContext('2d'); let raf=0, seen=false, last=0, t0=performance.now()-(cv.dataset.bnart==='hsph'?2600:0);
  const size=()=>{ const r=cv.getBoundingClientRect(), d=Math.min(window.LOWEND?1:1.5,devicePixelRatio||1); cv.width=Math.max(10,Math.round(r.width*d)); cv.height=Math.max(10,Math.round(r.height*d)); };
  const frame=T=>{ const d=Math.min(window.LOWEND?1:1.5,devicePixelRatio||1); ctx.clearRect(0,0,cv.width,cv.height); f(ctx,cv.width,cv.height,T,d); };
  const loop=now=>{ raf=0; if(!cv.isConnected) return; if(now-last>=32&&now-busy>180&&(!window.LOWEND||document.readyState==='complete')){ last=now; frame((now-t0)/1000); }
    if(window.STILL&&STILL.hold(p=>{ t0+=p; if(vis) vis(); })) return;   /* покой (still.js): кадр замирает и продолжается с него же */
    if(seen&&!RM&&document.visibilityState==='visible') raf=requestAnimationFrame(loop); };
  size(); frame(RM?(cv.dataset.bnart==='heart'?6:5.5):0.01);
  /* холст убрали со страницы — отписываемся (иначе каждый заход на главную копит слушатели и наблюдателей с замыканием на холст) */
  let ro=null, io=null, vis=null; const m={cv,off:()=>{ live.delete(m); if(raf) cancelAnimationFrame(raf); raf=0; if(ro) ro.disconnect(); if(io) io.disconnect(); if(vis) document.removeEventListener('visibilitychange',vis); ro=io=vis=null; delete cv.dataset.on; }};
  live.add(m);
  if('ResizeObserver' in window){ ro=new ResizeObserver(()=>{ if(!cv.isConnected) return m.off(); size(); frame(RM?6:(performance.now()-t0)/1000); }); ro.observe(cv); }
  if(RM) return;
  if('IntersectionObserver' in window){ io=new IntersectionObserver(es=>{ if(!cv.isConnected) return m.off(); seen=es[0].isIntersecting; if(seen&&!raf&&!(window.STILL&&STILL.on)) raf=requestAnimationFrame(loop); }); io.observe(cv); } else { seen=true; raf=requestAnimationFrame(loop); }
  vis=()=>{ if(!cv.isConnected) return m.off(); if(seen&&!raf&&document.visibilityState==='visible') raf=requestAnimationFrame(loop); };
  document.addEventListener('visibilitychange',vis); }
const live=new Set();
const scan=()=>{ live.forEach(m=>{ if(!m.cv.isConnected) m.off(); }); document.querySelectorAll('canvas[data-bnart]:not([data-on])').forEach(mount); };
let sq=0; new MutationObserver(()=>{ if(!sq) sq=requestAnimationFrame(()=>{ sq=0; scan(); }); }).observe(document.documentElement,{childList:true,subtree:true}); scan();

/* ── режим поиска на телефоне ── */
const root=document.documentElement, coarse=()=>matchMedia('(pointer:coarse)').matches||innerWidth<760;
/* ответ агента — сразу под строкой, над результатами поиска (как карточка ответа у Google) */
function sayUp(on){ const say=document.getElementById('agSay'), box=document.querySelector('#v8h .bh-box'), form=box&&box.querySelector('form'); if(!say||!box||!form) return;
  if(on){ if(say.parentNode!==box) form.insertAdjacentElement('afterend',say); }
  else { const ai=document.getElementById('hsearch'); if(ai&&say.parentNode!==ai) ai.appendChild(say); } }
function srchOn(){ if(root.classList.contains('bh-srch')) return; root.classList.add('bh-srch'); sayUp(true); const ai=document.getElementById('hsearch'); if(ai) ai.scrollTop=0; }
function srchOff(){ if(!root.classList.contains('bh-srch')) return; root.classList.remove('bh-srch'); sayUp(false); try{ const i=document.querySelector('#v8h .sr-in'); if(i) i.blur(); }catch(e){} }
document.addEventListener('focusin',e=>{ const i=e.target; if(i&&i.matches&&i.matches('#v8h .sr-in')&&coarse()) srchOn(); });
document.addEventListener('click',e=>{ const t=e.target; if(!t.closest) return;
  if(t.closest('.bh-back')){ e.preventDefault(); srchOff(); return; }
  if(t.closest('#v8h [data-aifull]')||t.closest('#hsearch a[href]')) setTimeout(srchOff,60); },true);
document.addEventListener('keydown',e=>{ if(e.key==='Escape') srchOff(); });
window.addEventListener('hashchange',srchOff);

window.BLUE={art:{mount,scan},srchOn,srchOff};
})();

/* ── точки чертежей вне плеера разбора (условия, билеты, шпаргалки): тот же экранный размер, что в разборе (DOTPX в index.html) ── */
(function(){
  if(!('ResizeObserver' in window)) return;
  const ro=new ResizeObserver(es=>es.forEach(e=>{ if(window.DOTPX) DOTPX(e.target,1); }));
  const scan=()=>document.querySelectorAll('svg.dwg:not([data-dp])').forEach(s=>{ if(s.closest('.pl-paper')) return; s.dataset.dp='1'; ro.observe(s); });
  let q=0; new MutationObserver(()=>{ if(!q) q=requestAnimationFrame(()=>{ q=0; scan(); }); }).observe(document.documentElement,{childList:true,subtree:true}); scan();
})();
/* окно «Задача решена» (в body) не переживает переход на другой адрес */
window.addEventListener('hashchange',()=>document.querySelectorAll('body>.pl-svw').forEach(x=>x.remove()));

/* ── 02.12: без точностей — «Ответ:», «≈ 35 мм», «= 34°12′» и т. п. из текстов разборов начерта убираются (решение автора).
   Данные условия (координаты, «под углом 30°») не трогаются: вырезается только «знак равенства/приближения + число + единица».
   Чертежи (svg), поля ввода и инжа (там размеры — часть чертежа) — не трогаются. ── */
(function(){
  const NUM=/\s*(?:≈|=|~)\s*[−\-]?\d+(?:[.,]\d+)?\s*(?:°(?:\s*\d+(?:[.,]\d+)?\s*[′'])?(?:\s*\d+\s*[″"])?|мм|см|ед\.?)?(?![\d\wА-Яа-я(′″'"‴₀-₉·×/]|[.,]\d|\s*:\s*\d)/g;   /* 09.12: «= 1,4·AB», «= 1,5/2 · AM» — это коэффициент, а не ответ: за числом «·», «/» или дробная часть — не трогаем. 05.12: «D′ = 1′2′ ∩ a′» — 1′ это подпись точки, а не число: за цифрой штрих — не трогаем */
  const ANS=/(^|[\s.(])Ответ\s*[:—-]\s*/g;
  /* 09.12: «(z = 4 мм)», «(y = 46 мм)» — скобка только ради числа: убираем целиком, иначе оставалось «(z)» */
  const VAR=/\s*\(\s*(?:[xyzρRrdhL]|Δ[xyz])\s*(?:≈|=|~)\s*[−\-]?\d+(?:[.,]\d+)?\s*(?:мм|см|°)?\s*\)|\s*[,:]\s*(?:[xyz]|Rmin|Rmax|R[₀-₉])\s*(?:≈|=|~)\s*[−\-]?\d+(?:[.,]\d+)?\s*(?:мм|см)(?=\s*[.;:)])/g;   /* и «…, z = 3 мм.», «…на ρ: z = 41 мм.» */
  const ngRoute=()=>/^#\/(ng|prep\/ng|dz\/ng|rk(\/ng)?\b|epure)/.test(location.hash)||/^#\/ng\d/.test(location.hash);
  const skip=n=>{ const p=n.parentElement; return !p||p.closest('svg,input,textarea,script,style,.igx,.igp,[contenteditable],.sr-res,#aif'); };
  const clean=t=>t.replace(ANS,'$1').replace(VAR,'').replace(NUM,'').replace(/\(\s*[,;]?\s*\)/g,'').replace(/\s+([,.;]|:(?!\s*[\dA-ZА-Я]))/g,'$1').replace(/([,;])\s*([,;.])/g,'$2').replace(/ {2,}/g,' ');
  function run(root){ if(!ngRoute()) return; const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT); const L=[]; let n; while((n=w.nextNode())) if(/[≈=~]\s*[−\-]?\d|Ответ\s*[:—-]/.test(n.nodeValue)&&!skip(n)) L.push(n);
    L.forEach(x=>{ const v=clean(x.nodeValue); if(v!==x.nodeValue) x.nodeValue=v; }); }
  const view=document.getElementById('view'); if(!view) return;
  let q=0; new MutationObserver(()=>{ if(!q) q=requestAnimationFrame(()=>{ q=0; run(view); }); }).observe(view,{childList:true,subtree:true,characterData:false}); run(view);
})();
/* условие на шагах РК и подготовки: касание — раскрыть / свернуть (как в тетради) */
document.addEventListener('click',e=>{ const c=e.target.closest&&e.target.closest('.rkp-tq,.lx-cond'); if(!c||e.target.closest('a,button,input')) return; c.classList.toggle('open'); },true);
/* высота шапки — в переменную (колода ДЗ встаёт под шапку) */
(function(){ const h=document.getElementById('hdr'); if(!h) return; const set=()=>document.documentElement.style.setProperty('--hdrh',(h.offsetHeight||52)+'px');
  set(); if('ResizeObserver' in window) new ResizeObserver(set).observe(h); window.addEventListener('load',set); })();
/* РК2 (разбор .epx): условие — наверх конструкции, свёрнутым, как в тетради */
(function(){ let q=0; const fix=()=>{ q=0; document.querySelectorAll('#view .rkp-one .epx').forEach(x=>{ const c=x.querySelector('.epx-side .lx-cond'); if(!c) return;
    const old=x.querySelector(':scope > .lx-cond-top'), open=old&&old.classList.contains('open'); if(old) old.remove(); c.classList.add('lx-cond-top'); if(open) c.classList.add('open'); x.prepend(c); }); };
  new MutationObserver(()=>{ if(!q) q=requestAnimationFrame(fix); }).observe(document.documentElement,{childList:true,subtree:true}); })();
