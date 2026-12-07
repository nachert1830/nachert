/* ═══ Мармелад · модель знаний студента (MASTERY) и замер «чтение эпюра» ═══
   Исследования 2025–2026: специальные модели учёта знаний точнее и стабильнее языковых (EDM 2026, arXiv 2512.23036) — поэтому
   владение навыком считает не модель, а байесовский учёт (BKT, Corbett & Anderson) с кривой забывания:
     после ответа  p ← P(знает | ответ), затем p ← p + (1 − p)·T   (угадать G = 0,2, ошибиться зная S = 0,1, научиться T = 0,15);
     при чтении    p_сейчас = p₀ + (p − p₀)·e^(−Δдней/τ), τ = 4·2^серия дней — чем дольше серия успехов, тем медленнее забывается.
   Наблюдения (только этот браузер, localStorage mm_mastery, без имени): ответы уровней подготовки (prep_answer), карточки защиты и
   «проверь себя» (STUDENT.grade), «Проверь меня» Мармелада (знал / не знал), замер «чтение эпюра».
   Замер — 8 задач из NachertBench (tools/nbench, картинки эпюров, ответы вычислены ядром): первый замер и каждый следующий
   сохраняются, Мармелад показывает прирост — так видно, учится ли студент, а не только сколько ответов он посмотрел.
   MASTERY.observe(навык, верно, {label, href}) · p(навык) · plan(n) · report() · test() — открыть замер · tests() — история */
