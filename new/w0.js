/* ═══ W0 — «Какие задачи РК3 решил?» через наставника (волна 2; решение владельца 08.12: никаких новых карточек и плашек) ═══
   Измерение, у всех одинаково, без ветвей. Только тем, у кого на сайте есть журнал РК3 (localStorage rk3p: «Решу сам» или пробный РК3).
   Когда: группа известна и точная (RKS.info(3).exact) — после дня РК3 группы; неизвестна — с 08.12 по 13.12; потом наставник спрашивает группу
   (необязательно, список из lk/data/groups.json, без ФИО). Один раз: ответ — навсегда (w0-st.done); «Не сейчас» — ещё раз через сутки, второе — всё.
   Как: кнопка наставника мягко загорается (TUTORGLOW.glow, new/tutorstar.js) на главной и странице РК3 (#/ng/rk3). Нажал — в окне наставника
   реплика с кнопками А / Б / В / «Не писал» / «Ни одной» / «Отправить». Не на «Решу сам», «Смотрю», плане — там свечение запрещено и страница другая.
   События: rk3res {a:'show'|'go'|'no'}; ответ rk3res {r, n, g, d}. Показать принудительно: localStorage w0_force=1. Ошибка внутри — обычный сайт. */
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

/* где: главная и раздел РК3 (кнопки наставника там нет — свечение не зажжётся само) и страница темы РК3 ДО начала «Решу сам»/«Смотрю» (k<0) —
   там угловая кнопка наставника есть. Экраны шагов, плана, билета — нет. */
