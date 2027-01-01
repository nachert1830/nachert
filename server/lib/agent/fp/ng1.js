/* ДЗ 1 (плоская фигура со стороной на прямой уровня MN): что студент снимет со своего листа, если всё верно и если сделал одну из типичных ошибок.
   Форма — как в ng3.js: run(v, e) → {m:{величина:число}}, v={A,M,N}, e — множество кодов ошибок (пустое — верно); после ошибочного шага всё остальное верно.
   «Главная» проекция — та, где MN наклонена к оси x (там она натуральная), «вторая» — та, где MN ∥ x. Для фронтали главная π₂, для горизонтали π₁.
   Задачи: tri, par, trap — сама фигура (по типу варианта), vys — углы высоты, pl — углы плоскости. tasksOf(n) — какие из них есть в варианте. */
'use strict';
const {sub,add,mul,dot,dist,un,cross,DEG,ang,foot,meet}=require('./geo');
const NONE=new Set(), X=[1,0], acute=a=>Math.min(a,180-a), leg=(c,a)=>c>a?Math.sqrt(c*c-a*a):0, tan=(a,b)=>DEG(Math.atan2(Math.abs(a),Math.abs(b)));

/* общее начало: какая проекция главная, высота AK. k — недостающая координата на главной проекции (она же постоянна у MN), o — на второй */
function start(v,e){ const fr=Math.abs(v.M[1]-v.N[1])<1e-9, k=fr?1:2, o=fr?2:1, P=p=>[p[0],p[o]], O=p=>[p[0],p[k]], {A,M,N}=v, MN=sub(N,M);
  const at=x=>add(M,mul(MN,(x-M[0])/MN[0])); let K=foot(A,M,N); if(e.has('k-other')||e.has('wrong-main')) K=at(A[0]); if(e.has('k-mid')) K=mul(add(M,N),.5);
  return {fr,k,o,P,O,A,M,N,K,MN,at,p:dist(P(A),P(K)),q:dist(O(A),O(K)),dk:Math.abs(A[k]-K[k]),dO:Math.abs(A[o]-K[o])}; }

/* а) фигура: высота, совмещение, вершины на MN. H — расстояние от A₀ до MN в совмещённом виде; side — что откладывает условие своего типа */
function figure(v,e,kind){ const s=start(v,e), {p,q,dk,dO}=s; let h=Math.hypot(p,dk);
  if(e.has('h-proj')) h=p; if(e.has('h-proj2')) h=q; if(e.has('full')) h=Math.hypot(p,s.A[s.k]); if(e.has('d-wrong')) h=Math.hypot(p,dO); if(e.has('leg-proj')) h=Math.hypot(p,q); if(e.has('h-sum')) h=p+dk; if(e.has('h-dz')) h=dk;
  const H=e.has('a0-none')?p:e.has('a0-from-a')?p+h:h, c=Math.abs(s.MN[0])/dist(s.M,s.N), m={h}; let BC;
  if(kind==='tri'){ BC=2*H/Math.sqrt(3); if(e.has('a-eq-h')) BC=h; if(e.has('ang-30')) BC=2*H*Math.sqrt(3); if(e.has('kb-a')) BC*=2; m.a=BC; }
  if(kind==='par'){ let kb=leg(e.has('swap')?100:60,H); if(e.has('kb-60')) kb=60; BC=e.has('swap')?60:100; if(e.has('bc-from-k')) BC=e.has('@in')?100-kb:100+kb; m.KB=kb; }
  if(kind==='trap'){ const ad=e.has('ad-proj')?p:h; let kc=leg(120,H); if(e.has('ac-from-k')) kc=120; BC=2*kc-ad; if(e.has('arc-same')) BC=2*kc; if(e.has('diag-side')){ BC=ad+2*kc; kc+=ad; } m.KC=kc; BC=Math.max(0,BC); }
  if(e.has('wrong-main')) for(const k of ['a','KB','KC']) if(k in m) m[k]/=c;   /* всё построено на второй проекции, на главную перенесено линиями связи */
  m.AKp=p; m.BC2=e.has('o-len')||e.has('wrong-main')?BC:BC*c; for(const k in m) m[k]=Math.min(400,m[k]); return {m}; }

