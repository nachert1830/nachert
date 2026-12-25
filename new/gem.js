/* ═══════════ Копия /new/ — слой «Gemini» (30.11.2026, ночь) ═══════════
   Поведение к стилям gem.css:
   • GEMSPIN — вращающаяся каркасная сфера с касательной плоскостью на плашках новостей (canvas[data-gemspin]);
   • поле ввода на телефоне: после фокуса страница прокручивается так, чтобы строка оказалась у клавиатуры, внизу видимой области
     (нижнее меню при этом спрятано — panel.js, body.kb-open);
   • значок кабинета в шапке — свой рисунок, ведёт в мини-кабинет копии (#/cab).
   Не на экране или вкладка скрыта — фигура не рисуется; prefers-reduced-motion — один неподвижный кадр. */
(function(){
'use strict';
const RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ── GEMSPIN: сфера (меридианы и параллели) и касательная плоскость в точке T, медленно вращается ── */
const GEMSPIN=(function(){
  const NM=9, NP=7, NS=64, T=22;          /* меридианов, параллелей, точек на кривой, секунд на оборот */
  const tilt=.42, ct=Math.cos(tilt), st=Math.sin(tilt);
  function frame(cv,a){ const ctx=cv.getContext('2d'), W=cv.width, H=cv.height, R=Math.min(W,H)*.34, cx=W/2, cy=H/2, d=Math.min(2,devicePixelRatio||1);
    const ca=Math.cos(a), sa=Math.sin(a);
    /* поворот вокруг вертикали на a, затем наклон к зрителю */
    const P=([x,y,z])=>{ const X=x*ca+z*sa, Z=-x*sa+z*ca, Y=y*ct-Z*st, Z2=y*st+Z*ct; return [cx+X*R,cy-Y*R,Z2]; };
    ctx.clearRect(0,0,W,H);
    /* свечение за сферой */
    const g=ctx.createRadialGradient(cx,cy,R*.2,cx,cy,R*1.5); g.addColorStop(0,'rgba(190,170,255,.35)'); g.addColorStop(1,'rgba(190,170,255,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(cx,cy,R*1.5,0,2*Math.PI); ctx.fill();
    /* тело: мягкая заливка с бликом */
    const b=ctx.createRadialGradient(cx-R*.35,cy-R*.4,R*.1,cx,cy,R); b.addColorStop(0,'rgba(255,255,255,.55)'); b.addColorStop(.6,'rgba(220,226,255,.18)'); b.addColorStop(1,'rgba(160,150,255,.12)');
    ctx.fillStyle=b; ctx.beginPath(); ctx.arc(cx,cy,R,0,2*Math.PI); ctx.fill();
    const curve=(pts)=>{ /* задняя половина — бледнее */ let prev=null;
      pts.forEach(p=>{ if(prev){ const z=(p[2]+prev[2])/2; ctx.strokeStyle=z>0?'rgba(255,255,255,.95)':'rgba(255,255,255,.28)'; ctx.lineWidth=(z>0?1.6:1)*d; ctx.beginPath(); ctx.moveTo(prev[0],prev[1]); ctx.lineTo(p[0],p[1]); ctx.stroke(); } prev=p; }); };
    ctx.lineCap='round';
    for(let m=0;m<NM;m++){ const f=Math.PI*m/NM, pts=[]; for(let i=0;i<=NS;i++){ const t=2*Math.PI*i/NS; pts.push(P([Math.cos(t)*Math.cos(f),Math.sin(t),Math.cos(t)*Math.sin(f)])); } curve(pts); }
    for(let k=1;k<NP;k++){ const la=-Math.PI/2+Math.PI*k/NP, y=Math.sin(la), r=Math.cos(la), pts=[]; for(let i=0;i<=NS;i++){ const t=2*Math.PI*i/NS; pts.push(P([r*Math.cos(t),y,r*Math.sin(t)])); } curve(pts); }
    /* касательная плоскость в точке T (широта 35°) — светящийся квадрат */
    const la=.62, lo=.3, n=[Math.cos(la)*Math.cos(lo),Math.sin(la),Math.cos(la)*Math.sin(lo)], u=[-Math.sin(lo),0,Math.cos(lo)];
    const v=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]], s=.62;
    const C=[[1,1],[1,-1],[-1,-1],[-1,1]].map(([p,q])=>P([n[0]+s*(p*u[0]+q*v[0]),n[1]+s*(p*u[1]+q*v[1]),n[2]+s*(p*u[2]+q*v[2])]));
    const front=P(n)[2]>-.05;
    ctx.beginPath(); C.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); ctx.closePath();
    ctx.fillStyle=front?'rgba(255,255,255,.22)':'rgba(255,255,255,.08)'; ctx.fill();
    ctx.strokeStyle=front?'rgba(255,255,255,.95)':'rgba(255,255,255,.35)'; ctx.lineWidth=1.8*d; ctx.stroke();
    const Tp=P(n); ctx.fillStyle=front?'#FFD54A':'rgba(255,213,74,.45)'; ctx.beginPath(); ctx.arc(Tp[0],Tp[1],4.2*d,0,2*Math.PI); ctx.fill();
    if(front){ ctx.strokeStyle='rgba(255,255,255,.9)'; ctx.lineWidth=1.4*d; ctx.stroke(); } }
  function mount(cv){ if(cv.dataset.on) return; cv.dataset.on='1'; let raf=0, seen=false, t0=performance.now();
    const size=()=>{ const r=cv.getBoundingClientRect(), d=Math.min(2,devicePixelRatio||1); cv.width=Math.max(10,Math.round(r.width*d)); cv.height=Math.max(10,Math.round(r.height*d)); };
    const ang=t=>.6+2*Math.PI*((t-t0)/1000)/T;
    const draw=t=>{ raf=0; if(!cv.isConnected) return; frame(cv,ang(t)); if(window.STILL&&STILL.hold(p=>{ t0+=p; if(seen&&!raf) raf=requestAnimationFrame(draw); })) return; if(seen&&!RM&&document.visibilityState==='visible') raf=requestAnimationFrame(draw); };
    size(); frame(cv,.6);
    if('ResizeObserver' in window) new ResizeObserver(()=>{ size(); if(!raf) frame(cv,ang(performance.now())); }).observe(cv);
    if('IntersectionObserver' in window) new IntersectionObserver(es=>{ seen=es[0].isIntersecting; if(seen&&!raf) raf=requestAnimationFrame(draw); }).observe(cv); else { seen=true; raf=requestAnimationFrame(draw); }
    document.addEventListener('visibilitychange',()=>{ if(seen&&!raf&&document.visibilityState==='visible') raf=requestAnimationFrame(draw); }); }
  const scan=()=>document.querySelectorAll('canvas[data-gemspin]:not([data-on])').forEach(mount);
  new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true}); scan();
  return {mount,scan};
})();

