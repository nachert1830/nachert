/* ═══ Мармелад · построения (GEO) — точная геометрия по шагам для сцены «чертёж + 3D» (new/mm/stage.js) ═══
   Любое типовое построение курса — по любым данным студента: «построй точку A(20;30;40)», «натуральная величина AB,
   A(10;40;10) B(70;10;50)», «пересечение прямой DE с плоскостью ABC», «сечение конуса плоскостью под 40°».
   Каждое построение — функция данных → {id, title, given, steps:[{t, why, add:[объекты], unfold?}], answer:{text, values}, facts}.
   Числа ответа считаются точно (векторная алгебра), а шаги повторяют приём курса (посредники, линии уровня, треугольник…):
   проверка tests/mm.js сверяет, что приём даёт то же, что прямой расчёт.

   Система координат курса: x — вдоль оси проекций (влево от O), y — глубина (к нам), z — высота.
   Эпюр: π₂ над осью — (u, v) = (−x, −z), π₁ под осью — (−x, y), π₃ справа — (y, −z). Единицы — мм.
   Объекты шага:
     {k:'pt',  n:'A', p:[x,y,z], pl:'12'}   точка; pl — какие проекции показать ('' — только в пространстве, '1', '2', '3')
     {k:'seg', a, b, c, v:'12', dash, sp}    отрезок; v — на какие плоскости проецировать; sp:false — не рисовать в пространстве
     {k:'crv', p:[…], closed, v, vis1, vis2} ломаная/кривая; vis1/vis2 — видимость по точкам (false — штрих)
     {k:'pln', p:[…]}                         полупрозрачная плоскость-посредник (только 3D)
     {k:'wire', l:[[…],[…]]}                  каркас поверхности (только 3D)
     {k:'ep', t:'seg'|'pt'|'arc'|'txt', …}    построение только на эпюре (u,v): треугольник, новая ось, дуга вращения
   Цвет c: 'main' (данное), 'aux' (вспомогательное), 'res' (результат шага), 'thin'.
   UMD: браузер — window.GEO, Node — require('new/mm/geo.js'). */
(function(root,factory){ if(typeof module==='object'&&module.exports) module.exports=factory(); else root.GEO=factory(); })(typeof self!=='undefined'?self:this,function(){
'use strict';
var EPS=1e-7;
var sub=function(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}, add=function(a,b){return [a[0]+b[0],a[1]+b[1],a[2]+b[2]];},
  mul=function(a,k){return [a[0]*k,a[1]*k,a[2]*k];}, dot=function(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];},
  crs=function(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}, len=function(a){return Math.sqrt(dot(a,a));},
  lerp=function(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];};
var DEG=180/Math.PI;
/* число по-русски: 1 знак, запятая, длинный минус */
function f(x,d){ if(!isFinite(x)) return '—'; var r=Math.round(x*Math.pow(10,d==null?1:d))/Math.pow(10,d==null?1:d); if(Math.abs(r)<1e-9) r=0;
  return String(r).replace('.',',').replace('-','−'); }
function P(n,p){ return n+'('+f(p[0])+'; '+f(p[1])+'; '+f(p[2])+')'; }
/* эпюр */
var e1=function(p){return [-p[0],p[1]];}, e2=function(p){return [-p[0],-p[2]];}, e3=function(p){return [p[1],-p[2]];};
/* 2D: пересечение прямых p1+t·d1 и p2+s·d2 */
function x2(p1,d1,p2,d2){ var den=d1[0]*d2[1]-d1[1]*d2[0]; if(Math.abs(den)<EPS) return null; var t=((p2[0]-p1[0])*d2[1]-(p2[1]-p1[1])*d2[0])/den, s=((p2[0]-p1[0])*d1[1]-(p2[1]-p1[1])*d1[0])/den; return {t:t,s:s}; }
function inTri2(p,a,b,c){ var s=function(p1,p2,p3){return (p1[0]-p3[0])*(p2[1]-p3[1])-(p2[0]-p3[0])*(p1[1]-p3[1]);};
  var d1=s(p,a,b), d2=s(p,b,c), d3=s(p,c,a), neg=d1<-EPS||d2<-EPS||d3<-EPS, pos=d1>EPS||d2>EPS||d3>EPS; return !(neg&&pos); }

/* ── положение прямой и плоскости ── */
function lineKind(A,B){ var d=sub(B,A), z=d.map(function(v){return Math.abs(v)<1e-6;});
  if(z[0]&&z[1]&&z[2]) return {code:'none',name:'точки совпадают'};
  if(z[0]&&z[1]) return {code:'hp',name:'горизонтально-проецирующая (⟂ π₁)',nv:2,deg:1};
  if(z[0]&&z[2]) return {code:'fp',name:'фронтально-проецирующая (⟂ π₂)',nv:1,deg:2};
  if(z[1]&&z[2]) return {code:'pp',name:'профильно-проецирующая (⟂ π₃, ∥ оси x)',nv:12};
  if(z[2]) return {code:'h',name:'горизонталь (∥ π₁)',nv:1};
  if(z[1]) return {code:'f',name:'фронталь (∥ π₂)',nv:2};
  if(z[0]) return {code:'p',name:'профильная прямая (∥ π₃)',nv:3};
  return {code:'g',name:'прямая общего положения'}; }
function planeKind(A,B,C){ var n=crs(sub(B,A),sub(C,A)), L=len(n); if(L<1e-6) return {code:'none',name:'точки на одной прямой — плоскость не задана',n:n};
  var z=n.map(function(v){return Math.abs(v)/L<1e-6;});
  if(z[0]&&z[1]) return {code:'H',name:'горизонтальная плоскость уровня (∥ π₁)',n:n};
  if(z[0]&&z[2]) return {code:'F',name:'фронтальная плоскость уровня (∥ π₂)',n:n};
  if(z[1]&&z[2]) return {code:'P',name:'профильная плоскость уровня (∥ π₃)',n:n};
  if(z[2]) return {code:'hp',name:'горизонтально-проецирующая (⟂ π₁)',n:n};
  if(z[1]) return {code:'fp',name:'фронтально-проецирующая (⟂ π₂)',n:n};
  if(z[0]) return {code:'pp',name:'профильно-проецирующая (⟂ π₃)',n:n};
  return {code:'g',name:'плоскость общего положения',n:n}; }
/* линия уровня плоскости треугольника: i=2 — горизонталь (z = const), i=1 — фронталь (y = const). Через вершину и точку противоположной стороны */
function levelLine(T,i,names){ var best=null;
  for(var a=0;a<3;a++){ var b=(a+1)%3, c=(a+2)%3, dz=T[c][i]-T[b][i]; if(Math.abs(dz)<1e-9) continue;
    var t=(T[a][i]-T[b][i])/dz, M=lerp(T[b],T[c],t), sc=(t>=-1e-9&&t<=1+1e-9)?0:Math.min(Math.abs(t),Math.abs(t-1));
    if(!best||sc<best.sc) best={sc:sc,V:T[a],M:M,vn:names[a],side:names[b]+names[c],t:t}; }
  return best; }
function linePlane(D,E,A,n){ var den=dot(n,sub(E,D)); if(Math.abs(den)<1e-9) return null; var t=dot(n,sub(A,D))/den; return {t:t,K:lerp(D,E,t)}; }
var quarter=function(p){ var y=p[1], z=p[2]; if(Math.abs(y)<1e-9&&Math.abs(z)<1e-9) return 'на оси x'; if(Math.abs(y)<1e-9) return z>0?'на π₂ (верхняя пола)':'на π₂ (нижняя пола)';
  if(Math.abs(z)<1e-9) return y>0?'на π₁ (передняя пола)':'на π₁ (задняя пола)'; return y>0?(z>0?'I четверть':'IV четверть'):(z>0?'II четверть':'III четверть'); };

/* ═══ построения ═══ */
var B={};
/* 1. Точка: проекции, линия связи, координаты, третья проекция */
B.point=function(o){ var A=o.A||[40,25,35];
  var q=quarter(A);
  return {id:'point',title:'Проекции точки',given:P('A',A),
    steps:[
      {t:'Точка A в пространстве. Её положение задают три координаты.',why:'x — расстояние до профильной плоскости π₃, y — до фронтальной π₂, z — до горизонтальной π₁.',add:[{k:'pt',n:'A',p:A,pl:''}]},
      {t:'Опускаем перпендикуляр из A на π₁ — получаем горизонтальную проекцию A′.',why:'Проецирующий луч ⟂ π₁, длина AA′ равна высоте z = '+f(A[2])+' мм.',add:[{k:'pt',n:'A',p:A,pl:'1'}]},
      {t:'Перпендикуляр на π₂ — фронтальная проекция A″.',why:'AA″ равна глубине y = '+f(A[1])+' мм.',add:[{k:'pt',n:'A',p:A,pl:'2'}]},
      {t:'Поворачиваем π₁ вокруг оси x вниз до совмещения с π₂ — получаем эпюр. A′ и A″ легли на одну линию связи ⟂ оси x.',why:'При повороте A′ движется в плоскости, перпендикулярной оси, — поэтому линия связи перпендикулярна оси.',add:[],unfold:1},
      {t:'Третья проекция A‴ на π₃: высоту берём с A″, глубину — с A′ через линию под 45°.',why:'Две проекции уже задают точку — третья строится по ним и новой информации не несёт.',add:[{k:'pt',n:'A',p:A,pl:'3'}],unfold:1}],
    answer:{text:'A′ на расстоянии '+f(A[1])+' мм под осью (глубина y), A″ — '+f(A[2])+' мм над осью (высота z), обе на линии связи x = '+f(A[0])+' мм. Положение: '+q+'.',values:{x:A[0],y:A[1],z:A[2],quarter:q}},
    facts:{points:['A'],numbers:A.slice()}}; };

/* 2. Отрезок: положение, проекции, натуральная величина и углы с π₁ и π₂ (прямоугольный треугольник) */
B.segment=function(o){ var A=o.A||[70,10,15], Bp=o.B||[15,40,55], K=lineKind(A,Bp), d=sub(Bp,A), NV=len(d);
  var a1=Math.hypot(d[0],d[1]), a2=Math.hypot(d[0],d[2]), alpha=Math.atan2(Math.abs(d[2]),a1)*DEG, beta=Math.atan2(Math.abs(d[1]),a2)*DEG;
  var steps=[{t:'Даны точки A и B. Строим их проекции на π₁ и π₂.',why:'Каждая точка — две проекции на одной линии связи.',add:[{k:'pt',n:'A',p:A},{k:'pt',n:'B',p:Bp}]},
    {t:'Соединяем одноимённые проекции: A′B′ и A″B″.',why:'Проекция прямой — прямая (свойство ортогонального проецирования), достаточно двух точек.',add:[{k:'seg',a:A,b:Bp,c:'main'}]},
    {t:'Положение: '+K.name+'.',why:K.code==='g'?'Ни одна проекция не параллельна оси x — прямая наклонена ко всем плоскостям, обе проекции короче отрезка.':
      K.code==='h'?'Фронтальная проекция ∥ оси x (z одинаковы) — на π₁ отрезок виден в натуральную величину.':
      K.code==='f'?'Горизонтальная проекция ∥ оси x (y одинаковы) — на π₂ отрезок в натуральную величину.':
      K.code==='hp'||K.code==='fp'?'Одна проекция — точка (вырожденная), другая ⟂ оси и равна отрезку.':'Обе проекции ⟂ оси x — натуральная величина на π₃.',add:[]}];
  var tri=[];
  if(K.code==='g'||K.code==='p'){ var a=e1(A), b=e1(Bp), u=[b[0]-a[0],b[1]-a[1]], L=Math.hypot(u[0],u[1]), n=[-u[1]/L,u[0]/L], dz=Math.abs(d[2]), B0=[b[0]+n[0]*dz,b[1]+n[1]*dz];
    tri=[{k:'ep',t:'seg',a:b,b:B0,c:'aux',lab:'Δz'},{k:'ep',t:'seg',a:a,b:B0,c:'res',lab:'н. в.'},{k:'ep',t:'pt',p:B0,n:'B₀',c:'res'}];
    steps.push({t:'Натуральная величина — способом прямоугольного треугольника: на A′B′ как на катете откладываем второй катет Δz = '+f(dz)+' мм (разность высот концов, берём с π₂).',
      why:'Отрезок, его проекция и разность высот концов образуют прямоугольный треугольник в пространстве — его можно построить прямо на чертеже.',add:tri.slice(0,1).concat([tri[2]])});
    steps.push({t:'Гипотенуза A′B₀ = '+f(NV)+' мм — натуральная величина AB; угол при A′ — угол α = '+f(alpha)+'° наклона AB к π₁.',why:'Угол между прямой и плоскостью — угол между прямой и её проекцией на эту плоскость.',add:[tri[1]]});
    var a2e=e2(A), b2e=e2(Bp), u2=[b2e[0]-a2e[0],b2e[1]-a2e[1]], L2=Math.hypot(u2[0],u2[1]), n2=[u2[1]/L2,-u2[0]/L2], dy=Math.abs(d[1]), B00=[b2e[0]+n2[0]*dy,b2e[1]+n2[1]*dy];
    steps.push({t:'То же на π₂: катет A″B″ и катет Δy = '+f(dy)+' мм — гипотенуза снова '+f(NV)+' мм, угол при A″ — β = '+f(beta)+'° (наклон к π₂).',why:'Натуральная величина одна — два треугольника дают одну гипотенузу: так проверяют себя.',
      add:[{k:'ep',t:'seg',a:b2e,b:B00,c:'aux',lab:'Δy'},{k:'ep',t:'seg',a:a2e,b:B00,c:'res'},{k:'ep',t:'pt',p:B00,n:'B₀₀',c:'res'}]});
  } else if(K.code!=='none'){ steps.push({t:'Натуральная величина видна сразу: '+(K.nv===1?'A′B′':K.nv===2?'A″B″':K.nv===3?'на π₃':'A′B′ и A″B″')+' = '+f(NV)+' мм.',why:'Отрезок, параллельный плоскости проекций, проецируется на неё без искажения.',add:[{k:'seg',a:A,b:Bp,c:'res'}]}); }
  return {id:'segment',title:'Отрезок: положение и натуральная величина',given:P('A',A)+', '+P('B',Bp),steps:steps,
    answer:{text:'AB — '+K.name+'. Натуральная величина '+f(NV)+' мм, угол с π₁ α = '+f(alpha)+'°, с π₂ β = '+f(beta)+'°.',values:{nv:NV,alpha:alpha,beta:beta,kind:K.code}},
    facts:{points:['A','B','B₀','B₀₀'],numbers:A.concat(Bp,[NV,alpha,beta,Math.abs(d[0]),Math.abs(d[1]),Math.abs(d[2])])}}; };

