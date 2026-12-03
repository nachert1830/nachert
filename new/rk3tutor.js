/* ═══════════ Репетитор РК3 — ИИ-агент на шагах РК3 и в пробном билете (копия /new/, docs/RK3-TUTOR.md) ═══════════
   Заменяет преподавателя на консультации: объясняет любой шаг, линию и слово задачи, «почему так», теорию к билету, проверяет
   идею студента. Отвечает старшая модель через сервер (POST /api/rk3/ask): сервер сам пересчитывает задачу по её номеру,
   знает всю методичку РК3 и вырезает выдуманные числа. Браузер шлёт только номер задачи, шаг, режим и вопрос (+ 6 прошлых реплик).
   Где: строка кнопок под пояснением шага («Объясни подробнее», «Почему так?», «Спросить») и кнопка «Спросить» в углу;
   в пробном билете — «Спросить репетитора» у каждой задачи. Окно: справа (компьютер) или во весь экран (телефон),
   под ответом — «Открыть шаг N», «Показать на чертеже» (подписи мигают), «Проще», «Подробнее», 👍/👎. Ответ идёт потоком.
   Нет связи / модель недоступна / кончился лимит — отвечает сам из разбора: текст шага, «почему», алгоритм, теория, ловушки.
   Разговор помнится на вкладке для каждой задачи (sessionStorage rk3t). Согласие — общее с Помощником (localStorage mm_cloud_ok).
   Контекст страницы даёт RK3P.tutorCtx() (new/index.html), команды «шаг N» — ctx.go(k), «3d» — ctx.d3(o): 3D-модель задачи
   с подсветкой и ракурсом; окно репетитора на это время уходит в сторону. Профиль (ctx.me) — только номера. Стили — rk3tutor.css. */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const strip=h=>String(h||'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const API=()=>String(self.CLUB_API||'').replace(/\/$/,'');
const tok=()=>{ try{ const v=localStorage.getItem('lk_tok'); try{ return JSON.parse(v)||v||''; }catch(_){ return v||''; } }catch(e){ return ''; } };
const consent=()=>{ try{ const v=localStorage.getItem('mm_cloud_ok'); return v==null?true:JSON.parse(v)===1; }catch(e){ return true; } };
const setConsent=()=>{ try{ localStorage.setItem('mm_cloud_ok','1'); }catch(e){} };
const track=(ev,o)=>{ try{ window.TRACK&&TRACK('rk3t',Object.assign({ev},o||{})); }catch(e){} };
const ctx=()=>{ try{ return window.RK3P&&RK3P.tutorCtx?RK3P.tutorCtx():null; }catch(e){ return null; } };
const onPage=()=>/^#\/ng\/rk3\/(p\/[a-z0-9]+|x)\/?$/.test(location.hash||'');
const wide=()=>window.matchMedia&&matchMedia('(min-width:900px)').matches;

/* ── разговоры: по задаче (тип + номер) и по задаче билета ── */
const SK='rk3t';
let TH=(()=>{ try{ return JSON.parse(sessionStorage.getItem(SK)||'{}')||{}; }catch(e){ return {}; } })();
const save=()=>{ try{ const keys=Object.keys(TH).sort((a,b)=>(TH[b].t||0)-(TH[a].t||0)).slice(0,6), o={}; keys.forEach(k=>o[k]=TH[k]); TH=o; sessionStorage.setItem(SK,JSON.stringify(o)); }catch(e){} };
let L=null;   /* буква задачи билета, о которой разговор */
function keyOf(C){ if(!C) return null; return C.kind==='ticket'?'x:'+C.seed+':'+(L||'А'):'t:'+C.id+':'+C.seed; }
function thread(C){ const k=keyOf(C); if(!k) return null; return TH[k]||(TH[k]={t:Date.now(),m:[]}); }
function tq(C){ return C&&C.kind==='ticket'?(C.qs||[]).find(q=>q.L===(L||'А'))||null:null; }

/* ── где студент: строка в шапке окна ── */
function whereText(C){ if(!C) return '';
  if(C.kind==='ticket'){ const q=tq(C); return 'Пробный билет · задача '+(L||'А')+(C.open?' · ответы открыты':' · решаешь сам'); }
  return C.title+' · '+(C.k<0?'условие':(C.mode==='try'&&!C.rev?'строишь сам · ':'')+'шаг '+(C.k+1)+' из '+C.N); }

/* ── подсказки-кнопки по месту ── */
function chips(C){ const a=chips0(C);
  /* 3D — где модель есть и шаг уже открыт (в «Решу сам» до сверки — только то, что построено раньше) */
  if(C&&C.d3) a.push(['Покажи в 3D',C.kind==='ticket'?'Покажи задачу '+(L||'А')+' в 3D: как всё расположено в пространстве и куда смотреть.':C.k<0?'Покажи условие в 3D: как всё расположено в пространстве и куда смотреть.':C.mode==='try'&&!C.rev?'Покажи в 3D то, что уже построено: как это расположено в пространстве. Шаг '+(C.k+1)+' не раскрывай.':'Покажи шаг '+(C.k+1)+' в 3D: что мы строим в пространстве и куда смотреть.']);
  return a; }
function chips0(C){ if(!C) return [];
  if(C.kind==='ticket'){ const l=L||'А', q=tq(C)||{};
    return C.open?[['Разбери решение '+l+' по шагам','Разбери решение задачи '+l+' билета по шагам: что строим и почему.'],['Почему так?','Почему задача '+l+' решается именно этим способом?'],q.th?['Теория к '+l,'Как ответить на вопрос теории задачи '+l+' на листе?']:null,['Где я мог ошибиться?','Где чаще всего ошибаются в задаче '+l+'? На что смотреть, сверяя свой лист?']].filter(Boolean)
      :[['С чего начать?','С чего начать задачу '+l+' билета? Дай план, но не решай за меня.'],['Какой способ?','Какой способ нужен в задаче '+l+' и почему?'],q.th?['Теория к '+l,'Как ответить на вопрос теории задачи '+l+'?']:null,['Подсказка','Я застрял в задаче '+l+'. Дай одну подсказку, что делать дальше.']].filter(Boolean); }
  const n=C.k+1, last=C.k===C.N-1;
  if(C.k<0) return [['С чего начать?','С чего начать эту задачу? Что здесь главное?'],['Что дано и что найти?','Объясни условие: что дано на чертеже, что нужно построить и что получится в ответе.'],['Представь в пространстве','Опиши эту задачу в пространстве: как всё расположено и что мы ищем — простыми словами.'],['План решения','Какой план решения этой задачи — по шагам, коротко?']];
  if(C.mode==='try'&&!C.rev) return [['Подсказка','Дай одну подсказку к шагу '+n+', не раскрывая построение целиком.'],['Какое свойство тут?','Какое свойство или теорему применить на шаге '+n+'?'],['Проверь мою идею',null],['Объясни шаг '+n,'Не получается. Объясни шаг '+n+' подробно.']];
  const a=[['Объясни подробнее','Объясни подробно шаг '+n+': что именно строим, на какой проекции и почему так.'],['Почему так?','Почему на шаге '+n+' делаем именно так? Какое свойство здесь работает?'],['Как начертить?','Как выполнить шаг '+n+' на листе: какими линиями, в каком порядке, чем?'],['Объясни проще','Объясни шаг '+n+' совсем просто, через пространство, как будто я не понял.']];
  if(last) a.push(['Теория к билету','Как ответить теорию к этому типу задачи на РК — словами, как на листе?'],['Где ошибаются','Где ошибаются в этой задаче на РК?'],['Проверь меня','Задай мне один вопрос на понимание этой задачи, потом проверь мой ответ.']);
  else a.push(['Зачем этот шаг?','Зачем нужен шаг '+n+' — к чему он ведёт в решении?']);
  return a; }

/* строка под пояснением шага (RK3P.solHTML) */
function rowHTML(C){ C=C||ctx(); if(!C||C.kind!=='topic') return '';
  const b=(k,l,pri)=>`<button type="button" class="rk3t-c${pri?' pri':''}" data-rk3t="${k}">${l}</button>`;
  const ic='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/></svg>';
  if(C.k<0) return `<div class="rk3t-row">${b('start',ic+'С чего начать?',1)}${b('cond','Что дано?')}${b('open','Спросить…')}</div>`;
  if(C.mode==='try'&&!C.rev) return `<div class="rk3t-row">${b('hint',ic+'Подсказка репетитора',1)}${b('open','Спросить…')}</div>`;
  /* «Как начертить» — раскрыть подробное объяснение шага (без модели, server/lib/rk3/explain.js): на телефоне оно свёрнуто под текстом */
  return `<div class="rk3t-row">${b('explain',ic+'Объясни подробнее',1)}${C.x?b('how','Как начертить'):''}${b('why','Почему так?')}${b('open','Спросить…')}</div>`; }
const ASK3D=/(^|[^а-яёa-z])(3d|3д)([^а-яёa-z]|$)|в\s+пространств|объ[её]мн|покрут|поверн|в\s+объ[её]ме|модел/i;
const ROWQ={start:0,cond:1,hint:0,explain:0,why:1};

/* ── разметка ответа: **жирный**, списки «1.» и «-», абзацы ── */
function md(t){ const lines=String(t||'').replace(/\r/g,'').split('\n'); let out='', list=null;
  const inl=s=>esc(s).replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s.,;:!?)]|$)/g,'$1<i>$2</i>');
  const close=()=>{ if(list){ out+='</'+list+'>'; list=null; } };
  lines.forEach(l=>{ const s=l.trim(); let m;
    if(!s){ close(); return; }
    if((m=/^(\d{1,2})[.)]\s+(.*)$/.exec(s))){ if(list!=='ol'){ close(); out+='<ol>'; list='ol'; } out+='<li>'+inl(m[2])+'</li>'; return; }
    if((m=/^[-•–]\s+(.*)$/.exec(s))){ if(list!=='ul'){ close(); out+='<ul>'; list='ul'; } out+='<li>'+inl(m[1])+'</li>'; return; }
    close(); out+='<p>'+inl(s)+'</p>'; });
  close(); return out; }

