/* ═══ Мармелад · тренажёр на слабые места (TRAINER) ═══
   Бесконечные задачи, которые генерирует ядро (new/mm/geo.js): ответ вычислен точно, задачу нельзя нагуглить — она новая каждый раз.
   Какую тему дать — решает модель знаний (MASTERY, BKT): сначала самые слабые из начатых, потом новые. Верно — серия растёт;
   неверно — правильный ответ и «Разобрать в 3D»: Мармелад сам ведёт построение по шагам с поворотами камеры («▶ Расскажи»).
   Бесплатно и без ограничений (07.12: платной подписки нет).
   TRAINER.open([тема]) · TRAINER.next() · TRAINER.FAM — темы */
(function(){
'use strict';
var G=function(){return window.GEO;}, esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});};
var LS={get:function(k,d){try{var v=localStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}},set:function(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
var FREE=10, R=function(a,b){return Math.round(a+(b-a)*Math.random());}, P=function(){return [R(5,95),R(5,60),R(5,70)];}, f=function(x){return G().f(x);}, T=function(n,p){return n+'('+p.map(f).join('; ')+')';};
var KIND={g:'общего положения',h:'горизонталь',f:'фронталь',p:'профильная прямая',hp:'горизонтально-проецирующая',fp:'фронтально-проецирующая',pp:'профильно-проецирующая'};
function lineOf(k){ var A=P(), B=P(), eq={h:[2],f:[1],p:[0],hp:[0,1],fp:[0,2],pp:[1,2]}[k]||[]; eq.forEach(function(i){ B[i]=A[i]; }); for(var i=0;i<3;i++) if(eq.indexOf(i)<0&&Math.abs(B[i]-A[i])<8) B[i]=A[i]+12; return [A,B]; }
/* тема → задача {q, type:'num'|'vec'|'choice', ans, tol, opts, unit, stage:{id, params}} */
var FAM={
  nv:{l:'Натуральная величина отрезка',make:function(){ var L=lineOf('g'), c=G().build('segment',{A:L[0],B:L[1]}); return {q:'Отрезок AB: '+T('A',L[0])+', '+T('B',L[1])+'. Натуральная величина AB, мм?',type:'num',ans:c.answer.values.nv,tol:0.5,stage:{id:'segment',params:{A:L[0],B:L[1]}}}; }},
  alpha:{l:'Угол прямой с π₁',make:function(){ var L=lineOf('g'), c=G().build('segment',{A:L[0],B:L[1]}); return {q:'Прямая AB: '+T('A',L[0])+', '+T('B',L[1])+'. Угол наклона к π₁, градусов?',type:'num',ans:c.answer.values.alpha,tol:0.5,stage:{id:'segment',params:{A:L[0],B:L[1]}}}; }},
  kind:{l:'Положение прямой',make:function(){ var ks=Object.keys(KIND), k=ks[Math.floor(Math.random()*ks.length)], L=lineOf(k); return {q:'Прямая AB: '+T('A',L[0])+', '+T('B',L[1])+'. Какое у неё положение?',type:'choice',ans:KIND[k],opts:Object.values(KIND),stage:{id:'segment',params:{A:L[0],B:L[1]}}}; }},
  trace:{l:'Следы прямой',make:function(){ var L,H; do{ L=lineOf('g'); if(L[0][2]<L[1][2]) L=[L[1],L[0]]; H=G().build('traces',{A:L[0],B:L[1]}).answer.values.H; }while(!H||Math.abs(H[0])>150||Math.abs(H[1])>150);
    return {q:'Прямая AB: '+T('A',L[0])+', '+T('B',L[1])+'. Горизонтальный след H — его x и y (через «;»)?',type:'vec',ans:[H[0],H[1]],tol:0.6,stage:{id:'traces',params:{A:L[0],B:L[1]}}}; }},
  lineplane:{l:'Прямая ∩ плоскость',make:function(){ var A,B,C,D,E,K; do{ A=P();B=P();C=P();D=P();E=P(); K=G().build('linePlane',{A:A,B:B,C:C,D:D,E:E}).answer.values.K; }while(!K||K.some(function(v){return Math.abs(v)>150;}));
    return {q:'Плоскость ABC: '+T('A',A)+', '+T('B',B)+', '+T('C',C)+'; прямая '+T('D',D)+', '+T('E',E)+'. Точка K пересечения — x; y; z?',type:'vec',ans:K,tol:0.6,stage:{id:'linePlane',params:{A:A,B:B,C:C,D:D,E:E}}}; }},
  dist:{l:'Расстояние до плоскости',make:function(){ var A=P(),B=P(),C=P(),D=P(), c=G().build('perpendicular',{A:A,B:B,C:C,D:D}); return {q:'Плоскость ABC: '+T('A',A)+', '+T('B',B)+', '+T('C',C)+'. Расстояние от '+T('D',D)+' до неё, мм?',type:'num',ans:c.answer.values.dist,tol:0.5,stage:{id:'perpendicular',params:{A:A,B:B,C:C,D:D}}}; }},
  pip:{l:'Точка в плоскости',make:function(){ var A,B,C,K,z; do{ A=P();B=P();C=P(); K=[R(20,80),R(10,50),null]; z=G().build('pointInPlane',{A:A,B:B,C:C,K:K}).answer.values.z; }while(z==null||Math.abs(z)>150);
    return {q:'Точка K лежит в плоскости ABC: '+T('A',A)+', '+T('B',B)+', '+T('C',C)+'. x = '+K[0]+', y = '+K[1]+'. Чему равна z, мм?',type:'num',ans:z,tol:0.5,stage:{id:'pointInPlane',params:{A:A,B:B,C:C,K:K}}}; }},
  lines:{l:'Две прямые',make:function(){ var A=P(),B=P(),C=P(),r=['par','cross','skew'][R(0,2)],D=r==='par'?[C[0]+B[0]-A[0],C[1]+B[1]-A[1],C[2]+B[2]-A[2]]:r==='cross'?[A[0]+B[0]-C[0],A[1]+B[1]-C[1],A[2]+B[2]-C[2]]:P(), k=G().build('twoLines',{A:A,B:B,C:C,D:D}).answer.values.kind, REL={par:'параллельны',cross:'пересекаются',skew:'скрещиваются'};
    return {q:'Прямые '+T('A',A)+'–'+T('B',B)+' и '+T('C',C)+'–'+T('D',D)+'. Как они расположены?',type:'choice',ans:REL[k],opts:Object.values(REL),stage:{id:'twoLines',params:{A:A,B:B,C:C,D:D}}}; }},
  conic:{l:'Сечение конуса',make:function(){ var Rr=[30,40][R(0,1)], H=[60,80,Rr][R(0,2)], gam=Math.atan2(H,Rr)*180/Math.PI, phi=[0,Math.max(5,Math.round(gam-15)),Math.min(85,Math.round(gam+15))].concat(H===Rr?[45]:[])[R(0,H===Rr?3:2)], z0=Math.round(H*0.4), c=G().build('section',{surf:'cone',R:Rr,H:H,phi:phi,z0:z0});
    return {q:'Конус: R = '+Rr+', H = '+H+'. Плоскость ⟂ π₂ под углом '+phi+'° к π₁ пересекает ось внутри конуса. Какая кривая в сечении?',type:'choice',ans:c.answer.values.kind,opts:['окружность','эллипс','парабола','гипербола'],stage:{id:'section',params:{surf:'cone',R:Rr,H:H,phi:phi,z0:z0}}}; }}};
/* следующая тема: самая слабая из начатых (владение < 85 %), иначе ещё не пробованная, иначе случайная */
function pick(){ var M=window.MASTERY, keys=Object.keys(FAM);
  if(M){ var sk={}; M.skills().forEach(function(s){ sk[s.id]=s; }); var weak=keys.filter(function(k){ var s=sk['train:'+k]; return s&&s.p<0.85; }).sort(function(a,b){return sk['train:'+a].p-sk['train:'+b].p;});
    if(weak.length&&Math.random()<0.7) return weak[0]; var fresh=keys.filter(function(k){return !sk['train:'+k];}); if(fresh.length) return fresh[Math.floor(Math.random()*fresh.length)]; }
  return keys[Math.floor(Math.random()*keys.length)]; }
var day=function(){ return new Date().toISOString().slice(0,10); };
function used(){ var u=LS.get('mm_train',{}); return u.d===day()?u:{d:day(),n:0,ok:0,streak:u.streak||0,best:u.best||0}; }
var EL=null, CUR=null;
function close(){ if(EL){ EL.remove(); EL=null; document.removeEventListener('keydown',key); } }
function key(e){ if(e.key==='Escape') close(); }
function num(s){ return String(s).replace(/−/g,'-').replace(/,/g,'.').split(/[;\s]+/).filter(Boolean).map(parseFloat); }
function render(fam){ if(!EL) return; var body=EL.querySelector('.mq-body'), u=used(), pro=true;   /* 07.12: подписки нет — тренажёр без дневного лимита для всех */
  if(!pro&&u.n>=FREE){ body.innerHTML='<p class="mq-big">'+u.ok+' из '+u.n+'</p><p>Бесплатные '+FREE+' задач на сегодня решены — так держать. Завтра новые, а в Помощник Pro — без ограничений.</p><a class="pri mq-close" href="#/pro">Наставник Pro</a>'; body.querySelector('a').onclick=close; return; }
  var k=fam||pick(), F=FAM[k], t; try{ t=F.make(); }catch(e){ return render(); } CUR={k:k,t:t};
  EL.querySelector('.stg-tt span').textContent=F.l+' · серия '+u.streak+(u.best?' · рекорд '+u.best:'')+(pro?'':' · сегодня '+u.n+'/'+FREE);
  body.innerHTML='<div class="mq-k">'+esc(F.l)+'</div><p class="mq-q">'+esc(t.q)+'</p>'+(t.type==='choice'?'<div class="mq-opt">'+t.opts.map(function(o,i){return '<button type="button" data-k="'+i+'">'+esc(o)+'</button>';}).join('')+'</div>':
    '<form class="mq-ans"><input inputmode="decimal" autocomplete="off" aria-label="Ответ" placeholder="'+(t.type==='vec'?'например 12,5; 30; 41':'например 42,7')+'"><button class="pri">Проверить</button></form>')+'<button type="button" class="mq-skip">Не знаю — покажи решение</button>';
  var check=function(val,raw){ var ok;
    if(t.type==='choice') ok=val===t.ans; else { var v=num(raw), want=t.type==='vec'?t.ans:[t.ans]; ok=v.length>=want.length&&want.every(function(w,i){return Math.abs(v[i]-w)<=t.tol;}); }
    var U=used(); U.n++; if(ok){ U.ok++; U.streak=(U.streak||0)+1; U.best=Math.max(U.best||0,U.streak); } else U.streak=0; LS.set('mm_train',U);
    try{ window.MASTERY&&MASTERY.observe('train:'+k,ok,{label:'Тренажёр: '+F.l}); window.TRACK&&TRACK('mm_train',{fam:k,ok:ok?1:0}); }catch(e){}
    var ansTxt=t.type==='choice'?t.ans:(t.type==='vec'?t.ans.map(f).join('; '):f(t.ans));
    body.insertAdjacentHTML('beforeend','<p class="mq-r '+(ok?'ok':'no')+'">'+(ok?'Верно! Серия '+U.streak+'.':'Ответ: '+esc(ansTxt)+'.')+'</p><div class="mq-opt"><button type="button" class="pri mq-next">Следующая</button><button type="button" data-3d>'+(ok?'Посмотреть в 3D':'Разобрать в 3D')+'</button><button type="button" data-same>Ещё на эту тему</button></div>');
    body.querySelectorAll('.mq-opt [data-k], .mq-ans button, .mq-skip').forEach(function(x){ x.disabled=true; });
    body.querySelector('.mq-next').onclick=function(){ render(); };
    body.querySelector('[data-same]').onclick=function(){ render(k); };
    body.querySelector('[data-3d]').onclick=function(){ close(); if(window.STAGE) STAGE.open(t.stage.id,t.stage.params,{play:!ok}); }; };
  body.querySelectorAll('[data-k]').forEach(function(b){ b.onclick=function(){ var o=t.opts[+b.dataset.k]; b.classList.add(o===t.ans?'ok':'no'); check(o); }; });
  var form=body.querySelector('.mq-ans'); if(form){ setTimeout(function(){ try{ form.querySelector('input').focus({preventScroll:true}); }catch(e){} },50); form.onsubmit=function(e){ e.preventDefault(); var v=form.querySelector('input').value; if(v.trim()) check(null,v); }; }
  body.querySelector('.mq-skip').onclick=function(){ check(null,''); }; }
function open(fam){ close(); if(!G()) return; EL=document.createElement('div'); EL.className='mm-stage mm-quiz'; EL.setAttribute('role','dialog'); EL.setAttribute('aria-label','Тренажёр');
  EL.innerHTML='<div class="stg-box"><div class="stg-top"><div class="stg-tt"><b>🎯 Тренажёр</b><span></span></div><button type="button" class="stg-x" aria-label="Закрыть">✕</button></div><div class="mq-body"></div></div>';
  document.body.appendChild(EL); EL.querySelector('.stg-x').onclick=close; EL.addEventListener('click',function(e){ if(e.target===EL) close(); }); document.addEventListener('keydown',key);
  render(FAM[fam]?fam:null); }
window.TRAINER={open:open,close:close,next:function(){render();},FAM:FAM,_cur:function(){return CUR;}};
})();
