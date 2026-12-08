/* ═══ W0 — карточка «Какие задачи РК3 решил?» (волна 2, docs/WEEK-MAX-2026-12-07.md §2–3) ═══
   Измерение, у всех одинаково, без ветвей. Только тем, у кого на сайте есть журнал РК3 (localStorage rk3p: «Решу сам» или пробный РК3).
   Когда: группа известна и точная (RKS.info(3).exact) — на следующий день после дня РК3 группы; группа неизвестна — с 08.12 по 13.12
   (неделя РК3: пн 07.12 + 1…6) и в карточке спрашиваем группу (необязательно, список из lk/data/groups.json, без ФИО).
   Один раз: ответ — навсегда (localStorage w0-done); «Не сейчас» — ещё один показ через сутки (w0-late, w0-n), второе «Не сейчас» — всё.
   Где: главная (#/) и страница РК3 (#/ng/rk3). Не «Решу сам», не «Смотрю», не план. Если на странице уже есть блок «Твои ошибки» — не показывать.
   Отправка: LABC.ev('rk3res', {r:'abv'-буквы, n, g, d:'YYYY-MM-DD'|''}) — приём события на сервере и в lk/lib/lab.js делает регистратор.
   Показать принудительно (владельцу): localStorage w0_force=1 — без проверок журнала, даты и «уже отвечал».
   Классы — префикс w0-. Ошибка внутри — обычный сайт. */