/* углы α (с π₁) и β (с π₂) по углам с главной и второй плоскостью */
const pair=(s,e,gP,gO)=>{ const r=s.fr?[gO,gP]:[gP,gO]; return e.has('swap')?{al:r[1],be:r[0]}:{al:r[0],be:r[1]}; };
/* прямая уровня другого вида (для фронтали MN это горизонталь) через N или M — как в пакете, через ту точку, где P ближе к середине AK; @m — через другую */
function slope(s,e){ const {A,o,O,P}=s, K=foot(A,s.M,s.N), c=[s.N,s.M].map(L=>({L,t:(L[o]-A[o])/(K[o]-A[o])})).sort((a,b)=>Math.abs(a.t-.5)-Math.abs(b.t-.5)), {L,t}=c[e.has('@m')?1:0];
  const P3=add(A,mul(sub(K,A),t)), Po=e.has('p-mid')?mul(add(O(A),O(K)),.5):O(P3), g=un(sub(Po,O(L))), k0=O(K);
  const Qo=e.has('x-perp')?meet(k0,[0,1],O(L),g)||foot(k0,O(L),Po):foot(k0,O(L),Po), d=Math.abs(K[o]-L[o]); let w=d; if(e.has('full-k')) w=Math.abs(K[o]); if(e.has('d-coord')) w=Qo[1]-k0[1];
  return {g:tan(w,dist(k0,Qo)), lev:acute(ang(g,X)), kq:dist(k0,Qo)<1e-6?90-acute(ang(g,X)):acute(ang(sub(Qo,k0),X))}; }

/* б) углы высоты AK с π₁ и π₂ */
function vys(v,e=NONE){ const s=start(v,e); let {p,q,dk,dO}=s; if(e.has('k-break')) q=dk; const A=s.A, full=e.has('full');
  let gP=tan(full?A[s.k]:e.has('leg-proj')?q:e.has('d-wrong')?dO:dk,p), gO=tan(full?A[s.o]:e.has('leg-proj')?p:e.has('d-same')||e.has('d-wrong')?dk:dO,q);
  if(e.has('proj-ang')){ gP=acute(ang(sub(s.O(A),s.O(s.K)),X)); gO=acute(ang(sub(s.P(A),s.P(s.K)),X)); } if(e.has('sum90')) gO=90-gP; if(e.has('plane')) gO=slope(s,NONE).g; if(e.has('compl')){ gP=90-gP; gO=90-gO; } if(e.has('compl-o')) gO=90-gO;
  /* вторые катеты: на главной и на второй проекции; нет треугольника — 0 */
  let cP=full?A[s.k]:e.has('leg-proj')?q:e.has('d-wrong')?dO:dk, cO=full?A[s.o]:e.has('leg-proj')?p:e.has('d-same')||e.has('d-wrong')?dk:dO; if(e.has('proj-ang')) cP=cO=0; if(e.has('sum90')||e.has('plane')) cO=0;
  return {m:Object.assign(pair(s,e,gP,gO),s.fr?{c1:cO,c2:cP}:{c1:cP,c2:cO})}; }

/* в) углы плоскости: с главной — угол высоты (линия ската), со второй — линия ската к другой прямой уровня */
function pl(v,e=NONE){ const s=start(v,e), {p,q,dk,dO}=s, S=slope(s,e); let gP=tan(e.has('full')?s.A[s.k]:dk,p), gO=S.g;
  if(e.has('as-height')) gO=tan(dO,q); if(e.has('sum90')) gO=90-gP; if(e.has('lev-as')) gO=S.lev; if(e.has('mn-ang')) gO=acute(ang(s.P(s.MN),X)); if(e.has('compl')) gP=90-gP; if(e.has('compl')||e.has('compl-o')) gO=90-gO;
  return {m:Object.assign(pair(s,e,gP,gO),{kq:e.has('as-height')?acute(ang(sub(s.O(s.A),s.O(s.K)),X)):e.has('sum90')||e.has('lev-as')||e.has('mn-ang')?0:S.kq, AKp:p})}; }

