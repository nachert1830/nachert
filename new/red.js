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
  const SUG=['Покажи в 3D','Дай задачу на слабое место','Проверь мой лист','Построй точку A(20;30;40)','Проверь меня','Что мне повторить?'];
  /* 01.12 (вечер): окно как у лучших агентов (ChatGPT, Gemini, Claude): шапка без подписей — «свернуть» и «новый разговор»;
     пустой экран — знак, «Чем помочь?» и подсказки строками; вопрос — справа облачком, ответ — слева без облачка, со знаком агента,
     действия — кнопками, «Копировать»; пока думает — знак вращается; строка ввода внизу, отправка — Enter или стрелка */
  const IC={x:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    nw:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    up:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>',
    cp:'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    go:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>'};
  const STARTS=[['Разобрать мой вариант ДЗ','Открой мой вариант ДЗ'],['Объяснить тему простыми словами','Объясни тему простыми словами: '],['Проверить меня по теории','Проверь меня по теории'],['Проверить лист по фото','Проверь мой лист'],['Тренажёр: задача на слабое место','Дай задачу на слабое место'],['Открыть задачу тетради','Задача ']];
  function build(){
    el=document.createElement('div'); el.id='aif'; el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true'); el.setAttribute('aria-label','Помощник');
    el.innerHTML=`<div class="aif-hd"><button type="button" class="aif-x" aria-label="Свернуть">${IC.x}</button><b class="aif-tt">Помощник</b><button type="button" class="aif-new" aria-label="Новый разговор" title="Новый разговор">${IC.nw}</button></div>
      <div class="aif-log" aria-live="polite"></div>
      <div class="aif-inw"><div class="aif-chips"></div><form class="aif-in" autocomplete="off"><input type="text" enterkeyhint="send" maxlength="300" placeholder="Найти или спросить" aria-label="Вопрос"><button type="submit" aria-label="Отправить" disabled>${IC.up}</button></form></div>`;
    document.body.appendChild(el);
    el.querySelector('.aif-x').onclick=close;
    el.querySelector('.aif-new').onclick=()=>{ save([]); paint(); const i=el.querySelector('.aif-in input'); try{ i.focus(); }catch(_){} };
    const inp=el.querySelector('.aif-in input'), sb=el.querySelector('.aif-in button');
    inp.addEventListener('input',()=>{ sb.disabled=!inp.value.trim(); });
    /* 02.12: новый вопрос можно задать всегда — незаконченный прошлый ход прерывается (new/mm/dialog.js), а не блокирует строку */
    el.querySelector('.aif-in').onsubmit=e=>{ e.preventDefault(); const q=inp.value.trim(); if(!q) return; inp.value=''; sb.disabled=true; ask(q); };
    el.addEventListener('click',e=>{ const c=e.target.closest('[data-copy]'); if(!c) return; const box=c.closest('.aif-m'), t=box&&box.querySelector('.aif-a');
      try{ navigator.clipboard.writeText((t?t.innerText:'').trim()); c.classList.add('ok'); c.lastChild.textContent=' Скопировано'; setTimeout(()=>{ c.classList.remove('ok'); c.lastChild.textContent=' Копировать'; },1500); }catch(_){} });
  }
  const mark=()=>'';   /* копия (01.12, ночь): маскота нет — ни знака у ответа, ни на пустом экране */
  function bubble(m,i,L){
    if(m.who==='me') return `<div class="aif-m me"><p>${esc(m.q)}</p></div>`;
    return `<div class="aif-m mm" data-i="${i}">${mark('aif-av')}<div class="aif-mb">${m.t?`<b>${esc(m.t)}</b>`:''}<div class="aif-a">${m.h||''}</div>
      <div class="aif-tools"><button type="button" data-copy aria-label="Копировать ответ">${IC.cp}<span> Копировать</span></button></div></div></div>`;
  }
  function marks(root){ if(!window.JELLY) return; root.querySelectorAll('canvas.aif-av:not([data-on]),canvas.aif-oj:not([data-on])').forEach(c=>{ c.dataset.on='1'; try{ JELLY.mount(c,{size:'mini'}); }catch(_){} }); }
  function paint(){ if(!el) return; const L=LOG(), log=el.querySelector('.aif-log');
    const hist=[...new Set(SS.get('ai_past',[]))].slice(-4).reverse();
    log.innerHTML=L.length?L.map((m,i)=>bubble(m,i,L)).join(''):`<div class="aif-hi">${mark('aif-oj')}<b>Чем помочь?</b>
      <div class="aif-starts">${STARTS.map(([t,q])=>`<button type="button" data-q="${esc(q)}"><span>${esc(t)}</span>${IC.go}</button>`).join('')}</div>
      ${hist.length?`<div class="aif-hist"><h3>Недавнее</h3>${hist.map(q=>`<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>`:''}</div>`;
    log.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{ const q=b.dataset.q; if(/(:\s|\s)$/.test(q)){ const i=el.querySelector('.aif-in input'); i.value=q; i.dispatchEvent(new Event('input')); i.focus(); return; } ask(q); });
    marks(log);
    const ch=el.querySelector('.aif-chips'); ch.innerHTML=([]).map(q=>`<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join(''); ch.hidden=true;
    ch.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>ask(b.dataset.q));
    /* кнопки ответов — живые: выполняют действие сайта (у каждого ответа — свои) */
    L.forEach((m,i)=>{ if(m.who==='mm'&&m.a){ const box=log.querySelector('.aif-m.mm[data-i="'+i+'"] .aif-mb'); bindA(box,m.a); } });
    log.querySelectorAll('.aif-m.mm a[href^="#"]').forEach(a=>a.addEventListener('click',()=>setTimeout(close,30)));
    requestAnimationFrame(()=>{ log.scrollTop=log.scrollHeight; }); }
  function bindA(box,a){ if(!box||!a||!window.MM) return;
    MM.bind(box,a,D?D.cb:(x,q)=>{ push({who:'mm',t:(x||{}).t,h:x?MM.html(x):'',a:x}); });
    box.querySelectorAll('[data-mm]').forEach(b=>{ const L=(a.actions||[]).concat(a.alts||[]), d=(L[+b.dataset.mm]||{}).do; if(d&&(d.t==='go'||d.t==='stage')) b.addEventListener('click',()=>setTimeout(close,40)); }); }
  function push(m){ const L=LOG(); L.push(m); save(L); paint(); }
  function strip(a){ /* в полноэкранном режиме — только ответ и действия, без служебных подписей */
    return a?{t:a.t,d:a.d,actions:a.actions,alts:a.alts,id:a.id,via:a.via,auto:a.auto}:null; }
  /* ответ — модель диалога (new/mm/dialog.js): у вопроса свой ход, «Думаю…» сразу, ответ — в свой пузырь под своим вопросом,
     старшая модель — потоком; новый вопрос прерывает незаконченный прошлый. Без MMD — прежний синхронный путь. */
  function fallback(q){ let a=null; try{ a=window.BRAIN&&BRAIN.answer(q); }catch(e){}
    if(!a&&q.split(/\s+/).length<2) a={t:'Не нашёл',d:'<p>Попробуй иначе: номер задачи («задача 47»), вариант («ДЗ 5 вариант 12») или вопрос по теме.</p>'}; return a; }
  function augment(q,a){ /* номер задачи, вариант, ДЗ — переходы сайта, если движок не дал действий */
    try{ if(typeof quickHits==='function'&&a&&a.via!=='scene'){ const hs=quickHits(q,'all')||[]; if(hs.length){ a=Object.assign({},a); a.actions=(a.actions||[]).concat(hs.slice(0,3).map((x,i)=>({label:x.t+' →',href:x.h,pri:!i&&!(a.actions||[]).length}))); } } }catch(e){}
    return a||{t:'Не нашёл',d:'<p>Попробуй иначе: номер задачи («задача 47»), вариант («ДЗ 5 вариант 12») или вопрос по теме.</p>'}; }
  function answer(q){ let a=null; try{ if(window.MM) a=MM.ask(q,{where:'home'}); }catch(e){} if(!a) a=fallback(q);
    if(!a&&window.MM&&q.split(/\s+/).length>=2) a=MM.unknown(q); return augment(q,a); }
  const THINK='<span class="aif-typing"><i class="aif-spin" aria-hidden="true"></i><span>Думаю…</span></span>';
  function onTurn(t){ const L=LOG(); let m=L.find(x=>x.turn===t.id); if(!m){ m={who:'mm',turn:t.id}; L.push(m); }
    m.st=t.state; if(t.state==='done'){ const a=strip(t.a)||{t:'',d:''}; m.t=a.t; m.a=a; m.h=window.MM&&a.via?MM.html(a):(a.d||''); }
    else { m.t=''; m.a=null; m.h=t.state==='thinking'?THINK:MMD.html(t); }
    save(L); if(el&&el.classList.contains('on')) paint(); }
  function onDone(t){ const a=t.a||{}; try{ window.BRAIN&&BRAIN.remember(t.q,(a.t||'')+'. '+String(a.d||'').replace(/<[^>]+>/g,' '),'aif'); }catch(e){}
    /* «пусть он всё делает»: однозначное действие — выполняется само */
    if(a.auto&&window.MM){ MM.run(a.auto,D&&D.cb); if(/^(go|stage|train|sheet|measure)$/.test(a.auto.t)) setTimeout(close,40); } }
  const D=window.MMD?MMD.create({where:'home',fallback,augment,render:onTurn,onDone,noAuto:true}):null;
  function ask(q){ const P=SS.get('ai_past',[]); P.push(q); SS.set('ai_past',P.slice(-12)); push({who:'me',q});
    if(D){ D.ask(q); return; }
    const a=strip(answer(q)); busy=false;
    push({who:'mm',t:a.t,h:window.MM&&a.via?MM.html(a):(a.d||''),a});
    if(a.auto&&window.MM){ MM.run(a.auto); if(/^(go|stage|train|sheet|measure)$/.test(a.auto.t)) close(); } }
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
document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('[data-aifull]'); if(!b) return; e.preventDefault(); if(window.MM_OFF) return;
  /* что уже набрано в строке главной — первым вопросом */
  const i=document.querySelector('#v8h .sr-in'), q=i&&i.value.trim(); if(i) i.value=''; AIF.open(q||''); });
function aiRoute(){ if(location.hash==='#/ai'){ if(window.MM_OFF){ location.replace('#/'); return; } AIF.open(); } }   /* агент выключен (02.12) — #/ai ведёт на главную */
window.addEventListener('hashchange',aiRoute); if(document.readyState==='complete') setTimeout(aiRoute,300); else window.addEventListener('load',()=>setTimeout(aiRoute,300));

/* ═══ экран загрузки при смене страницы ═══ */
const over=document.createElement('div'); over.id='rlOver'; over.setAttribute('aria-hidden','true'); over.innerHTML='<div class="rl-load"><i class="bl-spin"></i></div>';   /* 01.12 (вечер): крутящееся кольцо, без подписи (blue.css) */
document.addEventListener('DOMContentLoaded',()=>document.body.appendChild(over)); if(document.body) document.body.appendChild(over);
let tOn=0, tOff=0;
function loadStart(){ clearTimeout(tOn); clearTimeout(tOff); tOn=setTimeout(()=>over.classList.add('on'),220); tOff=setTimeout(loadEnd,4000); }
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
