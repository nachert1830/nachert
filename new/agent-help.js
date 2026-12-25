/* Помощь в точке затруднения и память студента (флаг сервера AGENT_HELP; правила и тексты ступеней — server/lib/agent/help.js, вид — agent-help.css).
   Грузит new/agent-wire.js, только на задаче или странице РК3 и только вошедшему. Без флага и без связи — страница как была.
   1. Полоска: одна строка у шага — после расхождения, долгой паузы, возврата к тому же шагу, второй подсказки подряд. Чертёж и кнопки не закрывает:
      на шаге РК3 встаёт на место ряда кнопок Мармелада, в ДЗ и тетради — первой строкой пояснения. Закрыл — запомнили (здесь и на сервере).
   2. Карточка в пояснении шага: наводящий вопрос → идея → подробно; после расхождения — «где разошлось» делением пополам. Ответа не даёт.
   3. «Похожее сам»: тот же шаг на другом варианте, потом «Сошлось?» — итог в модель ученика.
   4. Память на странице РК3 и на странице каждого ДЗ: что получается, что повторить сегодня — одна кнопка.
   Постоянных таймеров и анимаций нет: пауза — один отложенный вызов, наблюдатель за страницей живёт, только пока что-то показано. */
(function(){
'use strict';
var MIN=6e4, DAY=864e5, PAUSE=3*MIN, BACK=8e3, GAP=3*MIN, DAYMAX=8, WAIT=6e3, LS='agh', LK='agh_like';
var OFFER={error:['Не сошлось? Найдём, на каком шаге.','Найти'], pause:['Помочь с этим шагом?','Подскажи'], back:['Этот шаг не даётся? Разберём по частям.','Разобрать'],
  hint:['Подсказки мало? Разберём шаг по частям.','Разобрать'], stuck:['Здесь уже не раз не сходилось. Зайдём иначе.','Разобрать'], like:['Закрепим похожим шагом?','Начать'], due:['','Повторить']};
var P=null, U=null, C={}, MO=null, visits={}, tPause=0, tBack=0, last=Date.now(), stepAt=0, hidAt=0, hidMs=0, helped=0, busy=0, hubD=null;
var M=function(){ return window.Marmelad; };
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
function get(k,st){ try{ return JSON.parse((st||localStorage).getItem(k)||'null'); }catch(e){ return null; } }
function put(k,v,st){ try{ st=st||localStorage; if(v==null) st.removeItem(k); else st.setItem(k,JSON.stringify(v)); }catch(e){} }
function day(){ return new Date().toDateString(); }
/* память отказов и показов: {no:[когда], off:до, last, d:день, n:показов за день, seen:{шаг:1}, ig:пропущено подряд, due:день} */
function mem(){ var m=get(LS)||{}; if(m.d!==day()){ m.d=day(); m.n=0; m.seen={}; } m.no=(m.no||[]).filter(function(t){ return Date.now()-t<7*DAY; }); return m; }
function star(px){ return window.TSTAR?TSTAR.html(px):''; }
function q(s,r){ return (r||document).querySelector(s); }
/* ответ сервера не дольше WAIT: студент не ждёт */
function ask(b){ return Promise.race([M().help(b),new Promise(function(ok){ setTimeout(function(){ ok(null); },WAIT); })]).catch(function(){ return null; }); }

/* где показывать: page — вид страницы, row(el) — вставить полоску, text — панель пояснения для карточки */
function place(){ var s=q('#rk3Sol .rkp-solt'); if(s) return {page:'rk3', text:s, row:function(e){ s.insertAdjacentElement('afterend',e); }};
  s=q('.pl .pl-scroll'); if(s) return {page:'pl', text:s, row:function(e){ s.insertBefore(e,s.firstChild); }};
  s=q('#igbD'); if(s&&s.parentNode) return {page:'ig', text:null, row:function(e){ s.parentNode.insertBefore(e,s); }}; return null; }
/* кнопки карточки — отдельной строкой: только на телефоне у шага РК3, где панель пояснения низкая; иначе — внутри карточки */
function narrow(){ return !(window.matchMedia&&matchMedia('(min-width:900px)').matches); }
function apart(L){ return !!L&&L.page==='rk3'&&narrow(); }
function rk(){ try{ var c=window.RK3P&&RK3P.tutorCtx(); return c&&c.kind==='topic'?c:null; }catch(e){ return null; } }
function api(){ var p=q('.pl-paper')||q('#igbPic'); return p&&p.__lk||null; }
function gstep(){ var c=null; try{ c=api().ctx(); }catch(e){} return c&&c.gstep!=null?c.gstep:null; }
/* перейти к шагу k: в РК3 — открыть его, на решениях сайта — шаг k+1 плеера */
function go(k){ nav=k; try{ var c=rk(); if(c&&c.go) c.go(k); else api().goGlobal('',k+1); }catch(e){} nav=null; }
var nav=null;

/* ── показ: одно место на экране, перерисовка страницы его не теряет ── */
function draw(){ var o=document.querySelectorAll('.agh:not(.agh-m)'), i; for(i=0;i<o.length;i++) o[i].remove(); if(!U) return;
  var L=place(); if(!L) return; var e=document.createElement(U.card?'section':'div'); e.className='agh '+(U.card?'agh-c':'agh-s')+' agh-'+L.page; e.setAttribute('role',U.card?'region':'status'); e.setAttribute('aria-label','Мармелад: помощь по шагу'); e.innerHTML=U.card?card(U):strip(U);
  U.els=1; if(!(U.card&&L.text)){ L.row(e); return; } L.text.insertBefore(e,L.text.firstChild);
  if(apart(L)&&U.btns&&U.btns.length){ var f=document.createElement('div'); f.className='agh agh-s agh-a'+(busy?' wait':''); f.innerHTML=foot(U); L.row(f); U.els=2; }
  if(U.top){ L.text.scrollTop=0; U.top=0; } }
function show(u){ U=u; document.documentElement.classList.toggle('agh-on',!!u); draw(); if(U&&!MO&&window.MutationObserver){ MO=new MutationObserver(sync); MO.observe(q('#view')||document.body,{childList:true,subtree:true}); } if(!U&&MO&&!hubD){ MO.disconnect(); MO=null; } }
function sync(){ if(U&&document.querySelectorAll('.agh:not(.agh-m)').length!==(U.els||1)) draw(); if(U&&U.like) likeTick(); if(hubD) hubDraw(); }
function btn(a,t,c){ return '<button type="button" class="agh-b'+(c?' '+c:'')+'" data-agh="'+a+'">'+t+'</button>'; }
var X='<button type="button" class="agh-x" data-agh="no" aria-label="Закрыть"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
function strip(u){ return star(15)+'<span class="agh-t">'+esc(u.text)+'</span>'+(u.btns||[]).map(function(b,i){ return btn(b[0],esc(b[1]),i?'':'pri'); }).join('')+(u.nox?'':X); }
function foot(u){ return (u.btns||[]).map(function(x){ return btn(x[0],esc(x[1]),x[2]); }).join(''); }
function card(u){ var L=place(), row=apart(L), a=u.parts||[], sm=L&&L.page!=='ig'&&narrow()&&!u.err&&!u.walk&&!u.fail&&a[0]&&a[0].q;   /* на телефоне панель пояснения низкая: вопрос — сразу в заголовке, номер шага страница и так показывает */
  var h='<div class="agh-h">'+star(16)+'<b>'+esc(sm?a[0].text:u.head||'')+'</b>'+X+'</div>'; if(sm) a=a.slice(1);
  if(u.err) h+='<p class="agh-e">'+esc(u.err)+'</p>';
  a.forEach(function(p){ if(p.cap) h+='<p class="agh-k">'+esc(p.cap)+'</p>'; if(p.text) h+='<p'+(p.q?' class="agh-q"':'')+'>'+esc(p.text)+'</p>';
    if(p.how&&p.how.length) h+='<ol>'+p.how.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ol>'; if(p.chk) h+='<p class="agh-k">Проверь себя</p><p>'+esc(p.chk)+'</p>'; });
  return h+(!row&&u.btns&&u.btns.length?'<div class="agh-f'+(busy?' wait':'')+'">'+foot(u)+'</div>':''); }

/* ── предложение: одно, легко закрыть, не чаще разумного ── */
function quiet(){ var m=mem(), c=rk(); if(Math.max(m.off||0,C.hush||0)>Date.now()) return true; if(document.documentElement.classList.contains('rk3t-open')) return true;
  try{ if(window.ASKTEACH&&ASKTEACH.ctrl&&ASKTEACH.ctrl()) return true; }catch(e){} return !!(c&&c.probe); }
function may(mo){ if(!P||(U&&(U.card||U.like||mo!=='error'))||quiet()||(M().up&&!M().up())) return null; var m=mem(), key=[P.t,P.seed,P.k,mo].join(':');
  if(mo==='like') key='like:'+P.t+':'+P.seed;   /* одно на задачу */
  return m.seen[key]||m.n>=DAYMAX||(mo!=='error'&&mo!=='like'&&Date.now()-(m.last||0)<GAP)||!place()?null:{m:m, key:key}; }
function offer(mo,x){ var g=may(mo); if(!g) return; var m=g.m, now=Date.now();
  m.seen[g.key]=1; m.n++; m.last=now; put(LS,m); show(Object.assign({mo:mo, at:P, text:OFFER[mo][0], btns:[['go',OFFER[mo][1]]]},x||{})); tell('show',mo); }
/* серверу — структура показа (хранится только при согласии студента); моменты контракта: error | stuck */
function tell(a,mo){ try{ if(P&&mo!=='like'&&mo!=='due') M().offer(P,a,mo==='error'?'error':'stuck'); }catch(e){} }
/* закрыл: пауза 10 мин; второй раз за сутки — до завтра; четвёртый за неделю — на неделю. Долгий отказ помнит и сервер: на другом устройстве тоже тихо */
function refuse(){ var m=mem(), now=Date.now(), d=0; m.no.push(now); if(m.no.length>=4) d=7; else if(m.no.filter(function(t){ return now-t<DAY; }).length>=2) d=1;
  m.off=now+(d?d*DAY:10*MIN); m.ig=0; put(LS,m); if(d) M().help({a:'hush', days:d}); }
/* не нажал и ушёл дальше: трижды подряд — тоже «не надо», на два часа */
function ignored(){ var m=mem(); m.ig=(m.ig||0)+1; if(m.ig>=3){ m.ig=0; m.off=Date.now()+2*36e5; } put(LS,m); }
function agreed(){ var m=mem(); m.ig=0; m.no=[]; m.off=0; put(LS,m); if(C.hush){ C.hush=0; M().help({a:'hush', days:0}); } }

/* ── лестница: вопрос → идея → подробно ── */
function hint(k,r,err){ var at=P; if(!at||busy) return; busy=1; if(U&&U.card) draw(); helped=1; helpK=k;
  ask({t:at.t, seed:at.seed, hard:at.hard, k:k, a:'hint', rung:r, err:err?1:0}).then(function(d){ busy=0; if(P!==at&&!(P&&P.t===at.t&&P.seed===at.seed)) return;
    if(!d||!d.ok){ show({card:1, k:k, head:'Нет связи', parts:(U&&U.parts)||[], err:'Подсказка не пришла. Чертёж и шаги работают без неё.', btns:[['r'+r,'Ещё раз','pri']], fail:err}); return; }
    var parts=r>1&&U&&U.card&&U.k===k&&U.parts?U.parts.slice():[], done=over();
    parts.push({cap:d.rung===2?'Идея':d.rung===3?'Подробно':'', text:d.text, q:d.rung===1, how:d.how, chk:d.chk}); if(d.err) parts.push({cap:'Частая ошибка здесь', text:d.err});
    if(d.rung>1) try{ M().act(at,d.rung===2?'hint_idea':'hint_full','go'); }catch(e){}
    var b=[], early=done&&d.rung===1&&!d.last;   /* только вопрос — главное «Дай идею»; «Похожее сам» главное, когда шаг уже разобран */
    if(!d.last) b.push(['r'+(d.rung+1),d.rung===1?'Дай идею':'Подробно',early?'pri':'']); b.push(done&&d.like?['like','Похожее сам',early?'':'pri']:['ok',done?'Понятно':'Понятно, строю',early?'':'pri']);
    show({card:1, k:k, head:'Шаг '+(k+1)+' · '+d.title, parts:parts, btns:b, fail:err, top:r===1?1:0}); if(r>1) down(); }); }
function down(){ var c=q('.agh-c'), L=place(); if(!c||!L||!L.text) return; var a=c.querySelectorAll('.agh-k'), e=a[a.length-1]; if(e){ var i=a.length; while(i--&&/Проверь/.test(a[i].textContent)) e=a[i-1]||e; L.text.scrollTop+=e.getBoundingClientRect().top-L.text.getBoundingClientRect().top-8; } }
/* задача уже сверена или это разбор: можно звать на похожую, ничего не потеряется */
var fin=0;
function over(){ var c=rk(); return fin?true:c?c.mode!=='try'||(c.rev&&c.k>=c.N-1):true; }

/* ── где разошлось: шаги идут друг за другом — делим пополам ── */
/* список сверки берём до предложения: предложили — значит, разбор уже здесь и нажатие отвечает сразу; связи нет — молчим */
function wrong(){ var at=P; if(!may('error')) return; ask({t:at.t, seed:at.seed, hard:at.hard, k:at.k, a:'walk'}).then(function(d){ if(d&&d.ok&&P&&P.t===at.t&&P.seed===at.seed) offer('error',{w:d.steps||[]}); }); }
function walk(s){ var at=P; if(!s||s.length<2){ hint(at.k,1,1); return; } W={at:at, s:s, lo:0, hi:s.length-1}; walkShow(); }
var W=null;
function walkShow(){ if(W.lo>=W.hi){ var s=W.s[W.lo], at=W.at; W.res=W.s.slice(0,W.lo).map(function(x){ return {k:x.k, ok:true}; }).concat({k:s.k, ok:false});   /* построение идёт по порядку: до места расхождения всё сошлось */
    ask({t:at.t, seed:at.seed, hard:at.hard, k:s.k, a:'check', w:'walk', res:W.res}); W=null; U=null; go(s.k); hint(s.k,1,1); return; }
  var i=W.mid=Math.floor((W.lo+W.hi)/2), x=W.s[i]; go(x.k); show({card:1, walk:1, k:x.k, head:'Сверь шаг '+(x.k+1)+' · '+x.title, parts:[{text:x.chk}], btns:[['w1','Сходится','pri'],['w0','Не так']], top:1}); }
function walkPick(ok){ var x=W.s[W.mid]; if(ok) W.lo=W.mid+1; else W.hi=W.mid; walkShow(); }

/* ── похожее сам: тот же шаг на другом варианте ── */
function like(){ var at=P, k=U&&U.k!=null?U.k:at.k; if(busy) return; busy=1; draw(); ask({t:at.t, seed:at.seed, hard:at.hard, k:k, a:'like'}).then(function(d){ busy=0;
    if(!d||!d.like){ show({card:1, k:k, head:d?'Похожей задачи нет':'Нет связи', parts:[{text:d?'Для этого шага похожего варианта не нашлось. Закрой чертёж и повтори шаг на листе по памяти.':'Похожая задача не открылась. Попробуй чуть позже.'}], btns:[['ok','Хорошо','pri']]}); return; }
    start(d.like,'like'); }); }
/* предложить закрепление: сначала находим похожую задачу, потом зовём */
function near(ks){ var at=P; if(!ks.length||!may('like')) return; ask({t:at.t, seed:at.seed, hard:at.hard, k:ks[0], a:'like'}).then(function(d){ if(!d||!P||P.t!==at.t||P.seed!==at.seed) return; if(d.like) offer('like',{go:d.like}); else near(ks.slice(1)); }); }
/* конец разбора задачи сайта: закрепляем шаг, где понадобилась помощь, иначе — где студент стоял дольше всего (не меньше 20 с) */
function finished(){ var c=null; try{ c=!rk()&&api().ctx(); }catch(e){} if(!c||!(c.steps>1)||c.k<c.steps) return; 
  var ks=Object.keys(dwell).filter(function(k){ return dwell[k]>=2e4; }).sort(function(a,b){ return dwell[b]-dwell[a]; }).map(Number); if(helpK>=0) ks.unshift(helpK); near(ks.slice(0,3)); }   /* на вводных шагах строить нечего — берём следующий по времени */
var dwell={}, helpK=-1;
function start(x,w){ var o={t:x.t, seed:x.seed, k:x.k, title:x.title, hash:x.hash||'', w:w, back:location.hash, at:Date.now()}; put(LK,o,sessionStorage); U=null; show(null);
  if(o.hash){ location.hash=o.hash; return; }
  if(!(window.RK3P&&RK3P.probe&&RK3P.probe({t:o.t, seed:o.seed}))){ put(LK,null,sessionStorage); location.hash='#/ng/rk3/p/'+o.t; } }
/* пришли на похожий вариант: ставим на нужный шаг, сам шаг закрыт */
function likeOn(){ var o=get(LK,sessionStorage); if(!o||!P||o.t!==P.t||o.seed!==P.seed||Date.now()-o.at>36e5) return false; if(U&&U.like) return true;
  U={like:o, ph:0}; setTimeout(function(){ if(!P||P.t!==o.t) return; var b, c=rk(); if(o.hash){ if(o.k>0) go(o.k-1); else try{ api().goGlobal('',0); }catch(e){} }
    else { if(o.k>0) go(o.k-1); if(o.k>0||(c&&c.k<0)){ b=q('#rk3Sol [data-sstep="1"]'); if(b) b.click(); } }   /* «Начать» и «Дальше» — за студента: он сразу на нужном шаге, шаг закрыт */
    show({like:o, ph:1, text:'Похожий шаг: '+low(o.title)+'. Построй и сверь.', btns:[]}); },60); return true; }
function low(s){ s=String(s||''); return /^[А-ЯЁ][а-яё]/.test(s)?s.charAt(0).toLowerCase()+s.slice(1):s; }
function likeTick(){ var o=U.like, c=rk(); if(U.ph!==1) return; var open=o.hash?gstep()>=o.k+1:c&&(c.k>o.k||(c.k===o.k&&c.rev)); if(open) show({like:o, ph:2, text:'Сошлось с твоим построением?', btns:[['l1','Да'],['l0','Нет']], nox:1}); }
function likePick(ok){ var o=U.like; show({like:o, ph:3, text:ok?'Записываю…':'Записываю, разберём…', btns:[], nox:1});
  ask({t:o.t, seed:o.seed, k:o.k, a:'check', w:o.w, res:[{k:o.k, ok:ok}]}).then(function(d){ if(!U||U.like!==o) return; put(LK,null,sessionStorage); hubD=null;
    if(!ok){ U=null; hint(o.k,1,1); return; }
    show({like:o, ph:4, text:d&&d.n?'Запомнил: получилось.'+(d.days?' Повторим '+inDays(d.days)+'.':''):'Получилось! Связи нет, итог не записан.', btns:[['back','Готово']], nox:1}); }); }
function inDays(n){ var a=n%10, b=n%100; return n===1?'завтра':'через '+n+' '+(a===1&&b!==11?'день':a>=2&&a<=4&&(b<12||b>14)?'дня':'дней'); }
function likeBack(){ var o=U.like; show(null); if(o.back&&o.back!==location.hash) location.hash=o.back; }

/* ── раз в день на первой задаче: срок повторения подошёл ── */
function due(){ var m=mem(), at=P; if(m.due===day()||quiet()||U) return; m.due=day(); put(LS,m);
  M().today().then(function(d){ if(!d||!d.due||!P||P!==at||U||d.due.t===at.t) return; offer('due',{text:'Пора повторить: '+low(d.due.title)+', 3 минуты.', go:d.due}); }); }

/* ── память: страница РК3 — обо всём, страница ДЗ — об этом ДЗ ── */
function hubAt(){ var h=location.hash, m=/^#\/((?:ng|ig)\d)$/.exec(h); return m?{d:m[1], sel:'#view .dzp-sec:last-of-type'}:h==='#/ng/rk3'?{d:'', sel:'#view .rkq-hero'}:null; }
function hub(){ var a=hubAt(); hubD=null; if(!a) return; M().today(a.d).then(function(d){ var b=hubAt(); if(!d||!d.ok||!b||b.d!==a.d) return; d.d=a.d; hubD=d; hubDraw(); if(!MO&&window.MutationObserver){ MO=new MutationObserver(sync); MO.observe(q('#view')||document.body,{childList:true,subtree:true}); } }); }
function hubDraw(){ var a=hubAt(); if(!a||a.d!==hubD.d){ hubD=null; if(!U&&MO){ MO.disconnect(); MO=null; } return; } var h=q(a.sel); if(!h||q('.agh-m')) return;
  var d=hubD, x=d.due||d.first, e=document.createElement('section'), t='', s=''; e.className='agh agh-m'; e.setAttribute('aria-label','Мармелад помнит');
  if(!d.n){ if(!x) return; t='Начни с одного шага'; s='<p class="agh-q">'+esc(x.title)+'</p><p>Построй сам и сверь. Дальше напомню, что и когда повторить.</p>'; }
  else { t=d.due?'Сегодня повторить':'Сегодня повторять нечего';
    s=(d.due?'<p class="agh-q">'+esc(d.due.title)+'</p>':d.soon?'<p>Следующее — '+inDays(d.soon.days)+(d.good.length===1&&d.good[0]===d.soon.title?'':': '+esc(low(d.soon.title)))+'.</p>':'')+(d.good.length?'<p class="agh-g">Получается: '+esc(d.good.map(function(g,i){ return i?low(g):g; }).join(', '))+'</p>':''); }
  e.innerHTML='<div class="agh-h">'+star(18)+'<b>'+t+'</b></div>'+s+(x?'<div class="agh-f">'+btn('due',d.due?'Повторить один шаг · 3 минуты':'Построить · 3 минуты','pri')+'</div>':''); h.insertAdjacentElement('afterend',e); }

/* ── нажатия ── */
document.addEventListener('click',function(e){ var b=e.target&&e.target.closest?e.target.closest('[data-agh]'):null;
  if(!b){ hintClick(e); return; } e.preventDefault(); e.stopPropagation(); if(busy) return; var a=b.dataset.agh, u=U;
  if(a==='due'){ start(hubD.due||hubD.first,'due'); return; } if(!u) return;
  if(a==='no'){ if(u.like) put(LK,null,sessionStorage); if(u.mo){ refuse(); tell('no',u.mo); } W=null; show(null); return; }
  if(a==='go'){ agreed(); tell('go',u.mo); if(u.mo==='due') start(u.go,'due'); else if(u.mo==='like') start(u.go,'like'); else if(u.mo==='error') walk(u.w); else hint(P.k,1); return; }
  if(a==='w1'||a==='w0'){ walkPick(a==='w1'); return; } if(a==='l1'||a==='l0'){ likePick(a==='l1'); return; }
  if(a==='back') likeBack(); else if(a==='ok') show(null); else if(a==='like') like(); else if(/^r[123]$/.test(a)) hint(u.k,+a.slice(1),u.fail); },true);
/* подсказка страницы во второй раз на том же шаге */
var hk='', hn=0;
function hintClick(e){ var b=P&&e.target&&e.target.closest?e.target.closest('[data-shint],[data-shint2],[data-rk3t="hint"]'):null; if(!b) return; var k=P.t+':'+P.seed+':'+P.k; if(hk!==k){ hk=k; hn=0; } hn++; if(hn===2) setTimeout(function(){ offer('hint'); },0); }

/* ── сигналы затруднения: ввод только отмечает время, проверяет один отложенный вызов ── */
['pointerdown','keydown','wheel','touchmove'].forEach(function(n){ document.addEventListener(n,function(){ last=Date.now(); },{passive:true, capture:true}); });
function arm(ms){ clearTimeout(tPause); if(!P) return; tPause=setTimeout(function(){ if(!P||document.hidden) return; var d=Date.now()-last; if(d<PAUSE-50){ arm(PAUSE-d); return; } if(!over()||P.mode==='watch') offer('pause'); },ms); }
document.addEventListener('visibilitychange',function(){ if(document.hidden){ hidAt=Date.now(); clearTimeout(tPause); } else { if(hidAt) hidMs+=Date.now()-hidAt; hidAt=0; last=Date.now(); arm(PAUSE); } });
function where(p){ clearTimeout(tBack); var o=P, same=o&&p&&o.t===p.t&&o.seed===p.seed;
  if(!p){ P=null; clearTimeout(tPause); W=null; if(U) show(null); return; }
  if(same&&o.k!==p.k) try{ M().vis(o,Math.max(0,Date.now()-stepAt-hidMs),'leave'); M().step(p,o.k); }catch(e){}
  var t0=stepAt+hidMs; P=p; stepAt=last=Date.now(); hidMs=0;
  if(same&&o.k!==p.k) dwell[o.k]=(dwell[o.k]||0)+Math.max(0,Date.now()-t0);
  if(!same){ visits={}; dwell={}; helpK=-1; fin=0; helped=0; W=null; if(U&&!U.like) show(null); }
  if(likeOn()){ if(U.ph===1) likeTick(); return; }
  if(U&&!U.like&&!(nav!=null||(U.card&&U.k===p.k))){ if(U.mo&&o.k!==p.k) ignored(); if(!W&&!(same&&o.k===p.k)) show(null); }
  var back=same&&p.k<o.k; visits[p.k]=(visits[p.k]||0)+1; arm(PAUSE);
  if(back&&visits[p.k]>=2&&nav==null) tBack=setTimeout(function(){ if(P===p&&!document.hidden) offer('back'); },BACK);
  if(!same) due(); else if(o.k<p.k) finished(); }
function outcome(r){ if(!P||r.t!==P.t) return; fin=1; if(U&&U.like) return; if(!r.ok) wrong(); else if(helped) near([helpK>=0?helpK:P.k]); }

window.AGH={on:function(type,x,c){ C=c||C; if(type==='where') where(x); else if(type==='res') outcome(x); else if(type==='offer'){ if(x&&x.mo==='stuck') offer('stuck'); } else if(type==='hub') hub(); },
  _:{mem:mem, ui:function(){ return U; }, PAUSE:PAUSE, BACK:BACK, GAP:GAP}};
})();