/* ── поле ввода: строка — внизу видимой области, над клавиатурой ── */
const vv=window.visualViewport, coarse=()=>matchMedia('(pointer:coarse)').matches;
const isText=t=>t&&(t.tagName==='TEXTAREA'||(t.tagName==='INPUT'&&!/^(range|checkbox|radio|button|submit|file|color)$/.test(t.type)));
function inFixed(el){ for(let e=el;e&&e!==document.body;e=e.parentElement){ const p=getComputedStyle(e).position; if(p==='fixed'||p==='sticky') return true; } return false; }
function toKb(el){ if(!el||!el.isConnected||document.activeElement!==el||inFixed(el)||el.closest('#v8h,#aif')) return;   /* главная и агент во весь экран ставят строку сами (red.js) */
  const box=el.closest('form')||el, r=box.getBoundingClientRect(), bottom=vv?vv.offsetTop+vv.height:innerHeight, dy=r.bottom-(bottom-14);
  if(Math.abs(dy)>4) window.scrollBy({top:dy,behavior:'smooth'}); }
document.addEventListener('focusin',e=>{ const t=e.target; if(!isText(t)||!coarse()) return;
  /* клавиатура выезжает ~300 мс: ставим строку, когда видимая область уже уменьшилась, и ещё раз — на случай медленной анимации */
  setTimeout(()=>toKb(t),320); setTimeout(()=>toKb(t),650); });