const L='мм', G='°', MAIN='на проекции, где MN наклонена к оси x', SEC='на проекции, где MN ∥ оси x';
const H={id:'h',label:'Высота фигуры AK',unit:L,tip:'Натуральная величина — гипотенуза AK₀'}, AKP={id:'AKp',label:'Отрезок AK '+MAIN,unit:L,tip:'Измерь саму проекцию высоты, не гипотенузу'}, BC2={id:'BC2',label:'Отрезок BC '+SEC,unit:L,tip:'Измерь между проекциями точек B и C'};
const AL=w=>({id:'al',label:'Угол '+w+' с π₁ (α)',unit:G,tip:'Угол, который ты записал в ответ'}), BE=w=>({id:'be',label:'Угол '+w+' с π₂ (β)',unit:G,tip:'Угол, который ты записал в ответ'});
/* ошибки шагов 1–4, общие для всех трёх фигур */
const COMMON={
  'wrong-main':{step:1,topic:'gorizontal',w:2,kg:'error:ng1/m2',did:'фигура построена на той проекции, где MN ∥ оси x, а не там, где MN видна в натуральную величину',fix:'Прямая уровня не искажена только на одной проекции — там, где она наклонена к оси x. На ней и откладывают длины.'},
  'k-other':{step:2,topic:'gorizontal',w:4,kg:'error:ng1/m1',did:'перпендикуляр AK проведён на той проекции, где MN ∥ оси x',fix:'Прямой угол с прямой уровня виден без искажения только там, где она натуральная. Перпендикуляр проводят на этой проекции, вторую находят по линиям связи.'},
  'k-mid':{step:2,topic:'gorizontal',w:1,did:'точка K взята посередине MN, а не на перпендикуляре из A',fix:'K — основание высоты: из A опускают перпендикуляр на MN там, где MN в натуральную величину.'},
  'h-proj':{step:3,topic:'nat-vel',w:5,did:'за высоту взята её проекция AK, а не натуральная величина',fix:'AK наклонена к обеим плоскостям, поэтому проекция короче. Высота — гипотенуза: катет — проекция, второй — разность недостающей координаты.'},
  'h-proj2':{step:3,topic:'nat-vel',w:2,did:'за высоту взята вторая проекция AK — там, где MN ∥ оси x',fix:'Ни одна проекция отрезка общего положения не равна ему самому. Нужен прямоугольный треугольник.'},
  'full':{step:3,topic:'nat-vel',w:3,did:'вторым катетом взято всё расстояние от A до оси x, а не разность расстояний A и K',fix:'K тоже не на оси. Второй катет — насколько A дальше от плоскости проекций, чем K.'},
  'd-wrong':{step:3,topic:'nat-vel',w:2,did:'второй катет взят с той же проекции, на которой строится треугольник',fix:'Эта разность уже учтена в самой проекции. Второй катет — разность недостающей координаты, её берут с другой проекции.'},
  'leg-proj':{step:3,topic:'nat-vel',w:3,did:'вторым катетом взята вся вторая проекция AK, а не разность расстояний до оси x',fix:'Второй катет — разность одной координаты, её мерят перпендикулярно оси x, а не вдоль проекции.'},
  'h-sum':{step:3,topic:'nat-vel',w:1,did:'высота взята как сумма катетов',fix:'Высота — гипотенуза прямоугольного треугольника, она короче суммы катетов.'},
  'h-dz':{step:3,topic:'nat-vel',w:1,did:'за высоту взята только разность расстояний A и K до оси x',fix:'Эта разность — лишь один катет. Высота — гипотенуза.'},
  'a0-from-a':{step:4,topic:'sled-vrash',w:2,did:'высота при совмещении отложена от самой точки A, а не от K',fix:'A вращается вокруг MN, центр — K. Высоту откладывают от K по перпендикуляру к MN.'},
  'a0-none':{step:4,topic:'sled-vrash',w:4,kg:'error:ng1/m2',did:'размеры фигуры отложены от проекции точки A, а не от A₀ после совмещения',fix:'До совмещения фигура на проекции искажена. Сначала отложи высоту от K и получи A₀, размеры строй от неё.'}};
const OLEN={'o-len':{step:6,topic:'prinadl',w:3,kg:'error:ng1/m2',did:'длина BC отложена прямо на той проекции, где MN ∥ оси x',fix:'На этой проекции MN короче, чем на самом деле. B и C переносят сюда только линиями связи.'}};