function where(){ const h=location.hash||''; if(/^#?\/?$/.test(h)) return 'home'; if(/^#\/ng\/rk3\/?$/.test(h)) return 'rk3';
  if(/^#\/ng\/rk3\/p\/[a-z0-9]+\/?$/i.test(h)){ try{ const C=window.RK3P&&RK3P.tutorCtx&&RK3P.tutorCtx(); return C&&C.kind==='topic'&&C.k<0?'topic':''; }catch(e){ return ''; } } return ''; }

/* список групп — из lk/data/groups.json, только те, где есть НГ (день РК3 берётся из него) */
let GR=null;
function groups(){ if(GR) return GR; GR=fetch('../lk/data/groups.json').then(r=>r.json()).then(j=>{ const g=j.groups||{};
  return Object.keys(g).filter(k=>g[k]&&g[k].ng&&g[k].ng.day).sort((a,b)=>a.localeCompare(b,'ru')).map(k=>({g:k,day:g[k].ng.day})); }).catch(()=>[]); return GR; }


function css(){ try{ if(document.getElementById('w0Css')) return; const s=document.createElement('style'); s.id='w0Css';
  s.textContent='.rk3t button[data-w0][aria-pressed=true]{background:var(--acc)!important;border-color:var(--acc)!important;color:var(--on-acc,#fff)!important}.rk3t [data-w0]:disabled{opacity:.5}'
   +'.rk3t select[data-w0g]{min-height:40px;max-width:100%;padding:0 10px;border-radius:var(--r,12px);border:1px solid var(--line2);background:var(--surf2);color:var(--ink);font:500 15px var(--sans)}';
  document.head.appendChild(s); }catch(e){} }
function ev(o){ try{ if(self.LABC&&typeof self.LABC.ev==='function') self.LABC.ev('rk3res',o); }catch(e){} }

/* окно наставника: вопрос с кнопками → (если группа неизвестна) вопрос о группе → спасибо */
function talk(R){ try{ css(); const I=info(), known=!!(I&&I.group); let pick=[], none='', list=[]; if(!known) groups().then(L=>{ list=L; });
  const done=()=>{ const st=state(); st.done=1; st.at=Date.now(); save(st); };
  const later=()=>{ const st=state(); st.n=(st.n||0)+1; st.at=Date.now(); save(st); ev({a:'no'}); R.lk({h:'<p>Хорошо, спрошу позже.</p>'}); };
  const send=g=>{ const r='abv'.split('').filter(c=>pick.indexOf(c)>=0).join(''); let d='';
    if(known){ g=I.group; d=I.exact?iso(I.date):''; } else if(g){ const x=list.find(y=>y.g===g); if(x&&I) d=iso(I.start+x.day-1); } else g='';
    ev({r,n:r.length,g,d}); done(); R.lk({h:'<p>Спасибо! Записал.</p>'}); };
  const q2=()=>{ const o0='<option value="">Не скажу</option>'+list.map(x=>'<option value="'+esc(x.g)+'">'+esc(x.g)+'</option>').join('');
    const h='<p>Из какой ты группы? Это необязательно, ФИО не нужно.</p><div class="tg-q lk-q"><select data-w0g aria-label="Группа">'+o0+'</select><button type="button" class="pri" data-w0="send2">Отправить</button></div>';
    R.lk({h,hs:'<p>Из какой ты группы? Это необязательно.</p>',bind:host=>{ try{ if(!host) return; host.querySelector('[data-w0="send2"]').onclick=()=>{ const v=host.querySelector('[data-w0g]').value; host.querySelectorAll('select,button').forEach(x=>{ x.disabled=true; }); send(v); }; }catch(e){} }}); };
  const q1=()=>{ const mk=(k,l,x)=>'<button type="button" data-w0="'+k+'" aria-pressed="false">'+l+'</button>';
    const h='<p>Как прошёл РК3? Какие задачи решил?</p><div class="tg-q lk-q" role="group" aria-label="Задачи РК3">'+['А','Б','В'].map((l,i)=>mk('abv'[i],l)).join('')+mk('nw','Не писал')+mk('no','Ни одной')
      +'</div><div class="tg-q lk-q"><button type="button" class="pri" data-w0="send" disabled>Отправить</button><button type="button" data-w0="later">Не сейчас</button></div>';
    R.lk({h,hs:'<p>Как прошёл РК3? Какие задачи решил?</p>',bind:host=>{ try{ if(!host) return; const sb=host.querySelector('[data-w0="send"]');
      const paint=()=>{ host.querySelectorAll('[data-w0]').forEach(b=>{ const k=b.dataset.w0; if(k==='send'||k==='later'||k==='send2') return; b.setAttribute('aria-pressed',(k.length===1&&pick.indexOf(k)>=0)||none===k?'true':'false'); }); sb.disabled=!(pick.length||none); };
      host.querySelectorAll('[data-w0]').forEach(b=>{ const k=b.dataset.w0; b.onclick=()=>{
        if(k==='later'){ host.querySelectorAll('button').forEach(x=>{ x.disabled=true; }); return later(); }
        if(k==='send'){ if(sb.disabled) return; host.querySelectorAll('button').forEach(x=>{ x.disabled=true; }); if(!pick.length) pick=[]; return known?send(''):q2(); }
        if(k==='nw'||k==='no'){ pick=[]; none=none===k?'':k; } else { none=''; const i=pick.indexOf(k); if(i>=0) pick.splice(i,1); else pick.push(k); }
        paint(); }; });
      paint(); }catch(e){} }}); }
  q1(); }catch(e){} }

/* свечение: главная и страница РК3; всё остальное — обычный сайт */
let asked=false;
function place(){ try{ if(asked||!where()||!window.TUTORGLOW||!window.RK3T) return; if(!due(Date.now())||!TUTORGLOW.can()) return;
  const ok=TUTORGLOW.glow({id:'w0',text:'Как прошёл РК3? Какие задачи решил?',ttl:25000,
    onShow:()=>ev({a:'show'}), talk:R=>{ ev({a:'go'}); talk(R); }});
  if(ok) asked=true; }catch(e){} }

let t=0; const later=()=>{ clearTimeout(t); t=setTimeout(place,300); };
try{ const boot=()=>{ const v=document.getElementById('view'); if(v) new MutationObserver(later).observe(v,{childList:true});
    addEventListener('hashchange',()=>{ asked=false; later(); }); later(); setInterval(()=>{ if(!asked&&!document.hidden) place(); },2000); try{ if(window.RKS&&RKS.load) RKS.load(later); }catch(e){} };
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot(); }catch(e){}
self.W0={_:{due,hasLog,where,state,talk}};
})();
