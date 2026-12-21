/* Проба «реши сам» в окне Мармелада (метрики «учит ли»: server/lib/agent/effect/probe.js, docs/agent/EFFECT-PLAN.md).
   Раз в неделю сервер предлагает новую задачу того же типа, что студент уже решал (Marmelad.probe() → {t, seed, text}; флаг AGENT_TRANSFER,
   одинаково всем плечам). Карточка — над разговором в окне Мармелада (new/rk3tutor.js → render → PROBE.paint):
     предложение: тема, условие новой задачи (RK3P.loadTask), «Решить» и «Не сейчас»;
     решение: страница шага РК3 в «Решу сам» с этим вариантом (RK3P.probe) — без подсказок, Мармелад на время пробы не подсказывает;
     итог: сверка ядром на сервере (исход уходит обычным AGW.res с seed варианта), здесь — «засчитано».
   Не мешает: в режиме РК преподавателя (ASKTEACH.ctrl; сервер в это время пробу и не предлагает), в билете и пробном РК, гостю.
   Хранит только на этом устройстве: localStorage probe_x — {k: тема|seed, st: later|done, ok} (что отложено или решено). */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const strip=h=>String(h||'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const SK='probe_x';
let P=null, ASKED=false, COND={}, W=null, C=null;
const key=p=>p?p.t+'|'+p.seed:'';
const st=()=>{ try{ return JSON.parse(localStorage.getItem(SK)||'null')||null; }catch(e){ return null; } };
const setSt=o=>{ try{ localStorage.setItem(SK,JSON.stringify(o)); }catch(e){} };
const ctrl=()=>{ try{ return !!(window.ASKTEACH&&ASKTEACH.ctrl&&ASKTEACH.ctrl()); }catch(e){ return false; } };
const topic=t=>{ try{ const T=(window.RK3P&&RK3P.TOPICS||[]).find(x=>x.id===t); return T?T.t:''; }catch(e){ return ''; } };

function load(){ if(ASKED) return; ASKED=true; const M=window.Marmelad; if(!M||!M.probe){ P=false; return; }
  Promise.resolve(M.probe()).then(p=>{ P=p&&p.t&&p.seed?p:false; repaint(); },()=>{ P=false; }); }
function cond(p){ const k=key(p); if(COND[k]!=null) return COND[k]; COND[k]='';
  try{ if(window.RK3P&&RK3P.loadTask) RK3P.loadTask(p.t,p.seed,false).then(d=>{ COND[k]=strip(d&&d.q&&d.q.cond).slice(0,600)||'-'; repaint(); },()=>{ COND[k]='-'; }); }catch(e){}
  return ''; }

/* что показать: null — ничего; offer | solving | done */
function mode(c){ if(!P||ctrl()) return null; if(c&&(c.kind==='ticket'||c.kind==='rk2x')) return null;
  const s=st(); if(s&&s.k===key(P)){ if(s.st==='later') return null; if(s.st==='done') return s.seen?null:'done'; }
  if(c&&c.kind==='topic'&&c.probe&&c.id===P.t&&c.seed===P.seed) return 'solving';
  return 'offer'; }

function html(m){ const p=P, tt=topic(p.t);
  if(m==='solving') return `<p class="rk3t-pr-t">Проба «реши сам»</p><p>Решаешь без подсказок — так видно, чему ты уже научился. Я подожду: спроси меня после сверки.</p>`;
  if(m==='done'){ const s=st()||{}; return `<p class="rk3t-pr-t">Проба засчитана</p><p>${s.ok?'Верно — без единой подсказки. Это и есть выученное.':'Пока не сошлось — это нормально: такие задачи вернутся в повтор.'}</p>`
    +`<div class="rk3t-pr-b"><button type="button" class="rk3t-pr-no" data-probe="ok">Хорошо</button></div>`; }
  const c=cond(p);
  return `<p class="rk3t-pr-t">Реши сам</p><p>${esc(p.text||'Новая задача того же типа, что ты уже решал. Без подсказок.')}</p>`
    +(tt?`<p class="rk3t-pr-k">${esc(tt)}</p>`:'')+(c&&c!=='-'?`<p class="rk3t-pr-c">${esc(c)}</p>`:c?'':`<p class="rk3t-pr-c rk3t-pr-w">Составляю условие…</p>`)
    +`<div class="rk3t-pr-b"><button type="button" class="rk3t-pr-go" data-probe="go">Решить</button><button type="button" class="rk3t-pr-no" data-probe="later">Не сейчас</button></div>`; }

function bind(el){ el.onclick=e=>{ const b=e.target.closest('[data-probe]'); if(!b) return; const a=b.dataset.probe, p=P;
    if(a==='later'){ setSt({k:key(p), st:'later', at:Date.now()}); repaint(); return; }
    if(a==='ok'){ const s=st()||{}; s.seen=1; setSt(s); repaint(); return; }
    if(a==='go'){ try{ if(window.RK3P&&RK3P.probe&&RK3P.probe(p)){ if(!(window.matchMedia&&matchMedia('(min-width:900px)').matches)&&window.RK3T) RK3T.close(); } }catch(err){ console.error(err); } } }; }

/* окно Мармелада (rk3tutor.js → render): карточка над разговором */
function paint(w,c){ W=w; C=c; if(!w) return; load(); let el=w.querySelector('[data-probe-card]'); const m=mode(c);
  if(!m){ if(el) el.remove(); return; }
  if(!el){ el=document.createElement('div'); el.className='rk3t-pr'; el.setAttribute('data-probe-card',''); el.setAttribute('role','group'); el.setAttribute('aria-label','Проба «реши сам»');
    const log=w.querySelector('[data-log]'); w.insertBefore(el,log); bind(el); }
  el.dataset.m=m; el.innerHTML=html(m); }
function repaint(){ if(W&&W.classList.contains('on')) paint(W,window.RK3T&&RK3T.ctx?RK3T.ctx():C); }

/* страница шага (index.html → fin): проба сверена; ok — по листу/числу браузера, засчитывает сервер сверкой ядром */
function done(o){ if(!P||!o||o.t!==P.t||o.seed!==P.seed) return; setSt({k:key(P), st:'done', ok:o.ok?1:0, at:Date.now()}); repaint(); }

window.PROBE={paint, done, repaint, _:{mode, key, html, reset:()=>{ P=null; ASKED=false; COND={}; }}};
})();