/* ── ответ без модели — из разбора на странице ── */
function local(q,C){ const s=String(q||'').toLowerCase().replace(/ё/g,'е'), T=C&&C.T||{}, Q=C&&C.Q||{}, out=[];
  if(C&&C.kind==='ticket'){ const x=tq(C)||{};
    if(/теори/.test(s)&&x.th) return '**'+strip(x.th.q)+'**\n'+(C.open&&x.th.a?x.th.a.map(strip).join('\n'):'Ответ на теорию откроется вместе с ответами билета. Подсказка: определения, алгоритм, на чём основан способ, область применения.');
    return C.open&&x.answer?'Ответ задачи '+(L||'А')+': '+strip(x.answer)+'. Сверь свой лист с решением красным на чертеже.':'Задача '+(L||'А')+': '+strip(x.cond||'')+'\nНачни с типа задачи — по нему вспомни шаг подготовки и его алгоритм.'; }
  if(!C) return '';
  const st=C.k>=0?strip(C.step):'', x=C.k>=0&&(C.mode!=='try'||C.rev)?C.x:null;
  /* «Как начертить и почему» шага — ответ без модели по существу вопроса */
  if(x&&x.goal){ const how=()=>(x.how||[]).map((h,i)=>(i+1)+'. '+h).join('\n');
    if(/объясни|не получается|не понял|подробн|проще/.test(s)) return '**Шаг '+(C.k+1)+'.** '+st+'\n**Зачем.** '+x.goal+'\n'+how()+(x.why?'\n**Почему так.** '+x.why:'');
    if(/как\s+(начертить|построить|провести|чертить)|какими линиями|по\s+шагам|порядок/.test(s)&&x.how) return '**Как начертить шаг '+(C.k+1)+'.**\n'+how()+(x.chk?'\n**Проверь себя.** '+x.chk:'');
    if(/почему|зачем|свойств|теорем/.test(s)&&x.why) return '**Зачем.** '+x.goal+'\n**Почему так.** '+x.why;
    if(/ошиб|ловуш|провер/.test(s)&&(x.err||x.chk)) return (x.err?'**Частая ошибка.** '+x.err:'')+(x.chk?'\n**Проверь себя.** '+x.chk:'');
    }
  if(/теори|определени|билет/.test(s)&&T.th) return '**'+strip(T.th.q)+'**\n'+(T.th.a||[]).map(strip).join('\n');
  if(/ошиб|ловуш/.test(s)&&T.traps) return T.traps.map(x=>'- '+strip(x)).join('\n');
  if(/объясни|не получается|не понял/.test(s)&&st){ out.push('**Шаг '+(C.k+1)+'.** '+st); if(Q.why&&Q.why.k===C.k) out.push('**Почему так.** '+strip(Q.why.e)); if(T.idea) out.push('**Главное.** '+strip(T.idea)); return out.join('\n'); }
  if(/почему|зачем|свойств|теорем/.test(s)){ if(Q.why&&Q.why.k===C.k) out.push('**'+strip(Q.why.q)+'**\n'+strip(Q.why.e)); else if(st) out.push(st); if(T.idea) out.push('**Главное.** '+strip(T.idea)); return out.join('\n'); }
  if(/начать|план|алгоритм|порядок|дано/.test(s)||C.k<0){ if(C.k<0) out.push('**Условие.** '+strip(C.cond)); if(Q.pre&&Q.pre.e) out.push(strip(Q.pre.e)); if(T.alg) out.push(T.alg.map((x,i)=>(i+1)+'. '+strip(x)).join('\n')); return out.join('\n'); }
  if(/подсказ/.test(s)&&st){ const m=/^(.+?[.!?])\s/.exec(st+' '); return 'Подсказка: '+(m?m[1]:st); }
  if(st) out.push('**Шаг '+(C.k+1)+'.** '+st); if(T.idea) out.push('**Главное.** '+strip(T.idea)); return out.join('\n'); }

