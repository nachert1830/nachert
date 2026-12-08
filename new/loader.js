/* ═══ LDR — экран загрузки «Чертёжник» (07.12.2026) ═══
   Вместо серой карточки и крутилки — маленький эпюр, который чертится на глазах: ось x₁₂ → линии связи → две проекции
   треугольника → красная точка-ответ. Это то, что студент делает на листе, поэтому даже короткий показ уместен.
   Правила, чтобы не бесило:
   · появляется только если ждать дольше 300 мс (задержка — в CSS: короткая загрузка не видна вообще, ни одного кадра);
   · если уже появился — держится не меньше 450 мс (не мигает «показался-пропал»);
   · ждать дольше 2,5 с — под рисунком по очереди факты курса (ожидание учит, а не раздражает);
   · prefers-reduced-motion — рисунок сразу целиком, без анимации.
   API:  LDR.html(title, sub)        → разметка (для вставки в innerHTML, например пока считает сервер)
         LDR.mount(host, title, sub) → {done(), p(k,N)}  поверх контейнера; done() убирает с учётом правил выше
         LDR.wrap(promise, host, title) → тот же promise; экран — пока он не завершится */
(function(){
'use strict';
var SHOW=300, MINV=450;
var FACTS=[
  'Линия связи всегда перпендикулярна оси проекций',
  'Горизонталь на фронтальной проекции параллельна оси x',
  'Натуральная величина отрезка — гипотенуза: катет — проекция, второй — разность высот',
  'Прямая ⟂ плоскости: её проекции ⟂ горизонтали и фронтали плоскости',
  'Точка на поверхности — через линию на этой поверхности',
  'Замена плоскостей: новая ось — параллельно тому, что хочешь увидеть в натуре',
  'Конкурирующие точки решают видимость: видна та, что ближе к наблюдателю',
  'Ошибиться на построении — нормально: так мозг запоминает лучше, чем от готового ответа'
];
function svg(){
  return '<svg class="ldr-svg" viewBox="0 0 120 84" aria-hidden="true" focusable="false">'+
    '<line class="ldr-ax" pathLength="1" x1="4" y1="42" x2="116" y2="42"/>'+
    '<text class="ldr-x" x="110" y="38">x</text>'+
    '<line class="ldr-ln l1" pathLength="1" x1="22" y1="30" x2="22" y2="56"/>'+
    '<line class="ldr-ln l2" pathLength="1" x1="58" y1="10" x2="58" y2="76"/>'+
    '<line class="ldr-ln l3" pathLength="1" x1="98" y1="24" x2="98" y2="62"/>'+
    '<path class="ldr-tr f" pathLength="1" d="M22 30 L58 10 L98 24 Z"/>'+
    '<path class="ldr-tr h" pathLength="1" d="M22 56 L58 76 L98 62 Z"/>'+
    '<circle class="ldr-k" cx="66" cy="20" r="3.2"/><circle class="ldr-k k2" cx="66" cy="66" r="3.2"/>'+
  '</svg>';
}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
/* 08.12, просьба владельца: без деталей — просто зелёный круг; текст только для экранного диктора */
function html(title,sub){
  return '<div class="ldr" role="status" aria-live="polite" aria-label="'+esc(title||'Загрузка')+'"><div class="ldr-c"><span class="ldr-ring" aria-hidden="true"></span><span class="ldr-bar" hidden><i></i></span></div></div>';
}
/* факты под рисунком при долгом ожидании */
function tips(el){
  var s=el.querySelector('.ldr-s'); if(!s) return function(){};
  var base=s.textContent, i=Math.floor(Math.random()*FACTS.length), t2=0;
  var t1=setTimeout(function(){ if(!el.isConnected) return; s.classList.add('tip'); s.textContent=''; s.dataset.tip=FACTS[i];
    t2=setInterval(function(){ if(!el.isConnected){ clearInterval(t2); return; } i=(i+1)%FACTS.length; s.classList.remove('sw'); void s.offsetWidth; s.classList.add('sw'); s.dataset.tip=FACTS[i]; },3200); },2500+(base?1500:0));
  return function(){ clearTimeout(t1); clearInterval(t2); };
}
function mount(host,title,sub){
  if(!host) return {done:function(){},p:function(){}};
  var w=document.createElement('div'); w.innerHTML=html(title,sub); var el=w.firstChild; el.classList.add('ldr-over');
  if(getComputedStyle(host).position==='static') host.style.position='relative';
  host.appendChild(el); var t0=performance.now(), stop=tips(el), bar=el.querySelector('.ldr-bar i'), gone=false;
  return {
    p:function(k,N){ if(bar){ el.classList.add('ldr-det'); bar.style.transform='scaleX('+Math.max(.04,Math.min(1,k/N)).toFixed(3)+')'; } },
    done:function(){ if(gone) return; gone=true; stop(); var dt=performance.now()-t0;
      /* не появлялся (быстрее 300 мс) — убрать сразу; появился — показать хотя бы MINV */
      var wait=dt<SHOW?0:Math.max(0,SHOW+MINV-dt);
      setTimeout(function(){ el.classList.add('out'); setTimeout(function(){ el.remove(); },200); },wait); }
  };
}
function wrap(pr,host,title,sub){ var l=mount(host,title,sub); return Promise.resolve(pr).then(function(v){ l.done(); return v; },function(e){ l.done(); throw e; }); }
window.LDR={html:html,mount:mount,wrap:wrap,svg:svg,FACTS:FACTS};
/* элементы .ldr, вставленные разметкой (LDR.html), тоже получают факты при долгом ожидании.
   Раз в 0,7 с — дешёвый поиск по классу (MutationObserver на всё дерево дорог при перерисовке чертежей) */
setInterval(function(){ var l=document.getElementsByClassName('ldr'); for(var k=0;k<l.length;k++){ var x=l[k]; if(!x._tips&&!x.classList.contains('ldr-over')){ x._tips=1; tips(x); } } },700);
})();