/* ── кабинет в шапке: свой значок, ведёт в мини-кабинет копии ── */
const CAB_IC='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="3.6"/><path d="M5.6 19.2c1.3-2.9 3.6-4.2 6.4-4.2s5.1 1.3 6.4 4.2"/><circle cx="12" cy="12" r="10"/></svg>';
/* 06.12: lk/site.js (у прошедших настройку кабинета) переписывает значок на инициалы, а .gcab их прячет — был пустой кружок.
   Теперь значок возвращается каждый раз, когда его заменили (меняем только если svg нет — наблюдатель не зацикливается) */
function cab(){ const a=document.getElementById('lkMe'); if(!a) return;
  if(!a.dataset.gem){ a.dataset.gem='1'; const th=document.getElementById('theme'); if(th&&a.nextElementSibling!==th) th.parentNode.insertBefore(a,th); }
  if(a.className!=='gcab') a.className='gcab'; if(a.getAttribute('href')!=='#/cab') a.href='#/cab';
  if(a.getAttribute('aria-label')!=='Личный кабинет'){ a.setAttribute('aria-label','Личный кабинет'); a.title='Личный кабинет'; }
  if(!a.querySelector(':scope>svg')) a.innerHTML=CAB_IC; }
function cabEnsure(){ const hr=document.querySelector('#hdr .hright'); if(!hr) return;
  if(!document.getElementById('lkMe')){ const a=document.createElement('a'); a.id='lkMe'; const th=document.getElementById('theme'); hr.insertBefore(a,th||null); }
  cab(); }
new MutationObserver(cabEnsure).observe(document.getElementById('hdr')||document.documentElement,{childList:true,subtree:true});
cabEnsure();

/* ── фиксация разбора: чертёж на весь экран, под ним шаг и кнопки — листаешь шаги, не прокручивая страницу ──
   GEM.pin(контейнер,{fig:'селектор чертежа'}) — кнопка в углу чертежа; состояние помнится, пока открыт тот же адрес
   (плеер перерисовывается на каждом шаге — режим возвращается сам). */
const PIN_IC={on:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  off:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>'};
let PIN={hash:null,on:false};
function pinApply(box,on){ document.body.classList.toggle('gpin',on); box.classList.toggle('gpin-on',on);
  const b=box.querySelector('.gpin-b'); if(b){ b.innerHTML=on?PIN_IC.off:PIN_IC.on; b.setAttribute('aria-pressed',on); b.setAttribute('aria-label',on?'Открепить чертёж':'Закрепить чертёж на весь экран'); b.title=on?'Открепить':'Закрепить: чертёж и шаги на одном экране'; }
  try{ window.dispatchEvent(new Event('resize')); }catch(e){} }
function pin(box,o){ o=o||{}; if(!box) return;
  const mark=()=>{ const fig=box.querySelector(o.fig||'svg'); if(!fig) return null; fig.setAttribute('data-gpin-fig','');
    for(let e=fig.parentElement;e&&e!==box;e=e.parentElement) e.setAttribute('data-gpin-path','');
    if(!fig.querySelector('.gpin-b')){ const b=document.createElement('button'); b.type='button'; b.className='gpin-b';
      b.addEventListener('click',ev=>{ ev.stopPropagation(); ev.preventDefault(); PIN={hash:location.hash,on:!box.classList.contains('gpin-on')}; pinApply(box,PIN.on); });
      fig.appendChild(b); }
    return fig; };
  mark(); pinApply(box,PIN.on&&PIN.hash===location.hash);
  /* плеер перерисовывает содержимое — вернуть кнопку и разметку */
  if(!box._gpinMo){ box._gpinMo=new MutationObserver(()=>{ const f=box.querySelector(o.fig||'svg'); if(f&&!f.querySelector('.gpin-b')){ mark(); pinApply(box,box.classList.contains('gpin-on')); } }); box._gpinMo.observe(box,{childList:true,subtree:true}); } }
function unpin(){ PIN={hash:null,on:false}; document.body.classList.remove('gpin'); document.querySelectorAll('.gpin-on').forEach(e=>e.classList.remove('gpin-on')); }
window.addEventListener('hashchange',()=>{ if(PIN.hash!==location.hash){ PIN.on=false; document.body.classList.remove('gpin'); } });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&document.body.classList.contains('gpin')) unpin(); });