/* ── сервер ── */
function readSSE(r,onDelta){ const rd=r.body.getReader(), dec=new TextDecoder(); let buf='', txt='', done=null;
  const ev=chunk=>{ let e='message', d=''; chunk.split('\n').forEach(l=>{ if(l.indexOf('event:')===0) e=l.slice(6).trim(); else if(l.indexOf('data:')===0) d+=l.slice(5).trim(); }); if(!d) return; let j=null; try{ j=JSON.parse(d); }catch(_){ return; }
    if(e==='delta'&&j.t){ txt+=j.t; try{ onDelta(txt); }catch(_){} } else if(e==='done') done=j; };
  const pump=()=>rd.read().then(x=>{ if(x.value){ buf+=dec.decode(x.value,{stream:true}); let i; while((i=buf.indexOf('\n\n'))>=0){ ev(buf.slice(0,i)); buf=buf.slice(i+2); } }
    if(x.done){ if(buf.trim()) ev(buf); return done||(txt?{answer:txt,actions:[],partial:true}:{error:'Ответ оборвался.'}); } return pump(); });
  return pump(); }
function ask0(C,q,hist,signal,onDelta){ const a=API(); if(!a) return Promise.reject(Object.assign(new Error('Нет связи с сервером.'),{status:0}));
  const body={q,consent:true,stream:true,hist};
  if(C.kind==='ticket') body.ticket={seed:C.seed,L:L||'А',open:!!C.open}; else Object.assign(body,{id:C.id,seed:C.seed,hard:!!C.hard,k:C.k,mode:C.mode,rev:!!C.rev});
  if(C.me) body.me=C.me;   /* профиль: номера пройденных шагов, ответы на вопросы шага, подсказки — тексты собирает сервер */
  const h={'content-type':'application/json',accept:'text/event-stream, application/json'}, t=tok(); if(t&&/^[A-Za-z0-9_-]{20,64}$/.test(t)) h.authorization='Bearer '+t;
  return fetch(a+'/api/rk3/ask',{method:'POST',headers:h,body:JSON.stringify(body),credentials:'omit',cache:'no-store',signal}).then(r=>{ const ct=String(r.headers.get('content-type')||'');
    if(r.ok&&/event-stream/.test(ct)&&r.body&&r.body.getReader) return readSSE(r,onDelta);
    return r.json().catch(()=>({})).then(j=>{ if(!r.ok) throw Object.assign(new Error(j.error||'Ошибка '+r.status),{status:r.status,data:j}); return j; }); },
    e=>{ if(e&&e.name==='AbortError') throw e; throw Object.assign(new Error('Нет связи с сервером.'),{status:0}); }); }
