/* ═══ Мармелад Pro (docs/PRO.md): страница тарифов #/pro, оплата, статус ═══
   PRO.view(v) — страница #/pro (#/pro/paid — возврат с оплаты: проверяем платёж на сервере); PRO.status() → {pro, on} (кэш 5 мин);
   PRO.isPro() — по кэшу. Доступ решает только сервер. */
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
var FEAT=[['🧠','Старшая модель без оглядки','300 ответов в день на вопросы, которых нет на сайте (бесплатно — 15). Каждый ответ сверяется с ядром сайта.'],
  ['🎯','Тренажёр на слабые места','Бесконечные задачи ровно на то, где ты проседаешь, с разбором в 3D. Есть и бесплатно — в Pro без ограничений.'],
  ['🎥','Всё, что бесплатно, — тоже здесь','Разборы, 3D с режиссёром, теория, построения по своим данным остаются бесплатными для всех.']];
function view(v,r){ var paid=/^#\/pro\/paid/.test(location.hash);
  v.innerHTML='<section class="pro-pg"><div class="pro-hero"><canvas class="pro-j" aria-hidden="true"></canvas><div><h1>Наставник Pro</h1><p>Наставник, который отвечает на вопросы по курсу, ведёт по варианту ДЗ и тренирует слабые места. Числа в ответах сверяются с ядром сайта, но ИИ может ошибаться.</p></div></div>'+
    '<div class="pro-st" aria-live="polite">'+(paid?'Проверяю оплату…':'')+'</div>'+
    '<ul class="pro-f">'+FEAT.map(function(f){return '<li><i aria-hidden="true">'+f[0]+'</i><b>'+esc(f[1])+'</b><span>'+esc(f[2])+'</span></li>';}).join('')+'</ul>'+
    '<div class="pro-plans"><p>Загружаю тарифы…</p></div>'+
    '<p class="pro-fine">Оплата — через ЮKassa, чек придёт на почту. Подписка не продлевается сама: закончится срок — просто купишь снова, если нужно. Вопросы по оплате — через «Спросить владельца».</p></section>';
  try{ if(window.JELLY) JELLY.mount(v.querySelector('.pro-j'),{size:'mini'}); }catch(e){}
  var st=v.querySelector('.pro-st'), box=v.querySelector('.pro-plans');
  var showStatus=function(s){ if(s&&s.pro){ st.innerHTML='<div class="pro-on">✓ Pro активен до <b>'+new Date(s.pro.until).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'})+'</b>. Спасибо!</div>'; }
    else if(paid) st.innerHTML='<div class="pro-wait">Оплата ещё не подтверждена. Если ты только что оплатил — обнови страницу через минуту.</div>'; };
  status(paid).then(function(s){ showStatus(s); if(paid&&!(s&&s.pro)){ var k=0, t=setInterval(function(){ status(true).then(function(x){ if(x&&x.pro||++k>8){ clearInterval(t); showStatus(x); } }); },4000); } });
  var DEF={on:false,plans:[{id:'month',title:'Наставник Pro · месяц',rub:299,days:31},{id:'semester',title:'Наставник Pro · семестр',rub:990,days:150}]};
  var plans=function(j){
    box.innerHTML=(j.plans||[]).map(function(p,i){ var per=Math.round(p.rub/(p.days/30)); return '<div class="pro-plan'+(i===1?' best':'')+'">'+(i===1?'<span class="pro-tag">выгоднее</span>':'')+'<b>'+esc(p.title.replace(/^(Мармелад|Помощник|Наставник) Pro · /,''))+'</b><div class="pro-price">'+p.rub+' ₽</div><small>'+(p.days>40?'≈ '+per+' ₽ в месяц, '+p.days+' дней':p.days+' дней')+'</small><button type="button" data-plan="'+esc(p.id)+'" class="pri">Оформить</button></div>'; }).join('')+
      (j.on?'':'<p class="pro-wait">Оплата подключается — скоро можно будет оформить.</p>')+
      '<form class="pro-pay" hidden><label>Почта для чека<input type="email" required maxlength="254" autocomplete="email" placeholder="you@mail.ru"></label><button class="pri">Перейти к оплате</button><p class="pro-err" role="alert"></p></form>';
    var form=box.querySelector('.pro-pay'), plan=null;
    box.querySelectorAll('[data-plan]').forEach(function(b){ b.onclick=function(){ if(!tok()) return login(); if(!j.on) return; plan=b.dataset.plan; form.hidden=false; form.querySelector('input').focus(); }; });
    form.onsubmit=function(e){ e.preventDefault(); var err=form.querySelector('.pro-err'); err.textContent=''; var btn=form.querySelector('button'); btn.disabled=true;
      req('POST','/api/pay/create',{plan:plan,email:form.querySelector('input').value.trim()}).then(function(x){ try{ window.TRACK&&TRACK('pro_checkout',{plan:plan}); }catch(_){} location.href=x.url; })
        .catch(function(ex){ btn.disabled=false; if(ex.status===401) return login(); err.textContent=ex.message; }); }; };
  /* тарифы с сервера; нет связи — цены по умолчанию, оплата недоступна */
  fetch(API()+'/api/pay/plans',{credentials:'omit'}).then(function(r){return r.json();}).then(function(j){ plans(j&&j.plans&&j.plans.length?j:DEF); }).catch(function(){ plans(DEF); });
  return 'Наставник Pro'; }

window.PRO={view:view,status:status,isPro:isPro,login:login};
})();