/* 3. Следы прямой: H (на π₁, z = 0) и F (на π₂, y = 0) */
B.traces=function(o){ var A=o.A||[75,15,40], Bp=o.B||[25,40,15], d=sub(Bp,A), steps=[{t:'Проекции прямой AB.',why:'Следы — точки, где прямая пробивает плоскости проекций.',add:[{k:'pt',n:'A',p:A},{k:'pt',n:'B',p:Bp},{k:'seg',a:A,b:Bp,c:'main'}]}], vals={}, num=A.concat(Bp);
  if(Math.abs(d[2])>1e-9){ var H=lerp(A,Bp,-A[2]/d[2]); vals.H=H; num=num.concat(H);
    steps.push({t:'Горизонтальный след H: продолжаем A″B″ до оси x — это H″ (у следа на π₁ высота 0).',why:'H лежит на π₁, значит z = 0 — его фронтальная проекция на оси.',add:[{k:'seg',a:A,b:H,c:'aux',dash:1},{k:'pt',n:'H',p:H,pl:'2',c:'res'}]});
    steps.push({t:'Из H″ — линия связи до продолжения A′B′: это H′, сам след. H'+P('',H).slice(0)+'.',why:'Точка лежит на прямой — её проекции на проекциях прямой.',add:[{k:'pt',n:'H',p:H,pl:'1',c:'res'}]}); }
  else steps.push({t:'AB ∥ π₁ (горизонталь) — горизонтального следа нет.',why:'Прямая, параллельная плоскости, её не пересекает.',add:[]});
  if(Math.abs(d[1])>1e-9){ var F=lerp(A,Bp,-A[1]/d[1]); vals.F=F; num=num.concat(F);
    steps.push({t:'Фронтальный след F: продолжаем A′B′ до оси x — это F′ (глубина 0), по линии связи на A″B″ — F″.',why:'F лежит на π₂, его y = 0.',add:[{k:'seg',a:A,b:F,c:'aux',dash:1},{k:'pt',n:'F',p:F,c:'res'}]}); }
  else steps.push({t:'AB ∥ π₂ (фронталь) — фронтального следа нет.',why:'Прямая параллельна плоскости.',add:[]});
  var txt=(vals.H?'H'+P('',vals.H)+' ':'H нет ')+(vals.F?'F'+P('',vals.F):'F нет');
  return {id:'traces',title:'Следы прямой',given:P('A',A)+', '+P('B',Bp),steps:steps,answer:{text:'Следы: '+txt.replace(/H\(/,'H(').replace(/\(\s*;/,'(')+'.',values:vals},facts:{points:['A','B','H','F'],numbers:num}}; };

/* следы плоскости (нормаль n через T[0]) на π₁ (z = 0) и π₂ (y = 0) — отрезки в пределах рамки задачи */
function planeTraces(T,n){ var d=dot(n,T[0]), xs=T.map(function(p){return p[0];}), x0=Math.min.apply(null,xs)-25, x1=Math.max.apply(null,xs)+25, L=len(n), out={};
  var cut=function(i){ /* n0·x + ni·u = d при z=0 (i=1, u=y) или y=0 (i=2, u=z) */ var a=n[0], b=n[i]; if(Math.abs(a)<1e-9*L&&Math.abs(b)<1e-9*L) return null;
    var P=function(x,u){ return i===1?[x,u,0]:[x,0,u]; };
    if(Math.abs(b)>1e-9*L){ var u0=(d-a*x0)/b, u1=(d-a*x1)/b, lim=220; if(Math.abs(u0)>lim||Math.abs(u1)>lim){ /* почти ∥ оси x — подрезать по u */ var ua=Math.max(-lim,Math.min(lim,u0)), ub=Math.max(-lim,Math.min(lim,u1)); return Math.abs(a)>1e-9*L?[P((d-b*ua)/a,ua),P((d-b*ub)/a,ub)]:[P(x0,u0),P(x1,u1)]; } return [P(x0,u0),P(x1,u1)]; }
    var x=d/a; return [P(x,-20),P(x,90)]; };
  out.h=cut(1); out.f=cut(2); return out; }
/* 4. Плоскость треугольника: положение, горизонталь и фронталь, угол с π₁ */
B.plane=function(o){ var A=o.A||[80,10,20], Bp=o.B||[50,45,60], C=o.C||[15,20,10], T=[A,Bp,C], N=['A','B','C'], K=planeKind(A,Bp,C);
  var steps=[{t:'Плоскость задана треугольником ABC — строим проекции вершин и сторон.',why:'Три точки не на одной прямой задают плоскость.',add:[{k:'pt',n:'A',p:A},{k:'pt',n:'B',p:Bp},{k:'pt',n:'C',p:C},{k:'crv',p:[A,Bp,C],closed:1,c:'main'}]}];
  if(K.code==='none') return {id:'plane',title:'Плоскость',given:'',steps:steps,answer:{text:K.name,values:{}},facts:{points:N,numbers:[]}};
  steps.push({t:'Положение: '+K.name+'.',why:K.code==='g'?'Ни одна проекция треугольника не вырождается в прямую.':'Одна проекция плоскости — прямая (вырожденная): на ней лежат проекции всех её точек.',add:[]});
  var vals={kind:K.code}, num=A.concat(Bp,C), h=levelLine(T,2,N), fr=levelLine(T,1,N);
  if(h&&K.code!=='H'){ steps.push({t:'Горизонталь h через '+h.vn+': на π₂ проводим h″ ∥ оси x до стороны '+h.side+' (точка 1″), по линии связи — 1′; h′ = '+h.vn+'′1′.',why:'Горизонталь ∥ π₁: её фронтальная проекция параллельна оси, а горизонтальная показывает направление плоскости.',
      add:[{k:'pt',n:'1',p:h.M,c:'aux'},{k:'seg',a:h.V,b:h.M,c:'res',lab:'h'}]}); num=num.concat(h.M); }
  if(fr&&K.code!=='F'){ steps.push({t:'Фронталь f через '+fr.vn+': f′ ∥ оси x до стороны '+fr.side+' (точка 2′), 2″ по линии связи; f″ = '+fr.vn+'″2″.',why:'Фронталь ∥ π₂: на π₁ она параллельна оси, на π₂ — в натуральную величину.',
      add:[{k:'pt',n:'2',p:fr.M,c:'aux'},{k:'seg',a:fr.V,b:fr.M,c:'aux',lab:'f'}]}); num=num.concat(fr.M); }
  var n=K.n, ang=Math.acos(Math.min(1,Math.abs(n[2])/len(n)))*DEG, ang2=Math.acos(Math.min(1,Math.abs(n[1])/len(n)))*DEG; vals.alpha=ang; vals.beta=ang2; num.push(ang,ang2);
  steps.push({t:'Угол плоскости с π₁ — '+f(ang)+'°, с π₂ — '+f(ang2)+'°.',why:'Наклон к π₁ измеряют линией наибольшего ската (⟂ горизонтали), её угол находят прямоугольным треугольником.',add:[]});
  /* сама плоскость и её следы: h₀ = ABC ∩ π₁ (z = 0), f₀ = ABC ∩ π₂ (y = 0) — линии, по которым плоскость пересекает плоскости проекций */
  var tr=planeTraces(T,n), G0=mul(add(add(A,Bp),C),1/3), big=T.map(function(p){return add(G0,mul(sub(p,G0),1.7));}), tadd=[{k:'pln',p:big,lab:'ABC'}];
  if(tr.h) tadd.push({k:'seg',a:tr.h[0],b:tr.h[1],c:'res',v:'1',lab:'h₀'}); if(tr.f) tadd.push({k:'seg',a:tr.f[0],b:tr.f[1],c:'res',v:'2',lab:'f₀'});
  steps.push({t:'Следы плоскости: h₀ — линия пересечения с π₁'+(tr.h?'':' (нет — плоскость ∥ π₁)')+', f₀ — с π₂'+(tr.f?'':' (нет — плоскость ∥ π₂)')+'.',why:'След — общая прямая плоскости и плоскости проекций: горизонталь и фронталь плоскости параллельны её следам.',add:tadd});
  return {id:'plane',title:'Плоскость треугольника',given:P('A',A)+', '+P('B',Bp)+', '+P('C',C),steps:steps,answer:{text:'ABC — '+K.name+'. Угол с π₁ '+f(ang)+'°, с π₂ '+f(ang2)+'°.',values:vals},facts:{points:N.concat(['1','2']),numbers:num}}; };

/* 5. Точка в плоскости: по K′ найти K″ (через прямую плоскости) — или проверить, лежит ли K(x;y;z) в плоскости */
B.pointInPlane=function(o){ var A=o.A||[80,10,20], Bp=o.B||[50,45,60], C=o.C||[15,20,10], Kg=o.K||[45,22,null], T=[A,Bp,C], K=planeKind(A,Bp,C), n=K.n;
  var base=[{k:'pt',n:'A',p:A},{k:'pt',n:'B',p:Bp},{k:'pt',n:'C',p:C},{k:'crv',p:T,closed:1,c:'main'}];
  if(K.code==='none'||Math.abs(n[2])<1e-9) return {id:'pointInPlane',title:'Точка в плоскости',given:'',steps:[{t:'Плоскость проецирующая или не задана: точка принадлежит ей, если её проекция лежит на вырожденной проекции плоскости.',why:'Вырожденная проекция собирает проекции всех точек плоскости.',add:base}],answer:{text:K.name,values:{}},facts:{points:['A','B','C','K'],numbers:[]}};
  var zOn=A[2]-(n[0]*(Kg[0]-A[0])+n[1]*(Kg[1]-A[1]))/n[2], Kp=[Kg[0],Kg[1],zOn];
  /* приём курса: прямая A–K в плоскости до стороны BC: на π₁ A′K′ ∩ B′C′ = 1′ */
  var a=e1(A), k=e1(Kp), b=e1(Bp), c=e1(C), r=x2(a,[k[0]-a[0],k[1]-a[1]],b,[c[0]-b[0],c[1]-b[1]]), steps=[{t:'Плоскость ABC и горизонтальная проекция K′ точки.',why:'Точка лежит в плоскости, если лежит на прямой этой плоскости.',add:base.concat([{k:'pt',n:'K',p:Kp,pl:'1',c:'res'}])}];
  if(r&&Math.abs(r.t)>1e-9){ var M=lerp(Bp,C,r.s);
    steps.push({t:'Через A′ и K′ проводим прямую до B′C′ — точка 1′. По линии связи 1″ на B″C″.',why:'Прямая A1 лежит в плоскости: две её точки (A и 1) принадлежат плоскости.',add:[{k:'pt',n:'1',p:M,c:'aux'},{k:'seg',a:A,b:M,c:'aux'}]});
    steps.push({t:'Проводим A″1″ и из K′ — линию связи до неё: это K″. Высота точки z = '+f(zOn)+' мм.',why:'K лежит на A1 — значит, её фронтальная проекция на A″1″.',add:[{k:'pt',n:'K',p:Kp,c:'res'}]}); }
  else steps.push({t:'K′ совпадает с A′ — K = A.',why:'',add:[{k:'pt',n:'K',p:Kp,c:'res'}]});
  var vals={z:zOn}, txt='K″ на высоте '+f(zOn)+' мм: K'+P('',Kp)+'.';
  if(Kg[2]!=null){ var dz=Kg[2]-zOn; vals.belongs=Math.abs(dz)<0.05; vals.dz=dz;
    txt=vals.belongs?'K'+P('',Kg)+' лежит в плоскости ABC.':'K'+P('',Kg)+' не лежит в плоскости: точка плоскости с той же K′ на высоте '+f(zOn)+' мм, K '+(dz>0?'выше':'ниже')+' на '+f(Math.abs(dz))+' мм.';
    if(!vals.belongs) steps.push({t:'Данная K″ не совпала с построенной — точка не в плоскости ('+(dz>0?'над ней':'под ней')+').',why:'Проверка принадлежности: строим точку плоскости с той же горизонтальной проекцией и сравниваем высоты.',add:[{k:'pt',n:'K₀',p:Kg,c:'aux'}]}); }
  return {id:'pointInPlane',title:'Точка в плоскости',given:P('A',A)+', '+P('B',Bp)+', '+P('C',C)+'; K′('+f(Kg[0])+'; '+f(Kg[1])+')',steps:steps,answer:{text:txt,values:vals},facts:{points:['A','B','C','K','1','K₀'],numbers:A.concat(Bp,C,Kp,[Math.abs(vals.dz||0)],Kg[2]!=null?[Kg[2]]:[])}}; };

/* видимость прямой DE относительно треугольника: на π₂ видна точка ближе к нам (больше y), на π₁ — выше (больше z) */
function visAgainst(D,E,T,n,N){ N=N||120; var pts=[], v1=[], v2=[];
  for(var i=0;i<=N;i++){ var p=lerp(D,E,i/N); pts.push(p);
    var in1=inTri2(e1(p),e1(T[0]),e1(T[1]),e1(T[2])), in2=inTri2(e2(p),e2(T[0]),e2(T[1]),e2(T[2]));
    var zp=Math.abs(n[2])>1e-9?T[0][2]-(n[0]*(p[0]-T[0][0])+n[1]*(p[1]-T[0][1]))/n[2]:-Infinity, yp=Math.abs(n[1])>1e-9?T[0][1]-(n[0]*(p[0]-T[0][0])+n[2]*(p[2]-T[0][2]))/n[1]:-Infinity;
    v1.push(!in1||p[2]>=zp-1e-6); v2.push(!in2||p[1]>=yp-1e-6); }
  return {p:pts,vis1:v1,vis2:v2}; }
/* 6. Пересечение прямой с плоскостью: посредник — горизонтально-проецирующая плоскость через прямую; видимость — конкурирующими точками */
B.linePlane=function(o){ var A=o.A||[85,10,15], Bp=o.B||[50,50,65], C=o.C||[10,20,20], D=o.D||[75,45,55], E=o.E||[20,5,5], T=[A,Bp,C], K=planeKind(A,Bp,C), n=K.n;
  var base=[{k:'pt',n:'A',p:A},{k:'pt',n:'B',p:Bp},{k:'pt',n:'C',p:C},{k:'crv',p:T,closed:1,c:'main'},{k:'pt',n:'D',p:D},{k:'pt',n:'E',p:E},{k:'seg',a:D,b:E,c:'main',sp:false}];
  var X=linePlane(D,E,A,n); if(K.code==='none'||!X) return {id:'linePlane',title:'Пересечение прямой с плоскостью',given:'',steps:[{t:X?K.name:'DE ∥ плоскости ABC — общей точки нет.',why:'Прямая параллельна плоскости, если параллельна какой-нибудь прямой этой плоскости.',add:base}],answer:{text:X?K.name:'DE параллельна плоскости ABC (или лежит в ней).',values:{}},facts:{points:['A','B','C','D','E'],numbers:[]}};
  /* посредник Σ ⊃ DE, Σ ⟂ π₁: Σ′ = D′E′, пересекаем стороны треугольника на π₁ */
  var d1=e1(D), dd=[e1(E)[0]-d1[0],e1(E)[1]-d1[1]], cut=[];
  for(var i=0;i<3;i++){ var P1=T[i], P2=T[(i+1)%3], r=x2(d1,dd,e1(P1),[e1(P2)[0]-e1(P1)[0],e1(P2)[1]-e1(P1)[1]]); if(r&&r.s>=-1e-9&&r.s<=1+1e-9) cut.push(lerp(P1,P2,r.s)); }
  if(cut.length<2){ for(var j=0;j<3&&cut.length<2;j++){ var Q1=T[j], Q2=T[(j+1)%3], r2=x2(d1,dd,e1(Q1),[e1(Q2)[0]-e1(Q1)[0],e1(Q2)[1]-e1(Q1)[1]]); if(r2) cut.push(lerp(Q1,Q2,r2.s)); } }
  var S1=cut[0], S2=cut[1], Kx=X.K, ext=function(p,q){var u=sub(q,p);return [sub(p,mul(u,0.15)),add(q,mul(u,0.15))];}, sp=ext(D,E);
  var sig=[[sp[0][0],sp[0][1],-5],[sp[1][0],sp[1][1],-5],[sp[1][0],sp[1][1],Math.max(A[2],Bp[2],C[2],D[2],E[2])+10],[sp[0][0],sp[0][1],Math.max(A[2],Bp[2],C[2],D[2],E[2])+10]];
  var V=visAgainst(D,E,T,n);
  var steps=[{t:'Даны плоскость ABC и прямая DE.',why:'Ищем точку K, общую для прямой и плоскости.',add:base},
    {t:'Через DE проводим посредник Σ ⟂ π₁: его горизонтальный след совпадает с D′E′.',why:'Проецирующая плоскость удобна: на π₁ она вырождается в прямую, и линия её пересечения с ABC видна сразу.',add:[{k:'pln',p:sig}]},
    {t:'Σ пересекает стороны треугольника в точках 1 и 2: 1′, 2′ — на D′E′, 1″, 2″ — по линиям связи.',why:'Обе точки лежат и в Σ, и в ABC, значит 12 — линия пересечения Σ и ABC.',add:[{k:'pt',n:'1',p:S1,c:'aux'},{k:'pt',n:'2',p:S2,c:'aux'},{k:'seg',a:S1,b:S2,c:'aux'}]},
    {t:'1″2″ пересекает D″E″ в точке K″; K′ — по линии связи на D′E′. K'+P('',Kx)+'.',why:'K лежит и на DE, и на прямой 12 плоскости ABC — это и есть точка встречи.',add:[{k:'pt',n:'K',p:Kx,c:'res'}]},
    {t:'Видимость — по конкурирующим точкам: на π₂ видно то, что ближе к нам, на π₁ — что выше. Невидимую часть DE — штрихом.',why:'Точка K делит прямую на части по разные стороны плоскости — видимость меняется только в K.',add:[{k:'crv',p:V.p,vis1:V.vis1,vis2:V.vis2,c:'res'}]}];
  return {id:'linePlane',title:'Пересечение прямой с плоскостью',given:P('A',A)+', '+P('B',Bp)+', '+P('C',C)+'; '+P('D',D)+', '+P('E',E),steps:steps,
    answer:{text:'Прямая DE пересекает плоскость ABC в точке K'+P('',Kx)+'. '+(X.t>=0&&X.t<=1?'K лежит между D и E.':'K на продолжении DE.')+(inTri2(e1(Kx),e1(A),e1(Bp),e1(C))?' K внутри треугольника.':' K вне треугольника — на продолжении плоскости.'),values:{K:Kx,t:X.t}},
    facts:{points:['A','B','C','D','E','K','1','2'],numbers:A.concat(Bp,C,D,E,Kx)}}; };

/* 7. Перпендикуляр к плоскости и расстояние от точки до плоскости */
B.perpendicular=function(o){ var A=o.A||[85,10,15], Bp=o.B||[50,50,65], C=o.C||[10,20,20], D=o.D||[30,70,15], T=[A,Bp,C], N=['A','B','C'], K=planeKind(A,Bp,C), n=K.n;
  if(K.code==='none') return {id:'perpendicular',title:'Перпендикуляр к плоскости',given:'',steps:[],answer:{text:K.name,values:{}},facts:{points:[],numbers:[]}};
  var t=dot(n,sub(A,D))/dot(n,n), Kf=add(D,mul(n,t)), dist=Math.abs(t)*len(n), h=levelLine(T,2,N), fr=levelLine(T,1,N), far=add(D,mul(n,t*1.25));
  var steps=[{t:'Плоскость ABC и точка D.',why:'Расстояние от точки до плоскости — длина перпендикуляра.',add:[{k:'pt',n:'A',p:A},{k:'pt',n:'B',p:Bp},{k:'pt',n:'C',p:C},{k:'crv',p:T,closed:1,c:'main'},{k:'pt',n:'D',p:D}]},
    {t:'Строим в плоскости горизонталь h и фронталь f.',why:'Теорема о проекциях прямого угла: перпендикуляр к плоскости на π₁ ⟂ h′, на π₂ ⟂ f″.',add:(h?[{k:'seg',a:h.V,b:h.M,c:'aux',lab:'h'}]:[]).concat(fr?[{k:'seg',a:fr.V,b:fr.M,c:'aux',lab:'f'}]:[])},
    {t:'Из D′ проводим прямую ⟂ h′, из D″ — прямую ⟂ f″: это проекции перпендикуляра.',why:'Прямой угол проецируется без искажения, если одна его сторона параллельна плоскости проекций (h ∥ π₁, f ∥ π₂).',add:[{k:'seg',a:D,b:far,c:'aux'}]},
    {t:'Основание K — пересечение перпендикуляра с плоскостью (посредником, как в задаче «прямая ∩ плоскость»). K'+P('',Kf)+'.',why:'Проекции K на проекциях перпендикуляра ещё не дают точку плоскости — её находят посредником.',add:[{k:'pt',n:'K',p:Kf,c:'res'},{k:'seg',a:D,b:Kf,c:'res'}]},
    {t:'Натуральная величина DK — способом прямоугольного треугольника: расстояние '+f(dist)+' мм.',why:'Перпендикуляр общего положения проецируется с искажением.',add:[]}];
  return {id:'perpendicular',title:'Расстояние от точки до плоскости',given:P('A',A)+', '+P('B',Bp)+', '+P('C',C)+'; '+P('D',D),steps:steps,answer:{text:'Основание перпендикуляра K'+P('',Kf)+', расстояние от D до плоскости ABC — '+f(dist)+' мм.',values:{K:Kf,dist:dist}},
    facts:{points:['A','B','C','D','K'],numbers:A.concat(Bp,C,D,Kf,[dist])}}; };

/* 8. Взаимное положение двух прямых */
B.twoLines=function(o){ var A=o.A||[80,10,20], Bp=o.B||[20,45,55], C=o.C||[75,40,60], D=o.D||[25,10,15], d1=sub(Bp,A), d2=sub(D,C), cr=crs(d1,d2), tri=dot(sub(C,A),cr), kind, txt, add_=[];
  if(len(cr)<1e-6*len(d1)*len(d2)) { kind=len(crs(sub(C,A),d1))<1e-6*len(d1)*len(sub(C,A))?'same':'par'; txt=kind==='par'?'параллельны: одноимённые проекции параллельны.':'совпадают.'; }
  else if(Math.abs(tri)<1e-6*len(cr)*Math.max(1,len(sub(C,A)))){ kind='cross'; var s=dot(crs(sub(C,A),d2),cr)/dot(cr,cr), X=add(A,mul(d1,s)); add_.push({k:'pt',n:'K',p:X,c:'res'}); txt='пересекаются в точке K'+P('',X)+': точки пересечения проекций K′ и K″ на одной линии связи.'; }
  else { kind='skew'; var r=x2(e2(A),[e2(Bp)[0]-e2(A)[0],e2(Bp)[1]-e2(A)[1]],e2(C),[e2(D)[0]-e2(C)[0],e2(D)[1]-e2(C)[1]]);
    if(r){ var P1=lerp(A,Bp,r.t), P2=lerp(C,D,r.s); add_.push({k:'pt',n:'1',p:P1,c:'aux'},{k:'pt',n:'2',p:P2,c:'aux'});
      txt='скрещиваются: точки пересечения проекций не на одной линии связи. На π₂ конкурируют точка 1 на AB (y = '+f(P1[1])+') и 2 на CD (y = '+f(P2[1])+') — видна '+(P1[1]>P2[1]?'1, AB перед CD':'2, CD перед AB')+'.'; }
    else txt='скрещиваются.'; }
  return {id:'twoLines',title:'Взаимное положение прямых',given:P('A',A)+', '+P('B',Bp)+'; '+P('C',C)+', '+P('D',D),
    steps:[{t:'Строим проекции прямых AB и CD.',why:'Положение прямых читают по их проекциям.',add:[{k:'pt',n:'A',p:A},{k:'pt',n:'B',p:Bp},{k:'pt',n:'C',p:C},{k:'pt',n:'D',p:D},{k:'seg',a:A,b:Bp,c:'main'},{k:'seg',a:C,b:D,c:'main'}]},
      {t:'Смотрим на точки пересечения проекций: на одной линии связи — пересекаются; одноимённые проекции параллельны — параллельны; иначе — скрещиваются.',why:'Общая точка двух прямых имеет одни проекции на обеих — значит, лежит на одной линии связи.',add:add_},
      {t:'Прямые '+txt,why:kind==='skew'?'У скрещивающихся прямых «пересечения» проекций — это конкурирующие точки: по ним определяют видимость.':'',add:[]}],
    answer:{text:'AB и CD '+txt,values:{kind:kind}},facts:{points:['A','B','C','D','K','1','2'],numbers:A.concat(Bp,C,D)}}; };

/* 9. Линия пересечения двух плоскостей (две точки — по задаче «прямая ∩ плоскость») */
B.twoPlanes=function(o){ var A=o.A||[90,15,10], Bp=o.B||[45,55,70], C=o.C||[10,10,25], D=o.D||[80,50,55], E=o.E||[60,5,5], F=o.F||[15,40,60], n=planeKind(A,Bp,C).n, m=planeKind(D,E,F).n;
  if(len(crs(n,m))<1e-6*len(n)*len(m)) return {id:'twoPlanes',title:'Пересечение плоскостей',given:'',steps:[],answer:{text:'Плоскости параллельны — общей линии нет.',values:{}},facts:{points:[],numbers:[]}};
  /* стороны обоих треугольников с другой плоскостью; сначала — те, что пересекают её в пределах стороны */
  var ed=[['D','E',D,E,A,n,'ABC'],['D','F',D,F,A,n,'ABC'],['E','F',E,F,A,n,'ABC'],['A','B',A,Bp,D,m,'DEF'],['A','C',A,C,D,m,'DEF'],['B','C',Bp,C,D,m,'DEF']], cand=[];
  ed.forEach(function(x){ var r=linePlane(x[2],x[3],x[4],x[5]); if(r) cand.push({K:r.K,e:x[0]+x[1],pl:x[6],sc:r.t>=0&&r.t<=1?0:Math.min(Math.abs(r.t),Math.abs(r.t-1))}); });
  cand.sort(function(a,b){return a.sc-b.sc;}); var c1=cand[0], c2=cand.filter(function(c){return len(sub(c.K,c1.K))>1;})[0]||cand[1];
  var K1=c1.K, K2=c2.K, used=[c1.e+' с плоскостью '+c1.pl,c2.e+' с плоскостью '+c2.pl];
  return {id:'twoPlanes',title:'Линия пересечения плоскостей',given:'ABC и DEF',steps:[
    {t:'Даны плоскости ABC и DEF.',why:'Линия пересечения — прямая: достаточно двух общих точек.',add:[{k:'pt',n:'A',p:A},{k:'pt',n:'B',p:Bp},{k:'pt',n:'C',p:C},{k:'crv',p:[A,Bp,C],closed:1,c:'main'},{k:'pt',n:'D',p:D},{k:'pt',n:'E',p:E},{k:'pt',n:'F',p:F},{k:'crv',p:[D,E,F],closed:1,c:'thin'}]},
    {t:'Точка K₁ — пересечение прямой '+used[0]+' (посредник через эту прямую). K₁'+P('',K1)+'.',why:'Сторона одной плоскости — прямая; её встреча с другой плоскостью — общая точка обеих.',add:[{k:'pt',n:'K₁',p:K1,c:'res'}]},
    {t:'Точка K₂ — так же: прямая '+used[1]+'. K₂'+P('',K2)+'.',why:'Вторая общая точка.',add:[{k:'pt',n:'K₂',p:K2,c:'res'}]},
    {t:'K₁K₂ — линия пересечения плоскостей.',why:'Две точки задают прямую.',add:[{k:'seg',a:K1,b:K2,c:'res'}]}],
    answer:{text:'Линия пересечения проходит через K₁'+P('',K1)+' и K₂'+P('',K2)+'.',values:{K1:K1,K2:K2}},facts:{points:['A','B','C','D','E','F','K₁','K₂'],numbers:A.concat(Bp,C,D,E,F,K1,K2)}}; };

/* 10. Замена плоскостей проекций: натуральная величина отрезка (π₄ ∥ AB, π₄ ⟂ π₁) */
B.replace=function(o){ var A=o.A||[75,15,15], Bp=o.B||[20,40,50], a=e1(A), b=e1(Bp), u=[b[0]-a[0],b[1]-a[1]], L=Math.hypot(u[0],u[1]);
  if(L<1e-6) return {id:'replace',title:'Замена плоскостей',given:'',steps:[],answer:{text:'AB ⟂ π₁ — натуральная величина уже на π₂.',values:{}},facts:{points:[],numbers:[]}};
  var ux=[u[0]/L,u[1]/L], nr=[ux[1],-ux[0]]; if(nr[1]<0) nr=[-nr[0],-nr[1]];   /* новая ось — ниже A′B′ */
  var off=15, foot=function(p){return [p[0]+nr[0]*off,p[1]+nr[1]*off];}, fa=foot(a), fb=foot(b), A4=[fa[0]+nr[0]*A[2],fa[1]+nr[1]*A[2]], B4=[fb[0]+nr[0]*Bp[2],fb[1]+nr[1]*Bp[2]];
  var ext=function(p,q,k){return [[p[0]-(q[0]-p[0])*k,p[1]-(q[1]-p[1])*k],[q[0]+(q[0]-p[0])*k,q[1]+(q[1]-p[1])*k]];}, ax=ext(fa,fb,0.35), NV=Math.hypot(B4[0]-A4[0],B4[1]-A4[1]), alpha=Math.atan2(Math.abs(Bp[2]-A[2]),L)*DEG;
  /* в пространстве: π₄ — вертикальная плоскость через новую ось; A₄ — проекция A на π₄ */
  var to3=function(q,z){return [-q[0],q[1],z||0];}, zt=Math.max(A[2],Bp[2])+15, p4=[to3(ax[0],0),to3(ax[1],0),to3(ax[1],zt),to3(ax[0],zt)], A4s=to3(fa,A[2]), B4s=to3(fb,Bp[2]);
  return {id:'replace',title:'Замена плоскостей проекций',given:P('A',A)+', '+P('B',Bp),steps:[
    {t:'Отрезок AB общего положения: обе проекции искажены.',why:'Цель — поставить AB параллельно новой плоскости проекций.',add:[{k:'pt',n:'A',p:A},{k:'pt',n:'B',p:Bp},{k:'seg',a:A,b:Bp,c:'main'}]},
    {t:'Вводим π₄ ⟂ π₁ и ∥ AB: новая ось x₁₄ ∥ A′B′.',why:'Новая плоскость обязательно ⟂ одной из старых — иначе чертёж не будет ортогональным.',add:[{k:'ep',t:'seg',a:ax[0],b:ax[1],c:'aux',lab:'x₁₄'},{k:'pln',p:p4}]},
    {t:'Из A′ и B′ — линии связи ⟂ x₁₄; на них от новой оси откладываем высоты точек (берём с π₂: '+f(A[2])+' и '+f(Bp[2])+' мм).',why:'Высота точки над π₁ не меняется — π₁ осталась: расстояние от новой проекции до новой оси равно расстоянию от старой до старой.',
      add:[{k:'ep',t:'seg',a:a,b:A4,c:'thin'},{k:'ep',t:'seg',a:b,b:B4,c:'thin'},{k:'ep',t:'pt',p:A4,n:'A₄',c:'res'},{k:'ep',t:'pt',p:B4,n:'B₄',c:'res'},{k:'seg',a:A,b:A4s,c:'thin',v:''},{k:'seg',a:Bp,b:B4s,c:'thin',v:''},{k:'pt',n:'A₄',p:A4s,pl:'',c:'res'},{k:'pt',n:'B₄',p:B4s,pl:'',c:'res'}]},
    {t:'A₄B₄ = '+f(NV)+' мм — натуральная величина; угол A₄B₄ с x₁₄ — α = '+f(alpha)+'° (наклон к π₁).',why:'AB ∥ π₄ — на π₄ отрезок без искажения.',add:[{k:'ep',t:'seg',a:A4,b:B4,c:'res',lab:'н. в.'},{k:'seg',a:A4s,b:B4s,c:'res',v:''}]}],
    answer:{text:'После замены π₂ на π₄ ∥ AB: A₄B₄ = '+f(NV)+' мм — натуральная величина, угол с π₁ — '+f(alpha)+'°. Вторая замена (π₅ ⟂ AB) сделала бы AB проецирующей — так находят расстояния до прямой.',values:{nv:NV,alpha:alpha}},
    facts:{points:['A','B','A₄','B₄'],numbers:A.concat(Bp,[NV,alpha])}}; };

/* 11. Вращение вокруг проецирующей оси: отрезок → фронталь */
B.rotate=function(o){ var A=o.A||[75,15,15], Bp=o.B||[30,45,55], dx=Bp[0]-A[0], dy=Bp[1]-A[1], r=Math.hypot(dx,dy), sg=dx>=0?1:-1, B1=[A[0]+sg*r,A[1],Bp[2]], NV=len(sub(B1,A)), alpha=Math.atan2(Math.abs(Bp[2]-A[2]),r)*DEG;
  var a0=Math.atan2(dy,dx), a1=sg>0?0:Math.PI, arc=[], d=a1-a0; if(d>Math.PI) d-=2*Math.PI; if(d<-Math.PI) d+=2*Math.PI;
  for(var i=0;i<=40;i++){ var ang=a0+d*i/40; arc.push([A[0]+r*Math.cos(ang),A[1]+r*Math.sin(ang),Bp[2]]); }
  var axis=[[A[0],A[1],-5],[A[0],A[1],Math.max(A[2],Bp[2])+15]];
  return {id:'rotate',title:'Способ вращения',given:P('A',A)+', '+P('B',Bp),steps:[
    {t:'Отрезок AB общего положения.',why:'Поворачиваем его так, чтобы он стал параллелен π₂ (фронталью).',add:[{k:'pt',n:'A',p:A},{k:'pt',n:'B',p:Bp},{k:'seg',a:A,b:Bp,c:'main'}]},
    {t:'Ось вращения i ⟂ π₁ через точку A — A на месте.',why:'Ось через конец отрезка экономит построения: одна точка неподвижна.',add:[{k:'seg',a:axis[0],b:axis[1],c:'aux',lab:'i',dash:1}]},
    {t:'B вращается по окружности в горизонтальной плоскости: на π₁ — дуга с центром A′ до положения A′B₁′ ∥ оси x, на π₂ — B″ идёт по прямой ∥ оси x.',why:'Точка вращается в плоскости ⟂ оси: на π₁ окружность без искажения, на π₂ — отрезок ∥ оси.',add:[{k:'crv',p:arc,c:'aux',dash:1},{k:'pt',n:'B₁',p:B1,c:'res'}]},
    {t:'A″B₁″ = '+f(NV)+' мм — натуральная величина, угол с осью x — α = '+f(alpha)+'°.',why:'После поворота AB ∥ π₂ — фронталь, на π₂ без искажения.',add:[{k:'seg',a:A,b:B1,c:'res'}]}],
    answer:{text:'Повернули AB вокруг оси i ⟂ π₁ через A до фронтали AB₁: натуральная величина '+f(NV)+' мм, угол с π₁ '+f(alpha)+'°.',values:{nv:NV,alpha:alpha,B1:B1}},facts:{points:['A','B','B₁'],numbers:A.concat(Bp,B1,[NV,alpha])}}; };

/* ── поверхности: каркас для 3D и очерк для эпюра ── */
function circ(c,r,z,N,a0,a1){ var out=[]; N=N||64; a0=a0||0; a1=a1==null?2*Math.PI:a1; for(var i=0;i<=N;i++){ var t=a0+(a1-a0)*i/N; out.push([c[0]+r*Math.cos(t),c[1]+r*Math.sin(t),z]); } return out; }
function cone(S){ var O=S.O, R=S.R, H=S.H, V=[O[0],O[1],O[2]+H], wire=[], i;
  for(i=0;i<12;i++){ var a=i/12*2*Math.PI; wire.push([V,[O[0]+R*Math.cos(a),O[1]+R*Math.sin(a),O[2]]]); }
  [0.33,0.66].forEach(function(k){ wire.push(circ(O,R*(1-k),O[2]+H*k)); });
  var base=circ(O,R,O[2]);
  return {V:V,r:function(z){return R*(1-(z-O[2])/H);},objs:[{k:'wire',l:wire},{k:'crv',p:base,c:'main',v:'12'},{k:'seg',a:V,b:[O[0]-R,O[1],O[2]],c:'main',v:'2'},{k:'seg',a:V,b:[O[0]+R,O[1],O[2]],c:'main',v:'2'},{k:'pt',n:'S',p:V,c:'main'}]}; }
function cylinder(S){ var O=S.O, R=S.R, H=S.H, wire=[], i; for(i=0;i<12;i++){ var a=i/12*2*Math.PI, x=O[0]+R*Math.cos(a), y=O[1]+R*Math.sin(a); wire.push([[x,y,O[2]],[x,y,O[2]+H]]); }
  return {objs:[{k:'wire',l:wire},{k:'crv',p:circ(O,R,O[2]),c:'main'},{k:'crv',p:circ(O,R,O[2]+H),c:'main',v:'2'},{k:'seg',a:[O[0]-R,O[1],O[2]],b:[O[0]-R,O[1],O[2]+H],c:'main',v:'2'},{k:'seg',a:[O[0]+R,O[1],O[2]],b:[O[0]+R,O[1],O[2]+H],c:'main',v:'2'}]}; }
function sphere(S){ var C=S.C, R=S.R, wire=[], i, j;
  for(i=1;i<6;i++){ var z=C[2]-R+2*R*i/6; wire.push(circ(C,Math.sqrt(Math.max(0,R*R-(z-C[2])*(z-C[2]))),z,48)); }
  for(i=0;i<6;i++){ var a=i/6*Math.PI, m=[]; for(j=0;j<=48;j++){ var t=j/48*2*Math.PI; m.push([C[0]+R*Math.sin(t)*Math.cos(a),C[1]+R*Math.sin(t)*Math.sin(a),C[2]+R*Math.cos(t)]); } wire.push(m); }
  var eq=circ(C,R,C[2]), mer=[]; for(j=0;j<=64;j++){ var u=j/64*2*Math.PI; mer.push([C[0]+R*Math.cos(u),C[1],C[2]+R*Math.sin(u)]); }
  return {objs:[{k:'wire',l:wire},{k:'crv',p:eq,c:'main',v:'1'},{k:'crv',p:mer,c:'main',v:'2'}]}; }

/* 12. Точка на поверхности: конус, цилиндр, сфера — по K″ найти K′ (параллель / образующая / вырожденная проекция) */
B.surfacePoint=function(o){ var type=o.surf||'cone', K2=o.K||null, vis=o.back?-1:1, res, steps=[], S, objs, y, txt, x, z, r;
  if(type==='cylinder'){ S={O:o.O||[50,40,0],R:o.R||30,H:o.H||70}; objs=cylinder(S).objs; x=K2?K2[0]:S.O[0]+15; z=K2?(K2[2]!=null?K2[2]:K2[1]):40;
    var q=S.R*S.R-(x-S.O[0])*(x-S.O[0]); if(q<0||z<S.O[2]||z>S.O[2]+S.H) return {id:'surfacePoint',title:'Точка на цилиндре',given:'',steps:[{t:'K″ вне очерка цилиндра — такой точки на поверхности нет.',why:'',add:objs}],answer:{text:'Точка с такой фронтальной проекцией не лежит на цилиндре.',values:{}},facts:{points:['K'],numbers:[]}};
    y=S.O[1]+vis*Math.sqrt(q); res=[x,y,z];
    steps=[{t:'Цилиндр с осью ⟂ π₁ и фронтальная проекция K″ точки на его поверхности ('+(vis>0?'видимая':'невидимая')+').',why:'',add:objs.concat([{k:'pt',n:'K',p:res,pl:'2',c:'res'}])},
      {t:'Горизонтальная проекция цилиндра — окружность (вырожденная): на ней лежат проекции всех его точек.',why:'Цилиндр проецирующий: образующие ⟂ π₁ проецируются в точки окружности.',add:[]},
      {t:'Линия связи из K″ до окружности: '+(vis>0?'передняя':'задняя')+' дуга — K′. y = '+f(y)+' мм.',why:'K″ видна на π₂ — точка на передней половине (ближе к нам).',add:[{k:'pt',n:'K',p:res,c:'res'}]}];
    txt='K'+P('',res)+' — на '+(vis>0?'передней':'задней')+' половине цилиндра.'; }
  else if(type==='sphere'){ S={C:o.C||[50,45,45],R:o.R||35}; objs=sphere(S).objs; x=K2?K2[0]:S.C[0]+12; z=K2?(K2[2]!=null?K2[2]:K2[1]):S.C[2]+15;
    r=Math.sqrt(Math.max(0,S.R*S.R-(z-S.C[2])*(z-S.C[2]))); var q2=r*r-(x-S.C[0])*(x-S.C[0]); if(q2<0) return {id:'surfacePoint',title:'Точка на сфере',given:'',steps:[{t:'K″ вне очерка сферы.',why:'',add:objs}],answer:{text:'Такой точки на сфере нет.',values:{}},facts:{points:['K'],numbers:[]}};
    y=S.C[1]+vis*Math.sqrt(q2); res=[x,y,z];
    steps=[{t:'Сфера и K″ на её поверхности.',why:'Через точку сферы проходит параллель — окружность в горизонтальной плоскости.',add:objs.concat([{k:'pt',n:'K',p:res,pl:'2',c:'res'}])},
      {t:'Через K″ проводим параллель: на π₂ — отрезок ∥ оси, его половина — радиус r = '+f(r)+' мм.',why:'Горизонтальная плоскость режет сферу по окружности; на π₂ она вырождается в отрезок.',add:[{k:'crv',p:circ(S.C,r,z),c:'aux'}]},
      {t:'На π₁ параллель — окружность радиуса r; линия связи из K″ — K′ на '+(vis>0?'передней':'задней')+' половине. y = '+f(y)+' мм.',why:'Параллель ∥ π₁ — проецируется без искажения.',add:[{k:'pt',n:'K',p:res,c:'res'}]}];
    txt='K'+P('',res)+'; параллель радиуса '+f(r)+' мм.'; }
  else { S={O:o.O||[50,45,0],R:o.R||38,H:o.H||80}; var cn=cone(S); objs=cn.objs; x=K2?K2[0]:S.O[0]+10; z=K2?(K2[2]!=null?K2[2]:K2[1]):30;
    r=cn.r(z); var q3=r*r-(x-S.O[0])*(x-S.O[0]); if(q3<0||z<S.O[2]||z>S.O[2]+S.H) return {id:'surfacePoint',title:'Точка на конусе',given:'',steps:[{t:'K″ вне очерка конуса.',why:'',add:objs}],answer:{text:'Такой точки на конусе нет.',values:{}},facts:{points:['K'],numbers:[]}};
    y=S.O[1]+vis*Math.sqrt(q3); res=[x,y,z];
    var V=cn.V, kb=[V[0]+(res[0]-V[0])*S.H/(S.H-z+S.O[2]),V[1]+(res[1]-V[1])*S.H/(S.H-z+S.O[2]),S.O[2]];
    steps=[{t:'Конус вращения и фронтальная проекция K″ точки на поверхности.',why:'Найти вторую проекцию можно через линию поверхности, проходящую через точку: параллель или образующую.',add:objs.concat([{k:'pt',n:'K',p:res,pl:'2',c:'res'}])},
      {t:'Способ параллели: через K″ — горизонтальный отрезок до очерка, его половина — радиус r = '+f(r)+' мм.',why:'Параллель лежит в горизонтальной плоскости, на π₂ вырождается в отрезок.',add:[{k:'crv',p:circ(S.O,r,z),c:'aux'}]},
      {t:'На π₁ — окружность радиуса r с центром S′; линия связи из K″ — K′ ('+(vis>0?'передняя':'задняя')+' половина). y = '+f(y)+' мм.',why:'На π₁ конус виден сверху целиком — K′ видна в любом случае.',add:[{k:'pt',n:'K',p:res,c:'res'}]},
      {t:'Проверка образующей: S″K″ до основания — точка 1″, по связи 1′ на окружности основания; K′ на S′1′.',why:'Два способа дают одну точку — так проверяют себя.',add:[{k:'seg',a:V,b:kb,c:'thin'},{k:'pt',n:'1',p:kb,c:'aux'}]}];
    txt='K'+P('',res)+'; параллель радиуса '+f(r)+' мм.'; }
  return {id:'surfacePoint',title:'Точка на поверхности: '+({cone:'конус',cylinder:'цилиндр',sphere:'сфера'})[type],given:'K″('+f(res[0])+'; '+f(res[2])+')',steps:steps,answer:{text:txt,values:{K:res}},facts:{points:['K','S','1'],numbers:res.concat([r||0])}}; };

/* сечение плоскостью ⟂ π₂: z = z0 + k·(x − x0); точки кривой: [x, y±, z] */
function sectionPts(fz,feas,yOf,x0,x1,N){ var X=[], i, xs, ok=function(x){return feas(x);};
  N=N||240; var lo=null, hi=null; for(i=0;i<=N;i++){ xs=x0+(x1-x0)*i/N; if(ok(xs)){ if(lo==null) lo=xs; hi=xs; } }
  if(lo==null) return null;
  var bis=function(a,b){ for(var j=0;j<50;j++){ var m=(a+b)/2; if(ok(m)===ok(a)) a=m; else b=m; } return ok(a)?a:b; }, st=(x1-x0)/N;
  lo=lo-st>=x0?bis(lo-st,lo):lo; hi=hi+st<=x1?bis(hi+st,hi):hi;
  for(i=0;i<=120;i++){ xs=lo+(hi-lo)*(0.5-0.5*Math.cos(Math.PI*i/120)); X.push(xs); }
  var up=X.map(function(x){return [x,yOf(x,1),fz(x)];}), dn=X.map(function(x){return [x,yOf(x,-1),fz(x)];}).reverse();
  return {loop:up.concat(dn),lo:lo,hi:hi}; }
/* 13. Сечение конуса / цилиндра / сферы фронтально-проецирующей плоскостью: тип кривой, опорные точки, видимость */
B.section=function(o){ var type=o.surf||'cone', phi=(o.phi==null?30:o.phi), k=Math.tan(phi/DEG), objs, S, fz, feas, yOf, x0, x1, ctr, kind, txt, steps, extra=[];
  if(type==='cylinder'){ S={O:o.O||[50,45,0],R:o.R||30,H:o.H||80}; ctr=[S.O[0],S.O[2]+(o.z0||40)]; objs=cylinder(S).objs;
    fz=function(x){return ctr[1]+k*(x-ctr[0]);}; feas=function(x){var z=fz(x);return Math.abs(x-S.O[0])<=S.R+1e-9&&z>=S.O[2]-1e-9&&z<=S.O[2]+S.H+1e-9;};
    yOf=function(x,s){return S.O[1]+s*Math.sqrt(Math.max(0,S.R*S.R-(x-S.O[0])*(x-S.O[0])));}; x0=S.O[0]-S.R; x1=S.O[0]+S.R;
    kind=phi<1e-6?'окружность':'эллипс'; txt='Плоскость под '+f(phi)+'° к π₁ режет цилиндр по '+(kind==='эллипс'?'эллипсу: малая ось 2R = '+f(2*S.R)+' мм, большая 2R/cos φ = '+f(2*S.R/Math.cos(phi/DEG))+' мм':'окружности')+'.'; }
  else if(type==='sphere'){ S={C:o.C||[50,45,45],R:o.R||38}; ctr=[S.C[0],S.C[2]+(o.z0||12)]; objs=sphere(S).objs;
    fz=function(x){return ctr[1]+k*(x-ctr[0]);}; var g=function(x){var z=fz(x);return S.R*S.R-(x-S.C[0])*(x-S.C[0])-(z-S.C[2])*(z-S.C[2]);}; feas=function(x){return g(x)>=-1e-9;};
    yOf=function(x,s){return S.C[1]+s*Math.sqrt(Math.max(0,g(x)));}; x0=S.C[0]-S.R; x1=S.C[0]+S.R;
    var nrm=[-k,0,1], dd=Math.abs(dot(nrm,sub(S.C,[ctr[0],0,ctr[1]])))/len(nrm), rc=Math.sqrt(Math.max(0,S.R*S.R-dd*dd)); kind='окружность';
    txt='Любое сечение сферы — окружность: здесь радиус '+f(rc)+' мм (расстояние от центра до плоскости '+f(dd)+' мм). На π₁ она проецируется эллипсом, на π₂ — отрезком.'; extra.push(rc,dd); }
  else { S={O:o.O||[50,45,0],R:o.R||38,H:o.H||80}; var cn=cone(S); objs=cn.objs; ctr=[S.O[0],S.O[2]+(o.z0||Math.round(S.H*0.4))];
    fz=function(x){return ctr[1]+k*(x-ctr[0]);}; feas=function(x){var z=fz(x), r=cn.r(z);return z>=S.O[2]-1e-9&&z<=S.O[2]+S.H&&r>=Math.abs(x-S.O[0])-1e-9;};
    yOf=function(x,s){var r=cn.r(fz(x));return S.O[1]+s*Math.sqrt(Math.max(0,r*r-(x-S.O[0])*(x-S.O[0])));}; x0=S.O[0]-S.R-1; x1=S.O[0]+S.R+1;
    var gam=Math.atan2(S.H,S.R)*DEG; kind=phi<1e-6?'окружность':Math.abs(phi-gam)<0.05?'парабола':phi<gam?'эллипс':'гипербола';
    txt='Угол плоскости '+f(phi)+'°, угол образующей с основанием '+f(gam)+'°: '+(kind==='эллипс'?'плоскость круче образующей не стоит — пересекает все образующие: эллипс':kind==='парабола'?'плоскость ∥ образующей — парабола':kind==='гипербола'?'плоскость круче образующей (∥ двум образующим) — гипербола':'плоскость ⟂ оси — окружность')+'.'; extra.push(gam); }
  var sec=sectionPts(fz,feas,yOf,x0,x1);
  if(!sec) return {id:'section',title:'Сечение',given:'',steps:[{t:'Плоскость не пересекает поверхность.',why:'',add:objs}],answer:{text:'Сечения нет.',values:{}},facts:{points:[],numbers:[]}};
  var cy=type==='sphere'?S.C[1]:S.O[1], pl=sec.loop, v2=pl.map(function(p){return p[1]>=cy-1e-6;}), v1=pl.map(function(p){return type==='sphere'?p[2]>=S.C[2]-1e-6:true;});
  var span=[x0-12,x1+12], Y=[cy-50,cy+50], sig=[[span[0],Y[0],fz(span[0])],[span[1],Y[0],fz(span[1])],[span[1],Y[1],fz(span[1])],[span[0],Y[1],fz(span[0])]];
  var P1=[sec.lo,cy,fz(sec.lo)], P2=[sec.hi,cy,fz(sec.hi)], mids=[0.3,0.55,0.8].map(function(t){var x=sec.lo+(sec.hi-sec.lo)*t;return [[x,yOf(x,1),fz(x)],[x,yOf(x,-1),fz(x)]];});
  steps=[{t:'Поверхность и секущая плоскость Σ ⟂ π₂ под углом '+f(phi)+'° к π₁.',why:'Σ проецирующая: на π₂ она — прямая Σ″, и фронтальная проекция сечения уже есть — отрезок на Σ″.',add:objs.concat([{k:'pln',p:sig},{k:'seg',a:sig[0],b:sig[1],c:'aux',v:'2',sp:false,lab:'Σ″'}])},
    {t:'Опорные точки: на очерке π₂ (главный меридиан/образующие) — 1 и 2, крайние точки сечения.',why:'Опорные точки — крайние, высшая и низшая, точки на очерках (смены видимости) — строят первыми.',add:[{k:'pt',n:'1',p:P1,c:'res'},{k:'pt',n:'2',p:P2,c:'res'}]},
    {t:'Промежуточные точки: на Σ″ берём точки 3–8 и находим их на π₁ — '+(type==='cylinder'?'по окружности основания (вырожденная проекция).':'по параллелям: горизонтальная плоскость режет поверхность по окружности.'),why:'Точки сечения лежат и на поверхности, и в Σ — их ищем на линиях поверхности.',
      add:[].concat.apply([],mids.map(function(m,i){return [{k:'pt',n:String(3+2*i),p:m[0],c:'aux'},{k:'pt',n:String(4+2*i),p:m[1],c:'aux'}];}))},
    {t:'Соединяем плавной кривой с учётом видимости: на π₂ видна передняя часть, на π₁ — '+(type==='sphere'?'верхняя.':'вся (поверхность видна сверху).'),why:'Видимость меняется в точках на очерке.',add:[{k:'crv',p:pl,closed:1,vis1:v1,vis2:v2,c:'res'}]},
    {t:'Кривая сечения — '+kind+'.',why:txt,add:[]}];
  return {id:'section',title:'Сечение '+({cone:'конуса',cylinder:'цилиндра',sphere:'сферы'})[type]+' плоскостью',given:'φ = '+f(phi)+'°',steps:steps,answer:{text:txt,values:{kind:kind,phi:phi}},facts:{points:['1','2','3','4','5','6','7','8','S'],numbers:[phi].concat(extra,P1,P2)}}; };

/* 14. Пересечение поверхностей: конус ∩ сфера, способ вспомогательных горизонтальных плоскостей */
B.surfaces=function(o){ var S={O:o.O||[50,45,0],R:o.R||40,H:o.H||85}, cn=cone(S), sp={C:o.C||[78,45,30],R:o.Rs||28}, sph=sphere(sp), up=[], dn=[], aux=[], z, N=160;
  var cc=function(c1,r1,c2,r2){ var dx=c2[0]-c1[0], dy=c2[1]-c1[1], d=Math.hypot(dx,dy); if(d<1e-9||d>r1+r2||d<Math.abs(r1-r2)) return null; var a=(r1*r1-r2*r2+d*d)/(2*d), h=Math.sqrt(Math.max(0,r1*r1-a*a)), mx=c1[0]+a*dx/d, my=c1[1]+a*dy/d; return [[mx-h*dy/d,my+h*dx/d],[mx+h*dy/d,my-h*dx/d]]; };
  var lo=Math.max(S.O[2],sp.C[2]-sp.R), hi=Math.min(S.O[2]+S.H,sp.C[2]+sp.R);
  for(var i=0;i<=N;i++){ z=lo+(hi-lo)*i/N; var r1=cn.r(z), r2=Math.sqrt(Math.max(0,sp.R*sp.R-(z-sp.C[2])*(z-sp.C[2]))), X=cc(S.O,r1,sp.C,r2);
    if(X){ var a=[X[0][0],X[0][1],z], b=[X[1][0],X[1][1],z]; if(a[1]<b[1]){ var t=a; a=b; b=t; } up.push(a); dn.push(b); } }
  if(!up.length) return {id:'surfaces',title:'Пересечение поверхностей',given:'',steps:[{t:'Поверхности не пересекаются.',why:'',add:cn.objs.concat(sph.objs)}],answer:{text:'Общих точек нет.',values:{}},facts:{points:[],numbers:[]}};
  var loop=up.concat(dn.slice().reverse()), v2=loop.map(function(p){return p[1]>=S.O[1]-1e-6&&p[1]>=sp.C[1]-1e-6;}), v1=loop.map(function(p){return p[2]>=sp.C[2]-1e-6;});
  var top=up[up.length-1], bot=up[0];
  [0.3,0.55,0.8].forEach(function(t,j){ var zz=lo+(hi-lo)*t, r1=cn.r(zz), r2=Math.sqrt(Math.max(0,sp.R*sp.R-(zz-sp.C[2])*(zz-sp.C[2]))), X=cc(S.O,r1,sp.C,r2); aux.push({k:'crv',p:circ(S.O,r1,zz,48),c:'thin'},{k:'crv',p:circ(sp.C,r2,zz,48),c:'thin'});
    if(X) aux.push({k:'pt',n:String(3+2*j),p:[X[0][0],X[0][1],zz],c:'aux'},{k:'pt',n:String(4+2*j),p:[X[1][0],X[1][1],zz],c:'aux'}); });
  return {id:'surfaces',title:'Пересечение поверхностей',given:'конус и сфера',steps:[
    {t:'Конус вращения и сфера. Ищем их линию пересечения.',why:'Линия пересечения поверхностей — множество их общих точек.',add:cn.objs.concat(sph.objs)},
    {t:'Опорные точки: у поверхностей общая фронтальная плоскость симметрии — очерки на π₂ пересекаются в высшей 1 и низшей 2 точках.',why:'Точки на очерках — характерные: крайние и точки смены видимости.',add:[{k:'pt',n:'1',p:top,c:'res'},{k:'pt',n:'2',p:bot,c:'res'}]},
    {t:'Вспомогательные горизонтальные плоскости: каждая режет и конус, и сферу по окружностям; их точки пересечения (на π₁) — точки линии.',why:'Посредник выбирают так, чтобы обе линии сечения были простыми — здесь окружности, видимые на π₁ без искажения.',add:aux},
    {t:'Соединяем точки плавной кривой с учётом видимости: на π₂ видна часть, видимая на обеих поверхностях.',why:'Точка линии видна, только если видна на каждой из поверхностей.',add:[{k:'crv',p:loop,closed:1,vis1:v1,vis2:v2,c:'res'}]}],
    answer:{text:'Линия пересечения — пространственная кривая между высотами '+f(bot[2])+' и '+f(top[2])+' мм; построена способом вспомогательных секущих плоскостей (горизонтальных).',values:{zmin:bot[2],zmax:top[2]}},
    facts:{points:['1','2','3','4','5','6','7','8','S'],numbers:[bot[2],top[2]]}}; };

/* ── тела для «прямая ∩ поверхность»: неявное уравнение, передняя и верхняя поверхность (видимость), сечение плоскостью ⟂ π₂ ── */
function body(type,o){ var S, m;
  if(type==='sphere'){ S={C:o.C||[50,45,40],R:o.R||32}; m={S:S,objs:sphere(S).objs,name:'сфера',acc:'сферу',
      hit:function(A,d){ var f=sub(A,S.C), a=dot(d,d), b=2*dot(f,d), c=dot(f,f)-S.R*S.R; return quad(a,b,c).map(function(t){return {t:t,ok:true};}); },
      front:function(x,z){ var q=S.R*S.R-(x-S.C[0])*(x-S.C[0])-(z-S.C[2])*(z-S.C[2]); return q>=0?S.C[1]+Math.sqrt(q):null; },
      top:function(x,y){ var q=S.R*S.R-(x-S.C[0])*(x-S.C[0])-(y-S.C[1])*(y-S.C[1]); return q>=0?S.C[2]+Math.sqrt(q):null; },
      sec:function(fz){ return {feas:function(x){var z=fz(x);return S.R*S.R-(x-S.C[0])*(x-S.C[0])-(z-S.C[2])*(z-S.C[2])>=-1e-9;},yOf:function(x,sg){var z=fz(x);return S.C[1]+sg*Math.sqrt(Math.max(0,S.R*S.R-(x-S.C[0])*(x-S.C[0])-(z-S.C[2])*(z-S.C[2])));},x0:S.C[0]-S.R,x1:S.C[0]+S.R}; }}; }
  else if(type==='cylinder'){ S={O:o.O||[50,45,0],R:o.R||28,H:o.H||75}; m={S:S,objs:cylinder(S).objs,name:'цилиндр',acc:'цилиндр',
      hit:function(A,d){ var a=d[0]*d[0]+d[1]*d[1], b=2*((A[0]-S.O[0])*d[0]+(A[1]-S.O[1])*d[1]), c=(A[0]-S.O[0])*(A[0]-S.O[0])+(A[1]-S.O[1])*(A[1]-S.O[1])-S.R*S.R;
        return quad(a,b,c).map(function(t){ var z=A[2]+t*d[2]; return {t:t,ok:z>=S.O[2]-1e-9&&z<=S.O[2]+S.H+1e-9}; }); },
      front:function(x,z){ var q=S.R*S.R-(x-S.O[0])*(x-S.O[0]); return q>=0&&z>=S.O[2]&&z<=S.O[2]+S.H?S.O[1]+Math.sqrt(q):null; },
      top:function(x,y){ return (x-S.O[0])*(x-S.O[0])+(y-S.O[1])*(y-S.O[1])<=S.R*S.R?S.O[2]+S.H:null; },
      sec:function(fz){ return {feas:function(x){var z=fz(x);return Math.abs(x-S.O[0])<=S.R+1e-9&&z>=S.O[2]-1e-9&&z<=S.O[2]+S.H+1e-9;},yOf:function(x,sg){return S.O[1]+sg*Math.sqrt(Math.max(0,S.R*S.R-(x-S.O[0])*(x-S.O[0])));},x0:S.O[0]-S.R,x1:S.O[0]+S.R}; }}; }
  else { S={O:o.O||[50,45,0],R:o.R||38,H:o.H||80}; var cn=cone(S), k=S.R/S.H; m={S:S,objs:cn.objs,name:'конус',acc:'конус',
      hit:function(A,d){ var V=cn.V, w=sub(A,V), a=d[0]*d[0]+d[1]*d[1]-k*k*d[2]*d[2], b=2*(w[0]*d[0]+w[1]*d[1]-k*k*w[2]*d[2]), c=w[0]*w[0]+w[1]*w[1]-k*k*w[2]*w[2];
        return quad(a,b,c).map(function(t){ var z=A[2]+t*d[2]; return {t:t,ok:z>=S.O[2]-1e-9&&z<=S.O[2]+S.H+1e-9}; }); },
      front:function(x,z){ var r=cn.r(z), q=r*r-(x-S.O[0])*(x-S.O[0]); return z>=S.O[2]&&z<=S.O[2]+S.H&&q>=0?S.O[1]+Math.sqrt(q):null; },
      top:function(x,y){ var rho=Math.hypot(x-S.O[0],y-S.O[1]); return rho<=S.R?S.O[2]+S.H*(1-rho/S.R):null; },
      sec:function(fz){ return {feas:function(x){var z=fz(x), r=cn.r(z);return z>=S.O[2]-1e-9&&z<=S.O[2]+S.H&&r>=Math.abs(x-S.O[0])-1e-9;},yOf:function(x,sg){var r=cn.r(fz(x));return S.O[1]+sg*Math.sqrt(Math.max(0,r*r-(x-S.O[0])*(x-S.O[0])));},x0:S.O[0]-S.R-1,x1:S.O[0]+S.R+1}; }}; }
  return m; }
function quad(a,b,c){ if(Math.abs(a)<1e-12) return Math.abs(b)<1e-12?[]:[-c/b]; var D=b*b-4*a*c; if(D<-1e-9) return []; D=Math.sqrt(Math.max(0,D)); return [(-b-D)/(2*a),(-b+D)/(2*a)].sort(function(x,y){return x-y;}); }
/* 15. Прямая ∩ поверхность (тип ДЗ №5): посредник ⟂ π₂ через прямую, сечение, точки встречи K₁, K₂, видимость */
B.lineSurface=function(o){ var type=o.surf||'cone', M=body(type,o), A=o.A||(type==='sphere'?[95,70,10]:[100,75,8]), Bp=o.B||(type==='sphere'?[10,25,70]:[5,20,62]), d=sub(Bp,A);
  var X=M.hit(A,d).filter(function(h){return h.ok;}).map(function(h){return {t:h.t,p:lerp(A,Bp,h.t)};});
  /* видимость прямой: на π₂ закрыта, если за передней поверхностью тела; на π₁ — если под верхней */
  var N=160, PS=[], v1=[], v2=[]; for(var i=0;i<=N;i++){ var p=lerp(A,Bp,i/N), yf=M.front(p[0],p[2]), zt=M.top(p[0],p[1]); PS.push(p); v2.push(yf==null||p[1]>=yf-1e-6); v1.push(zt==null||p[2]>=zt-1e-6); }
  var steps=[{t:M.name.charAt(0).toUpperCase()+M.name.slice(1)+' и прямая AB.',why:'Точки встречи прямой с поверхностью находят так же, как с плоскостью: прямую заключают в посредник.',add:M.objs.concat([{k:'pt',n:'A',p:A},{k:'pt',n:'B',p:Bp},{k:'seg',a:A,b:Bp,c:'main',sp:false}])}], vals={K:X.map(function(x){return x.p;})};
  if(Math.abs(d[0])>1e-6){ var kk=d[2]/d[0], fz=function(x){return A[2]+kk*(x-A[0]);}, sc=M.sec(fz), sec=sectionPts(fz,sc.feas,sc.yOf,sc.x0,sc.x1);
    var span=[Math.min(A[0],Bp[0])-10,Math.max(A[0],Bp[0])+10], cy=type==='sphere'?M.S.C[1]:M.S.O[1], sig=[[span[0],cy-55,fz(span[0])],[span[1],cy-55,fz(span[1])],[span[1],cy+55,fz(span[1])],[span[0],cy+55,fz(span[0])]];
    steps.push({t:'Посредник Σ ⟂ π₂ через AB: Σ″ совпадает с A″B″.',why:'Проецирующая плоскость: на π₂ сечение тела ею — уже отрезок на A″B″, остаётся найти его на π₁.',add:[{k:'pln',p:sig}]});
    if(sec) steps.push({t:'Сечение тела плоскостью Σ: точки берём на Σ″ и находим на π₁ '+(type==='cylinder'?'по окружности основания.':'по параллелям.'),why:'Каждая точка сечения лежит и на поверхности, и в Σ.',add:[{k:'crv',p:sec.loop,closed:1,c:'aux',v:'1'},{k:'crv',p:sec.loop,closed:1,c:'aux',v:''}]});
    else steps.push({t:'Σ не пересекает тело — сечения нет.',why:'',add:[]}); }
  if(X.length){ steps.push({t:'A′B′ пересекает сечение в точках '+X.map(function(x,i){return 'K'+'₁₂'[i]+'′';}).join(' и ')+'; по линиям связи — K″ на A″B″. '+X.map(function(x,i){return 'K'+'₁₂'[i]+P('',x.p);}).join(', ')+'.',why:'K лежит и на AB, и на сечении — значит, на поверхности.',
      add:X.map(function(x,i){return {k:'pt',n:'K'+'₁₂'[i],p:x.p,c:'res'};})});
    steps.push({t:'Видимость AB: между K₁ и K₂ прямая внутри тела — невидима; остальное — по конкурирующим точкам с очерком.',why:'На π₂ видно то, что ближе к нам, на π₁ — что выше.',add:[{k:'crv',p:PS,vis1:v1,vis2:v2,c:'res',sp:false}]}); }
  else steps.push({t:'A′B′ не встречает сечение — прямая проходит мимо тела.',why:'Нет общих точек сечения и прямой.',add:[]});
  return {id:'lineSurface',title:'Прямая и '+M.name,given:P('A',A)+', '+P('B',Bp),steps:steps,answer:{text:X.length?'AB пересекает '+M.acc+' в '+X.map(function(x,i){return 'K'+'₁₂'[i]+P('',x.p);}).join(' и ')+'.':'AB не пересекает '+M.acc+'.',values:vals},
    facts:{points:['A','B','K₁','K₂'],numbers:A.concat(Bp,[].concat.apply([],vals.K))}}; };

/* 16. Развёртка: цилиндр (прямоугольник; линия сечения — синусоида) и конус (сектор) — в 3D поверхность разворачивается ползунком */
B.development=function(o){ var type=o.surf==='cone'?'cone':'cylinder', phi=o.phi==null?30:o.phi, kk=Math.tan(phi/DEG), steps, vals, txt, N=72, i, off;
  if(type==='cylinder'){ var S={O:o.O||[50,45,0],R:o.R||22,H:o.H||70}, z0=o.z0||S.H*0.55, W=2*Math.PI*S.R, zc=function(t){return z0+kk*S.R*Math.cos(t);};
    off=[S.O[0]+S.R+25,0];   /* развёртка — справа от эпюра, ниже оси */
    var u0=-(S.O[0]+S.R+25), base=function(s){return [u0-s,0];};
    /* в 3D: поверхность разворачивается вокруг передней образующей (θ = π/2), ρ = R/(1−u) */
    var morph=function(u){ var L=[], rho=S.R/Math.max(1-u,1e-3), T=function(th,z){ var s=S.R*(th-Math.PI/2), a=s/rho; return [S.O[0]+rho*Math.sin(a)*-1*-1, S.O[1]+S.R-rho*(1-Math.cos(a))+0, z]; };
      var gen=function(th,z){ var s=S.R*(th-Math.PI/2), a=s/rho; return [S.O[0]+rho*Math.sin(a), S.O[1]+S.R-rho*(1-Math.cos(a)), z]; };
      for(i=0;i<=24;i++){ var th=Math.PI/2+(i/24-0.5)*2*Math.PI*0.999; L.push([gen(th,S.O[2]),gen(th,S.O[2]+S.H)]); }
      [S.O[2],S.O[2]+S.H].forEach(function(z){ var ring=[]; for(var j=0;j<=96;j++){ var th=Math.PI/2+(j/96-0.5)*2*Math.PI*0.999; ring.push(gen(th,z)); } L.push(ring); });
      var cur=[]; for(var j2=0;j2<=96;j2++){ var th2=Math.PI/2+(j2/96-0.5)*2*Math.PI*0.999; cur.push(gen(th2,zc(th2))); } L.res=cur; return L; };
    var rect=[[u0,0],[u0-W,0],[u0-W,-S.H],[u0,-S.H],[u0,0]], curve=[]; for(i=0;i<=N;i++){ var t=i/N*2*Math.PI; curve.push([u0-S.R*t,-zc(t)]); }
    var cut=[]; for(i=0;i<=N;i++){ var t2=i/N*2*Math.PI; cut.push([S.O[0]+S.R*Math.cos(t2),S.O[1]+S.R*Math.sin(t2),zc(t2)]); }
    steps=[{t:'Цилиндр и секущая плоскость под '+f(phi)+'° к π₁.',why:'Развёртка — боковая поверхность, развёрнутая на плоскость без растяжений.',add:cylinder(S).objs.concat([{k:'crv',p:cut,closed:1,c:'res'}])},
      {t:'Длина развёртки — длина окружности основания: 2πR = '+f(W)+' мм; высота — '+f(S.H)+' мм.',why:'При развёртке длины сохраняются: окружность становится отрезком той же длины.',add:[{k:'ep',t:'seg',a:rect[0],b:rect[1],c:'main',lab:'2πR'},{k:'ep',t:'seg',a:rect[1],b:rect[2],c:'main'},{k:'ep',t:'seg',a:rect[2],b:rect[3],c:'main'},{k:'ep',t:'seg',a:rect[3],b:rect[0],c:'main'}],unroll:0.5},
      {t:'Делим окружность на 12 частей, отрезок 2πR — тоже на 12; через деления — образующие. На каждой откладываем высоту точки сечения (берём с π₂).',why:'Образующая цилиндра на развёртке — вертикальный отрезок той же длины; высота точки на ней не меняется.',add:[0,1,2,3,4,5,6,7,8,9,10,11,12].map(function(j){ var x=u0-W*j/12; return {k:'ep',t:'seg',a:[x,0],b:[x,-zc(j/12*2*Math.PI)],c:'thin'}; }),unroll:0.85},
      {t:'Соединяем точки плавной кривой: линия сечения на развёртке — синусоида.',why:'Высота точки сечения меняется как cos угла — после развёртки это синусоида.',add:curve.slice(0,-1).map(function(q,j){return {k:'ep',t:'seg',a:q,b:curve[j+1],c:'res'};}),unroll:1}];
    vals={len:W,h:S.H}; txt='Развёртка цилиндра — прямоугольник '+f(W)+' × '+f(S.H)+' мм; линия сечения под '+f(phi)+'° на ней — синусоида с размахом '+f(2*kk*S.R)+' мм.';
    steps[0].add.push({k:'mwire',f:morph}); }
  else { var C={O:o.O||[50,45,0],R:o.R||30,H:o.H||70}, cn=cone(C), Lg=Math.hypot(C.R,C.H), ang=360*C.R/Lg, V=cn.V;
    var uo=-(C.O[0]+C.R+30), vo=-C.H, sector=function(r){ var L=[]; for(i=0;i<=N;i++){ var a=(i/N*ang-ang/2-90)/DEG; L.push([uo+r*Math.cos(a),vo-r*Math.sin(a)]); } return L; }, arc=sector(Lg);
    var z0c=o.z0||C.H*0.35, fzc=function(x){return z0c+kk*(x-C.O[0]);};
    /* для образующей под углом θ: точка сечения — пересечение плоскости с образующей V→(O+R(cosθ,sinθ)); расстояние от вершины ℓ(θ) */
    var ell=function(th){ var Bq=[C.O[0]+C.R*Math.cos(th),C.O[1]+C.R*Math.sin(th),C.O[2]], d=sub(Bq,V), t=(fzc(V[0])-V[2])/(d[2]-kk*d[0]); return Math.max(0,Math.min(1,t))*Lg; };
    var cur=[]; for(i=0;i<=N;i++){ var th=i/N*2*Math.PI, a=(th*C.R/Lg)-ang/2/DEG-Math.PI/2, l=ell(th); cur.push([uo+l*Math.cos(a),vo-l*Math.sin(a)]); }
    var cut3=[]; for(i=0;i<=N;i++){ var t3=i/N*2*Math.PI, Bq=[C.O[0]+C.R*Math.cos(t3),C.O[1]+C.R*Math.sin(t3),C.O[2]]; cut3.push(lerp(V,Bq,ell(t3)/Lg)); }
    steps=[{t:'Конус и секущая плоскость под '+f(phi)+'°.',why:'Боковая поверхность конуса разворачивается в круговой сектор.',add:cn.objs.concat([{k:'crv',p:cut3,closed:1,c:'res'}])},
      {t:'Сектор: радиус — образующая L = '+f(Lg)+' мм, угол φ = 360°·R/L = '+f(ang)+'°.',why:'Дуга сектора равна длине окружности основания 2πR.',add:arc.slice(0,-1).map(function(q,j){return {k:'ep',t:'seg',a:q,b:arc[j+1],c:'main'};}).concat([{k:'ep',t:'seg',a:[uo,vo],b:arc[0],c:'main'},{k:'ep',t:'seg',a:[uo,vo],b:arc[arc.length-1],c:'main',lab:'L'}])},
      {t:'На каждой образующей откладываем от вершины её натуральную длину до сечения (находим вращением образующей до фронтали).',why:'На проекциях образующие искажены — длины до точек сечения берут в натуральную величину.',add:[0,1,2,3,4,5,6,7,8,9,10,11,12].map(function(j){ var a=(j/12*ang-ang/2-90)/DEG; return {k:'ep',t:'seg',a:[uo,vo],b:[uo+Lg*Math.cos(a),vo-Lg*Math.sin(a)],c:'thin'}; })},
      {t:'Соединяем точки — линия сечения на развёртке.',why:'Кривая плавная: точки на соседних образующих.',add:cur.slice(0,-1).map(function(q,j){return {k:'ep',t:'seg',a:q,b:cur[j+1],c:'res'};})}];
    vals={L:Lg,angle:ang}; txt='Развёртка конуса — сектор радиусом '+f(Lg)+' мм с углом '+f(ang)+'°; линия сечения перенесена по натуральным длинам образующих.'; }
  return {id:'development',title:'Развёртка '+(type==='cone'?'конуса':'цилиндра'),given:'φ = '+f(phi)+'°',unroll:type==='cylinder',steps:steps,answer:{text:txt,values:vals},facts:{points:[],numbers:[phi].concat(Object.keys(vals).map(function(k){return vals[k];}))}}; };

/* 4а. Натуральная величина треугольника: вращение вокруг горизонтали — плоскость поворачивается до положения ∥ π₁,
   на π₁ треугольник виден без искажения. Каждая вершина движется по окружности в плоскости ⟂ оси вращения. */
B.nvTriangle=function(o){ var A=o.A||[80,10,20], Bp=o.B||[50,45,60], C=o.C||[15,20,10], T=[A,Bp,C], N=['A','B','C'], K=planeKind(A,Bp,C);
  var steps=[{t:'Треугольник ABC — '+K.name+'.',why:'Натуральную величину плоской фигуры видно на плоскости, которой она параллельна.',add:[{k:'pt',n:'A',p:A},{k:'pt',n:'B',p:Bp},{k:'pt',n:'C',p:C},{k:'crv',p:[A,Bp,C],closed:1,c:'main'}]}];
  if(K.code==='none') return {id:'nvTriangle',title:'Натуральная величина треугольника',given:'',steps:steps,answer:{text:K.name,values:{}},facts:{points:N,numbers:[]}};
  var h=levelLine(T,2,N); if(K.code==='H'||!h){ steps.push({t:'ABC ∥ π₁ — натуральная величина уже на π₁.',why:'Фигура, параллельная плоскости проекций, проецируется на неё без искажения.',add:[]});
    return {id:'nvTriangle',title:'Натуральная величина треугольника',given:P('A',A)+', '+P('B',Bp)+', '+P('C',C),steps:steps,answer:{text:'Треугольник ∥ π₁: натуральная величина — A′B′C′.',values:{a:len(sub(Bp,C)),b:len(sub(A,C)),c:len(sub(A,Bp))}},facts:{points:N,numbers:A.concat(Bp,C)}}; }
  var V=h.V, dd=sub(h.M,V), dl=len(dd), d=dl>1e-9?mul(dd,1/dl):[1,0,0], u=[-d[1],d[0],0];
  /* вектор плоскости ⟂ оси: e; после поворота он ляжет горизонтально вдоль ±u — берём знак, при котором поворот меньше */
  var far=T.map(function(p){ var w=sub(p,V), a=dot(w,d); return sub(w,mul(d,a)); }).sort(function(p,q){return len(q)-len(p);})[0], e=mul(far,1/len(far)), s=dot(e,u)>=0?1:-1;
  var R=T.map(function(p){ var w=sub(p,V), a=dot(w,d), lam=dot(sub(w,mul(d,a)),e); return add(add(V,mul(d,a)),mul(u,s*lam)); }), RN=['A₁','B₁','C₁'];
  steps.push({t:'Ось вращения — горизонталь h через '+h.vn+' (точка 1 на '+h.side+'): h″ ∥ оси x.',why:'Вокруг горизонтали плоскость можно повернуть в положение ∥ π₁ — точки оси остаются на месте.',add:[{k:'pt',n:'1',p:h.M,c:'aux'},{k:'seg',a:V,b:h.M,c:'res',lab:'h'}]});
  var arcs=[]; T.forEach(function(p,i){ var w=sub(p,V), a=dot(w,d), O=add(V,mul(d,a)), r=len(sub(p,O)); if(r<1e-6) return; var x1=mul(sub(p,O),1/r), x2=mul(sub(R[i],O),1/r), pts=[];
    for(var j=0;j<=16;j++){ var t=j/16, q=add(mul(x1,1-t),mul(x2,t)), ql=len(q)||1; pts.push(add(O,mul(q,r/ql))); } arcs.push({k:'crv',p:pts,c:'aux',v:'1',dash:1}); });
  steps.push({t:'Каждая вершина вращается по окружности в плоскости ⟂ h; на π₁ её путь — прямая ⟂ h′.',why:'Плоскость вращения точки перпендикулярна оси; ось горизонтальна — значит, эта плоскость горизонтально-проецирующая.',add:arcs});
  var a=len(sub(Bp,C)), b=len(sub(A,C)), c=len(sub(A,Bp)), S2=len(crs(sub(Bp,A),sub(C,A)))/2;
  steps.push({t:'После поворота A₁B₁C₁ ∥ π₁: на π₁ треугольник A₁′B₁′C₁′ — натуральная величина. Стороны '+f(c)+', '+f(a)+', '+f(b)+' мм.',why:'Радиус вращения — гипотенуза: катеты — расстояние от проекции точки до h′ и разность высот точки и оси.',
    add:R.map(function(p,i){return {k:'pt',n:RN[i],p:p,c:'res'};}).concat([{k:'crv',p:R,closed:1,c:'res'}])});
  return {id:'nvTriangle',title:'Натуральная величина треугольника',given:P('A',A)+', '+P('B',Bp)+', '+P('C',C),steps:steps,
    answer:{text:'Натуральная величина ABC — треугольник A₁′B₁′C₁′: стороны AB = '+f(c)+', BC = '+f(a)+', CA = '+f(b)+' мм, площадь '+f(S2)+' мм².',values:{a:a,b:b,c:c,S:S2,R:R}},facts:{points:N.concat(RN,['1']),numbers:A.concat(Bp,C,[a,b,c,S2])}}; };
/* ═══ каталог: id → построение, слова для узнавания, какие точки берёт из текста ═══ */
var CAT=[
  {id:'point',l:'Проекции точки',kw:['проекци точк','точк эпюр','линия связи','четверт','октант','координат точк','третья проекц','профильн проекц','построй точк'],pts:['A'],ex:'точка A(40; 25; 35)'},
  {id:'segment',l:'Натуральная величина отрезка',kw:['натуральн величин','прямоугольн треугольн','длина отрезк','истинн длин','угол наклон прям','положение прям','общего положения','горизонталь','фронталь','проецирующ прям'],pts:['A','B'],ex:'отрезок AB: A(70; 10; 15), B(15; 40; 55)'},
  {id:'traces',l:'Следы прямой',kw:['след прям','следы прям','горизонтальн след','фронтальн след','где прямая пересекает плоскост проекц'],pts:['A','B'],ex:'следы прямой AB'},
  {id:'plane',l:'Плоскость: h и f, положение',kw:['плоскост треугольн','задать плоскост','горизонтал плоскост','фронтал плоскост','линии уровня','положение плоскост','угол плоскост','проецирующ плоскост','плоскость общего'],pts:['A','B','C'],ex:'плоскость ABC'},
  {id:'nvTriangle',l:'Натуральная величина треугольника',kw:['натуральн величин треугольн','натуральн вид треугольн','истинн вид треугольн','истинн величин треугольн','нв треугольн','натуральн величин плоск фигур','натуральн величин плоскост','натуральн величин грани','натуральн величин abc'],pts:['A','B','C'],ex:'натуральная величина треугольника ABC'},
  {id:'pointInPlane',l:'Точка в плоскости',kw:['точк в плоскост','точк принадлеж плоскост','лежит ли точк','недостающ проекц точк'],pts:['A','B','C','K'],ex:'точка K в плоскости ABC'},
  {id:'linePlane',l:'Прямая ∩ плоскость',kw:['пересечени прям с плоскост','прямая пересекает плоскост','точк встречи','посредник','конкурирующ','видимост прям'],pts:['A','B','C','D','E'],ex:'прямая DE и плоскость ABC'},
  {id:'perpendicular',l:'Расстояние до плоскости',kw:['перпендикуляр к плоскост','расстояни от точк до плоскост','расстояни до плоскост','нормаль'],pts:['A','B','C','D'],ex:'расстояние от D до ABC'},
  {id:'twoLines',l:'Две прямые',kw:['скрещива','параллельн прям','пересекающ прям','взаимн положени прям','две прям'],pts:['A','B','C','D'],ex:'прямые AB и CD'},
  {id:'twoPlanes',l:'Две плоскости',kw:['пересечени плоскост','линия пересечения плоскост','две плоскост'],pts:['A','B','C','D','E','F'],ex:'плоскости ABC и DEF'},
  {id:'replace',l:'Замена плоскостей',kw:['замен плоскост','новая плоскост','новую ось','x14','x₁₄','π4','π₄'],pts:['A','B'],ex:'замена плоскостей для AB'},
  {id:'rotate',l:'Вращение',kw:['вращени','поворот','повернуть','ось вращения'],pts:['A','B'],ex:'вращение отрезка AB'},
  {id:'surfacePoint',l:'Точка на поверхности',kw:['точк на поверхност','точк на конус','точк на цилиндр','точк на сфер','точк на шар','параллел','образующ'],pts:['K'],ex:'точка K на конусе'},
  {id:'section',l:'Сечение поверхности',kw:['сечени конус','сечени цилиндр','сечени сфер','сечени шар','эллипс','парабол','гипербол','коническ сечен','плоскость режет','фигура сечения'],pts:[],ex:'сечение конуса плоскостью под 40°'},
  {id:'lineSurface',l:'Прямая ∩ поверхность',kw:['прямая пересекает конус','прямая пересекает сфер','прямая пересекает цилиндр','пересечени прям с поверхност','точк встречи прям с поверхност','прямая и конус','прямая и сфер','прямая и шар','прямая ab и конус','прям с поверхност','общих точ прям'],pts:['A','B'],ex:'прямая AB и конус'},
  {id:'development',l:'Развёртка',kw:['развертк','развернуть','разверни','выкройк','развертка цилиндр','развертка конус'],pts:[],ex:'развёртка цилиндра со срезом под 30°'},
  {id:'surfaces',l:'Пересечение поверхностей',kw:['пересечени поверхност','линия пересечения поверхност','вспомогательн секущ','вспомогательн плоскост','посредник поверхност','конус и сфер'],pts:[],ex:'пересечение конуса и сферы'}];
/* ═══ ракурсы: на каждом шаге Мармелад сам поворачивает пространство туда, откуда видно главное ═══
   cam: 'iso' | 'front' | 'top' | 'left' | {dir:[x,y,z]} — направление на зрителя в координатах курса; camWhy — почему так смотрим.
   Принцип курса: объект виден без искажения, когда смотришь перпендикулярно его плоскости; плоскость видна линией, когда смотришь вдоль неё. */
function ptOf(c,n){ var r=null; c.steps.forEach(function(s){ (s.add||[]).forEach(function(o){ if(o.k==='pt'&&o.n===n) r=o.p; }); }); return r; }
function segOf(c,lab){ var r=null; c.steps.forEach(function(s){ (s.add||[]).forEach(function(o){ if(o.k==='seg'&&o.lab===lab) r=o; }); }); return r; }
var Z=[0,0,1], Y=[0,1,0];
var CAM={
  point:function(c){ return [[0,'iso','Смотрим сбоку и сверху — видно и точку, и обе плоскости.'],[1,{dir:[0.35,0.9,0.75]},'Чуть сверху: видно, как луч опускается на π₁.'],[2,{dir:[0.35,1,0.35]},'Спереди: луч уходит к π₂.'],[3,'front','Смотрим прямо на π₂, пока π₁ опускается, — пространство становится эпюром.'],[4,'front','Вид спереди — это и есть эпюр.']]; },
  segment:function(c){ var A=ptOf(c,'A'), B_=ptOf(c,'B'); if(!A||!B_) return []; var d=sub(B_,A), n1=crs(d,Z), n2=crs(d,Y), L=[[0,'iso','Отрезок в пространстве.']];
    if(len(n1)>1e-6) L.push([3,{dir:n1},'Смотрим перпендикулярно вертикальной плоскости через AB: отрезок и его проекция на π₁ видны без искажения — это и есть прямоугольный треугольник.'],[4,{dir:n1},'Угол между AB и его проекцией на π₁ здесь виден в натуральную величину — это α.']);
    if(len(n2)>1e-6) L.push([5,{dir:n2},'Теперь перпендикулярно плоскости через AB, ⟂ π₂: угол с π₂ — β — виден без искажения.']); return L; },
  traces:function(){ return [[0,'iso','Прямая в пространстве.'],[1,'front','Спереди: H″ на оси x — у следа на π₁ высота ноль.'],[2,'iso','Сверху-сбоку: H лежит на самой π₁.']]; },
  plane:function(c){ var L=[[0,'iso','Плоскость треугольника в пространстве.'],[2,'front','Спереди горизонталь видна линией ∥ оси x.']], h=segOf(c,'h'); if(h){ L.push([c.steps.length-1,'iso','Плоскость и её следы на π₁ и π₂.']); } return L; },
  nvTriangle:function(c){ var h=segOf(c,'h'), L=[[0,'iso','Треугольник в пространстве.']]; if(h){ var d=sub(h.b,h.a); L.push([1,{dir:d},'Смотрим вдоль оси вращения h: плоскость треугольника видна линией — видно, на какой угол её повернуть.'],[2,{dir:d},'Вершины идут по дугам вокруг h.'],[3,'top','Сверху повёрнутый треугольник — без искажения: это натуральная величина.']); } return L; },
  linePlane:function(){ return [[0,'iso','Плоскость и прямая в пространстве.'],[1,'top','Сверху посредник Σ виден линией — и совпадает с D′E′: поэтому его и выбирают.'],[3,'iso','Сбоку видно: K лежит и на прямой, и в треугольнике.'],[4,'front','Спереди — как на π₂: что ближе к нам, то видно.']]; },
  perpendicular:function(c){ var h=segOf(c,'h'), L=[[0,'iso','Плоскость и точка D.']]; if(h){ var d=sub(h.b,h.a); L.push([2,{dir:d},'Смотрим вдоль горизонтали h: плоскость видна линией, и прямой угол между ней и перпендикуляром — без искажения.'],[3,{dir:d},'Основание K — там, где перпендикуляр встречает плоскость.']); } L.push([4,'iso','Расстояние DK.']); return L; },
  twoLines:function(c){ return [[0,'iso','Две прямые в пространстве.'],[2,'front','Спереди «пересечение» проекций — проверяем, общая ли это точка.']]; },
  twoPlanes:function(c){ var v=c.answer.values; return v&&v.K1?[[0,'iso','Две плоскости.'],[3,{dir:sub(v.K2,v.K1)},'Смотрим вдоль линии пересечения: обе плоскости видны линиями, общая прямая — точкой.']]:[]; },
  replace:function(c){ var A=ptOf(c,'A'), A4=ptOf(c,'A₄'); if(!A||!A4) return []; var nrm=sub(A4,[A[0],A[1],A4[2]]); return [[0,'iso','Отрезок общего положения.'],[1,'top','Сверху новая плоскость π₄ видна линией — она ∥ A′B′.'],[2,{dir:[nrm[0],nrm[1],0.25]},'Смотрим прямо на π₄: проекция A₄B₄ — без искажения.'],[3,{dir:[nrm[0],nrm[1],0.05]},'A₄B₄ — натуральная величина.']]; },
  rotate:function(){ return [[0,'iso','Отрезок и ось вращения.'],[2,'top','Сверху дуга вращения видна окружностью без искажения.'],[3,'front','Спереди повернутый отрезок — фронталь — виден в натуральную величину.']]; },
  surfacePoint:function(){ return [[0,'iso','Поверхность и точка.'],[1,'front','Спереди параллель видна отрезком.'],[2,'top','Сверху та же параллель — окружность без искажения.'],[3,'iso','Проверка образующей.']]; },
  section:function(c){ var k=Math.tan((c.answer.values.phi||0)/DEG); return [[0,'front','Спереди секущая плоскость видна линией — поэтому сечение на π₂ уже есть.'],[2,'top','Сверху видны параллели — по ним находим точки.'],[3,{dir:[-k,0,1]},'Смотрим перпендикулярно Σ: так сечение видно в натуральную величину: это '+(c.answer.values.kind||'кривая')+'.'],[4,'iso','Сечение на поверхности.']]; },
  lineSurface:function(){ return [[0,'iso','Тело и прямая.'],[1,'front','Спереди посредник виден линией — она совпадает с A″B″.'],[2,'top','Сверху сечение видно целиком — на нём и ищем K′.'],[3,'iso','Точки встречи на поверхности.'],[4,'front','Спереди: участок внутри тела — невидим.']]; },
  development:function(c){ return c.unroll?[[0,'iso','Цилиндр со срезом.'],[1,{dir:[0.2,1,0.25]},'Смотрим на переднюю образующую — вокруг неё поверхность разворачивается.'],[3,{dir:[0,1,0.05]},'Спереди развёрнутая поверхность — плоский прямоугольник, срез стал синусоидой.']]:[[0,'iso','Конус со срезом.']]; },
  surfaces:function(){ return [[0,'iso','Конус и сфера.'],[1,'front','Спереди очерки пересекаются в высшей и низшей точках.'],[2,'top','Сверху посредники — окружности без искажения; их точки пересечения — точки линии.'],[3,'iso','Линия пересечения в пространстве.']]; }};
function build(id,o){ var fn=B[id]; if(!fn) return null; var c; try{ c=fn(o||{}); }catch(e){ return null; }
  try{ if(CAM[id]) CAM[id](c).forEach(function(x){ var st=c.steps[x[0]]; if(st){ st.cam=x[1]; st.camWhy=x[2]; } }); }catch(e){}
  return c; }
/* данные из текста студента: «A(20;30;40)», «A 20 30 40», «B(−10, 5, 60)», «под 40°», «конус/цилиндр/сфера», «невидимая» */
function parse(text){ var s=String(text||'').replace(/−/g,'-').replace(/[‘’`]/g,"'"), o={}, re=/(?:^|[^a-zа-яё])([a-zA-Zа-яА-Я])\s*[₀-₉]?\s*\(\s*(-?\d+(?:[.,]\d+)?)\s*[;,\s]\s*(-?\d+(?:[.,]\d+)?)\s*(?:[;,\s]\s*(-?\d+(?:[.,]\d+)?))?\s*\)/g, m, map={'А':'A','В':'B','С':'C','Д':'D','Е':'E','К':'K','Ф':'F'};
  var nn=function(v){return v==null?null:parseFloat(String(v).replace(',','.'));};
  while((m=re.exec(s))){ var L=m[1].toUpperCase(); L=map[L]||L; if(!/^[A-Z]$/.test(L)) continue; o[L]=m[4]!=null?[nn(m[2]),nn(m[3]),nn(m[4])]:[nn(m[2]),nn(m[3]),null]; }
  var ph=/(?:под(?:\s+углом)?|угол\w*|φ\s*=?)\s*(\d+(?:[.,]\d+)?)\s*°?/i.exec(s); if(ph) o.phi=nn(ph[1]);
  if(/цилиндр/i.test(s)) o.surf='cylinder'; else if(/сфер|шар/i.test(s)) o.surf='sphere'; else if(/конус/i.test(s)) o.surf='cone';
  if(/невидим|задн|сзади/i.test(s)) o.back=true;
  /* «у точки B известны только x = 70 и y = 40», «точка K: x = 45, y = 22» — неполные координаты (null — неизвестно) */
  var sub=/(?:точк\S*|у точки)\s+([A-Z])[^.]*?((?:[xyz]\s*=\s*-?\d+(?:[.,]\d+)?[^.]*?){1,3})(?:\.|$)/.exec(s), sub2=/(?:известн\S*|дан\S*)\s+(?:только\s+)?((?:[xyz]\s*=\s*-?\d+(?:[.,]\d+)?[\s,и]*){1,3})[^.]*?точк\S*\s+([A-Z])/.exec(s);
  var who=sub?sub[1]:sub2?sub2[2]:null, xs=sub?sub[2]:sub2?sub2[1]:'';
  if(!who){ var m2=/точк\S*\s+([A-Z])\b/.exec(s), m3=/(?:^|[^a-zа-я])x\s*=\s*-?\d/.exec(s); if(m2&&m3){ who=m2[1]; xs=s.slice(m3.index); } }
  if(who&&xs&&!o[who]){ var pv=[null,null,null]; xs.replace(/([xyz])\s*=\s*(-?\d+(?:[.,]\d+)?)/g,function(m,c,v){ pv['xyz'.indexOf(c)]=nn(v); return m; }); if(pv.some(function(v){return v!=null;})) o[who]=pv; }
  else if(who&&o[who]&&o[who][2]==null&&/только/.test(s)) o[who]=[o[who][0],o[who][1],null];
  /* поверхность: радиус, высота, вершина S, центр основания O / сферы C */
  var rm=/радиус\S*(?:\s+основани\S*)?\s*(?:=|—|-)?\s*(\d+(?:[.,]\d+)?)/i.exec(s)||/\bR\s*=?\s*(\d+(?:[.,]\d+)?)/.exec(s); if(rm) o.R=nn(rm[1]);
  var hm=/высот\S*\s*(?:=|—|-)?\s*(\d+(?:[.,]\d+)?)/i.exec(s); if(hm) o.H=nn(hm[1]);
  if(o.O&&o.S&&o.S[2]!=null&&o.O[2]!=null){ o.H=o.S[2]-o.O[2]; } else if(o.S&&!o.O&&o.S[2]!=null&&/основани\S*[^.]*π₁|основани\S*[^.]*пи1|стоит основанием/.test(s)){ o.O=[o.S[0],o.S[1],0]; o.H=o.S[2]; }
  if(o.surf==='sphere'&&o.C&&o.C[2]!=null){ /* центр сферы */ } 
  /* K″(x; z) для точки на поверхности: две координаты — x и z */
  if(o.K&&o.K[2]==null&&o.surf) o.K=[o.K[0],null,o.K[1]];
  return o; }
/* какое построение просят: слова каталога → id (с весом) */
function stems(t){ return String(t||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9₀-₉π ]+/g,' ').split(/\s+/).filter(Boolean).map(function(w){return w.length>5?w.slice(0,Math.max(5,w.length-2)):w;}); }
function which(text){ var s=' '+String(text||'').toLowerCase().replace(/ё/g,'е')+' ', best=null, named={};
  /* точки с координатами в условии: построение, которому нужны именно они, — вероятнее («прямая DE и плоскость ABC» → прямая ∩ плоскость) */
  String(text||'').replace(/([A-Z])\s*\(/g,function(m,L){ named[L]=1; return m; }); var nn=Object.keys(named).length;
  /* часть ключа — начало слова («прям» ~ «прямой»), короткие («с», «и») — отдельное слово: «прямой круговой конус» ≠ «прямая с конусом» */
  var has=function(p){ var e=p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); return new RegExp((p.length<=2?'(^|[^a-zа-я0-9])'+e+'([^a-zа-я0-9]|$)':'(^|[^a-zа-я0-9])'+e)).test(s); };
  CAT.forEach(function(c){ var sc=0; c.kw.forEach(function(k){ var parts=k.split(' '), ok=parts.every(has); if(ok) sc+=parts.length; });
    if(sc&&nn&&c.pts.length){ var hit=c.pts.filter(function(L){return named[L];}).length; sc+=1.5*hit-0.5*(c.pts.length-hit)-0.3*Math.max(0,nn-c.pts.length); }
    if(sc>0&&(!best||sc>best.sc)) best={id:c.id,sc:sc,l:c.l}; });
  return best; }
/* полнота данных: студент дал часть данных — не подставляем пример, а говорим, чего не хватает. Нет данных вовсе — построение на примере */
function need(id,o){ o=o||{}; var c=CAT.filter(function(x){return x.id===id;})[0]; if(!c) return []; var pts=c.pts, surf=/^(lineSurface|surfacePoint|section|surfaces|development)$/.test(id);
  var any=pts.some(function(L){return o[L];})||o.R!=null||o.H!=null||(surf&&(o.S||o.O||o.C));
  if(!any) return []; var miss=[];
  pts.forEach(function(L){ var p=o[L]; if(!p){ miss.push('точки '+L); return; } var req=id==='pointInPlane'&&L==='K'?[0,1]:id==='surfacePoint'&&L==='K'?[0,2]:[0,1,2];
    req.forEach(function(i){ if(p[i]==null) miss.push(['x','y','z'][i]+' точки '+L); }); });
  if(surf&&id!=='surfaces'&&id!=='development'){ var t=o.surf||'cone'; if(o.R==null) miss.push(t==='sphere'?'радиуса сферы':'радиуса основания'); if(t!=='sphere'&&o.H==null&&!(o.S&&o.O)) miss.push('высоты (или вершины) '+(t==='cone'?'конуса':'цилиндра')); }
  return miss; }
return {build:build,need:need,parse:parse,which:which,CAT:CAT,list:function(){return CAT.map(function(c){return {id:c.id,l:c.l,ex:c.ex};});},
  lineKind:lineKind,planeKind:planeKind,planeTraces:planeTraces,f:f,e1:e1,e2:e2,e3:e3,v:{sub:sub,add:add,mul:mul,dot:dot,crs:crs,len:len,lerp:lerp},_B:B};
});