function rate(lid,good){ const a=API(); if(!a||!lid) return; fetch(a+'/api/rk3/ask/rate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({lid,good}),credentials:'omit'}).catch(()=>{}); }

/* ── окно ── */
let W=null, FAB=null, BUSY=null;
const ICON='<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.2 6.6 6.8 2.4-6.8 2.4L12 20.5l-2.2-6.6L3 11.5l6.8-2.4z"/></svg>';
function fab(){ if(FAB) return FAB; FAB=document.createElement('button'); FAB.type='button'; FAB.className='rk3t-fab'; FAB.setAttribute('aria-label','Спросить репетитора');
  FAB.innerHTML=ICON+'<span>Спросить</span>'; FAB.addEventListener('click',()=>{ if(W&&!W.classList.contains('min')) close(); else open(); }); document.body.appendChild(FAB); return FAB; }
function panel(){ if(W) return W; W=document.createElement('section'); W.className='rk3t'; W.setAttribute('role','dialog'); W.setAttribute('aria-label','Репетитор РК3');
  W.innerHTML=`<header class="rk3t-h"><span class="rk3t-ic">${ICON}</span><div class="rk3t-ht"><b>Репетитор РК3</b><small data-where></small></div>
    <button type="button" class="rk3t-hb" data-new title="Новый разговор" aria-label="Новый разговор"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4"/></svg></button>
    <button type="button" class="rk3t-hb" data-min title="Свернуть" aria-label="Свернуть"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
    <button type="button" class="rk3t-hb" data-x title="Закрыть" aria-label="Закрыть">×</button></header>
    <div class="rk3t-tabs" data-tabs hidden></div>
    <div class="rk3t-log" data-log aria-live="polite"></div>
    <div class="rk3t-chips" data-chips></div>
    <form class="rk3t-in" data-form><textarea rows="1" maxlength="600" placeholder="Твой вопрос по задаче" aria-label="Вопрос репетитору"></textarea><button type="submit" class="rk3t-send" aria-label="Спросить"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></form>`;
  document.body.appendChild(W);
  W.querySelector('[data-x]').onclick=close;
  W.querySelector('[data-min]').onclick=()=>minimize(true);
  W.querySelector('.rk3t-h').addEventListener('click',e=>{ if(W.classList.contains('min')&&!e.target.closest('[data-x]')) minimize(false); });
  W.querySelector('[data-new]').onclick=()=>{ const C=ctx(), k=keyOf(C); if(BUSY) BUSY.abort(); if(k){ delete TH[k]; save(); } render(); };
  const f=W.querySelector('[data-form]'), ta=f.querySelector('textarea');
  const fit=()=>{ ta.style.height='auto'; ta.style.height=Math.min(120,ta.scrollHeight)+'px'; };
  ta.addEventListener('input',fit);
  ta.addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){ e.preventDefault(); f.requestSubmit?f.requestSubmit():f.dispatchEvent(new Event('submit',{cancelable:true})); } });
  f.addEventListener('submit',e=>{ e.preventDefault(); const v=ta.value.trim(); if(!v) return; ta.value=''; fit(); ask(v); });
  try{ if(window.VOICE&&VOICE.mic) VOICE.mic(f); }catch(e){}
  W.addEventListener('click',e=>{ const b=e.target.closest('[data-act]'); if(!b) return; act(b); });
  W.addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.stopPropagation(); close(); } });
  return W; }