/* ═══ VVFIX — нижняя панель на iPhone (07.12.2026) ═══
   Safari iOS 26: когда тулбар браузера сворачивается, элементы с position:fixed; bottom:0 остаются там, где тулбар был,
   и под нижней панелью сайта появляется пустая полоса (WebKit bug 235888, Apple Developer Forums 800125, 801028).
   Видимая область (visualViewport) в этот момент длиннее «раскладочной» (innerHeight) — сдвигаем панель вниз ровно
   на разницу (--vvb). Клавиатура (видимая область короче) панель не двигает. Второй вариант того же бага: после закрытия
   клавиатуры visualViewport.offsetTop не сбрасывается — «пинаем» прокрутку на месте, Safari пересчитывает. */
(function(){
  var vv=window.visualViewport, root=document.documentElement, last=-1;
  if(!vv) return;
  function upd(){ var below=Math.round(vv.height+vv.offsetTop-window.innerHeight);
    var v=below>0&&below<160?below:0; if(v!==last){ last=v; root.style.setProperty('--vvb',v+'px'); } }
  vv.addEventListener('resize',upd); vv.addEventListener('scroll',upd); window.addEventListener('scroll',upd,{passive:true});
  window.addEventListener('hashchange',function(){ setTimeout(upd,50); setTimeout(upd,400); });
  document.addEventListener('focusout',function(e){ var t=e.target; if(!t||!/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    setTimeout(function(){ if(vv.offsetTop>0&&!/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||'')) window.scrollTo(window.scrollX,window.scrollY); upd(); },120); });
  upd();
})();

/* ═══ PII в браузере (07.12.2026): вопрос наставнику обезличивается ещё на телефоне — имя, группа, почта, телефон не
   покидают устройство (new/pii.js; сервер делает то же самое второй раз — server/lib/pii.js). Поэтому согласие на
   отправку вопроса модели больше не спрашивается: персональных данных в нём нет. */
(function(){
  if(!window.fetch) return; var F=window.fetch, AI=/\/api\/(mm\/ask|rk3\/ask|tutor\/chat)(\?|$)/;
  window.fetch=function(u,o){ try{ var url=typeof u==='string'?u:(u&&u.url)||'';
    if(window.PII&&o&&typeof o.body==='string'&&AI.test(url)&&!/\/rate(\?|$)/.test(url)){ var b=JSON.parse(o.body), ch=0;
      ['q','text'].forEach(function(k){ if(typeof b[k]==='string'){ var s=PII.scrub(b[k]); if(s!==b[k]){ b[k]=s; ch=1; } } });
      if(Array.isArray(b.hist)) b.hist=b.hist.map(function(x){ if(x&&typeof x.q==='string'){ var s=PII.scrub(x.q); if(s!==x.q){ ch=1; x=Object.assign({},x,{q:s}); } } return x; });
      if(ch) o=Object.assign({},o,{body:JSON.stringify(b)}); } }catch(e){}
    return F.apply(this,[u,o]); };
})();