/* ── «Не сходится с условием?» — внутри окна Мармелада, а не под разбором ── */
function crepChip(w){ if(!w||w.querySelector('.gcrep')) return; const box=document.querySelector('.crep[data-crep]'); if(!box) return;
  const b=document.createElement('button'); b.type='button'; b.className='gcrep'; b.textContent='⚠ Не сходится с условием';
  b.addEventListener('click',e=>{ e.stopPropagation(); try{ window.LUKA&&LUKA.close(); }catch(_){} w.remove();
    const c=document.querySelector('.crep[data-crep]'); if(!c) return; c.classList.add('crep-on'); const btn=c.querySelector('.crep-b'); if(btn) btn.click();
    setTimeout(()=>{ const n=document.querySelector('.crep-on'); if(n) n.scrollIntoView({block:'center',behavior:'smooth'}); },60); });
  const q=w.querySelector('.lk-q'); (q||w).appendChild(b); }
/* ── бот на темах РК: по умолчанию — в левом нижнем углу чертежа (пустое место), потом можно перетащить ── */
function rkBot(){ const fab=document.querySelector('.mmg-b'); if(!fab||fab.hidden||fab.classList.contains('mm-free')) return;
  const fig=document.querySelector('.rkp-one [data-gpin-fig]'); if(!fig){ if(fab.classList.contains('gbot-in')){ fab.classList.remove('gbot-in'); document.body.appendChild(fab); } return; }
  if(fab.parentElement!==fig){ fab.classList.add('gbot-in'); fig.appendChild(fab); } }
let rq=0; new MutationObserver(()=>{ if(!rq) rq=requestAnimationFrame(()=>{ rq=0; rkBot(); document.querySelectorAll('.lk-w:not(.mmg-w)').forEach(crepChip); }); }).observe(document.body,{childList:true,subtree:true});

/* ── разбор ИГ по шагам (section.igb): чертёж по высоте экрана — шаги, чертёж и подпись видны сразу, без прокрутки ── */
function fitIgb(){ sheetsA3(); document.querySelectorAll('#view .igb-pic').forEach(pic=>{ const sec=pic.parentElement; if(!sec||!pic.isConnected||sec.classList.contains('gpin-on')) return;
    if(!sec._gpin){ sec._gpin=1; pin(sec,{fig:'.igb-pic'}); }
    const nb=document.querySelector('.nav-bot'), dock=nb&&getComputedStyle(nb).display!=='none'?nb.getBoundingClientRect().height+16:0;
    /* 07.12 (S2), «лист то больше, то меньше»: под текст шага — постоянный резерв (≈ 4 строки), а не его высота на этом шаге:
       иначе у шага с длинным пояснением лист был ниже. Раскрытое «Подробнее» тоже не уменьшает лист — считаем только строку заголовка */
    const side=getComputedStyle(sec).display==='grid';   /* 08.12: ПК — шаги справа от чертежа (blue.css), под чертежом ничего нет */
    let below=0; if(!side) for(let e=pic.nextElementSibling;e;e=e.nextElementSibling){ const cs=getComputedStyle(e); if(cs.display==='none'||e.hidden){ below+=e._fh||0; continue; }   /* спрятанная на этом шаге строка (кнопки прошлых построений) — место остаётся */
      const h=e.matches('.igb-d')?112:e.matches('details')?((e.querySelector('summary')||e).getBoundingClientRect().height+2):e.getBoundingClientRect().height; if(!e.matches('.igb-d,details')) e._fh=h+parseFloat(cs.marginTop)+parseFloat(cs.marginBottom);
      below+=h+parseFloat(cs.marginTop)+parseFloat(cs.marginBottom); }
    const top=pic.getBoundingClientRect().top+scrollY; let avail=Math.round(innerHeight-top-below-dock-14);
    if(side){ const c1=parseFloat(getComputedStyle(sec).gridTemplateColumns)||0; if(c1>0) avail=Math.min(avail,Math.round(c1/A3)); }   /* ПК: лист А3 — по ширине колонки */
    pic.style.setProperty('--gfit',Math.max(240,Math.min(avail,innerWidth*1.25))+'px'); pic.classList.add('gfit'); }); }
