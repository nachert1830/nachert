/* ═══════════ U1 «Сначала подумай» (08.12, решение владельца; docs/WEEK-MAX-2026-12-07.md «ГЛАВНОЕ ПРАВИЛО ВОЛНЫ 2») ═══════════
   Одна функция на весь сайт. Перед открытием решения или разбора — тихо: «Какой первый шаг? Подумай 10 секунд» и «Показать».
   Можно нажать сразу: таймер только подсказывает, не держит. Эффект генерации (Slamecka, Graf 1978; Kapur): сначала своя попытка, потом готовое.
   Ветвь — LABC.pick('e18-think') === 'on' (по студенту, одна на весь сайт; записи нет или ветвь off — файл ничего не делает, страница как была).
   Как работает: перехват нажатия в фазе захвата на кнопке-«открывалке» из списка GATES. Первое нажатие по этой задаче (id) показывает блок перед кнопкой
   (кнопка прячется, раскладка не прыгает), «Показать» возвращает кнопку и повторяет нажатие как есть. Раз на задачу за заход (sessionStorage).
   Места (GATES): общий плеер разборов — НГ, поверхности, ДЗ («Начать →» на экране «Дано»); РК2 — «Показать ответ» билета; РК3 — «Смотреть разбор →»
   на шаге 1 и «Показать ответ» в теории; инжа — «Показать разбор». Новые места — одна строка в GATES.
   События: LABC.ev('think', {sec, id, a: 'show'|'go', s}) — раздел, id задачи, показ / нажатие «Показать», s — секунд до нажатия.
   Не больше одного нового элемента на экране: пока висит блок U1, другие приёмы (U3 «Объясни себе» — после разбора) не показываются. */