(function(){
'use strict';
var K='mm_mastery', P0=0.2, T=0.15, S=0.1, G=0.2, DAY=864e5;
var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};
var get=function(){ try{ var o=JSON.parse(localStorage.getItem(K)||'null'); if(o&&o.v===1) return o; }catch(e){} return {v:1,sk:{},tests:[]}; };
var save=function(o){ try{ localStorage.setItem(K,JSON.stringify(o)); }catch(e){} };
function now(x){ var p=x.p, d=(Date.now()-(x.t||Date.now()))/DAY, tau=4*Math.pow(2,Math.min(x.streak||0,4)); return P0+(p-P0)*Math.exp(-d/tau); }
function observe(id,ok,meta){ if(!id) return; var o=get(), x=o.sk[id]||{p:P0,n:0,ok:0,streak:0}; meta=meta||{};
  var p=now(x), post=ok?p*(1-S)/(p*(1-S)+(1-p)*G):p*S/(p*S+(1-p)*(1-G)); x.p=post+(1-post)*T; x.n++; if(ok){ x.ok++; x.streak=(x.streak||0)+1; } else x.streak=0; x.t=Date.now();
  if(meta.label) x.label=String(meta.label).slice(0,90); if(meta.href) x.href=meta.href; o.sk[id]=x; save(o);
  try{ document.dispatchEvent(new CustomEvent('mastery',{detail:{id:id,p:x.p}})); }catch(e){} return x.p; }
function pOf(id){ var x=get().sk[id]; return x?now(x):P0; }
function skills(){ var o=get(); return Object.keys(o.sk).map(function(id){ var x=o.sk[id]; return {id:id,p:now(x),n:x.n,ok:x.ok,label:x.label||id,href:x.href||null,t:x.t}; }); }
/* план: самые слабые из начатых (владение < 85 %), сначала те, что давно не повторялись */
function plan(n){ return skills().filter(function(s){return s.p<0.85;}).sort(function(a,b){return a.p-b.p||a.t-b.t;}).slice(0,n||3); }
function report(){ var L=skills(); if(!L.length) return null; var good=L.filter(function(s){return s.p>=0.85;}), weak=plan(3), T_=get().tests;
  return {n:L.length,good:good.length,weak:weak,avg:L.reduce(function(s,x){return s+x.p;},0)/L.length,tests:T_}; }

/* ── наблюдения со всего сайта ── */
(function hook(){ var wrap=function(){ if(window.TRACK&&window.TRACK.__mm) return; var orig=window.TRACK;
  window.TRACK=function(name,o){ try{ o=o||{};
      if(name==='prep_answer'&&o.ok!=null){ var plan_=o.plan, lv=o.lv, sk=null; try{ sk=window.PREP&&PREP.PLANS&&PREP.PLANS[plan_]&&PREP.PLANS[plan_].skills[lv-1]; }catch(e){}
        if(plan_) observe('prep:'+plan_+':'+lv,!!o.ok,{label:sk&&sk.t||('Подготовка '+plan_+', уровень '+lv),href:'#/prep/'+plan_});
        else if(o.topic) observe('topic:'+o.topic,!!o.ok,{label:'Тема '+o.topic}); } }catch(e){}
    if(typeof orig==='function') return orig.apply(this,arguments); }; window.TRACK.__mm=1; };
  /* TRACK сайта может появиться позже нас — оборачиваем, как только появится или сменится */
  wrap(); var w=0, wi=setInterval(function(){ wrap(); if(++w>40) clearInterval(wi); },250);
  var tries=0, t=setInterval(function(){ tries++; if(window.STUDENT&&STUDENT.grade&&!STUDENT.grade.__mm){ var g=STUDENT.grade; STUDENT.grade=function(id,knew){ try{ var r=(STUDENT.cards&&STUDENT.cards()||{})[id]; observe('card:'+id,!!knew,{label:r&&r.q||'Карточка повторения'}); }catch(e){} return g.apply(this,arguments); }; STUDENT.grade.__mm=1; clearInterval(t); } if(tries>40) clearInterval(t); },250); })();

/* ═══ замер «чтение эпюра» ═══ */
var FAM={'i-line':'положение прямой','i-2lines':'взаимное положение прямых','i-plane':'положение плоскости','i-visible':'видимость (конкурирующие точки)','i-conic':'тип сечения конуса','i-quarter':'четверть точки'};
var BENCH=null, base=(function(){ try{ return new URL('../../tools/nbench/',document.currentScript.src).href; }catch(e){ return '../tools/nbench/'; } })();
function load(){ return BENCH?Promise.resolve(BENCH):fetch(base+'nachertbench.json',{cache:'force-cache'}).then(function(r){return r.json();}).then(function(j){ BENCH=j; return j; }); }
function pickItems(j,n){ var by={}; j.items.filter(function(x){return x.kind==='image';}).forEach(function(x){ (by[x.fam]=by[x.fam]||[]).push(x); });
  var fams=Object.keys(by), out=[]; for(var i=0;out.length<n;i++){ var L=by[fams[i%fams.length]]; out.push(L.splice(Math.floor(Math.random()*L.length),1)[0]); } return out; }
var EL=null;
function closeTest(){ if(EL){ EL.remove(); EL=null; document.removeEventListener('keydown',key); } }
function key(e){ if(e.key==='Escape') closeTest(); }
function test(n){ n=n||8; closeTest(); EL=document.createElement('div'); EL.className='mm-stage mm-quiz'; EL.setAttribute('role','dialog'); EL.setAttribute('aria-label','Замер: чтение эпюра');
  EL.innerHTML='<div class="stg-box"><div class="stg-top"><div class="stg-tt"><b>Замер: чтение эпюра</b><span>8 задач · ответы посчитаны ядром сайта</span></div><button type="button" class="stg-x" aria-label="Закрыть">✕</button></div><div class="mq-body"><p>Загружаю задачи…</p></div></div>';
  document.body.appendChild(EL); EL.querySelector('.stg-x').onclick=closeTest; EL.addEventListener('click',function(e){ if(e.target===EL) closeTest(); }); document.addEventListener('keydown',key);
  var body=EL.querySelector('.mq-body');
  load().then(function(j){ var L=pickItems(j,n), i=0, score=0, fam={};
    var show=function(){ if(!EL) return; if(i>=L.length) return finish(); var it=L[i];
      body.innerHTML='<div class="mq-k">Задача '+(i+1)+' из '+L.length+' · '+esc(FAM[it.fam]||'')+'</div><p class="mq-q">'+esc(it.q)+'</p><img class="mq-img" alt="Эпюр к задаче" src="'+esc(base+it.image)+'"><div class="mq-opt">'+
        it.answer.options.map(function(o,k){return '<button type="button" data-k="'+k+'">'+esc(o)+'</button>';}).join('')+'</div>';
      body.querySelectorAll('[data-k]').forEach(function(b){ b.onclick=function(){ var o=it.answer.options[+b.dataset.k], ok=o===it.answer.value; if(ok) score++;
        fam[it.fam]=fam[it.fam]||[0,0]; fam[it.fam][1]++; if(ok) fam[it.fam][0]++;
        observe('epure:'+it.fam,ok,{label:'Чтение эпюра: '+(FAM[it.fam]||it.fam)});
        body.querySelectorAll('[data-k]').forEach(function(x){ x.disabled=true; if(it.answer.options[+x.dataset.k]===it.answer.value) x.classList.add('ok'); else if(x===b) x.classList.add('no'); });
        body.insertAdjacentHTML('beforeend','<p class="mq-r '+(ok?'ok':'no')+'">'+(ok?'Верно.':'Нет: '+esc(it.answer.value)+'.')+'</p><button type="button" class="pri mq-next">'+(i+1<L.length?'Дальше':'Итог')+'</button>');
        body.querySelector('.mq-next').onclick=function(){ i++; show(); }; }; }); };
    var finish=function(){ var o=get(), first=o.tests[0], prev=o.tests[o.tests.length-1]; o.tests.push({t:Date.now(),score:score,n:L.length}); o.tests=o.tests.slice(-30); save(o);
      try{ window.TRACK&&TRACK('mm_measure',{score:score,n:L.length,k:o.tests.length}); }catch(e){}
      var d=first?score-first.score:null;
      body.innerHTML='<p class="mq-big">'+score+' из '+L.length+'</p>'+(first&&o.tests.length>1?'<p>Первый замер — '+first.score+' из '+first.n+'; '+(d>0?'прирост <b>+'+d+'</b>. Это и есть результат учёбы.':d===0?'пока без изменений — подготовка ещё впереди.':'сейчас ниже — бывает; повтори слабые навыки ниже.')+'</p>':'<p>Это твой первый замер. Пройди подготовку и повтори замер — увидишь прирост.</p>')+
        '<ul class="mq-fam">'+Object.keys(fam).map(function(f){return '<li>'+esc(FAM[f]||f)+': '+fam[f][0]+' / '+fam[f][1]+'</li>';}).join('')+'</ul><button type="button" class="pri mq-close">Готово</button>';
      body.querySelector('.mq-close').onclick=closeTest; };
    show(); }).catch(function(){ body.innerHTML='<p>Не загрузились задачи замера — нужна сеть.</p>'; }); }

window.MASTERY={observe:observe,p:pOf,skills:skills,plan:plan,report:report,test:test,close:closeTest,tests:function(){return get().tests;},_reset:function(){ save({v:1,sk:{},tests:[]}); }};
})();