/* ── 08.12: лист Инжи. Чёрная кромка листа на экране не нужна (белый лист и так виден) — убираем.
   ПК: готовый лист — в пропорции А3 (√2 : 1), основная надпись крупнее и в правом нижнем углу; надпись не налезает на изображения
   (проверяем рамки элементов, иначе — меньше или под изображениями). Телефон: лист как был, без кромки ── */
const A3=Math.SQRT2, wide=()=>matchMedia('(min-width:1080px)').matches;
function bbOf(e){ try{ const b=e.getBBox(); return b.width||b.height?[b.x,b.y,b.x+b.width,b.y+b.height]:null; }catch(_){ return null; } }
function sheetA3(svg){ if(svg.dataset.a3) return; svg.dataset.a3='1'; const vb=svg.viewBox&&svg.viewBox.baseVal; if(!vb||!vb.width) return;
  const kids=[...svg.children].filter(e=>e.tagName!=='defs'), num=(e,a)=>parseFloat(e.getAttribute(a))||0;
  const edge=e=>e.tagName==='rect'&&num(e,'width')>=vb.width*.95&&num(e,'height')>=vb.height*.95&&Math.abs(num(e,'x')-vb.x)<6&&Math.abs(num(e,'y')-vb.y)<6;
  kids.filter(edge).forEach(e=>e.setAttribute('stroke','none'));
  if(!wide()) return;
  const tbR=kids.find(e=>e.tagName==='rect'&&!edge(e)&&/15161a/i.test(e.getAttribute('stroke')||'')&&/fff/i.test(e.getAttribute('fill')||'')&&num(e,'width')<vb.width*.7);
  if(!tbR) return;
  const T=[num(tbR,'x'),num(tbR,'y'),num(tbR,'x')+num(tbR,'width'),num(tbR,'y')+num(tbR,'height')], w=T[2]-T[0], h=T[3]-T[1];
  const inT=b=>{ if(!b) return false; const cx=(b[0]+b[2])/2, cy=(b[1]+b[3])/2; return cx>T[0]&&cx<T[2]&&cy>T[1]&&cy<T[3]&&b[2]-b[0]<=w+4&&b[3]-b[1]<=h+4; };   /* по центру: подпись может чуть выйти за клетку */
  const tb=[], other=[]; kids.forEach(e=>{ if(edge(e)) return; const b=bbOf(e); if(e===tbR||inT(b)) tb.push(e); else if(b&&!(e.tagName==='rect'&&(e.getAttribute('fill')||'none')==='none'&&b[2]-b[0]>vb.width*.8)) other.push(b); });   /* рамка по ГОСТ — не изображение */
  if(!other.length) return;
  const bb=other.reduce((a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]);
  const hit=r=>other.some(b=>b[0]<r[2]&&b[2]>r[0]&&b[1]<r[3]&&b[3]>r[1]);
  let x0=vb.x, y0=vb.y, W=vb.width, H=vb.height, R=T[2], B=T[3], sc=0;
  const ratio=W/H, keep=ratio>1.3&&ratio<1.5;   /* уже лист А3 (ДЗ №4): только надпись крупнее, на своём месте */
  if(!keep){ const m=Math.max(12,(bb[3]-bb[1])*.03); H=bb[3]-bb[1]+2*m; W=Math.max(H*A3,bb[2]-bb[0]+2*m); H=Math.max(H,W/A3); x0=bb[0]-m; y0=bb[1]-m; R=x0+W-m; B=y0+H-m; }
  for(let s=1.6;s>=.999;s-=.05){ if(!hit([R-w*s,B-h*s,R,B])){ sc=s; break; } }
  if(!sc){ if(keep) return; const m=Math.max(12,(bb[3]-bb[1])*.03); sc=1.3; H=bb[3]-bb[1]+h*sc+3*m; W=Math.max(H*A3,bb[2]-bb[0]+2*m); H=Math.max(H,W/A3); R=x0+W-m; B=y0+H-m; }
  const g=document.createElementNS('http://www.w3.org/2000/svg','g'); g.setAttribute('class','ig-tb'); tbR.before(g); tb.forEach(e=>g.appendChild(e));
  g.setAttribute('transform',`translate(${R} ${B}) scale(${sc.toFixed(2)}) translate(${-T[2]} ${-T[3]})`);
  if(!keep){ svg.setAttribute('viewBox',`${x0} ${y0} ${W} ${H}`); svg.classList.add('ig-a3'); } }