function open(o){ o=o||{}; const C=ctx(); if(!C) return; if(o.L) L=o.L; else if(C.kind==='ticket'&&!L) L='А';
  panel(); W.classList.add('on'); W.classList.remove('min'); document.documentElement.classList.add('rk3t-open'); render();
  if(!o.q&&wide()) setTimeout(()=>{ try{ W.querySelector('textarea').focus({preventScroll:true}); }catch(e){} },60);
  track('open',{kind:C.kind,id:C.id||'x',k:C.k}); }
function close(){ if(!W) return; if(BUSY) BUSY.abort(); W.classList.remove('on','min'); document.documentElement.classList.remove('rk3t-open'); }
function minimize(v){ if(!W) return; W.classList.toggle('min',!!v); document.documentElement.classList.toggle('rk3t-open',!v); }

function msgHTML(m,i,C){ if(m.role==='me') return `<div class="rk3t-m me"><p>${esc(m.t)}</p></div>`;
  const acts=[]; (m.acts||[]).forEach(a=>{ if(a.do==='step'&&C&&C.kind==='topic') acts.push(`<button type="button" class="rk3t-a pri" data-act="step" data-k="${a.k}">${a.k===0?'Открыть условие':'Открыть шаг '+a.k}</button>`);
    if(a.do==='show') acts.push(`<button type="button" class="rk3t-a" data-act="show" data-l="${esc(a.labels.join(' '))}">Показать на чертеже: ${esc(a.labels.join(', '))}</button>`);
    if(a.do==='3d'&&C&&C.d3) acts.push(`<button type="button" class="rk3t-a pri d3" data-act="d3" data-j="${esc(JSON.stringify(a))}">${CUBE}${esc(d3Label(a))}</button>`); });
  const done=!m.pend&&m.t;
  return `<div class="rk3t-m ai${m.pend?' pend':''}${m.loc?' loc':''}" data-i="${i}">
    ${m.t?`<div class="rk3t-txt">${md(m.t)}</div>`:'<div class="rk3t-dots" aria-label="Думаю"><i></i><i></i><i></i></div>'}
    ${m.err?`<p class="rk3t-err">${esc(m.err)}</p>`:''}
    ${m.loc&&done?'<p class="rk3t-note">Ответ из разбора — репетитор сейчас недоступен.</p>':''}
    ${m.links?`<div class="rk3t-acts">${m.links.map(l=>`<a class="rk3t-a pri" href="${esc(l.href)}">${esc(l.l)}</a>`).join('')}</div>`:''}
    ${done&&acts.length?`<div class="rk3t-acts">${acts.join('')}</div>`:''}
    ${done&&!m.loc?`<div class="rk3t-fb"><button type="button" class="rk3t-f" data-act="more" data-i="${i}">Подробнее</button><button type="button" class="rk3t-f" data-act="simpler" data-i="${i}">Проще</button>
      <button type="button" class="rk3t-f ic${m.good===1?' on':''}" data-act="good" data-i="${i}" aria-label="Понятно" title="Понятно">👍</button><button type="button" class="rk3t-f ic${m.good===0?' on':''}" data-act="bad" data-i="${i}" aria-label="Непонятно" title="Непонятно">👎</button></div>`:''}
  </div>`; }
