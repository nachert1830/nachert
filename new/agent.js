/* Мармелад на главной (копия /new/): желе + строка вопроса. Строка — поиск сайта (SEARCH): номер задачи, вариант, ДЗ, тема.
   Сверху Мармелад отвечает сам, тем же движком, что у чертежа (brain.js): вариант ДЗ — карточка с «Открыть разбор»,
   номер задачи — «Открыть задачу №…», термин — словарь GLOSS, общий вопрос — заготовки luka-lib.json. Под ответом — источники.
   Желе слушает, пока печатаешь, думает, радуется, когда нашёл, и грустит, когда нет.
   AGENT.bind({jelly, say, input, res, chips}) — вызывает главная (viewHome). AGENT.answer(текст) → ответ | null. */
(function(){
'use strict';
var B=function(){return window.BRAIN;};
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
/* ответ — движок сценариев (new/mm/engine.js): действия сайта, построения в 3D и на эпюре, вся теория; без него — BRAIN */
function answer(q){try{if(window.MM) return MM.ask(q,{where:'home'});}catch(e){}return B()?B().answer(q):null;}
/* источники кнопками: ведут на шаг, задачу, разбор; словарь и заготовка — подписью */
function srcHTML(S){if(!S||!S.length) return '';
  return '<div class="mm-src" aria-label="Источники"><span>✓ сверено:</span>'+S.slice(0,3).map(function(s){return s.href?'<a href="'+esc(s.href)+'">'+esc(s.label)+'</a>':'<i>'+esc(s.label)+'</i>';}).join('')+'</div>';}

function bind(o){
  var J=o.jelly, say=o.say, api=o.input, t=0, lastLen=0, last='', seq=0, D=null;
  /* 02.12: у каждого набранного вопроса свой ход (new/mm/dialog.js) — поздний ответ старшей модели на старый текст не затрёт новый */
  function onTurn(tn){ if(!D||D.cur!==tn) return; if(tn.state==='thinking'){ say.innerHTML='<b>'+esc(tn.q)+'</b><p class="mm-hide">Думаю…</p>'; say.hidden=false; if(J) J.mood('think'); }
    else if(tn.state==='streaming'){ say.innerHTML='<b>Ответ</b><p>'+esc(tn.text)+'</p>'; say.hidden=false; }
    else if(tn.state==='done'){ show(tn.a); if(J&&tn.a&&tn.a.via!=='none'){J.mood('happy',1400);J.talk(1.2);} } }
  if(window.MMD) D=MMD.create({where:'home',render:onTurn,noAuto:true});
  function show(a){if(!a){say.hidden=true;say.innerHTML='';return;}
    if(window.MM&&a.via){say.innerHTML='<b>'+esc(a.t)+'</b>'+MM.html(a)+srcHTML(a.sources);var my=seq;MM.bind(say,a,D?D.cb:function(x,qq){if(my!==seq) return;show(x||MM.unknown(qq));if(J&&x&&x.via!=='none'){J.mood('happy',1400);J.talk(1.2);}});
      say.hidden=false;say.classList.remove('in');void say.offsetWidth;say.classList.add('in');return;}
    say.innerHTML='<b>'+esc(a.t)+'</b>'+(a.d?'<p>'+a.d+'</p>':'')+
      (a.actions&&a.actions.length?'<div class="mm-act">'+a.actions.map(function(x){return '<a class="'+(x.pri?'pri':'')+'" href="'+esc(x.href)+'">'+esc(x.label)+(x.pri?' →':'')+'</a>';}).join('')+'</div>':'')+srcHTML(a.sources);
    say.hidden=false;say.classList.remove('in');void say.offsetWidth;say.classList.add('in');}
  function react(){var q=api.val().trim(); seq++; if(D) D.abort();
    if(!q){show(null);if(J) J.mood('idle');return;}
    var a=answer(q), hits=o.res&&o.res()?o.res().querySelectorAll('a.sr-it').length:0;
    if(J&&q.length>=3) J.mood('think');
    /* сам не знаю — предложить старшую модель (только для фразы, не для обрывка слова) */
    if(!a&&window.MM&&q.split(/\s+/).length>=3&&q.length>=12&&!hits) a=MM.unknown(q);
    /* 02.12: ответ сразу (было +320 мс «подумать» после 450 мс паузы ввода) */
    show(a);
    if(a&&q!==last&&B()){B().remember(q,(a.t||'')+'. '+(a.d||''),'home');last=q;}
    if(!J) return;
    if(a&&a.via!=='none'){J.mood('happy',1400);J.talk(1.2);} else if(hits) J.mood('happy',1200); else if(q.length>=4) J.mood('sad',1600); else J.mood('listen');}
  api.input.addEventListener('input',function(){var n=api.val().length;
    if(J){J.mood('listen');J.poke(n>lastLen?0.35:0.2,Math.PI/2);}lastLen=n;
    clearTimeout(t);t=setTimeout(react,180);});
  api.input.addEventListener('focus',function(){if(J&&!api.val()) J.mood('listen');});
  api.input.addEventListener('blur',function(){if(J&&!api.val()) J.mood('idle');});
  /* память: где студент застрял у чертежа — первой подсказкой «Вернуться» */
  try{var st=null&&B()&&B().lastStuck();if(st&&st.h&&o.chips&&Date.now()-st.t<14*864e5){var a=document.createElement('a');a.className='mm-back';a.href=st.h;
    /* через день — «Повторить» (интервальное повторение, docs/learning-methods.md) */
    var day=Date.now()-st.t>20*3600e3;a.innerHTML='<span>'+(day?'Повторить':'Вернуться')+'</span> '+esc(st.l||st.src);if(day) a.classList.add('rep');
    o.chips.insertBefore(a,o.chips.firstChild);}}catch(e){}
  /* инициатива: одна реплика по картине студента (new/student.js) — ДЗ скоро, глав прочитано, где застрял; с кнопками; закрывается
     до завтра (localStorage mm_hi). Без картины — молчит. */
  function hello(){ try{ if(api.val().trim()||!window.STUDENT||/[?&]warm=1/.test(location.search)) return; var g=STUDENT.greet(), dd=STUDENT._day();
      var off=+(localStorage.getItem('mm_hi')||0); if(!g||off===dd) return;
      say.innerHTML='<div class="mm-hi"><button type="button" class="mm-x" aria-label="Закрыть до завтра">×</button><b>Привет!</b><p>'+esc(g.text)+'</p>'+
        (g.actions.length?'<div class="mm-act">'+g.actions.map(function(x,i){ return x.href?'<a class="'+(i?'':'pri')+'" href="'+esc(x.href)+'">'+esc(x.label)+(i?'':' →')+'</a>':'<a class="'+(i?'':'pri')+'" href="#" data-hi="'+i+'">'+esc(x.label)+(i?'':' →')+'</a>'; }).join('')+'</div>':'')+
        srcHTML([{label:'твой прогресс в этом браузере'}])+'</div>';
      say.hidden=false; say.classList.remove('in'); void say.offsetWidth; say.classList.add('in');
      say.querySelector('.mm-x').onclick=function(){ try{ localStorage.setItem('mm_hi',String(dd)); }catch(e){} show(null); };
      say.querySelectorAll('[data-hi]').forEach(function(a){ a.onclick=function(e){ e.preventDefault(); var x=g.actions[+a.dataset.hi]; if(x&&x.act==='review'&&window.GUIDE) GUIDE.review(); }; });
      if(J){ J.mood('happy',1400); J.talk(1.4); } }catch(e){} }
  /* копия (01.12, ночь): приветствие-инициатива и «Вернуться: застрял…» на главной выключены (решение автора) */
  /* заготовки грузятся асинхронно — если вопрос уже введён, ответить, когда загрузятся */
  if(B()) B().ready.then(function(){if(api.val().trim()) react();});
  return {react:react};
}
window.AGENT={answer:answer,bind:bind};
})();