function sheetsA3(){ document.querySelectorAll('#view .igb-pic svg.igs-sheet:not([data-a3])').forEach(sv=>{ try{ sheetA3(sv); }catch(e){ console.error(e); } }); }
/* ── 08.12, телефон: палец на чертеже — листаем шаги (влево — следующий, вправо — прошлый); вверх-вниз — прокрутка страницы ── */
document.addEventListener('touchstart',e=>{ const pic=e.target.closest&&e.target.closest('#view .igb-pic'); if(!pic||e.touches.length!==1) return;
  const sec=pic.closest('.igb'); if(!sec||sec.classList.contains('gpin-on')) return; const t=e.touches[0], x=t.clientX, y=t.clientY;
  const end=ev=>{ pic.removeEventListener('touchend',end); const c=ev.changedTouches[0], dx=c.clientX-x, dy=c.clientY-y; if(Math.abs(dx)<50||Math.abs(dx)<Math.abs(dy)*1.5) return;
    const b=sec.querySelector(dx<0?'#igbNext':'#igbPrev'); if(b&&!b.disabled){ ev.preventDefault(); b.click(); } };
  pic.addEventListener('touchend',end); },{passive:true});
let fq=0; const fitSoon=()=>{ cancelAnimationFrame(fq); fq=requestAnimationFrame(fitIgb); };
new MutationObserver(ms=>{ if(ms.some(m=>m.target.closest&&m.target.closest('#view'))) fitSoon(); }).observe(document.body,{childList:true,subtree:true});
window.addEventListener('resize',fitSoon); window.addEventListener('hashchange',()=>setTimeout(fitSoon,120)); window.addEventListener('load',fitSoon); fitSoon(); setTimeout(fitSoon,900);

/* ── прогресс в аккаунте (после входа в кабинет): при загрузке — слить с сервером (LKS.sync.start), дальше
   правки сайта (nch2_*, lk_*) замечаем по сравнению с прошлым снимком и отдаём синхронизации кабинета (LKS.set → push) ── */
function syncOn(){ const L=window.LKS; if(!L||!L.sync||!L.sync.state.on) return; let tok=''; try{ tok=localStorage.getItem('lk_tok')||''; }catch(e){} if(!tok) return;
  let base={}; const snap=()=>{ const o={}; L.keys().forEach(k=>{ o[k]=L.raw(k); }); return o; };
  const diff=()=>{ const now=snap(); Object.keys(now).forEach(k=>{ if(base[k]!==now[k]){ let v=now[k]; try{ v=JSON.parse(now[k]); }catch(e){ v=now[k]; } L.set(k,v); } }); base=snap(); };
  L.sync.start().then(()=>{ base=snap(); if(location.hash==='#/cab'){ try{ window.dispatchEvent(new HashChangeEvent('hashchange')); }catch(e){} } });
  window.addEventListener('hashchange',()=>setTimeout(diff,400)); document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='hidden') diff(); }); setInterval(diff,15000); }
if(document.readyState==='complete') setTimeout(syncOn,50); else window.addEventListener('load',()=>setTimeout(syncOn,50));

window.GEM={spin:GEMSPIN,toKb,pin,unpin};
(window.GEMQ||[]).forEach(([el,o])=>{ if(el&&el.isConnected) pin(el,o); }); window.GEMQ=[];
})();