function render(){ if(!W) return; const C=ctx(); W.querySelector('[data-where]').textContent=whereText(C);
  /* билет: вкладки задач А / Б / В */
  const tabs=W.querySelector('[data-tabs]');
  if(C&&C.kind==='ticket'){ tabs.hidden=false; tabs.innerHTML=(C.qs||[]).map(q=>`<button type="button" class="${q.L===(L||'А')?'on':''}" data-act="tab" data-l="${q.L}">Задача ${q.L}</button>`).join(''); } else { tabs.hidden=true; tabs.innerHTML=''; }
  const T=thread(C), log=W.querySelector('[data-log]');
  if(!T||!T.m.length){ log.innerHTML=`<div class="rk3t-hi"><p><b>Разберу с тобой эту задачу, как преподаватель на консультации.</b></p><p>Спрашивай про любой шаг, линию или слово: что строим, зачем, почему именно так, как это начертить и что сказать на РК. Вижу твою задачу и шаг, на котором ты сейчас.</p>
    ${consent()?'':'<p class="rk3t-cs">Вопросы уходят ИИ-модели (Claude) без имени и данных о тебе. Числа в ответах сверяются с задачей.</p>'}</div>`; }
  else log.innerHTML=T.m.map((m,i)=>msgHTML(m,i,C)).join('');
  log.scrollTop=log.scrollHeight;
  W.querySelector('[data-chips]').innerHTML=chips(C).map(([l,q],i)=>`<button type="button" class="rk3t-ch" data-act="chip" data-i="${i}">${esc(l)}</button>`).join(''); }
function upd(i,m){ if(!W) return; const log=W.querySelector('[data-log]'), el=log.querySelector('.rk3t-m[data-i="'+i+'"]'); const near=log.scrollHeight-log.scrollTop-log.clientHeight<80;
  if(el){ const t=document.createElement('div'); t.innerHTML=msgHTML(m,i,ctx()); el.replaceWith(t.firstElementChild); } else render();
  if(near) log.scrollTop=log.scrollHeight; }

function act(b){ const C=ctx(), a=b.dataset.act, T=thread(C);
  if(a==='chip'){ const c=chips(C)[+b.dataset.i]; if(!c) return; if(!c[1]){ const ta=W.querySelector('textarea'); ta.value='Я думаю, что '; ta.focus(); return; } ask(c[1],{label:c[0]}); return; }
  if(a==='tab'){ L=b.dataset.l; render(); return; }
  if(a==='step'){ const k=+b.dataset.k; if(C&&C.go){ C.go(k-1); track('step',{k}); if(!wide()) minimize(true); setTimeout(render,50); } return; }
  if(a==='show'){ show(b.dataset.l.split(' ')); if(!wide()) minimize(true); return; }
  if(a==='d3'){ let j=null; try{ j=JSON.parse(b.dataset.j); }catch(_){} if(d3(j)) park(); return; }
  const i=+b.dataset.i, m=T&&T.m[i]; if(!m) return;
  if(a==='more'){ ask('Объясни подробнее, по шагам, что ты сейчас сказал.',{label:'Подробнее'}); return; }
  if(a==='simpler'){ ask('Не понял. Объясни то же самое проще — через пространство, по одному действию.',{label:'Проще'}); return; }
  if(a==='good'||a==='bad'){ m.good=a==='good'?1:0; save(); rate(m.lid,a==='good'); upd(i,m); track('rate',{good:m.good});
    if(a==='bad') ask('Непонятно. Объясни иначе — другими словами и с другой стороны.',{label:'Объясни иначе'}); } }