(function(){
'use strict';
const ID='e18-think', SEC=10;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const on=()=>{ try{ return !!(window.LABC&&LABC.on&&LABC.on(ID)===true); }catch(e){ return false; } };
const ev=(o)=>{ try{ if(window.LABC&&LABC.ev) LABC.ev('think',o); }catch(e){} };
const ssg=k=>{ try{ return sessionStorage.getItem(k); }catch(e){ return null; } }, sss=(k,v)=>{ try{ sessionStorage.setItem(k,v); }catch(e){} };
const H=()=>String(location.hash||'');
/* раздел — по адресу (без текста и без id студента): tasks | surf | dz | rk2 | rk3 | ig | other */
function secOf(h){ h=h||H(); if(/^#\/ng\/rk3/.test(h)) return 'rk3'; if(/^#\/ng\/rk2/.test(h)) return 'rk2'; if(/^#\/ng\/surf|#\/surf/.test(h)) return 'surf'; if(/^#\/dz|^#\/ng\d|^#\/ig\d/.test(h)) return 'dz';
  if(/^#\/ig/.test(h)) return 'ig'; if(/^#\/ng\/tasks|^#\/ng\/task/.test(h)) return 'tasks'; return 'other'; }
const clip=s=>String(s||'').replace(/\s+/g,' ').trim().slice(0,40);
/* места: sel — кнопка; ok(el) — это именно «открыть решение»; id(el) — задача (короткий id, без текста условия) */
const GATES=[
  {sel:'.pl.k0 .pl-main',                 ok:()=>true,                                        id:()=>(H().replace(/^#\/?/,'')+'|'+clip((document.querySelector('.pl-num')||{}).textContent))},
  {sel:'[data-mans]',                     ok:el=>el.getAttribute('aria-pressed')!=='true',    id:el=>H().replace(/^#\/?/,'')+'|a'+(el.dataset.mans||'')},
  {sel:'#rk3Sol [data-sstep="1"]',        ok:el=>/Смотреть разбор/.test(el.textContent||''),  id:()=>H().replace(/^#\/?/,'')},
  {sel:'[data-thact="show"]',             ok:()=>true,                                        id:el=>H().replace(/^#\/?/,'')+'|'+clip((el.closest('article')||{}).textContent).slice(0,12)},
  {sel:'#igShow',                         ok:()=>true,                                        id:()=>H().replace(/^#\/?/,'')}];
let replay=false, cur=null;   /* cur — {el, box, t0, id, sec} единственный блок на экране */
function css(){ try{ if(document.getElementById('thinkCss')) return; const s=document.createElement('style'); s.id='thinkCss'; s.textContent=
  '.think{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin:10px 0;padding:10px 12px;border-radius:12px;border:1px dashed var(--line,#ccd);background:transparent;color:var(--ink,#222);font:500 14px/1.35 var(--sans,system-ui);animation:thIn .3s ease-out}'
 +'.think .th-t{flex:1 1 200px;min-width:0}.think .th-t b{font-weight:700}.think .th-t small{display:block;margin-top:2px;color:var(--mut,#667);font:500 12.5px/1.3 var(--sans,system-ui)}'
 +'.think .th-go{height:38px;padding:0 16px;border-radius:10px;border:1px solid var(--line2,var(--line,#ccd));background:var(--surf,#fff);color:var(--acc,#3567b5);font:700 14px var(--sans,system-ui);cursor:pointer}'
 +'.think .th-bar{flex:1 0 100%;height:3px;border-radius:2px;background:var(--line,#dde);overflow:hidden}.think .th-bar i{display:block;height:100%;width:0;background:var(--acc,#3567b5);opacity:.55;animation:thBar '+SEC+'s linear forwards}'
 +'.think.done .th-bar i{width:100%;animation:none}'
 +'@keyframes thIn{from{opacity:0;transform:translateY(4px)}}@keyframes thBar{to{width:100%}}@media(prefers-reduced-motion:reduce){.think{animation:none}.think .th-bar i{animation:none;width:100%}}'
 +'.think.th-in{flex:1 0 100%;grid-column:1/-1;order:-1;margin:0 0 8px;box-sizing:border-box;width:100%}'
 +'@media(max-width:899px){.think{padding-right:68px}}'
 +'.th-hid{display:none!important}';
  document.head.appendChild(s); }catch(e){} }
function drop(){ try{ if(!cur) return; clearInterval(cur.timer); if(cur.box&&cur.box.parentNode) cur.box.remove(); if(cur.el) cur.el.classList.remove('th-hid'); cur=null; }catch(e){} }
function show(el,g){ drop(); css(); const id=g.id(el), sec=secOf(); if(!id) return false;
  const box=document.createElement('div'); box.className='think th-in'; box.setAttribute('role','group'); box.setAttribute('aria-label','Сначала подумай');
  box.innerHTML='<div class="th-t"><b>Какой первый шаг?</b> <span>Подумай '+SEC+' секунд.</span><small>Можно сразу нажать «Показать» — таймер только подсказывает.</small></div><button type="button" class="th-go" data-thgo>Показать</button><div class="th-bar"><i></i></div>';
  el.classList.add('th-hid'); el.parentNode.insertBefore(box,el.parentNode.firstElementChild||el);
  const c={el,box,id,sec,t0:Date.now(),timer:0}; cur=c;
  c.timer=setInterval(()=>{ try{ if(!el.isConnected||!box.isConnected){ drop(); return; } if(Date.now()-c.t0>=SEC*1000){ box.classList.add('done'); box.querySelector('.th-t span').textContent='Теперь можно смотреть.'; clearInterval(c.timer); } }catch(e){ drop(); } },500);
  box.querySelector('[data-thgo]').addEventListener('click',e=>{ e.preventDefault(); e.stopPropagation(); const s=Math.round((Date.now()-c.t0)/1000); sss('th_'+id,'1'); ev({sec,id,a:'go',s});
    drop(); replay=true; try{ el.click(); }catch(x){} replay=false; });
  ev({sec,id,a:'show'}); try{ box.querySelector('[data-thgo]').focus({preventScroll:true}); }catch(e){} return true; }
document.addEventListener('click',e=>{ try{ if(replay||!e.isTrusted&&!window.__thinkTest) return; const t=e.target; if(!t||!t.closest) return;
  for(const g of GATES){ const el=t.closest(g.sel); if(!el||!g.ok(el)) continue; if(!on()) return; const id=g.id(el); if(!id||ssg('th_'+id)) return;
    e.preventDefault(); e.stopImmediatePropagation(); show(el,g); return; } }catch(x){} },true);
addEventListener('hashchange',drop);
window.THINK={show:()=>!!cur,drop,secOf,GATES,_:{secOf,SEC}};
})();