(function(){ 'use strict';
const P='w0-', DAY=864e5, LATE=DAY;
const ls={ get:k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set:(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} } };
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const force=()=>ls.get('w0_force')==='1';
const iso=d=>new Date(d*DAY).toISOString().slice(0,10);

/* есть ли журнал РК3: хотя бы одна сверка «Решу сам» в теме или пробный РК3 */
function hasLog(){ try{ const s=JSON.parse(ls.get('rk3p')||'null'); if(!s||typeof s!=='object') return false;
  const T=s.t||{}; if(Object.keys(T).some(k=>T[k]&&Array.isArray(T[k].r)&&T[k].r.length)) return true;
  const x=s.x||{}; return !!((x.h&&x.h.length)||x.best); }catch(e){ return false; } }

function info(){ try{ return window.RKS&&RKS.info?RKS.info(3):null; }catch(e){ return null; } }
function state(){ try{ return JSON.parse(ls.get(P+'st')||'null')||{}; }catch(e){ return {}; } }
const save=st=>ls.set(P+'st',JSON.stringify(st));

/* показывать ли сейчас */
function due(now){ if(force()) return true;
  if(!hasLog()) return false;
  const st=state(); if(st.done) return false;
  if(st.n>=2) return false; if(st.n===1&&now-(st.at||0)<LATE) return false;
  const I=info(); if(!I) return false; const t=I.date-I.left;
  return I.exact?t>I.date:(t>=I.start+1&&t<=I.start+6); }

/* страница: главная или раздел РК3; где-то ещё — нет */
function where(){ const h=location.hash||''; if(/^#?\/?$/.test(h)) return 'home'; if(/^#\/ng\/rk3\/?$/.test(h)) return 'rk3'; return ''; }

function css(){ try{ if(document.getElementById('w0Css')) return; const s=document.createElement('style'); s.id='w0Css';
  s.textContent='.w0-card{display:block;box-sizing:border-box;margin:0 0 14px;padding:16px 16px 14px;border-radius:var(--r2,18px);background:var(--surf);border:1px solid var(--line);box-shadow:var(--shadow);color:var(--ink);font-family:var(--sans)}'
   +'.w0-card .w0-h{margin:0;font:800 17px/1.25 var(--sans);color:var(--ink);overflow-wrap:anywhere}'
   +'.w0-card .w0-p{margin:4px 0 12px;font:500 13.5px/1.4 var(--sans);color:var(--ink2);overflow-wrap:anywhere}'
   +'.w0-card .w0-o{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}'
   +'.w0-card .w0-b{flex:none;min-width:52px;min-height:44px;padding:0 16px;border-radius:var(--r,12px);border:1px solid var(--line2);background:var(--surf2);color:var(--ink);font:700 15px var(--sans);cursor:pointer}'
   +'.w0-card .w0-b[aria-pressed=true]{background:var(--acc);border-color:var(--acc);color:var(--on-acc,#fff)}'
   +'.w0-card label.w0-g{display:block;margin:0 0 12px;font:600 13px/1.3 var(--sans);color:var(--mut)}'
   +'.w0-card select{display:block;box-sizing:border-box;width:100%;max-width:320px;min-height:44px;margin-top:6px;padding:0 10px;border-radius:var(--r,12px);border:1px solid var(--line2);background:var(--surf2);color:var(--ink);font:500 15px var(--sans)}'
   +'.w0-card .w0-r{display:flex;flex-wrap:wrap;gap:8px;align-items:center}'
   +'.w0-card .w0-go{min-height:44px;padding:0 22px;border-radius:999px;border:0;background:var(--acc);color:var(--on-acc,#fff);font:800 15px var(--sans);cursor:pointer}'
   +'.w0-card .w0-go:disabled{opacity:.45;cursor:default}'
   +'.w0-card .w0-no{min-height:44px;padding:0 14px;border:0;background:transparent;color:var(--mut);font:600 14px var(--sans);cursor:pointer}'
   +'.w0-card :is(button,select):focus-visible{outline:none;box-shadow:var(--ring)}'
   +'.w0-card .w0-ty{margin:0;font:600 14px/1.4 var(--sans);color:var(--ink)}';
  (document.head||document.documentElement).appendChild(s); }catch(e){} }

/* список групп — из lk/data/groups.json, только те, где есть НГ (день РК3 берётся из него) */
let GR=null;
function groups(){ if(GR) return GR; GR=fetch('../lk/data/groups.json').then(r=>r.json()).then(j=>{ const g=j.groups||{};
  return Object.keys(g).filter(k=>g[k]&&g[k].ng&&g[k].ng.day).sort((a,b)=>a.localeCompare(b,'ru')).map(k=>({g:k,day:g[k].ng.day})); }).catch(()=>[]); return GR; }

function ev(o){ try{ if(self.LABC&&typeof self.LABC.ev==='function') self.LABC.ev('rk3res',o); }catch(e){} }

function build(I){ const known=!!(I&&I.group), ask=!known;
  const el=document.createElement('section'); el.className='w0-card'; el.setAttribute('data-w0','1'); el.setAttribute('aria-labelledby','w0H');
  el.innerHTML='<h2 class="w0-h" id="w0H">Какие задачи РК3 решил?</h2><p class="w0-p">Отметь, что сошлось на настоящем РК3. Ответ анонимный — без имени и входа, нужен, чтобы сайт становился лучше.</p>'
   +'<div class="w0-o" role="group" aria-label="Задачи РК3">'
   +['А','Б','В'].map((l,i)=>'<button type="button" class="w0-b" data-l="'+'abv'[i]+'" aria-pressed="false">'+l+'</button>').join('')
   +'<button type="button" class="w0-b" data-x="nw" aria-pressed="false">Не писал</button><button type="button" class="w0-b" data-x="no" aria-pressed="false">Ни одной</button></div>'
   +(ask?'<label class="w0-g">Твоя группа (необязательно)<select data-w0g><option value="">Не скажу</option></select></label>':'')
   +'<div class="w0-r"><button type="button" class="w0-go" disabled>Отправить</button><button type="button" class="w0-no">Не сейчас</button></div>';
  const sel=()=>({l:[...el.querySelectorAll('[data-l][aria-pressed=true]')].map(b=>b.dataset.l), x:!!el.querySelector('[data-x][aria-pressed=true]')});
  const go=el.querySelector('.w0-go'), sync=()=>{ const s=sel(); go.disabled=!(s.l.length||s.x); };
  el.querySelector('.w0-o').addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('.w0-b'); if(!b) return;
    const on=b.getAttribute('aria-pressed')!=='true';
    if(b.dataset.x){ el.querySelectorAll('.w0-b').forEach(x=>x.setAttribute('aria-pressed','false')); b.setAttribute('aria-pressed',on?'true':'false'); }
    else { el.querySelectorAll('[data-x]').forEach(x=>x.setAttribute('aria-pressed','false')); b.setAttribute('aria-pressed',on?'true':'false'); }
    sync(); });
  let list=[]; if(ask) groups().then(L=>{ list=L; const s=el.querySelector('[data-w0g]'); if(!s||!s.isConnected&&!el.isConnected) return;
    s.insertAdjacentHTML('beforeend',L.map(x=>'<option value="'+esc(x.g)+'">'+esc(x.g)+'</option>').join('')); });
  go.addEventListener('click',()=>{ try{ if(go.disabled) return; const s=sel(), r='abv'.split('').filter(c=>s.l.indexOf(c)>=0).join(''), n=r.length;
    let g='', d=''; if(known){ g=I.group; d=I.exact?iso(I.date):''; }
    else { const v=(el.querySelector('[data-w0g]')||{}).value||''; if(v){ g=v; const x=list.find(y=>y.g===v); if(x&&I) d=iso(I.start+x.day-1); } }
    ev({r,n,g,d}); const st=state(); st.done=1; st.at=Date.now(); save(st); closed=true;
    el.innerHTML='<p class="w0-ty" role="status">Спасибо! Записали.</p>'; setTimeout(()=>{ try{ el.remove(); }catch(e){} },2500); }catch(e){} });
  el.querySelector('.w0-no').addEventListener('click',()=>{ try{ const st=state(); st.n=(st.n||0)+1; st.at=Date.now(); save(st); closed=true; el.remove(); }catch(e){} });
  return el; }

let busy=false, closed=false;
function place(){ try{ if(busy||closed) return; busy=true; const w=where(), v=document.getElementById('view');
  const old=v&&v.querySelector('[data-w0]'); if(!w||!v){ if(old&&!w) old.remove(); return; }
  if(old) return;
  if(!due(Date.now())) return;
  let anchor=null, mode='after';
  if(w==='rk3'){ if(v.querySelector('[data-bnk]')) return; anchor=v.querySelector('.rkq-hero'); }
  else { anchor=v.querySelector('.bh-news'); }
  if(!anchor) return;
  css(); anchor.insertAdjacentElement('afterend',build(info())); }catch(e){} finally{ busy=false; } }

let t=0; const later=()=>{ clearTimeout(t); t=setTimeout(place,80); };
try{ const boot=()=>{ const v=document.getElementById('view'); if(v) new MutationObserver(later).observe(v,{childList:true});
    addEventListener('hashchange',later); later(); try{ if(window.RKS&&RKS.load) RKS.load(later); }catch(e){} };
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot(); }catch(e){}
self.W0={_:{due,hasLog,where,state}};
})();
