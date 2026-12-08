/* ═══════════ Копия /new/ — слой «Красный» (01.12.2026): поведение к red.css ═══════════
   • AIF (06.12) — мост к единственному окну Наставника (rk3tutor.js) во весь экран: кнопка «Спросить» на главной ([data-aifull]),
     Enter в строке главной и адрес #/ai. Своего чата и своей памяти нет — один агент, одно окно.
   • Экран загрузки: если новая страница рисуется дольше 220 мс — поверх световой штрих «Строю чертёж».
   • Смена соседних разделов (РК1/РК2/РК3, Начерт/Инжа, шаги) — без «въезда» страницы и без прыжка прокрутки.
   • Строка агента на главной: при вводе встаёт под шапку и стоит на месте (как в поиске Google), подсказки — ниже. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const SS={get(k,d){ try{ const v=JSON.parse(sessionStorage.getItem(k)||'null'); return v==null?d:v; }catch(e){ return d; } },set(k,v){ try{ sessionStorage.setItem(k,JSON.stringify(v)); }catch(e){} }};
const RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ═══ агент во весь экран ═══ */
/* 06.12: один агент — отдельного полноэкранного чата больше нет. AIF — мост к окну Наставника (new/rk3tutor.js):
   «Во весь экран» на главной, Enter в строке главной и адрес #/ai открывают то же окно (во весь экран) с той же памятью */
const AIF=(function(){
  const T=()=>window.RK3T;
  function open(q){ const t=T(); if(!t) return; t.open({full:1}); if(q) t.ask(q); }
  function close(){ const t=T(); if(t) t.close(); }
  return {open,close,isOpen:()=>!!document.querySelector('.rk3t.on')};
})();
window.AIF=AIF;
document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('[data-aifull]'); if(!b) return; e.preventDefault(); if(window.MM_OFF) return;
  /* что уже набрано в строке главной — первым вопросом */
  const i=document.querySelector('#v8h .sr-in'), q=i&&i.value.trim(); if(i) i.value=''; AIF.open(q||''); });
function aiRoute(){ if(location.hash==='#/ai'){ if(window.MM_OFF){ location.replace('#/'); return; } AIF.open(); } }   /* агент выключен (02.12) — #/ai ведёт на главную */
window.addEventListener('hashchange',aiRoute); if(document.readyState==='complete') setTimeout(aiRoute,300); else window.addEventListener('load',()=>setTimeout(aiRoute,300));

/* ═══ экран загрузки при смене страницы ═══ */
const over=document.createElement('div'); over.id='rlOver'; over.setAttribute('aria-hidden','true'); over.innerHTML='<div class="rl-load">'+'<span class="ldr-ring"></span>'+'</div>';   /* 01.12 (вечер): крутящееся кольцо, без подписи (blue.css) */
document.addEventListener('DOMContentLoaded',()=>document.body.appendChild(over)); if(document.body) document.body.appendChild(over);
let tOn=0, tOff=0;
function loadStart(){ clearTimeout(tOn); clearTimeout(tOff); tOn=setTimeout(()=>over.classList.add('on'),300); tOff=setTimeout(loadEnd,4000); }
function loadEnd(){ clearTimeout(tOn); clearTimeout(tOff); over.classList.remove('on'); }
/* отрисовка страницы синхронная: после hashchange первый кадр — уже новая страница; штрих виден, только если кадр задержался */
window.addEventListener('hashchange',()=>{ loadStart(); requestAnimationFrame(()=>requestAnimationFrame(loadEnd)); },true);
/* пустые контейнеры чертежа (3D, разбор ИГ) показывают тот же штрих — чистым CSS через :empty (red.css), без классов на контейнере */

/* ═══ смена соседних разделов — без мигания ═══
   РК1/РК2/РК3, Начерт/Инжа, вкладки и шаги — та же «семья» адреса: страница меняется без анимации входа, прокрутка остаётся у верха раздела */
const fam=h=>{ const p=String(h||'').replace(/^#\/?/,'').split('/'); return p[0]==='ng'||p[0]==='ig'?(['rk2','rk3','check'].includes(p[1])?'rk':p[1]==='rk3'?'rk':p[0]+'/'+(p[1]||'')):p[0]==='dz'?'dz':p[0]; };
let prevH=location.hash;
window.addEventListener('hashchange',()=>{ const a=fam(prevH), b=fam(location.hash), same=a===b||(a==='rk'&&b==='rk')||(/^(ng|ig)\/rk/.test(prevH.slice(2))&&/^(ng|ig)\/rk/.test(location.hash.slice(2)));
  prevH=location.hash; if(!same) return; const root=document.documentElement; root.classList.add('rl-quiet'); setTimeout(()=>root.classList.remove('rl-quiet'),450); },true);
document.addEventListener('click',e=>{ const a=e.target.closest&&e.target.closest('.rk-tabs a,.rk-sj a,.nb-sj a,.rkt'); if(a) document.documentElement.classList.add('rl-quiet'); },true);

/* строка агента на главной: режим поиска как в Google — new/blue.js */
})();
/* ═══ «Представил — проверить в 3D» на разборе ИГ: страница в режиме «только шаги» прятала 3D — теперь 3D видно,
   сверху переключатель «3D / По шагам», чтобы вернуться ═══ */
document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('.igx-tabs [data-t]'); if(!b) return;
  const w=b.closest('.igx-steps-only')||(b.closest('.igx-tabs')&&b.closest('.igx-tabs').parentElement); if(!w) return;
  w.classList.toggle('igx-3d-on',b.dataset.t==='3d');
  if(b.dataset.t==='3d') setTimeout(()=>{ const t=w.querySelector('.igx-tabs'); if(t) t.scrollIntoView({block:'start',behavior:'smooth'}); },60); },true);
/* ═══ 08.12: кнопка «3D» на чертеже шагов Инжи — как у начерта (.rk3-3d). Открывает вкладку 3D того же разбора ═══ */
(()=>{ const B='<button type="button" class="rk3-3d igx-3db" aria-label="Открыть деталь в 3D: повернуть, посмотреть разрез и сечение"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4z"/><path d="M4 7.4 12 12l8-4.6M12 12v9.2"/></svg>3D</button>';
  let q=0; const put=()=>{ q=0; document.querySelectorAll('#igSol .igb-pic').forEach(p=>{ if(p.querySelector(':scope>.igx-3db')) return;
    const s=p.closest('#igSol'); if(!s||!s.querySelector('.igx-tabs [data-t="3d"]')||!p.querySelector('svg')) return; p.insertAdjacentHTML('beforeend',B); }); };
  const go=()=>{ const v=document.getElementById('view'); if(!v) return setTimeout(go,300); new MutationObserver(()=>{ if(!q) q=requestAnimationFrame(put); }).observe(v,{childList:true,subtree:true}); put(); };
  go();
  document.addEventListener('pointerdown',e=>{ if(e.target.closest&&e.target.closest('.igx-3db')) e.stopPropagation(); },true);
  document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('.igx-3db'); if(!b) return; e.preventDefault(); e.stopPropagation();
    const t=b.closest('#igSol')&&b.closest('#igSol').querySelector('.igx-tabs [data-t="3d"]'); if(t) t.click(); },true); })();
