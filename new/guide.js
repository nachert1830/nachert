/* ═══════════ Мармелад вне чертежа — методичка, подготовка, РК, колода ДЗ, тренировка (копия /new/) ═══════════
   Тот же агент, что на главной и у чертежа: мини-желе в правом нижнем углу, облачко в стиле облачка у чертежа (.lk-*).
   Знает картину студента (new/student.js) и ведёт по пути методички: подготовка → метод → свой вариант → самопроверка → защита.
   Что умеет (всё без модели, у каждого ответа — источник):
     • «Где я и что дальше» — путь по ДЗ с отметками, глава методички, кнопка на следующий шаг;
     • «Проведи защиту» — вопросы защиты из методики ДЗ по одному: ответь своими словами → ответ методики → «знал / не знал»
       (ответ идёт в nch_mk — те же точки, что у карточек в главе «Защита», и в интервальное повторение);
     • «Узнай тип» — 5 вариантов разных типов вперемешку (чертёж «Дано» решателя): каким способом решать? (чередование, Rohrer, Taylor 2007);
     • «Разминка пространства» перед ДЗ с поверхностями — тренажёр пространства, 6 заданий;
     • «Повторить карточки» — карточки, которым пора вернуться (защита, «проверь себя»), по лесенке 1 → 3 → 7 → 16 → 35 дней.
   GUIDE.review() / GUIDE.kind(id) / GUIDE.defense(id) — открывают лист поверх страницы; ими пользуются главная и облачко у чертежа.
   Стили — new/night.css (.mmg-*). */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const strip=h=>String(h||'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const ST=()=>window.STUDENT, BR=()=>window.BRAIN;
const plural=(n,a,b,c)=>{ const m=n%10, h=n%100; return n+' '+(m===1&&h!==11?a:m>=2&&m<=4&&(h<12||h>14)?b:c); };
const shuffle=a=>{ a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
const track=(ev,o)=>{ try{ window.TRACK&&TRACK('guide',Object.assign({ev},o||{})); }catch(e){} };
const SURF=/^(ng4|ng5|ig5|ig6)$/;
/* 06.12: один агент — звезда Наставника (rk3tutor.js): своей кнопки нет, облачко уходит в его окно (RK3T.lk) */
const HEAD=()=>!!window.ONE_AGENT&&!window.MM_OFF;
let GQ='';   /* вопрос, на который сейчас отвечаем (для окна Наставника) */   /* ДЗ, где нужно видеть тела и поверхности */

/* ── где мы: методичка ДЗ (#/ng4, #/ng4/m/…, #/ng4/how), подготовка, РК, колода, тренировка ── */
/* копия (30.11, ночь): бот только внутри задач — на темах и навыках РК; вне задач (методичка, подготовка, колода, разделы) его нет */
/* 02.12: на шагах и в билете РК3 начерта — свой репетитор (rk3tutor.js), этот помощник там не показывается */
function place(){ const p=place0(); return p&&p.kind==='rkx'&&/^(p|s)$/.test(p.sec)&&!(p.c==='ng'&&p.rk==='rk3'&&window.RK3T)?p:null; }
function place0(){ const h=location.hash||'#/', m=/^#\/((?:ng|ig)\d)(?:\/(m|how|faq)(?:\/([a-z]+))?)?\/?$/.exec(h);
  if(m){ const d=window.DZR&&DZR.get(m[1]); if(d&&d.method) return {kind:'mk',d,ch:m[3]||(m[2]==='how'?'algo':m[2]==='faq'?'err':null)}; }
  if(/^#\/prep(\/|$)/.test(h)){ const k=(/^#\/prep\/((?:ng|ig)\d)/.exec(h)||[])[1], d=k&&window.DZR&&DZR.get(k); return {kind:'prep',d:d||null}; }
  if(/^#\/rk(\/|$)/.test(h)) return {kind:'rk'};
  { const r=/^#\/(ng|ig)\/(rk2|rk3)(?:\/(p|s|t|x)(?:\/([a-z0-9]+))?)?\/?$/.exec(h); if(r&&!(r[1]==='ig'&&r[2]==='rk2')) return {kind:'rkx',c:r[1],rk:r[2],sec:r[3]||'',id:r[4]||''}; }
  if(/^#\/dz(\/|$)/.test(h)) return {kind:'dz'};
  if(/^#\/(ng|ig)\/?$/.test(h)) return {kind:'subj'};
  if(/^#\/ng\/learn\/?$/.test(h)) return {kind:'pg'};
  if(!NOPG.test(h)) return {kind:'pg'};
  return null; }
const dzOf=p=>p&&p.d||(ST()&&ST().nextDz()?ST().nextDz().d:null);

/* ═══ кнопка и облачко ═══ */
let FAB=null, W=null, J=null;
function fab(){ if(FAB) return FAB; FAB=document.createElement('button'); FAB.type='button'; FAB.className='mmg-b'; FAB.setAttribute('aria-label','Наставник — что дальше');
  FAB.innerHTML='<canvas class="lk-mz" aria-hidden="true"></canvas>'; document.body.appendChild(FAB);
  try{ if(window.JELLY){ J=JELLY.mount(FAB.firstChild,{size:'mini'}); if(J&&ST()) J.mood(ST().mood(),1200); } }catch(e){}
  FAB.onclick=e=>{ e.stopPropagation(); if(W) close(); else open(); }; return FAB; }
function mood(m,ms){ try{ if(J){ if(m==='talk') J.talk(0.9); else J.mood(m,ms||1400); } ST()&&m!=='talk'&&ST().mood(m); }catch(e){} }
function close(){ if(W){ W.remove(); W=null; try{ GD&&GD.abort(); }catch(e){} try{ window.VOICE&&VOICE.stop(); }catch(e){} } }
document.addEventListener('pointerdown',e=>{ if(W&&!W.contains(e.target)&&!e.target.closest('.mmg-b')) close(); });
function sayHead(html,o){ const btn=o.btn||[], src=o.sources&&o.sources.length?`<div class="lk-src"><span>✓ сверено:</span>${o.sources.slice(0,3).map(s=>s.href?`<a href="${esc(s.href)}">${esc(s.label)}</a>`:`<i>${esc(s.label)}</i>`).join('')}</div>`:'';
  const q=GQ; GQ='';
  RK3T.lk({q,h:html+src+(btn.length?`<div class="lk-q">${btn.map((b,i)=>b.href?`<a class="mmg-a${b.pri?' pri':''}" href="${esc(b.href)}">${esc(b.l)}</a>`:`<button type="button" data-g="${i}"${b.pri?' class="pri"':''}>${esc(b.l)}</button>`).join('')}</div>`:''),hs:html+src,
    expect:o.onText?(o.form||'Ответь своими словами'):null,onText:o.onText||null,
    bind:el=>{ el.querySelectorAll('[data-g]').forEach(x=>x.onclick=()=>{ const b=btn[+x.dataset.g]; if(b&&b.act){ GQ=b.l; b.act(); } }); el.querySelectorAll('a.mmg-a').forEach(a=>a.addEventListener('click',()=>{ try{ RK3T.away(); }catch(e){} })); }}); }
/* облачко: html, источники, кнопки [{l, act|href}] */
function say(html,o){ o=o||{}; if(HEAD()) return sayHead(html,o); if(!W){ W=document.createElement('div'); W.className='lk-w mmg-w'; W.setAttribute('role','dialog'); W.setAttribute('aria-label','Наставник'); document.body.appendChild(W); }
  W.innerHTML=`<div class="lk-h"><b>Наставник</b><span>наставник</span>${window.VOICE?VOICE.toggleHTML():''}<button type="button" class="lk-x" aria-label="Закрыть">×</button></div>
    <div class="lk-say">${html}</div>
    ${o.sources&&o.sources.length?`<div class="lk-src"><span>✓ сверено:</span>${o.sources.slice(0,3).map(s=>s.href?`<a href="${esc(s.href)}">${esc(s.label)}</a>`:`<i>${esc(s.label)}</i>`).join('')}</div>`:''}
    ${o.form?`<form class="lk-in"><input placeholder="${esc(o.form)}" aria-label="${esc(o.form)}" maxlength="300"><button aria-label="Ответить">→</button></form>`:''}
    <div class="lk-q">${(o.btn||[]).map((b,i)=>b.href?`<a class="mmg-a${b.pri?' pri':''}" href="${esc(b.href)}">${esc(b.l)}</a>`:`<button type="button" data-g="${i}"${b.pri?' class="pri"':''}>${esc(b.l)}</button>`).join('')}</div>`;
  { const fb=FAB&&parseFloat(FAB.style.bottom)||12; W.style.bottom=(fb+72)+'px'; }
  W.querySelector('.lk-x').onclick=close;
  W.querySelectorAll('[data-g]').forEach(x=>x.onclick=()=>{ const b=o.btn[+x.dataset.g]; if(b&&b.act) b.act(); });
  W.querySelectorAll('a.mmg-a').forEach(a=>a.addEventListener('click',()=>setTimeout(close,0)));
  const f=W.querySelector('.lk-in'); if(f){ const i=f.querySelector('input'); setTimeout(()=>{ try{ i.focus({preventScroll:true}); }catch(e){} },60);
    f.onsubmit=e=>{ e.preventDefault(); const v=i.value.trim(); if(v&&o.onText) o.onText(v); }; }
  try{ if(window.VOICE){ VOICE.bind(W); VOICE.mic(W.querySelector('.lk-in')); if(!o.silent) VOICE.speak(html); } }catch(e){}   /* «Думаю…» и текст по мере генерации не читаем — голос читает готовый ответ */
  mood('talk'); }

/* ── путь по ДЗ ── */
function pathHTML(d){ const P=ST().path(d);
  return `<ol class="mmg-path">${P.steps.map(s=>`<li class="${s.done?'done':P.now===s?'now':''}"><i aria-hidden="true">${s.done?'✓':P.now===s?'●':'○'}</i><span><b>${esc(s.t)}</b>${s.sub?`<small>${esc(s.sub)}</small>`:''}</span></li>`).join('')}</ol>`; }
/* ── страница задания: знания методики — по запросу, кнопками тем (METHOD.topics) ── */
function topicBtns(d,skip){ let T=[]; try{ T=window.METHOD?METHOD.topics(d):[]; }catch(e){}
  return T.filter(t=>t.k!==skip).map(t=>({l:t.l,act:()=>topic(d.id,t.k)})); }
function topic(id,k){ const d=window.DZR&&DZR.get(id); if(!d||!window.METHOD) return; const T=METHOD.topics(d);
  if(k==='def'){ defense(id); return; }
  const t=T.find(x=>x.k===k)||T.find(x=>x.k==='algo'); if(!t){ open(); return; }
  if(!FAB) fab();
  const btn=(t.more||[]).map(m=>({l:m.q,act:()=>say(m.a,{btn:[{l:'← '+t.l,act:()=>topic(id,k)}].concat(topicBtns(d,k).slice(0,3)),sources:[{label:'методика '+d.label}]})}));
  say(`<b>${esc(t.l)}</b>${t.html}`,{btn:btn.length?btn:topicBtns(d,k),sources:[{label:'методика '+d.label}],form:'Спроси своими словами',onText:q=>freeAsk(d,q)});
  track('topic',{dz:id,k}); }
/* Мармелад отвечает движком сценариев (new/mm/engine.js): теория, построения в 3D и на эпюре, справка сайта; не знает —
   предлагает старшую модель (ответ сверяется ядром). btn — кнопки тем страницы под ответом. → true, если ответил */
/* 02.12: модель диалога (new/mm/dialog.js) — «Думаю…» сразу, ответ старшей модели потоком и только под своим вопросом;
   новый вопрос прерывает незаконченный прошлый (раньше поздний ответ затирал облачко следующего вопроса) */
let GD=null, GDo=null;
function mmSay(q,again,btn){ const M=window.MM; if(!M) return false; GDo={again,btn};
  const show=(x,qq)=>{ x=x||M.unknown(qq||q); say('<b>'+esc(x.t)+'</b>'+M.html(x),{btn:(GDo&&GDo.btn)||[],sources:x.sources,form:'Спроси своими словами',onText:(GDo&&GDo.again)||again}); if(W) M.bind(W,x,GD?GD.cb:show); mood(x.via==='none'?'think':'happy'); if(x.auto) M.run(x.auto,GD?GD.cb:show); };   /* попросил «покажи в 3D» — открываю сразу */
  if(window.MMD&&!GD) GD=MMD.create({where:location.hash,noAuto:true,render:t=>{ if(GD.cur!==t) return;
    if(t.state==='thinking') say('<b>'+esc(t.q)+'</b><p class="mm-hide">Думаю…</p>',{form:'Спроси своими словами',onText:(GDo&&GDo.again)||again,silent:true});
    else if(t.state==='streaming') say('<b>Ответ</b><p>'+esc(t.text)+'</p>',{form:'Спроси своими словами',onText:(GDo&&GDo.again)||again,silent:true});
    else if(t.state==='done') show(t.a,t.q); }});
  if(GD){ GD.ask(q); track('mm',{}); return true; }
  let a=null; try{ a=M.ask(q,{where:location.hash}); }catch(e){} show(a,q); track(a?'mm':'mm_miss',{via:a&&a.via}); return true; }
/* свой вопрос на странице задания: тема по словам, иначе — термин из словаря, иначе честное «не знаю» и путь к чертежу */
function freeAsk(d,q){ const s=String(q).toLowerCase().replace(/ё/g,'е');
  const map=[[/ошиб/,'err'],[/оформ|лист|гост|рамк|линии|обводк/,'sheet'],[/защит|вопрос/,'def'],[/провер/,'check'],[/мысл|идея|суть/,'idea'],[/сдать|что нужно|задани/,'task'],[/алгоритм|порядок|как решать|с чего|шаг/,'algo'],[/теори/,'theory']];
  const hit=map.find(([r])=>r.test(s)); if(hit&&METHOD.topics(d).some(t=>t.k===hit[1])){ topic(d.id,hit[1]); return; }
  if(mmSay(q,x=>freeAsk(d,x),topicBtns(d).slice(0,3))) return;
  try{ const a=BR()&&BR().answer?BR().answer(q):null; if(a&&a.d){ say(`<b>${esc(a.t)}</b><p>${a.d}</p>`,{btn:topicBtns(d).slice(0,4),sources:a.sources||[{label:'словарь сайта'}],form:'Спроси своими словами',onText:x=>freeAsk(d,x)}); return; } }catch(e){}
  const n=dzMyN(d), has=n&&DZR.has(d.id,n);
  say('Точно не знаю. Про конкретный шаг спроси меня у чертежа решения — там я покажу на чертеже.',{btn:(has?[{l:'Открыть решение · вар. '+n,href:HDZ(d.id,n),pri:true}]:[]).concat(topicBtns(d).slice(0,3)),form:'Спроси своими словами',onText:x=>freeAsk(d,x)});
  track('miss',{dz:d.id}); }
/* ═══ РК: всё, что убрано со страниц «РК за N шагов», — здесь, по запросу (суть, как решать, ловушки, как звучит в билете) ═══ */
function rkSrc(p){ return p.c==='ig'?'РК3 инженерной графики':p.rk==='rk3'?'РК3 начерта':'РК2 начерта'; }
function rkData(p){ try{ if(p.c==='ig') return window.RK3?{list:RK3.SK,kind:'sk'}:null; if(p.rk==='rk3') return window.RK3P?{list:RK3P.TOPICS,kind:'t3'}:null; return window.RKP?{list:RKP.TOPICS,kind:'t2'}:null; }catch(e){ return null; } }
function rkTopics(p){ const D=rkData(p), L=[]; if(!D) return L;
  const li=a=>'<ol class="mmg-ol">'+a.map(x=>'<li>'+x+'</li>').join('')+'</ol>', ul=a=>'<ul class="mmg-ol">'+a.map(x=>'<li>'+x+'</li>').join('')+'</ul>';
  const T=p.id&&(p.sec==='p'||p.sec==='s')?D.list.find(x=>x.id===p.id):null;
  if(T){
    if(T.idea) L.push({k:'idea',l:'Суть',html:'<p>'+T.idea+'</p>'});
    if(T.m){ const MT=window.RKP&&RKP.MT||{}; L.push({k:'alg',l:'Как решать',html:Object.keys(T.m).map(m=>'<p><b>'+(MT[m]?MT[m].s:m)+'</b></p>'+li(T.m[m])).join('')}); }
    else if(T.alg) L.push({k:'alg',l:'Как решать',html:li(T.alg)});
    else if(T.steps) L.push({k:'alg',l:'Как делать',html:li(T.steps)});
    if(T.asks&&T.asks.length) L.push({k:'asks',l:'Как звучит в билете',html:ul(T.asks)});
    if(T.th&&T.th.a) L.push({k:'th',l:'Теория для билета',html:'<p><b>'+T.th.q+'</b></p>'+(Array.isArray(T.th.a)?T.th.a:[T.th.a]).map(x=>'<p>'+x+'</p>').join('')});
    if(T.traps&&T.traps.length) L.push({k:'traps',l:'Где ошибаются',html:ul(T.traps)});
    if(T.chk) L.push({k:'chk',l:'Проверь меня',html:'<p>'+T.chk.q+'</p>',chk:T.chk});
    return L; }
  /* страница пути: то, что было в шапке и под ней — из скрытых блоков страницы */
  const q=s=>{ const e=document.querySelector(s); return e?e.innerHTML:''; };
  const lead=q('.rkp-page .rkp-lead'); if(lead) L.push({k:'about',l:'Как устроен '+p.rk.toUpperCase(),html:'<p>'+lead+'</p>'});
  const f=document.querySelector('.rkp-page .rk3-formula .rk3-eq'); if(f) L.push({k:'formula',l:'Формула детали',html:'<p>'+[...f.children].filter(x=>x.tagName==='DIV').map(x=>x.innerHTML).join('</p><p>')+'</p>'});
  const mp=document.querySelector('.rkp-page .rk3-map'); if(mp) L.push({k:'sheet',l:'Что на листе',html:ul([...mp.querySelectorAll('a')].map(a=>'<b>'+a.querySelector('b').textContent+'</b> — '+a.querySelector('small').textContent))});
  const pl=document.querySelector('.rkp-page .rk3-plan .rk3-days'); if(pl) L.push({k:'plan',l:'План до РК',html:ul([...pl.children].map(x=>x.innerText.replace(/\s+/g,' ').trim()))});
  if(D.list.length) L.push({k:'list',l:'Что в каждом шаге',html:li(D.list.map(x=>'<b>'+x.t+'</b>'+(x.sub?' — '+x.sub:'')))});
  return L; }
function rkSay(p,k){ const L=rkTopics(p); if(!L.length) return false; const t=L.find(x=>x.k===k); if(!FAB) fab();
  const btns=x=>L.filter(y=>y.k!==x).map(y=>({l:y.l,act:()=>rkSay(p,y.k)}));
  if(!t){ say('Что объяснить?',{btn:btns(),form:'Спроси своими словами',onText:q=>rkAsk(p,q),sources:[{label:rkSrc(p)}]}); return true; }
  if(t.chk){ const c=t.chk; say('<b>Проверь себя</b><p>'+c.q+'</p>',{btn:c.o.map((o,i)=>({l:o,act:()=>{ mood(i===c.c?'happy':'sad',900); say((i===c.c?'<p class="mmg-ok">Верно.</p>':'<p class="mmg-no">Нет. Верно: '+c.o[c.c]+'.</p>')+'<p>'+c.e+'</p>',{btn:btns('chk'),sources:[{label:rkSrc(p)}],form:'Спроси своими словами',onText:q=>rkAsk(p,q)}); }})),sources:[{label:rkSrc(p)}]}); return true; }
  say('<b>'+esc(t.l)+'</b>'+t.html,{btn:btns(k),sources:[{label:rkSrc(p)}],form:'Спроси своими словами',onText:q=>rkAsk(p,q)});
  track('rk',{rk:p.c+p.rk,id:p.id,k}); return true; }
function rkAsk(p,q){ const s=String(q).toLowerCase().replace(/ё/g,'е');
  const map=[[/теори|определени|область применени|на ч[её]м основан/,'th'],[/ошиб|ловушк|теря/,'traps'],[/как решать|алгоритм|порядок|шаг|как дела|с чего/,'alg'],[/суть|идея|зачем|почему/,'idea'],[/билет|звучит|формулир/,'asks'],[/провер|тест/,'chk'],[/план|когда|сколько дней|расписан/,'plan'],[/формул|тело|отверст|окно/,'formula'],[/лист|что чертить|изображен/,'sheet'],[/устро|что такое рк|из чего/,'about']];
  const L=rkTopics(p), hit=map.find(([r,k])=>r.test(s)&&L.some(t=>t.k===k)); if(hit){ rkSay(p,hit[1]); return; }
  if(mmSay(q,x=>rkAsk(p,x),L.slice(0,3).map(y=>({l:y.l,act:()=>rkSay(p,y.k)})))) return;
  try{ const a=BR()&&BR().answer?BR().answer(q):null; if(a&&a.d){ say('<b>'+esc(a.t)+'</b><p>'+a.d+'</p>',{btn:L.slice(0,4).map(y=>({l:y.l,act:()=>rkSay(p,y.k)})),sources:a.sources||[{label:'словарь сайта'}],form:'Спроси своими словами',onText:x=>rkAsk(p,x)}); return; } }catch(e){}
  say('Точно не знаю. Выбери тему — расскажу по материалам '+rkSrc(p)+'.',{btn:L.map(y=>({l:y.l,act:()=>rkSay(p,y.k)})),form:'Спроси своими словами',onText:x=>rkAsk(p,x)}); track('miss',{rk:p.c+p.rk}); }

/* ═══ Любая страница: на странице — коротко, подробности знает Мармелад (копия /new/, 30.11.2026) ═══
   Правило страницы: src — откуда знание, items() — темы [{k,l,html}] из скрытых блоков страницы или данных,
   chips — какие элементы страницы открывают тему по нажатию, auto — тема, которую Мармелад открывает сам. */
const $$=s=>[...document.querySelectorAll(s)];
const inner=(el,drop)=>{ if(!el) return ''; const c=el.cloneNode(true); (drop||[]).forEach(s=>c.querySelectorAll(s).forEach(x=>x.parentNode&&x.parentNode.removeChild(x))); return c.innerHTML; };
const txt=el=>el?el.textContent.replace(/\s+/g,' ').trim():'';
const PAGES=[
 {re:/^#\/ig\/theory(?:\/([a-z]+))?\/?$/, src:'теория ИГ по ГОСТ ЕСКД',
  items:()=>((window.IGUI&&IGUI.TH)||[]).map(x=>({k:x.id,l:x.t,html:x.b})),
  chips:{sel:'#view .igx-th-nav a',key:a=>(a.getAttribute('href')||'').split('/').pop()}, auto:m=>m[1]||null},
 {re:/^#\/ng\/cheat\/?$/, src:'шпаргалка начерта',
  items:()=>$$('#view .sgb').map((b,i)=>({k:'c'+i,l:txt(b.querySelector('h5')),html:inner(b,['h5'])})),
  chips:{sel:'#view .sgb',key:(b,i)=>'c'+i}},
 {re:/^#\/ng\/cheat\/th\/?$/, src:'22 вопроса РК1',
  items:()=>$$('#view .wbrow').map(r=>{ const q=r.querySelector('.wbq b'), sh=r.querySelector('.wbq div'); return {k:r.id,l:txt(q),html:(sh?'<p><i>'+sh.innerHTML+'</i></p>':'')+inner(r.querySelector('.wbb'))}; }),
  chips:{sel:'#view .wbrow',key:r=>r.id}},
 {re:/^#\/ng\/path\/(\d+)\/?$/, src:'урок теории',
  items:()=>{ const L=[], g=document.querySelector('#view .lhead .goal'); if(g) L.push({k:'goal',l:'Цель урока',html:'<p>'+g.innerHTML+'</p>'});
    const b=$$('#view .lesson .blk').filter(x=>!/ИНТЕРАКТИВ/i.test(txt(x).slice(0,12))); if(b.length) L.push({k:'idea',l:'Объясни урок',html:b.map(x=>x.innerHTML).join('')});
    const h=document.querySelector('#view .box.hands'); if(h) L.push({k:'hands',l:'Попробуй руками',html:inner(h,['h4'])});
    const w=document.querySelector('#view .lesson .box.warn'); if(w) L.push({k:'trap',l:'Главная ловушка',html:inner(w,['h4'])});
    return L; }},
 {re:/^#\/ng\/path\/?$/, src:'теория начерта',
  items:()=>$$('#view .tg-c').map((a,i)=>({k:'l'+i,l:txt(a.querySelector('b,h3,.tg-t'))||txt(a).slice(0,40),html:'<p>'+txt(a)+'</p>'}))},
 {re:/^#\/ng\/check\/?$/, src:'РК1 начерта',
  items:()=>{ const L=[], z=document.querySelector('#view .rkz'); if(z) L.push({k:'plan',l:'План за три вечера',html:z.innerHTML});
    const r=document.querySelector('#view .r2-in'); if(r) L.push({k:'rk2',l:'Что на РК2',html:'<p>'+txt(r)+'</p>'});
    const t=$$('#view .rk9-c'); if(t.length) L.push({k:'types',l:'6 типов задач РК1',html:'<ol class="mmg-ol">'+t.map(x=>'<li>'+txt(x)+'</li>').join('')+'</ol>'});
    return L; }},
 {re:/^#\/ng\/learn\/?$/, src:'тренировка дня',
  items:()=>{ const L=[], i=document.querySelector('#view .intro p'); if(i) L.push({k:'why',l:'Зачем тренировка',html:i.outerHTML});
    $$('#view .lr-mc').forEach((a,j)=>L.push({k:'m'+j,l:txt(a.querySelector('h3')),html:inner(a,['h3','.lr-mn'])})); return L; },
  chips:{sel:'#view .lr-mc',key:(a,j)=>'m'+j}},
 {re:/^#\/method\/?$/, src:'«Как мы учим»',
  items:()=>{ const L=[], ld=document.querySelector('#view .mt-lead'); if(ld) L.push({k:'lead',l:'Коротко',html:ld.outerHTML});
    $$('#view .mt-pr').forEach((p,j)=>L.push({k:'p'+j,l:txt(p.querySelector('b')),html:inner(p,['b'])})); return L; },
  chips:{sel:'#view .mt-pr',key:(p,j)=>'p'+j}}
];
const NOPG=/^#\/?$|^#\/ask|^#\/(ng|ig)\d\/\d+|^#\/ng\/tasks\/\d+|^#\/ig\/wb\/\d+|^#\/epure|^#e3=/;
function pageRule(){ const h=location.hash||'#/'; for(const r of PAGES){ const m=r.re.exec(h); if(m) return {r,m}; } return null; }
function kSay(L,src,k,ask){ if(!FAB) fab(); const btns=x=>L.filter(y=>y.k!==x).slice(0,6).map(y=>({l:y.l,act:()=>kSay(L,src,y.k,ask)}));
  const t=L.find(x=>x.k===k);
  if(!t){ say(L.length?'Что объяснить?':'Спроси что угодно — объясню.',{btn:btns(),form:'Спроси своими словами',onText:q=>ask(q),sources:[{label:src}]}); return; }
  say('<b>'+esc(t.l)+'</b>'+t.html,{btn:btns(k),sources:[{label:src}],form:'Спроси своими словами',onText:q=>ask(q)});
  track('page',{src,k}); }
function pgAsk(L,src,q){ const s=String(q).toLowerCase().replace(/ё/g,'е'), w=s.split(/[^а-яa-z0-9]+/).filter(x=>x.length>3);
  let best=null, bs=0; L.forEach(t=>{ const hay=(t.l+' '+t.html.replace(/<[^>]+>/g,' ')).toLowerCase().replace(/ё/g,'е'); let sc=0; w.forEach(x=>{ const r=x.slice(0,Math.max(4,x.length-2)); if(hay.includes(r)) sc+=(t.l.toLowerCase().includes(r)?3:1); }); if(sc>bs){ bs=sc; best=t; } });
  const again=x=>pgAsk(L,src,x);
  if(best&&bs>=2){ kSay(L,src,best.k,again); return; }
  if(mmSay(q,again,L.slice(0,3).map(y=>({l:y.l,act:()=>kSay(L,src,y.k,again)})))) return;
  try{ const a=BR()&&BR().answer?BR().answer(q):null; if(a&&a.d){ say('<b>'+esc(a.t)+'</b><p>'+a.d+'</p>',{btn:L.slice(0,4).map(y=>({l:y.l,act:()=>kSay(L,src,y.k,again)})),sources:a.sources||[{label:'словарь сайта'}],form:'Спроси своими словами',onText:again}); return; } }catch(e){}
  say('Точно не знаю. Спроси иначе или выбери тему.',{btn:L.slice(0,5).map(y=>({l:y.l,act:()=>kSay(L,src,y.k,again)})),form:'Спроси своими словами',onText:again}); track('miss',{src}); }
function pgOpen(k){ const P=pageRule(), L=P?P.r.items(P.m):[], src=P?P.r.src:'сайт Начерт'; kSay(L,src,k,q=>pgAsk(L,src,q)); }
/* нажатие на тему страницы (чип) — Мармелад рассказывает; отметка data-mmk ставится после отрисовки */
function pgDecorate(){ const P=pageRule(); if(!P||!P.r.chips) return; $$(P.r.chips.sel).forEach((el,i)=>{ el.dataset.mmk=P.r.chips.key(el,i); el.classList.add('mm-chip'); }); }
document.addEventListener('click',e=>{ const el=e.target.closest&&e.target.closest('[data-mmk]'); if(!el||e.target.closest('input,select,textarea')) return; e.preventDefault(); e.stopPropagation(); pgOpen(el.dataset.mmk); },true);

function open(){ const p=place()||(HEAD()?{kind:'site'}:null); if(!p||!ST()) return;
  if(p.kind==='pg'){ pgOpen(null); return; }
  if(p.kind==='rkx'){ if(rkSay(p,null)) { track('open',{kind:'rk',rk:p.c+p.rk,id:p.id}); return; } }
  const d=dzOf(p), btn=[], P=ST().picture();
  /* страница задания: одна строка и темы кнопками — объясняю только то, о чём спросили */
  if(p.kind==='mk'&&d){ say('Что объяснить?',{btn:topicBtns(d).concat(dzTypes(d).length>1?[{l:'Узнай тип',act:()=>kind(d.id)}]:[]),form:'Спроси своими словами',onText:q=>freeAsk(d,q)}); track('open',{kind:'mk',dz:d.id}); return; }
  let html='';
  if(d){ const path=ST().path(d);
    html='<b>'+esc(d.label)+'</b>'+(path.now?' — дальше: <b>'+esc(path.now.t.toLowerCase())+'</b>.':' — путь пройден.')+pathHTML(d);
    if(path.now) btn.push({l:path.now.t+' →',href:path.now.href,pri:true});
    if(path.defN) btn.push({l:'Проведи защиту',act:()=>defense(d.id)});
    if(window.DZR&&dzTypes(d).length>1) btn.push({l:'Узнай тип',act:()=>kind(d.id)});
    if(SURF.test(d.id)) btn.push({l:'Разминка пространства',href:'#/ng/learn/space/mix'}); }
  else html='Сейчас нет ДЗ со сроком.';
  if(P.cards) btn.unshift({l:'Повторить '+plural(P.cards,'карточку','карточки','карточек'),act:review,pri:!d});
  say(html,{btn,sources:d?[{label:'методика '+d.label},{label:'твой прогресс в этом браузере'}]:[{label:'твой прогресс в этом браузере'}]});
  track('open',{kind:p.kind,dz:d&&d.id}); }

/* ═══ лист поверх страницы: защита, узнай тип, повторение ═══ */
function sheet(title,on){ const el=document.createElement('div'); el.className='mmg-sh'; el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true'); el.setAttribute('aria-label',title);
  el.innerHTML=`<div class="mmg-bg" data-x></div><div class="mmg-box"><div class="mmg-hd"><b>${esc(title)}</b>${window.VOICE?VOICE.toggleHTML():''}<button type="button" class="lk-x" data-x aria-label="Закрыть">×</button></div><div class="mmg-in" aria-live="polite"></div></div>`;
  document.body.appendChild(el); close(); try{ window.VOICE&&VOICE.bind(el); }catch(e){}
  const x=()=>{ el.remove(); document.removeEventListener('keydown',k); try{ window.VOICE&&VOICE.stop(); }catch(e){} }, k=e=>{ if(e.key==='Escape') x(); };
  document.addEventListener('keydown',k); el.addEventListener('click',e=>{ if(e.target.closest('[data-x]')) x(); });
  on(el.querySelector('.mmg-in'),x); return el; }

/* ── защита вопросами: по одному, своими словами → ответ методики → знал / не знал ── */
function defense(id){ const d=window.DZR&&DZR.get(id); if(!d||!window.METHOD) return; const Q=METHOD.defense(d); if(!Q.length) return;
  const mk=()=>{ try{ return JSON.parse(localStorage.getItem('nch_mk')||'{}')||{}; }catch(e){ return {}; } };
  const setQ=(i,ok)=>{ try{ const a=mk(); a[id]=a[id]||{}; a[id].q=a[id].q||{}; a[id].q[i]=ok?1:0; localStorage.setItem('nch_mk',JSON.stringify(a)); }catch(e){} };
  const known=()=>{ const q=(mk()[id]||{}).q||{}; return Q.filter((_,i)=>q[i]===1).length; };
  const order=(()=>{ const q=(mk()[id]||{}).q||{}, un=Q.map((_,i)=>i).filter(i=>q[i]!==1); return shuffle(un.length?un:Q.map((_,i)=>i)).slice(0,5); })();
  let i=0, mine='';
  sheet('Защита '+d.label+' — с Наставником',(box,x)=>{
    const card=()=>{ if(i>=order.length){ box.innerHTML=`<p class="mmg-big">Знаешь ${known()} из ${Q.length} вопросов.</p><p>${known()===Q.length?'К защите готов. Повтори за день до сдачи.':'Незнакомые вернутся завтра — так ответ закрепится (интервальное повторение).'}</p>
          <div class="lk-q"><button type="button" class="pri" data-x>Готово</button></div><div class="lk-src"><span>источник:</span><i>методика ${esc(d.label)}: вопросы защиты</i></div>`; mood('happy'); return; }
      const k=order[i], q=Q[k]; mine='';
      box.innerHTML=`<span class="mmg-k">Вопрос ${i+1} из ${order.length} · как на защите</span><p class="mmg-big">${esc(q.q)}</p>
        <form class="lk-in"><input placeholder="Ответь своими словами" aria-label="Твой ответ" maxlength="400"><button aria-label="Ответить">→</button></form>
        <div class="lk-q"><button type="button" data-a="show">Ответил вслух — покажи ответ</button></div>`;
      const f=box.querySelector('form'); f.onsubmit=e=>{ e.preventDefault(); mine=f.querySelector('input').value.trim(); show(); };
      /* защита голосом: Мармелад задаёт вопрос вслух (если включён 🔊), ответить можно 🎤 */
      try{ if(window.VOICE){ VOICE.mic(f); VOICE.speak(q.q); } }catch(_){ }
      box.querySelector('[data-a=show]').onclick=show; setTimeout(()=>{ try{ f.querySelector('input').focus({preventScroll:true}); }catch(e){} },60); };
    const show=()=>{ const k=order[i], q=Q[k];
      /* своя фраза — сверка по ключевым словам ответа методики (как «объясни сам» у чертежа) */
      let fb=''; if(mine&&BR()){ const key=[...new Set(BR().kw(strip(q.a)).filter(w=>w.length>=5))], m=new Set(BR().kw(mine)), hit=key.filter(w=>m.has(w));
        fb=hit.length>=Math.min(3,Math.max(1,Math.round(key.length*0.2)))?'<p class="mmg-ok">Главное ты назвал. Сверь с ответом методики:</p>':'<p class="mmg-no">Не хватает главного — сравни с ответом методики:</p>'; }
      box.innerHTML=`<span class="mmg-k">Вопрос ${i+1} из ${order.length}</span><p class="mmg-big">${esc(q.q)}</p>${mine?`<p class="mmg-mine">Ты: «${esc(mine)}»</p>`:''}${fb}
        <div class="mmg-ans">${q.a}</div><div class="lk-src"><span>источник:</span><i>методика ${esc(d.label)}: защита</i></div>
        <span class="mmg-k">Ты ответил так же?</span><div class="lk-q"><button type="button" data-ok="0">Не знал</button><button type="button" class="pri" data-ok="1">Знал</button></div>`;
      try{ window.VOICE&&VOICE.speak(q.a); }catch(_){ }
      box.querySelectorAll('[data-ok]').forEach(b=>b.onclick=()=>{ const ok=b.dataset.ok==='1'; setQ(k,ok);
        ST().card('def:'+id+':'+k,{q:q.q,a:q.a,src:'методика '+d.label+': защита',href:'#/'+id+'/m/def'},ok); ST().log('defense',{dz:id,i:k,ok,how:'agent',mine:mine?1:0});
        mood(ok?'happy':'sad',900); i++; card(); }); };
    card(); });
  track('defense',{dz:id}); }

/* ── узнай тип: варианты разных типов вперемешку, по чертежу «Дано» ── */
function dzTypes(d){ try{ return (typeof dzTypesOf==='function'?dzTypesOf(d):d.types||[]).filter(t=>t.code!=='all'); }catch(e){ return []; } }
function givenSVG(id,n){ try{ const r=DZR.solve(id,n), part=PLAYER.partsOf(r.task)[0]; return DRAW.svg(PLAYER.scene(part,0)); }catch(e){ return ''; } }
function kind(id){ const d=window.DZR&&DZR.get(id); if(!d) return; const T=dzTypes(d), M=d.method&&d.method.types||{}; if(T.length<2) return;
  const first=s=>strip(s).split(/(?<=[.!?])\s/)[0];
  const nm=t=>typeof dzTyName==='function'?dzTyName(t):t.name, opt=t=>({code:t.code,l:nm(t)});
  /* по одному варианту каждого типа (есть разбор), вперемешку; не больше 5 */
  const items=shuffle(T.map(t=>{ const ns=[]; for(let n=t.from;n<=t.to;n++) if(DZR.has(id,n)) ns.push(n); return ns.length?{t,n:ns[Math.floor(Math.random()*ns.length)]}:null; }).filter(Boolean)).slice(0,5);
  if(items.length<2) return; let i=0, ok=0; const miss=[];
  sheet('Узнай тип · '+d.label,(box)=>{
    const q=()=>{ if(i>=items.length){ ST().log('kind',{dz:id,ok,n:items.length}); mood(ok===items.length?'happy':'listen');
        box.innerHTML=`<p class="mmg-big">Верно ${ok} из ${items.length}.</p>${miss.length?`<p>Перепутал: ${miss.map(esc).join('; ')}. Открой алгоритм этих типов в методичке.</p>`:'<p>Тип узнаёшь — значит, на РК выберешь способ сам.</p>'}
          <div class="lk-q"><a class="mmg-a pri" href="#/${id}/how" data-x>Алгоритм в методичке</a><button type="button" data-x>Готово</button></div>
          <div class="lk-src"><span>источник:</span><i>решатель ${esc(d.label)}: тип варианта</i></div>`; return; }
      const it=items[i], opts=shuffle(T.map(opt));
      box.innerHTML=`<span class="mmg-k">${i+1} из ${items.length} · вариант скрыт</span><p class="mmg-big">Какой это тип? Узнай по чертежу «Дано» — потом скажу, каким способом его решать.</p>
        <div class="mmg-pic">${givenSVG(id,it.n)}</div><div class="mmg-opts">${opts.map(o=>`<button type="button" data-c="${esc(o.code)}">${esc(o.l)}</button>`).join('')}</div>`;
      box.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ const right=b.dataset.c===it.t.code; if(right) ok++; else miss.push('вариант '+it.n+' — '+nm(it.t));
        box.querySelectorAll('[data-c]').forEach(x=>{ x.disabled=true; if(x.dataset.c===it.t.code) x.classList.add('ok'); else if(x===b) x.classList.add('no'); });
        mood(right?'happy':'sad',800);
        const nx=document.createElement('div'); nx.className='lk-q'; nx.innerHTML=`<p class="${right?'mmg-ok':'mmg-no'}">${right?'Верно.':'Нет.'} Вариант ${it.n}: ${esc(nm(it.t))}.</p>${(M[it.t.code]||{}).idea?`<p><b>Способ:</b> ${esc(first(M[it.t.code].idea))}</p>`:''}<button type="button" class="pri">Дальше →</button>`;
        box.appendChild(nx); nx.querySelector('button').onclick=()=>{ i++; q(); }; }); };
    q(); });
  track('kind',{dz:id}); }

/* ── повторение карточек ── */
function review(){ if(!ST()) return; const L=ST().due().slice(0,8);
  sheet('Повторение с Наставником',(box)=>{ let i=0, ok=0;
    const c=()=>{ if(!L.length){ box.innerHTML='<p class="mmg-big">На сегодня карточек нет.</p><p>Карточки появляются, когда ты отвечаешь на вопросы защиты и «проверь себя»: незнакомое возвращается на следующий день.</p><div class="lk-q"><button type="button" data-x>Готово</button></div>'; return; }
      if(i>=L.length){ box.innerHTML=`<p class="mmg-big">Вспомнил ${ok} из ${L.length}.</p><p>Знакомые вернутся позже (3, 7, 16, 35 дней), незнакомые — завтра.</p><div class="lk-q"><button type="button" class="pri" data-x>Готово</button></div>`; mood('happy'); return; }
      const o=L[i]; box.innerHTML=`<span class="mmg-k">Карточка ${i+1} из ${L.length} · ${esc(o.src||'')}</span><p class="mmg-big">${esc(strip(o.q))}</p>
        <div class="lk-q"><button type="button" class="pri" data-a="show">Вспомнил — покажи ответ</button></div>`;
      box.querySelector('[data-a]').onclick=()=>{ box.innerHTML=`<span class="mmg-k">Карточка ${i+1} из ${L.length}</span><p class="mmg-big">${esc(strip(o.q))}</p><div class="mmg-ans">${o.a}</div>
          <div class="lk-src"><span>источник:</span>${o.href?`<a href="${esc(o.href)}" data-x>${esc(o.src||'')}</a>`:`<i>${esc(o.src||'')}</i>`}</div>
          <span class="mmg-k">Вспомнил?</span><div class="lk-q"><button type="button" data-ok="0">Не вспомнил</button><button type="button" class="pri" data-ok="1">Вспомнил</button></div>`;
        box.querySelectorAll('[data-ok]').forEach(b=>b.onclick=()=>{ const g=b.dataset.ok==='1'; if(g) ok++; ST().grade(o.id,g); ST().log('review',{id:o.id,ok:g}); i++; c(); }); }; };
    c(); });
  track('review',{}); }

/* ── показать или спрятать кнопку по адресу ── */
function sync(){ const p=place(); close(); if(window.MM_OFF||HEAD()){ if(FAB) FAB.hidden=true; return; }   /* агент выключен (02.12) — без помощника в углу */
  const b=fab(); b.hidden=!p;
  if(p&&p.kind==='pg'){ pgDecorate(); const P=pageRule(); const k=P&&P.r.auto?P.r.auto(P.m):null; if(k) setTimeout(()=>pgOpen(k),250); }
  /* над нижним меню телефона (.nav-bot) и над нижней панелью методички (.mk-dock) */
  if(p){ const vis=e=>{ if(!e) return false; const cs=getComputedStyle(e), r=e.getBoundingClientRect(); return cs.display!=='none'&&cs.visibility!=='hidden'&&r.height>0&&r.top<innerHeight; }, nb=document.querySelector('.nav-bot'), dock=document.querySelector('.mk-dock');
    const h=Math.max(vis(nb)?nb.getBoundingClientRect().height:0,vis(dock)?innerHeight-dock.getBoundingClientRect().top:0);
    b.style.bottom=h?(h+10)+'px':''; if(W) W.style.bottom=h?(h+82)+'px':''; } }
window.addEventListener('hashchange',()=>setTimeout(sync,60));
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>setTimeout(sync,300)); else setTimeout(sync,300);
window.GUIDE={open:q=>{ GQ=q||''; open(); },close,review,kind,defense,place,sync,topic,rkSay,pgOpen};
})();