/* 3D: открыть модель задачи с тем, что назвал репетитор. Имена — точки, прямые, плоскости, поверхности (TASK3D сам знает, что есть что) */
const CUBE='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4z"/><path d="M4 7.4 12 12l8-4.6M12 12v9.2"/></svg>';
const VIEWN={front:'спереди',top:'сверху',home:'общий вид',axis:'вдоль оси'};
function d3Label(a){ const p=[]; if(a.names&&a.names.length) p.push(a.names.slice(0,4).join(', '));
  if(a.along) p.push('вдоль '+a.along.join('')); else if(a.edge) p.push(a.edge+' ребром'); else if(a.view&&VIEWN[a.view]) p.push(VIEWN[a.view]);
  return 'Показать в 3D'+(a.k!=null?(a.k?' · шаг '+a.k:' · условие'):'')+(p.length?': '+p.join(' · '):''); }
function d3(a){ const C=ctx(); if(!C||!C.d3) return false; a=a||{};
  const o={by:'tutor',names:a.names||[],cap:a.cap}; if(a.k!=null) o.k=a.k;
  if(a.along) o.view={along:a.along}; else if(a.edge) o.view={edge:a.edge}; else if(a.view) o.view=a.view;
  const ok=C.kind==='ticket'?C.d3(L||'А',o):C.d3(o); track('d3',{n:o.names.length,v:a.view||(a.along?'along':a.edge?'edge':''),ok:ok?1:0}); return ok; }

/* пока открыто 3D — окно репетитора уходит в сторону (не закрывает управление моделью), после закрытия 3D возвращается с тем же разговором */
let PARK=null; const upd0=()=>{ try{ const l=W.querySelector('[data-log]'); l.scrollTop=l.scrollHeight; }catch(_){} };
function park(){ if(!W) return; clearInterval(PARK); W.classList.add('park'); let seen=false;   /* rk3t-open остаётся: кнопка «Спросить» не всплывает поверх 3D */
  PARK=setInterval(()=>{ const on=!!document.querySelector('.t3d'); if(on){ seen=true; return; } if(!seen) return; clearInterval(PARK); PARK=null;
    if(W){ W.classList.remove('park','min'); if(W.classList.contains('on')) document.documentElement.classList.add('rk3t-open'); upd0(); } },400);
  setTimeout(()=>{ if(PARK&&!seen){ clearInterval(PARK); PARK=null; if(W) W.classList.remove('park'); } },3000); }

/* подсветить подписи на чертеже: текст подписи мигает, чертёж прокручивается в вид */
function show(labels){ const C=ctx(); let root=null;
  if(C&&C.kind==='ticket') root=document.querySelector('[data-q="'+(L||'А')+'"] .rk3-fig')||document.querySelector('[data-q="Б"] .rk3-fig'); else root=document.querySelector('#rk3Sol .rk3-fig');
  if(!root) return; const set=new Set(labels.map(x=>x.trim())), hit=[];
  root.querySelectorAll('text').forEach(t=>{ if(set.has(t.textContent.trim())) hit.push(t); });
  document.querySelectorAll('.rk3t-hl').forEach(x=>x.classList.remove('rk3t-hl'));
  hit.forEach(t=>t.classList.add('rk3t-hl'));
  const r=root.getBoundingClientRect(); if(r.top<0||r.bottom>innerHeight) root.scrollIntoView({block:'center',behavior:'smooth'});
  setTimeout(()=>hit.forEach(t=>t.classList.remove('rk3t-hl')),6500); track('show',{n:hit.length}); }

