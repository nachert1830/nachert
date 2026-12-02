/* ═══ Мармелад Pro (docs/PRO.md): страница тарифов #/pro, оплата, статус; «Проверь мой лист» по фото ═══
   PRO.view(v) — страница #/pro (#/pro/paid — возврат с оплаты: проверяем платёж на сервере); PRO.status() → {pro, on} (кэш 5 мин);
   PRO.isPro() — по кэшу; SHEETCHK.open({dz, n}) — фото листа → сжатие → эталон варианта (рисует сайт) → /api/mm/sheet → замечания
   по точкам эталона, кнопка «Показать в 3D» открывает разбор и подсвечивает точки. Доступ решает только сервер. */
(function(){
'use strict';
var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};
var API=function(){return String(self.CLUB_API||'').replace(/\/$/,'');};
var tok=function(){ try{ return JSON.parse(localStorage.getItem('lk_tok'))||localStorage.getItem('lk_tok')||''; }catch(e){ try{ return localStorage.getItem('lk_tok')||''; }catch(_){ return ''; } } };
var SS={get:function(k,d){try{var v=sessionStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}},set:function(k,v){try{sessionStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
function req(m,p,b){ var h={'content-type':'application/json'}, t=tok(); if(t) h.authorization='Bearer '+t;
  return fetch(API()+p,{method:m,headers:h,body:b?JSON.stringify(b):undefined,credentials:'omit'}).then(function(r){ return r.json().catch(function(){return {};}).then(function(j){ if(!r.ok){ var e=new Error(j.error||('Ошибка '+r.status)); e.status=r.status; e.data=j; throw e; } return j; }); }); }
function login(){ try{ localStorage.setItem('lk_ret',JSON.stringify('/new/'+(location.hash||''))); }catch(e){} location.href='../lk/#/login'; }
function status(force){ var c=SS.get('mm_pro',null); if(!force&&c&&Date.now()-c.t<5*60e3) return Promise.resolve(c.v);
  if(!tok()||!API()) return Promise.resolve({pro:null,on:false,guest:true});
  return req('GET','/api/pay/status').then(function(v){ SS.set('mm_pro',{t:Date.now(),v:v}); return v; }).catch(function(e){ return {pro:null,on:false,error:e.message}; }); }
function isPro(){ var c=SS.get('mm_pro',null); return !!(c&&c.v&&c.v.pro); }
var FEAT=[['📷','Проверь мой лист','Сфотографируй свой лист — Помощник сверит его с эталоном твоего варианта и покажет, какая точка не там, прямо в 3D.'],
  ['🧠','Старшая модель без оглядки','300 ответов в день на вопросы, которых нет на сайте (бесплатно — 15). Каждый ответ сверяется с ядром сайта.'],
  ['🎯','Тренажёр на слабые места','Бесконечные задачи ровно на то, где ты проседаешь, с разбором в 3D. Есть и бесплатно — в Pro без ограничений.'],
  ['🎥','Всё, что бесплатно, — тоже здесь','Разборы, 3D с режиссёром, теория, построения по своим данным остаются бесплатными для всех.']];
function view(v,r){ var paid=/^#\/pro\/paid/.test(location.hash);
  v.innerHTML='<section class="pro-pg"><div class="pro-hero"><canvas class="pro-j" aria-hidden="true"></canvas><div><h1>Помощник Pro</h1><p>ИИ-агент, который проверяет твой лист, отвечает на всё по курсу и тренирует слабые места. Не выдумывает: каждое число сверено с ядром сайта.</p></div></div>'+
    '<div class="pro-st" aria-live="polite">'+(paid?'Проверяю оплату…':'')+'</div>'+
    '<ul class="pro-f">'+FEAT.map(function(f){return '<li><i aria-hidden="true">'+f[0]+'</i><b>'+esc(f[1])+'</b><span>'+esc(f[2])+'</span></li>';}).join('')+'</ul>'+
    '<div class="pro-plans"><p>Загружаю тарифы…</p></div>'+
    '<p class="pro-fine">Оплата — через ЮKassa, чек придёт на почту. Подписка не продлевается сама: закончится срок — просто купишь снова, если нужно. Вопросы по оплате — через «Спросить автора».</p></section>';
  try{ if(window.JELLY) JELLY.mount(v.querySelector('.pro-j'),{size:'mini'}); }catch(e){}
  var st=v.querySelector('.pro-st'), box=v.querySelector('.pro-plans');
  var showStatus=function(s){ if(s&&s.pro){ st.innerHTML='<div class="pro-on">✓ Pro активен до <b>'+new Date(s.pro.until).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'})+'</b>. Спасибо!</div>'; }
    else if(paid) st.innerHTML='<div class="pro-wait">Оплата ещё не подтверждена. Если ты только что оплатил — обнови страницу через минуту.</div>'; };
  status(paid).then(function(s){ showStatus(s); if(paid&&!(s&&s.pro)){ var k=0, t=setInterval(function(){ status(true).then(function(x){ if(x&&x.pro||++k>8){ clearInterval(t); showStatus(x); } }); },4000); } });
  var DEF={on:false,plans:[{id:'month',title:'Помощник Pro · месяц',rub:299,days:31},{id:'semester',title:'Помощник Pro · семестр',rub:990,days:150}]};
  var plans=function(j){
    box.innerHTML=(j.plans||[]).map(function(p,i){ var per=Math.round(p.rub/(p.days/30)); return '<div class="pro-plan'+(i===1?' best':'')+'">'+(i===1?'<span class="pro-tag">выгоднее</span>':'')+'<b>'+esc(p.title.replace(/^(Мармелад|Помощник) Pro · /,''))+'</b><div class="pro-price">'+p.rub+' ₽</div><small>'+(p.days>40?'≈ '+per+' ₽ в месяц, '+p.days+' дней':p.days+' дней')+'</small><button type="button" data-plan="'+esc(p.id)+'" class="pri">Оформить</button></div>'; }).join('')+
      (j.on?'':'<p class="pro-wait">Оплата подключается — скоро можно будет оформить.</p>')+
      '<form class="pro-pay" hidden><label>Почта для чека<input type="email" required maxlength="254" autocomplete="email" placeholder="you@mail.ru"></label><button class="pri">Перейти к оплате</button><p class="pro-err" role="alert"></p></form>';
    var form=box.querySelector('.pro-pay'), plan=null;
    box.querySelectorAll('[data-plan]').forEach(function(b){ b.onclick=function(){ if(!tok()) return login(); if(!j.on) return; plan=b.dataset.plan; form.hidden=false; form.querySelector('input').focus(); }; });
    form.onsubmit=function(e){ e.preventDefault(); var err=form.querySelector('.pro-err'); err.textContent=''; var btn=form.querySelector('button'); btn.disabled=true;
      req('POST','/api/pay/create',{plan:plan,email:form.querySelector('input').value.trim()}).then(function(x){ try{ window.TRACK&&TRACK('pro_checkout',{plan:plan}); }catch(_){} location.href=x.url; })
        .catch(function(ex){ btn.disabled=false; if(ex.status===401) return login(); err.textContent=ex.message; }); }; };
  /* тарифы с сервера; нет связи — цены по умолчанию, оплата недоступна */
  fetch(API()+'/api/pay/plans',{credentials:'omit'}).then(function(r){return r.json();}).then(function(j){ plans(j&&j.plans&&j.plans.length?j:DEF); }).catch(function(){ plans(DEF); });
  return 'Помощник Pro'; }

/* ═══ «Проверь мой лист» ═══ */
function shrink(file){ return new Promise(function(ok,no){ if(!/^image\//.test(file.type||'')) return no(new Error('Это не картинка'));
  var url=URL.createObjectURL(file), im=new Image();
  im.onload=function(){ URL.revokeObjectURL(url); var W=im.naturalWidth, H=im.naturalHeight, k=Math.min(1,1600/Math.max(W,H)), cv=document.createElement('canvas'), cx=cv.getContext('2d');
    for(var i=0;i<8;i++){ cv.width=Math.max(1,Math.round(W*k)); cv.height=Math.max(1,Math.round(H*k)); cx.fillStyle='#fff'; cx.fillRect(0,0,cv.width,cv.height); cx.drawImage(im,0,0,cv.width,cv.height);
      for(var q of [.82,.7,.58]){ var d=cv.toDataURL('image/jpeg',q); if(d.length<=1100*1024) return ok(d); } k*=.8; } no(new Error('Фото слишком большое')); };
  im.onerror=function(){ URL.revokeObjectURL(url); no(new Error('Фото не открылось')); }; im.src=url; }); }
/* эталон: начерт — черновик листа (построения в цвете, все подписи), ИГ №4 — вид решения со всеми номерами точек */
function reference(dz,n){ var s, W=900, H=900;
  if(/^ng/.test(dz)){ if(!window.SHEET||!SHEET.ng||!window.DZR) return Promise.reject(new Error('нет эталона')); s=SHEET.ng(DZR.solve(dz,n),DZR.meta(dz,n),'draft').svg; }
  else if(dz==='ig4'&&window.IG4S){ var model=DZR.get('ig4').part(n), PL=IG4S.plan(model), i=PL.ST.findIndex(function(x){return x.id==='aa2';}); if(i<0) i=PL.ST.length-2; s=IG4S.svg(model,PL,i,{hidePast:false,allNums:true}); s=s.replace(/\sclass="[^"]*"/,''); }
  else return Promise.reject(new Error('Проверка листа по фото пока работает в ДЗ по начерту и ИГ №4.'));
  if(!/xmlns=/.test(s)) s=s.replace(/^<svg/,'<svg xmlns="http://www.w3.org/2000/svg"'); var vb=/viewBox="[\d.\s-]*?([\d.]+) ([\d.]+)"/.exec(s); if(vb){ W=+vb[1]; H=+vb[2]; }
  var k=1400/Math.max(W,H), url=URL.createObjectURL(new Blob([s],{type:'image/svg+xml'}));
  return new Promise(function(ok,no){ var im=new Image(); im.onload=function(){ var cv=document.createElement('canvas'); cv.width=Math.round(W*k); cv.height=Math.round(H*k); var cx=cv.getContext('2d'); cx.fillStyle='#fff'; cx.fillRect(0,0,cv.width,cv.height); cx.drawImage(im,0,0,cv.width,cv.height); URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg',.8)); };
    im.onerror=function(){ URL.revokeObjectURL(url); no(new Error('эталон не нарисовался')); }; im.src=url; }); }
/* где студент: вариант на экране, иначе последний открытый (sessionStorage mm_lastvar) */
function here(){ var m=/^#\/((?:ng|ig)\d)\/(\d{1,2})(?:\/|$)/.exec(location.hash||''); if(m) return {dz:m[1],n:+m[2]}; return SS.get('mm_lastvar',null); }
window.addEventListener('hashchange',function(){ var m=/^#\/((?:ng|ig)\d)\/(\d{1,2})(?:\/|$)/.exec(location.hash||''); if(m) SS.set('mm_lastvar',{dz:m[1],n:+m[2]}); });
var EL=null; function close(){ if(EL){ EL.remove(); EL=null; } }
function open(o){ o=o||here(); close(); EL=document.createElement('div'); EL.className='mm-stage mm-quiz'; EL.setAttribute('role','dialog'); EL.setAttribute('aria-label','Проверь мой лист');
  EL.innerHTML='<div class="stg-box"><div class="stg-top"><div class="stg-tt"><b>Проверь мой лист</b><span>'+(o?esc((/^ng/.test(o.dz)?'Начерт':'ИГ')+' · ДЗ №'+o.dz.slice(2)+', вариант '+o.n):'')+'</span></div><button type="button" class="stg-x" aria-label="Закрыть">✕</button></div><div class="mq-body"></div></div>';
  document.body.appendChild(EL); EL.querySelector('.stg-x').onclick=close; EL.addEventListener('click',function(e){ if(e.target===EL) close(); });
  var body=EL.querySelector('.mq-body');
  if(!o){ body.innerHTML='<p>Открой свой вариант ДЗ — и я сверю фото листа с его эталоном.</p><a class="pri mq-close" href="#/dz">К заданиям</a>'; body.querySelector('a').onclick=close; return; }
  if(!tok()){ body.innerHTML='<p>Проверка листа — для вошедших: так я помню твои проверки, а фото уходит только с твоего согласия.</p><button type="button" class="pri mq-close">Войти</button>'; body.querySelector('button').onclick=login; return; }
  body.innerHTML='<p>Сфотографируй лист целиком, сверху, при хорошем свете. Я сравню его с эталоном варианта '+o.n+' и назову точки, которые стоят не там.</p>'+
    '<label class="pri mq-close mq-file">📷 Сфотографировать или выбрать<input type="file" accept="image/*" capture="environment" hidden></label><p class="mq-fine">Фото смотрит зарубежная модель (Claude) — без имени и других данных о тебе.'+(isPro()?'':' Первая проверка бесплатно, дальше — в Помощник Pro.')+'</p>';
  body.querySelector('input').onchange=function(e){ var f=e.target.files&&e.target.files[0]; if(!f) return; body.innerHTML='<p class="mq-big">…</p><p>Сжимаю фото, рисую эталон и сверяю. Это займёт до 30 секунд.</p>';
    Promise.all([shrink(f),reference(o.dz,o.n)]).then(function(x){ return req('POST','/api/mm/sheet',{dz:o.dz,n:o.n,photo:x[0],ref:x[1]}); }).then(function(r){
      try{ window.TRACK&&TRACK('mm_sheet',{dz:o.dz,found:r.findings.length,pro:r.pro?1:0}); window.MASTERY&&MASTERY.observe('sheet:'+o.dz,!r.findings.length,{label:'Лист ДЗ №'+o.dz.slice(2)+' без ошибок',href:'#/'+o.dz+'/'+o.n}); }catch(_){}
      if(!r.readable){ body.innerHTML='<p>Не разобрал фото. Сними лист целиком, сверху, без бликов — и попробуй ещё раз.</p><button type="button" class="pri mq-close">Ещё раз</button>'; body.querySelector('button').onclick=function(){ open(o); }; return; }
      var pts=r.findings.map(function(f){return f.point;}).filter(function(p){return p!=null;});
      body.innerHTML=(r.findings.length?'<p class="mq-big">'+r.findings.length+' '+(r.findings.length===1?'замечание':r.findings.length<5?'замечания':'замечаний')+'</p><ol class="mq-fam">'+r.findings.map(function(f){return '<li>'+(f.point!=null?'<b>'+esc(f.point)+'</b> — ':'')+esc(f.problem)+'</li>';}).join('')+'</ol>':'<p class="mq-big">✓ Расхождений с эталоном не вижу</p>')+
        (r.overall?'<p>'+esc(r.overall)+'</p>':'')+'<p class="mq-fine">Сверено с эталоном варианта: точки — только те, что есть в решении. Проверь сам — модель зрения может ошибиться на нечётком фото.</p>'+
        (pts.length?'<button type="button" class="pri mq-close" data-3d>Показать эти точки в 3D</button>':'')+(r.trialUsed?'<p class="mq-fine">Это была пробная проверка. Дальше — <a href="#/pro">Помощник Pro</a>.</p>':'');
      var b3=body.querySelector('[data-3d]'); if(b3) b3.onclick=function(){ SS.set('mm_go',{h:'#/'+o.dz+'/'+o.n,step:null,o3d:true,pts:pts,t:Date.now()}); close(); location.hash='#/'+o.dz+'/'+o.n; };
    }).catch(function(e){ var d=e.data||{};
      body.innerHTML='<p>'+esc(e.message)+'</p>'+(d.pro?'<a class="pri mq-close" href="#/pro">Помощник Pro</a>':d.needAiConsent?'<a class="pri mq-close" href="../lk/#/me">Отметить согласие в кабинете</a>':e.status===401?'<button type="button" class="pri mq-close">Войти</button>':'');
      var a=body.querySelector('a'); if(a) a.onclick=close; var lb=body.querySelector('button'); if(lb) lb.onclick=login; }); }; }

window.PRO={view:view,status:status,isPro:isPro,login:login};
window.SHEETCHK={open:open,close:close,here:here,_ref:reference};
})();