/* ответ — высота и место вершин сразу: с верной высотой фигура может быть построена неверно */
const fig=(title,kind,mid,own)=>({title,first:3,run:(v,e=NONE)=>figure(v,e,kind),vals:[H,mid,BC2,AKP],errs:Object.assign({},COMMON,own,OLEN)});
const TASKS={
 tri:fig('Высота и сторона треугольника','tri',{id:'a',label:'Сторона треугольника BC',unit:L,tip:'Измерь BC '+MAIN},{
  'a-eq-h':{step:5,topic:'nat-vel',w:3,kg:'error:ng1/m4',did:'сторона треугольника взята равной высоте',fix:'В равностороннем треугольнике высота короче стороны. Из A₀ проводят стороны под 60° к MN.'},
  'ang-30':{step:5,topic:'sled-vrash',w:2,did:'угол 60° отложен от высоты, а не от прямой MN',fix:'60° — угол между сторонами, то есть между A₀B и MN. С высотой сторона составляет вдвое меньший угол.'},
  'kb-a':{step:5,topic:'sled-vrash',w:2,did:'от K в обе стороны отложена вся сторона, а не половина',fix:'K — середина BC, поэтому от неё до B и до C — по половине стороны.'}}),
 par:fig('Высота и вершины параллелограмма','par',{id:'KB',label:'Отрезок KB на прямой MN',unit:L,tip:'Измерь '+MAIN+'. Если дуга не дошла до MN, впиши 0'},{
  'kb-60':{step:5,topic:'sled-vrash',w:3,did:'боковая сторона отложена по MN от точки K, а не дугой из A₀',fix:'Боковая сторона идёт от A к B. Её радиусом засекают MN из A₀ — так находится B.'},
  'bc-from-k':{also:'@in',step:5,topic:'sled-vrash',w:3,did:'основание BC отложено от точки K, а не от B',fix:'K — основание высоты, а не вершина. Сначала находят B, и уже от неё по MN откладывают основание.'},
  'swap':{step:5,topic:'sled-vrash',w:2,did:'перепутаны основание и боковая сторона',fix:'На MN лежит основание BC. Дугой из A₀ засекают боковую сторону AB.'}}),
 trap:fig('Высота и вершины трапеции','trap',{id:'KC',label:'Отрезок KC на прямой MN',unit:L,tip:'Измерь '+MAIN+'. Если дуга не дошла до MN, впиши 0'},{
  'ac-from-k':{step:5,topic:'sled-vrash',w:2,did:'диагональ отложена по MN от точки K, а не дугой из A₀',fix:'Диагональ идёт от A к C. Её радиусом засекают MN из A₀ — так находится C.'},
  'arc-same':{step:5,topic:'sled-vrash',w:3,did:'обе дуги проведены из A₀, а вторая нужна из D₀',fix:'Из A₀ засекают только C. Диагональ BD выходит из D₀, поэтому B засекают из неё.'},
  'diag-side':{step:5,topic:'sled-vrash',w:3,did:'длина диагонали отложена как боковая сторона',fix:'Диагональ соединяет A₀ с дальней вершиной C, а не с ближней B.'},
  'ad-proj':{step:5,topic:'nat-vel',w:3,did:'верхнее основание AD отложено равным проекции высоты, а не самой высоте',fix:'По условию AD равно высоте, а она — гипотенуза AK₀, а не проекция.'}}),
 vys:{title:'Углы наклона высоты', first:2, run:vys, vals:[AL('высоты AK'),BE('высоты AK'),{id:'c1',label:'Второй катет в треугольнике на A′K′',unit:L,tip:'Отрезок, который ты отложил перпендикулярно A′K′. Нет такого треугольника — впиши 0'},{id:'c2',label:'Второй катет в треугольнике на A″K″',unit:L,tip:'Отрезок, который ты отложил перпендикулярно A″K″. Нет такого треугольника — впиши 0'}], errs:{
  'k-other':COMMON['k-other'], 'k-mid':COMMON['k-mid'],
  'k-break':{step:2,topic:'prinadl',w:3,kg:'error:ng1/m1',did:'перпендикуляр к MN проведён на обеих проекциях, и K′ с K″ не на одной линии связи',fix:'Перпендикуляр проводят только там, где MN натуральная. Вторую проекцию K находят по линии связи.'},
  'swap':{step:3,topic:'ugol-plosk',w:4,did:'перепутаны α и β',fix:'Угол с π₁ — в треугольнике на A′K′, угол с π₂ — в треугольнике на A″K″.'},
  'compl':{step:3,topic:'nat-vel',w:3,did:'в обоих треугольниках взят не тот острый угол',fix:'Угол прямой с плоскостью — между ней и её проекцией: он у вершины A, между катетом-проекцией и гипотенузой.'},
  'full':Object.assign({},COMMON.full), 'd-wrong':COMMON['d-wrong'], 'leg-proj':COMMON['leg-proj'],
  'proj-ang':{step:3,topic:'ugol-plosk',w:3,did:'углы измерены между проекциями высоты и осью x',fix:'Так угол виден, только если прямая параллельна плоскости проекций. AK — общего положения, нужен прямоугольный треугольник.'},
  'd-same':{step:8,topic:'nat-vel',w:3,did:'во втором треугольнике взят тот же катет-разность, что и в первом',fix:'На второй проекции недостающая координата другая. Её разность берут с главной проекции.'},
  'sum90':{step:8,topic:'ugol-plosk',w:3,did:'второй угол найден как дополнение первого до прямого угла',fix:'Для прямой общего положения α + β меньше 90°. Второй угол строят отдельным треугольником.'},
  'compl-o':{step:8,topic:'nat-vel',w:2,did:'во втором треугольнике взят не тот острый угол',fix:'Угол — у вершины A, между проекцией и гипотенузой, как и в первом треугольнике.'},
  'plane':{step:8,topic:'ugol-plosk',w:2,kg:'error:ng1/m5',did:'вместо угла высоты записан угол плоскости',fix:'Они равны только для той плоскости проекций, которой MN параллельна. С другой плоскостью AK наклонена меньше, чем фигура.'}}},
 pl:{title:'Углы наклона плоскости фигуры', first:2, run:pl, vals:[AL('плоскости'),BE('плоскости'),{id:'kq',label:'Угол между линией ската и осью x '+SEC,unit:G,tip:'Линия ската — та, по которой ты нашёл угол с этой плоскостью. Острый угол с осью x. Не строил её — впиши 0'},AKP], errs:{
  'k-other':COMMON['k-other'],
  'full':COMMON.full,
  'swap':{step:9,topic:'dvugr-ugol',w:3,did:'перепутаны α и β плоскости',fix:'Угол высоты равен углу плоскости только с той плоскостью проекций, которой MN параллельна.'},
  'compl':{step:9,topic:'nat-vel',w:2,did:'оба угла взяты у другого острого угла треугольника',fix:'Угол — между проекцией линии ската и гипотенузой, а не между гипотенузой и разностью расстояний.'},
  'as-height':{step:11,topic:'dvugr-ugol',w:5,kg:'error:ng1/m5',did:'за второй угол плоскости взят угол высоты AK',fix:'AK — линия ската только к одной плоскости проекций. Для другой нужна своя линия ската — перпендикуляр к другой линии уровня.'},
  'sum90':{step:11,topic:'dvugr-ugol',w:3,did:'второй угол плоскости найден как дополнение первого до прямого угла',fix:'У плоскости общего положения α + β больше 90°. Второй угол строят по своей линии ската.'},
  'p-mid':{also:'@m',step:10,topic:'gorizontal',w:3,did:'точка P поставлена посередине AK, а не по линии связи',fix:'P сначала находят там, где линия уровня ∥ x, потом переносят по линии связи на другую проекцию AK.'},
  'x-perp':{step:11,topic:'gorizontal',w:3,did:'линия ската KQ проведена перпендикулярно оси x, а не линии уровня',fix:'Прямой угол с линией уровня виден там, где она натуральная. KQ проводят ⟂ к ней на этой проекции.'},
  'full-k':{also:'@m',step:11,topic:'nat-vel',w:3,did:'вторым катетом взято всё расстояние от K до оси x, а не до линии уровня',fix:'Второй катет — разность расстояний K и Q. Q лежит на линии уровня, до неё и мерят.'},
  'd-coord':{step:11,topic:'nat-vel',w:2,did:'второй катет взят с той же проекции, на которой строится треугольник',fix:'Второй катет — разность недостающей координаты. Её берут с другой проекции.'},
  'lev-as':{step:11,topic:'gorizontal',w:2,did:'за угол плоскости взят угол линии уровня с осью x',fix:'Линия уровня параллельна плоскости проекций и наклона не показывает. Его показывает линия ската — перпендикуляр к ней.'},
  'mn-ang':{step:11,topic:'dvugr-ugol',w:2,did:'за угол плоскости взят угол прямой MN',fix:'Угол плоскости — наибольший из углов её прямых. Его даёт только линия ската, а MN ею не является.'},
  'compl-o':{step:11,topic:'nat-vel',w:2,did:'в последнем треугольнике взят не тот острый угол',fix:'Угол плоскости — у K, между проекцией KQ и гипотенузой.'}}}};

/* данные варианта — из условия в пакете шагов: «A(60; 105; 70), …» */
function given(n){ const v=require('../../tutor/pack').variant('ng1',n); if(!v) return null; const o={}; for(const m of String(v.task).matchAll(/([AMN])\((-?[\d.,]+);\s*(-?[\d.,]+);\s*(-?[\d.,]+)\)/g)) o[m[1]]=[m[2],m[3],m[4]].map(x=>+x.replace(',','.'));
  return o.A&&o.M&&o.N?o:null; }
const tasksOf=n=>{ const v=require('../../tutor/pack').variant('ng1',n); return v&&TASKS[v.type]?[v.type,'vys','pl']:[]; };
module.exports={id:'ng1',num:1,title:'Плоская фигура на прямой MN',TASKS,given,N:30,tasksOf};
