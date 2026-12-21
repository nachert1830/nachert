/* «Спросить преподавателя» в окне Мармелада (new/rk3tutor.js): студент группы преподавателя (lk/teacher, server/lib/teacher)
   пишет своему преподавателю с прикреплённой задачей и шагом (RK3T.ctx). Ответ и объявления — в кабинете (lk/teacher/#group) и тут же.
   Кнопка есть, только если: вход выполнен, сервер включил панель (TEACHER_PANEL — иначе /api/group/me → 404) и студент в группе.
   В режиме РК кнопки нет (сервер тоже откажет: сообщения выключаются вместе с ИИ). Текстов в лабораторию не пишет. */
(function(){
'use strict';
const API=()=>String(self.CLUB_API||'').replace(/\/$/,'');
const tok=()=>{ try{ const v=localStorage.getItem('lk_tok'); try{ return JSON.parse(v)||v||''; }catch(_){ return v||''; } }catch(e){ return ''; } };
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const when=t=>{ try{ return new Date(t).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } };
let G=null, T0=0, W=null, BOX=null, BTN=null, ATT=null, BUSY=false;
function req(m,p,b){ const h={}; if(b) h['content-type']='application/json'; h.authorization='Bearer '+tok();
  return fetch(API()+p,{method:m,headers:h,body:b?JSON.stringify(b):undefined,cache:'no-store'}).then(r=>r.json().catch(()=>({})).then(j=>{ if(!r.ok){ const e=new Error(j.error||('Ошибка '+r.status)); e.status=r.status; e.data=j; throw e; } return j; })); }
function load(force){ if(!tok()||!API()) return Promise.resolve(false); if(!force&&G!==null&&Date.now()-T0<60e3) return Promise.resolve(G);
  T0=Date.now(); return req('GET','/api/group/me').then(j=>(G=j.group||false)).catch(()=>(G=false)); }

/* что прикрепить: где студент сейчас (тот же контекст, что видит Мармелад) */
function attach(){ const R=window.RK3T; let C=null; try{ C=R&&R.ctx&&R.ctx(); }catch(e){} if(!C) return null;
  let title=''; try{ title=R._&&R._.whereText?R._.whereText(C):''; }catch(e){} title=title||String(document.title||'').replace(/\s*·\s*Начерт.*$/,'');
  const o={kind:C.kind, title:String(title).slice(0,80)}; if(/^#\/[A-Za-z0-9_\/.:-]{0,100}$/.test(location.hash||'')) o.page=location.hash;
  if(C.kind==='dz'){ o.dz=C.dz; o.n=C.n; if(C.step) o.step=C.step; }
  if((C.kind==='topic'||C.kind==='rk2')&&C.k>=0&&C.k<C.N){ o.step=C.k+1; o.of=C.N; } if(C.kind==='topic'&&C.id) o.topic=C.id;
  return o; }

const CSS=`.rk3t-hb.rk3t-tb{position:relative;width:auto;display:inline-flex;flex-direction:row;align-items:center;padding:0 10px;gap:6px;font:600 13px var(--sans,system-ui);white-space:nowrap}
@media (max-width:600px){.rk3t-tb span{display:none}}
.rk3t-tb i{position:absolute;top:2px;right:2px;min-width:16px;height:16px;border-radius:8px;background:#e5484d;color:#fff;font:700 10px/16px var(--sans,system-ui);font-style:normal;text-align:center;padding:0 4px}
.rk3t-tq{display:none;flex:1;min-height:0;flex-direction:column;gap:8px;padding:12px 14px;overflow:auto}
.rk3t.tq .rk3t-tq{display:flex} .rk3t-tq>*{flex:none} .rk3t.tq>[data-log],.rk3t.tq>[data-chips],.rk3t.tq>[data-form],.rk3t.tq>[data-pv],.rk3t.tq>[data-tabs]{display:none!important}
.rk3t-tq h4{margin:0;font-size:15px} .rk3t-tq small{color:var(--mut,#5b6478)}
.rk3t-tq .att{display:flex;gap:8px;align-items:center;background:var(--surf2,#eef2f9);border-radius:10px;padding:6px 10px;font-size:13px}
.rk3t-tq .att b{flex:1;font-weight:600} .rk3t-tq .att button{border:0;background:none;color:inherit;font-size:18px;cursor:pointer;min-width:32px;min-height:32px}
.rk3t-tq textarea{width:100%;min-height:96px;resize:vertical;border:1px solid var(--line,#d8deea);border-radius:12px;padding:10px;font:15px/1.45 var(--sans,system-ui);background:var(--surf,#fff);color:inherit}
.rk3t-tq .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.rk3t-tq .go{min-height:44px;padding:0 18px;border-radius:12px;border:0;background:var(--acc,#1e6fd9);color:#fff;font:600 15px var(--sans,system-ui);cursor:pointer}
.rk3t-tq .go:disabled{opacity:.5} .rk3t-tq .ln{min-height:44px;padding:0 14px;border-radius:12px;border:1px solid var(--line,#d8deea);background:none;color:inherit;font:600 14px var(--sans,system-ui);cursor:pointer}
.rk3t-tq .m{max-width:88%;padding:8px 11px;border-radius:12px;font-size:14px;white-space:pre-wrap;word-break:break-word}
.rk3t-tq .m.s{align-self:flex-end;background:var(--acc,#1e6fd9);color:#fff} .rk3t-tq .m.t{align-self:flex-start;background:var(--surf2,#eef2f9)}
.rk3t-tq .m small{display:block;opacity:.75;font-size:11px;color:inherit} .rk3t-tq .an{border-left:3px solid #f5a524;padding:6px 10px;font-size:14px;white-space:pre-wrap} .rk3t-tq .an small{display:block;font-size:11px}
.rk3t-tq .hist{display:flex;flex-direction:column;gap:8px;margin-top:6px}
.rk3t-tq .err{color:#d11a3a;font-size:14px} .rk3t-tq .ok{color:#0d9461;font-size:14px}`;

function ensure(){ const w=document.querySelector('section.rk3t'); if(!w) return; W=w;
  if(!document.getElementById('rk3t-tq-css')){ const st=document.createElement('style'); st.id='rk3t-tq-css'; st.textContent=CSS; document.head.appendChild(st); }
  if(!BTN||!W.contains(BTN)){ const h=W.querySelector('.rk3t-h'), nw=h&&h.querySelector('[data-new]'); if(!h) return;
    BTN=document.createElement('button'); BTN.type='button'; BTN.className='rk3t-hb rk3t-tb'; BTN.hidden=true; BTN.title='Спросить преподавателя'; BTN.setAttribute('aria-label','Спросить преподавателя');
    BTN.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l9-5 9 5-9 5-9-5z"/><path d="M7 11v5c3 2 7 2 10 0v-5"/></svg><span>Преподавателю</span>';
    BTN.onclick=e=>{ e.preventDefault(); e.stopPropagation(); W.classList.contains('tq')?hide():show(); };
    h.insertBefore(BTN,nw||h.lastChild); }
  if(!BOX||!W.contains(BOX)){ BOX=document.createElement('div'); BOX.className='rk3t-tq'; BOX.setAttribute('aria-label','Вопрос преподавателю');
    const log=W.querySelector('[data-log]'); W.insertBefore(BOX,log||null); } }
function paint(){ if(!BTN) return; const on=!!(G&&!G.ctrl); BTN.hidden=!on; if(!on&&W&&W.classList.contains('tq')) hide();
  const n=G&&G.unread||0; let i=BTN.querySelector('i'); if(n){ if(!i){ i=document.createElement('i'); BTN.appendChild(i); } i.textContent=n>9?'9+':String(n); BTN.setAttribute('aria-label','Спросить преподавателя, новых сообщений: '+n); }
  else if(i){ i.remove(); BTN.setAttribute('aria-label','Спросить преподавателя'); } }
function refresh(force){ ensure(); load(force).then(()=>{ ensure(); paint(); try{ window.PROBE&&PROBE.repaint(); }catch(e){} }); }   /* режим РК узнан — карточка пробы прячется */

const CTXL=c=>c?esc(c.title||(c.dz?'ДЗ '+c.dz+(c.n?' · вариант '+c.n:''):''))+(c.step&&!/шаг/.test(c.title||'')?' · шаг '+c.step+(c.of?' из '+c.of:''):''):'';
function show(){ if(!W) return; W.classList.add('tq'); ATT=attach(); BOX.innerHTML='<p class="mut">Загрузка…</p>';
  req('GET','/api/group/msgs').then(d=>{ if(G) G.unread=0; paint(); draw(d); }).catch(e=>{ if(e.status===404){ G=false; paint(); return; } BOX.innerHTML='<p class="err">'+esc(e.message)+'</p>'+back(); bindBack(); }); }
function hide(){ if(W) W.classList.remove('tq'); }
const back=()=>'<div class="row"><button type="button" class="ln" data-tq-back>‹ К Мармеладу</button></div>';
function bindBack(){ const b=BOX.querySelector('[data-tq-back]'); if(b) b.onclick=hide; }
function draw(d){ if(d.ctrl){ G=Object.assign({},G||{},{ctrl:d.ctrl}); BOX.innerHTML='<p class="err">Идёт контрольная: сообщения преподавателю выключены вместе с подсказками ИИ.</p>'+back(); bindBack(); paint(); return; }
  const ann=(d.ann||[]).slice(-3).map(a=>'<div class="an"><small>Объявление · '+esc(when(a.ts))+'</small>'+esc(a.text)+'</div>').join('');
  const ms=(d.msgs||[]).slice(-6).map(m=>'<div class="m '+(m.from==='s'?'s':'t')+'"><small>'+(m.from==='s'?'Ты':'Преподаватель')+' · '+esc(when(m.ts))+'</small>'+esc(m.text)+'</div>').join('');
  BOX.innerHTML='<h4>Вопрос преподавателю'+(d.group&&d.group.teacher?' · '+esc(d.group.teacher):'')+'</h4>'
    +'<small>Сообщение увидит только преподаватель группы «'+esc(d.group&&d.group.name)+'». '+esc(d.note||'')+'</small>'
    +(ATT?'<div class="att"><span aria-hidden="true">📎</span><b>'+CTXL(ATT)+'</b><button type="button" data-tq-un aria-label="Не прикреплять задачу">×</button></div>':'')
    +'<textarea maxlength="'+(d.max||1000)+'" placeholder="Что непонятно? Опиши, на чём застрял." aria-label="Сообщение преподавателю"></textarea>'
    +'<div class="row"><button type="button" class="go" data-tq-go disabled>Отправить</button><button type="button" class="ln" data-tq-back>‹ К Мармеладу</button><small data-tq-left>'+(d.left<5?'Можно ещё '+d.left+' до ответа':'')+'</small></div><div data-tq-msg role="status"></div>'
    +(ann||ms?'<div class="hist">'+ann+ms+'</div>':'')+'<small><a href="'+esc(lkUrl())+'">Все сообщения и объявления — в кабинете</a></small>';
  bindBack(); const ta=BOX.querySelector('textarea'), go=BOX.querySelector('[data-tq-go]'), un=BOX.querySelector('[data-tq-un]'), msg=BOX.querySelector('[data-tq-msg]');
  if(un) un.onclick=()=>{ ATT=null; un.parentNode.remove(); };
  ta.oninput=()=>{ go.disabled=!ta.value.trim()||BUSY; };
  go.onclick=()=>{ const text=ta.value.trim(); if(!text||BUSY) return; BUSY=true; go.disabled=true; msg.innerHTML='';
    req('POST','/api/group/msg',{text,ctx:ATT||undefined}).then(()=>{ BUSY=false; msg.innerHTML='<p class="ok">Отправлено. Ответ придёт сюда и в кабинет.</p>'; ta.value=''; setTimeout(()=>{ if(W.classList.contains('tq')) show(); },900); })
      .catch(e=>{ BUSY=false; go.disabled=false; msg.innerHTML='<p class="err">'+esc(e.message)+'</p>'; if(e.data&&e.data.ctrl){ G=Object.assign({},G||{},{ctrl:{to:e.data.until}}); paint(); } }); };
  setTimeout(()=>{ try{ ta.focus({preventScroll:true}); }catch(_){} },50); }
function lkUrl(){ try{ return new URL('../lk/teacher/#group',location.href).href; }catch(e){ return '../lk/teacher/#group'; } }

/* окно создаётся при первом открытии (rk3tutor.js кладёт его в body); следим только за ним: показ — обновить кнопку, скрытие — убрать форму.
   Запрос к серверу — только когда окно открыли, не на каждой странице */
let seen=false, WO=null;
function watch(w){ if(WO) return; WO=new MutationObserver(()=>{ const on=w.classList.contains('on');
    if(on&&!seen){ seen=true; refresh(false); } if(!on){ seen=false; if(w.classList.contains('tq')) w.classList.remove('tq'); } });
  WO.observe(w,{attributes:true,attributeFilter:['class']}); if(w.classList.contains('on')){ seen=true; refresh(false); } }
function start(){ if(!document.body) return setTimeout(start,100); const w=document.querySelector('section.rk3t'); if(w) return watch(w);
  const bo=new MutationObserver(()=>{ const x=document.querySelector('section.rk3t'); if(x){ bo.disconnect(); watch(x); } }); bo.observe(document.body,{childList:true}); }
window.ASKTEACH={refresh:()=>refresh(true), ctrl:()=>!!(G&&G.ctrl)};   /* ctrl — идёт контрольная (probe.js не мешает) */
start();
})();