function ask(q,o){ o=o||{}; let C=ctx(); if(!C) return; if(!W||!W.classList.contains('on')) open({q:1}); C=ctx();
  if(BUSY){ BUSY.abort(); BUSY=null; }
  setConsent();   /* пользователь сам задал вопрос после предупреждения в окне */
  const T=thread(C); T.t=Date.now();
  const hist=[]; for(let j=0;j+1<T.m.length;j++){ const a=T.m[j], b=T.m[j+1]; if(a.role==='me'&&b.role==='ai'&&b.t&&!b.loc&&!b.err) hist.push({q:a.q||a.t,a:b.t.slice(0,1500)}); }
  T.m.push({role:'me',t:o.label||q,q}); const m={role:'ai',t:'',pend:1}; T.m.push(m); const i=T.m.length-1; render();
  const ctl=typeof AbortController==='function'?new AbortController():null; BUSY=ctl; const t0=Date.now();
  const fin=()=>{ delete m.pend; if(BUSY===ctl) BUSY=null; save(); upd(i,m); };
  const fallback=why=>{ const t=local(q,C); if(t){ m.t=t; m.loc=1; } else m.err=why;
    /* без модели «покажи в 3D» всё равно открывает модель на этом шаге */
    if(C.d3&&ASK3D.test(q)){ m.acts=[{do:'3d'}]; setTimeout(()=>{ if(d3({})) park(); },250); }
    fin(); };
  track('ask',{kind:C.kind,id:C.id||'x',k:C.k,chip:o.label?1:0});
  ask0(C,q,hist.slice(-6),ctl?ctl.signal:undefined,txt=>{ m.t=txt; upd(i,m); }).then(j=>{
    if(j.error&&!j.answer){ fallback(j.error); return; }
    m.t=j.answer||m.t; m.acts=j.actions||[]; m.lid=j.lid||null;
    if(!m.t){ m.t='Не нашёл точного ответа. Спроси иначе — например, про конкретную точку или линию на чертеже.'; }
    if(j.partial) m.t+='\n\n_(ответ оборвался — спроси «продолжи»)_'.replace(/_/g,'');
    fin(); track('ans',{ms:Date.now()-t0,cut:j.cut||0});
    const sh=(m.acts||[]).find(a=>a.do==='show'); if(sh&&wide()) setTimeout(()=>show(sh.labels),200);
    /* просили показать в пространстве — модель открывается сама (окно репетитора на телефоне сворачивается) */
    const a3=(m.acts||[]).find(a=>a.do==='3d'); if(a3&&(o.d3||ASK3D.test(q))&&C.d3) setTimeout(()=>{ if(d3(a3)) park(); },250); },
  e=>{ if(e&&e.name==='AbortError'){ if(!m.t) m.t='(остановлено)'; fin(); return; }
    const st=e&&e.status, d=e&&e.data||{};
    if(st===401){ m.err=d.kicked?e.message:'Чтобы спрашивать репетитора, войди в аккаунт.'; m.links=[{l:'Войти',href:'../lk/#/login'}]; try{ localStorage.setItem('lk_ret',JSON.stringify('/new/'+(location.hash||''))); }catch(_){} fin(); return; }
    if(st===402||(st===429&&d.pay)){ const t=local(q,C); m.t=t||''; m.loc=t?1:0; m.err=st===402?'Репетитор по этому шагу — в полной подготовке к РК3.':e.message; m.links=[{l:'Открыть доступ',href:'#/ng/rk3/buy'}]; fin(); return; }
    fallback(e&&e.message||'Не получилось спросить.'); }); }

/* ── связь со страницей ── */
document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('[data-rk3t]'); if(!b) return; e.preventDefault(); e.stopPropagation();
  const k=b.dataset.rk3t, C=ctx(); if(!C) return;
  if(k==='open'){ open(); return; }
  if(k==='how'){ const d=document.querySelector('#rk3Sol .rk3-x'); if(d){ const on=!d.open; d.open=on; try{ localStorage.setItem('rk3x',on?'1':'0'); }catch(_){} if(on) d.scrollIntoView({block:'start',behavior:'smooth'}); } return; }
  if(k==='L'){ open({L:b.dataset.l}); return; }
  const c=chips(C)[ROWQ[k]]; if(c&&c[1]) ask(c[1],{label:c[0]}); else open(); },true);
function sync(){ const C=onPage()?ctx():null;
  if(C){ fab(); FAB.hidden=false; FAB.classList.toggle('row',C.kind==='topic'); } else if(FAB) FAB.hidden=true;
  if(!C){ if(W&&W.classList.contains('on')) close(); return; }
  /* первый показ шага мог случиться раньше, чем загрузился этот файл, — строка кнопок дописывается на место */
  if(C.kind==='topic'){ const sol=document.querySelector('#rk3Sol'), tx=sol&&sol.querySelector('.rkp-solt'); if(tx&&!sol.querySelector('.rk3t-row')) tx.insertAdjacentHTML('afterend',rowHTML(C)); }
  if(C.kind==='ticket'&&!(C.qs||[]).some(q=>q.L===L)) L='А';
  if(W&&W.classList.contains('on')&&!BUSY) render(); else if(W&&W.classList.contains('on')) W.querySelector('[data-where]').textContent=whereText(C); }
window.addEventListener('hashchange',()=>setTimeout(sync,60));
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&W&&W.classList.contains('on')) close(); });
window.RK3T={sync,open,close,ask,rowHTML,show,_:{md,local,chips,whereText,segments:null}};
setTimeout(sync,300);
})();
