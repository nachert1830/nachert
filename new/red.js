/* ═══════════ Копия /new/ — слой «Красный» (01.12.2026): поведение к red.css ═══════════
   • AIF — агент во весь экран: без подсказок сайта, только Мармелад и разговор; он сам открывает разборы, задачи, 3D
     (кнопки ответа выполняются сразу, окно сворачивается). Разговор помнится до закрытия вкладки (sessionStorage ai_chat).
     Открывается кнопкой «Во весь экран» на главной ([data-aifull]) и адресом #/ai.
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
const AIF=(function(){
  let el=null, J=null, busy=false;
  const LOG=()=>SS.get('ai_chat',[]);
  const save=L=>SS.set('ai_chat',L.slice(-40));
  const SUG=['Открой мой вариант ДЗ 5','Покажи в 3D','Как построить разрез А–А?','Задача 47','Проверь меня'];
  function build(){
    el=document.createElement('div'); el.id='aif'; el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true'); el.setAttribute('aria-label','Мармелад — ИИ-агент во весь экран');
    el.innerHTML=`<div class="aif-hd"><div class="aif-who"><canvas class="aif-j" aria-hidden="true"></canvas><span><b>Мармелад</b><small>ИИ-агент · сам откроет нужное</small></span></div>
      <button type="button" class="aif-new" aria-label="Новый разговор" title="Новый разговор"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
      <button type="button" class="aif-x" aria-label="Свернуть"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <div class="aif-log" aria-live="polite"></div>
      <div class="aif-inw"><div class="aif-chips"></div><form class="aif-in" autocomplete="off"><input type="text" enterkeyhint="send" maxlength="300" placeholder="Спроси что угодно по курсу" aria-label="Вопрос Мармеладу"><button type="submit" aria-label="Отправить"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></form></div>`;
    document.body.appendChild(el);
    el.querySelector('.aif-x').onclick=close;
    el.querySelector('.aif-new').onclick=()=>{ save([]); paint(); };
    el.querySelector('.aif-in').onsubmit=e=>{ e.preventDefault(); const i=e.target.querySelector('input'), q=i.value.trim(); if(!q||busy) return; i.value=''; ask(q); };
    try{ if(window.JELLY) J=JELLY.mount(el.querySelector('.aif-j'),{size:'mini'}); }catch(e){}
  }
  function bubble(m,i){
    if(m.who==='me') return `<div class="aif-m me"><p>${esc(m.q)}</p></div>`;
    return `<div class="aif-m mm" data-i="${i}">${m.t?`<b>${esc(m.t)}</b>`:''}<div class="aif-a">${m.h||''}</div></div>`;
  }
  function paint(){ if(!el) return; const L=LOG(), log=el.querySelector('.aif-log');
    /* приветствие: орб-агент, карточки главных действий, недавние вопросы; в разговоре — подсказки строкой над вводом */
    const hist=[...new Set(SS.get('ai_past',[]))].slice(-4).reverse();
    log.innerHTML=L.length?L.map(bubble).join(''):`<div class="aif-hi"><div class="aif-orb"><canvas class="aif-oj" aria-hidden="true"></canvas></div><small>Привет! Я Мармелад</small><b>Чем помочь сегодня?</b>
      <div class="aif-cards">
       <button type="button" class="aif-card big" data-q="Открой мой вариант ДЗ"><i>✦</i><span>Разобрать мой вариант ДЗ</span><u>↗</u></button>
       <button type="button" class="aif-card c2" data-q="Объясни тему простыми словами: "><i>?</i><span>Объяснить тему</span><u>↗</u></button>
       <button type="button" class="aif-card c3" data-q="Проверь меня по теории"><i>✓</i><span>Проверь меня</span><u>↗</u></button></div>
      ${hist.length?`<div class="aif-hist"><h3><span>Недавнее</span></h3>${hist.map(q=>`<button type="button" data-q="${esc(q)}"><i></i>${esc(q)}</button>`).join('')}</div>`:''}</div>`;
    log.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{ const q=b.dataset.q; if(/:\s$/.test(q)){ const i=el.querySelector('.aif-in input'); i.value=q; i.focus(); return; } ask(q); });
    const oj=log.querySelector('.aif-oj'); if(oj) try{ if(window.JELLY) JELLY.mount(oj); }catch(e){}
    const ch=el.querySelector('.aif-chips'); ch.innerHTML=(L.length?SUG:[]).map(q=>`<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join(''); ch.hidden=!L.length;
    ch.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>ask(b.dataset.q));
    /* кнопки последнего ответа — живые: выполняют действие сайта */
    const last=L[L.length-1]; if(last&&last.who==='mm'&&last.a){ const box=log.querySelector('.aif-m.mm:last-child'); bindA(box,last.a); }
    log.querySelectorAll('.aif-m.mm a[href^="#"]').forEach(a=>a.addEventListener('click',()=>setTimeout(close,30)));
    requestAnimationFrame(()=>{ log.scrollTop=log.scrollHeight; }); }
  function bindA(box,a){ if(!box||!a||!window.MM) return;
    MM.bind(box,a,(x,q)=>{ push({who:'mm',t:(x||{}).t,h:x?MM.html(x):'',a:x}); });
    box.querySelectorAll('[data-mm]').forEach(b=>{ const L=(a.actions||[]).concat(a.alts||[]), d=(L[+b.dataset.mm]||{}).do; if(d&&(d.t==='go'||d.t==='stage')) b.addEventListener('click',()=>setTimeout(close,40)); }); }
  function push(m){ const L=LOG(); L.push(m); save(L); paint(); }
  function strip(a){ /* в полноэкранном режиме — только ответ и действия, без служебных подписей */
    return a?{t:a.t,d:a.d,actions:a.actions,alts:a.alts,id:a.id,via:a.via,auto:a.auto}:null; }
  function answer(q){ let a=null; try{ if(window.MM) a=MM.ask(q,{where:'home'}); }catch(e){} if(!a) try{ a=window.BRAIN&&BRAIN.answer(q); }catch(e){}
    /* номер задачи, вариант, ДЗ — переходы сайта, если движок не дал действий */
    try{ if(typeof quickHits==='function'){ const hs=quickHits(q,'all')||[]; if(hs.length){ a=a||{t:'Нашёл',d:''}; a.actions=(a.actions||[]).concat(hs.slice(0,3).map((x,i)=>({label:x.t+' →',href:x.h,pri:!i&&!(a.actions||[]).length}))); } } }catch(e){}
    if(!a&&window.MM&&q.split(/\s+/).length>=2) a=MM.unknown(q);
    return a||{t:'Не нашёл',d:'<p>Попробуй иначе: номер задачи («задача 47»), вариант («ДЗ 5 вариант 12») или вопрос по теме.</p>'}; }
  function ask(q){ busy=true; const P=SS.get('ai_past',[]); P.push(q); SS.set('ai_past',P.slice(-12)); push({who:'me',q}); if(J){ J.mood('think'); }
    const log=el.querySelector('.aif-log'); log.insertAdjacentHTML('beforeend','<div class="aif-m mm aif-typing"><i></i><i></i><i></i></div>'); log.scrollTop=log.scrollHeight;
    setTimeout(()=>{ const a=strip(answer(q)); busy=false;
      push({who:'mm',t:a.t,h:window.MM&&a.via?MM.html(a):(a.d||'')+(a.actions&&a.actions.length?'<div class="mm-act">'+a.actions.map(x=>`<a href="${esc(x.href||'#')}"${x.pri?' class="pri"':''}>${esc(x.label)}</a>`).join('')+'</div>':''),a});
      try{ window.BRAIN&&BRAIN.remember(q,(a.t||'')+'. '+String(a.d||'').replace(/<[^>]+>/g,' '),'aif'); }catch(e){}
      if(J){ J.mood(a.via==='none'?'think':'happy',1400); J.talk&&J.talk(1.2); }
      /* «пусть он всё делает»: однозначное действие — выполняется само */
      if(a.auto&&window.MM) setTimeout(()=>{ MM.run(a.auto); if(a.auto.t==='go'||a.auto.t==='stage') close(); },500);
    },380); }
  function open(q){ if(!el) build(); document.documentElement.classList.add('aif-on'); el.classList.add('on'); paint();
    const i=el.querySelector('.aif-in input'); if(q){ ask(q); } else setTimeout(()=>{ try{ if(!matchMedia('(pointer:coarse)').matches) i.focus(); }catch(e){} },120);
    if(location.hash!=='#/ai') try{ history.pushState({aif:1},'',location.pathname+location.search+location.hash); }catch(e){} }
  function close(){ if(!el||!el.classList.contains('on')) return; el.classList.remove('on'); document.documentElement.classList.remove('aif-on'); try{ document.activeElement&&document.activeElement.blur(); }catch(e){}
    if(location.hash==='#/ai') location.hash='#/'; }
  window.addEventListener('popstate',()=>{ if(el&&el.classList.contains('on')) close(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&el&&el.classList.contains('on')) close(); });
  return {open,close,isOpen:()=>!!(el&&el.classList.contains('on'))};
})();
window.AIF=AIF;
document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('[data-aifull]'); if(!b) return; e.preventDefault();
  /* что уже набрано в строке главной — первым вопросом */
  const i=document.querySelector('#v8h .sr-in'), q=i&&i.value.trim(); if(i) i.value=''; AIF.open(q||''); });
function aiRoute(){ if(location.hash==='#/ai'){ AIF.open(); } }
window.addEventListener('hashchange',aiRoute); if(document.readyState==='complete') setTimeout(aiRoute,300); else window.addEventListener('load',()=>setTimeout(aiRoute,300));

/* ═══ экран загрузки при смене страницы ═══ */
const over=document.createElement('div'); over.id='rlOver'; over.setAttribute('aria-hidden','true'); over.innerHTML='<div class="rl-load"><span>Строю чертёж</span></div>';
document.addEventListener('DOMContentLoaded',()=>document.body.appendChild(over)); if(document.body) document.body.appendChild(over);
let tOn=0, tOff=0;
function loadStart(){ clearTimeout(tOn); clearTimeout(tOff); tOn=setTimeout(()=>over.classList.add('on'),220); tOff=setTimeout(loadEnd,4000); }
function loadEnd(){ clearTimeout(tOn); clearTimeout(tOff); over.classList.remove('on'); }
/* отрисовка страницы синхронная: после hashchange первый кадр — уже новая страница; штрих виден, только если кадр задержался */
window.addEventListener('hashchange',()=>{ loadStart(); requestAnimationFrame(()=>requestAnimationFrame(loadEnd)); },true);
/* разделы с чертежом в контейнере, который заполняется позже (3D, разбор ИГ) — пустой контейнер показывает штрих */
const HOLD='.igb-pic:empty,.rk3-v3d:empty,.wbk-pic:empty,.tk-fig:empty';
new MutationObserver(()=>{ document.querySelectorAll(HOLD).forEach(n=>{ if(!n.classList.contains('rl-load')) n.classList.add('rl-load'); }); document.querySelectorAll('.rl-load:not(:empty)').forEach(n=>{ if(n.closest('#rlOver')) return; n.classList.remove('rl-load'); }); })
  .observe(document.documentElement,{childList:true,subtree:true});

/* ═══ смена соседних разделов — без мигания ═══
   РК1/РК2/РК3, Начерт/Инжа, вкладки и шаги — та же «семья» адреса: страница меняется без анимации входа, прокрутка остаётся у верха раздела */
const fam=h=>{ const p=String(h||'').replace(/^#\/?/,'').split('/'); return p[0]==='ng'||p[0]==='ig'?(['rk2','rk3','check'].includes(p[1])?'rk':p[1]==='rk3'?'rk':p[0]+'/'+(p[1]||'')):p[0]==='dz'?'dz':p[0]; };
let prevH=location.hash;
window.addEventListener('hashchange',()=>{ const a=fam(prevH), b=fam(location.hash), same=a===b||(a==='rk'&&b==='rk')||(/^(ng|ig)\/rk/.test(prevH.slice(2))&&/^(ng|ig)\/rk/.test(location.hash.slice(2)));
  prevH=location.hash; if(!same) return; const root=document.documentElement; root.classList.add('rl-quiet'); setTimeout(()=>root.classList.remove('rl-quiet'),450); },true);
document.addEventListener('click',e=>{ const a=e.target.closest&&e.target.closest('.rk-tabs a,.rk-sj a,.nb-sj a,.rkt'); if(a) document.documentElement.classList.add('rl-quiet'); },true);

/* ═══ строка агента на главной: под шапку и на месте ═══ */
document.addEventListener('focusin',e=>{ const i=e.target; if(!i.matches||!i.matches('#v8h .sr-in')) return; if(!matchMedia('(pointer:coarse)').matches) return;
  const f=i.closest('form'), hd=$('hdr'), top=(hd?hd.getBoundingClientRect().height:52)+10;
  const go=()=>{ const y=f.getBoundingClientRect().top+scrollY-top; if(Math.abs(scrollY-y)>4) window.scrollTo({top:y,behavior:RM?'auto':'smooth'}); };
  setTimeout(go,60); setTimeout(go,380); });
})();
/* ═══ «Представил — проверить в 3D» на разборе ИГ: страница в режиме «только шаги» прятала 3D — теперь 3D видно,
   сверху переключатель «3D / По шагам», чтобы вернуться ═══ */
document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('.igx-tabs [data-t]'); if(!b) return;
  const w=b.closest('.igx-steps-only')||(b.closest('.igx-tabs')&&b.closest('.igx-tabs').parentElement); if(!w) return;
  w.classList.toggle('igx-3d-on',b.dataset.t==='3d');
  if(b.dataset.t==='3d') setTimeout(()=>{ const t=w.querySelector('.igx-tabs'); if(t) t.scrollIntoView({block:'start',behavior:'smooth'}); },60); },true);
