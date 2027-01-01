/* ДЗ 3 (пирамида SABC): что студент снимет со своего листа, если всё верно и если сделал одну из типичных ошибок.
   Каждая задача: run(v, e) → {m:{величина:число}, view:{p:{точка:[x,y]}, l:[[точка,точка],…]}}; v={A,B,C,S}, e — множество кодов ошибок (пустое — верно).
   После ошибочного шага всё остальное делается правильно — так ошибка и доходит до ответа. Порядок построения — как в шагах ДЗ.
   Наружу (студенту) числа отсюда не уходят: их видит только judge (index.js). */
'use strict';
const {sub,add,mul,dot,len,dist,un,cross,rot,DEG,ang,xy,xz,toLine,meet}=require('./geo');
const N=['A','B','C'], NONE=new Set();

/* прямая уровня через среднюю по высоте (или глубине) вершину: P — вершина, Q и R — другие две (по алфавиту), D — на стороне QR */
function level(v,ax,half){ const s=N.slice().sort((p,q)=>v[p][ax]-v[q][ax]||(p<q?-1:1)); let P=s[1];
  if(Math.abs(v[s[1]][ax]-v[s[0]][ax])<1e-9||Math.abs(v[s[1]][ax]-v[s[2]][ax])<1e-9){ const [Q,R]=N.filter(n=>n!==P), eq=Math.abs(v[Q][ax]-v[P][ax])<1e-9?Q:R; return {P,Q,R,D:v[eq].slice(),tie:true}; }
  const [Q,R]=N.filter(n=>n!==P), t=half?.5:(v[P][ax]-v[Q][ax])/(v[R][ax]-v[Q][ax]); return {P,Q,R,D:add(v[Q],mul(sub(v[R],v[Q]),t))}; }
/* горизонталь через заданную вершину: D — на прямой двух других, хоть и за её пределами; null — стороны без наклона */
function through(v,P){ const [Q,R]=N.filter(n=>n!==P), k=v[R][2]-v[Q][2]; if(Math.abs(k)<1e-9) return null; const D=add(v[Q],mul(sub(v[R],v[Q]),(v[P][2]-v[Q][2])/k)); return dist(D,v[P])<1e-6?null:{P,Q,R,D,tie:Math.abs(v[Q][2]-v[P][2])<1e-9||Math.abs(v[R][2]-v[P][2])<1e-9}; }
/* самая длинная из трёх сторон на виде: по ней и проводят «прямую основания» */
const base=p=>[['A','B'],['A','C'],['B','C']].sort((a,b)=>dist(p[b[0]],p[b[1]])-dist(p[a[0]],p[a[1]]))[0];
const acute=a=>Math.min(a,180-a);

/* а) высота: одна замена, ось x₁₄ ⟂ h′ */
function a(v,e=NONE){ const h=level(v,2,e.has('d-mid')); let u=un(sub(xy(h.D),xy(v[h.P])));
  if(e.has('ax-front')) u=[1,0]; if(e.has('ax-edge')) u=un(sub(xy(v.B),xy(v.A)));
  const ax=e.has('ax-par')?u:rot(u), p={}; for(const n of ['A','B','C','S']) p[n]=[dot(xy(v[n]),ax), e.has('dist-y')?v[n][1]:n==='S'&&e.has('s-from-h')?v.S[2]-v[h.P][2]:v[n][2]];
  if(e.has('old-view')) for(const n in p) p[n]=xz(v[n]);
  if(e.has('s-y')) p.S[1]=v.S[1]; if(e.has('s-flip')) p.S[1]=-p.S[1];
  const [q,r]=e.has('@bc')?['B','C']:base(p); let H=toLine(p.S,p[q],p[r]);   /* @bc — «прямой основания» взята BC */ if(e.has('to-axis')) H=Math.abs(p.S[1]); if(e.has('to-vertex')) H=Math.min(...N.map(n=>dist(p.S,p[n]))); if(e.has('proj-h')) H=Math.abs(v.S[2]-Math.min(v.A[2],v.B[2],v.C[2]));
  if(e.has('to-A')) H=dist(p.S,p.A); if(e.has('link-h')){ const w=meet(p.S,[0,1],p[q],sub(p[r],p[q])); H=w?Math.min(400,dist(w,p.S)):400; }
  return {m:{H, SA4:dist(p.S,p.A), alpha:acute(ang(sub(p[r],p[q]),[1,0]))}, view:{p,l:[['A','B'],['B','C'],['C','A'],['S','A'],['S','B'],['S','C']]}}; }

/* б) угол граней: x₁₄ ∥ A′B′, потом x₄₅ ⟂ A₄B₄ */
function b(v,e=NONE){ let u=un(sub(xy(v.B),xy(v.A))); if(e.has('ax-perp')) u=rot(u); if(e.has('ax-other')) u=un(sub(xy(v.C),xy(v.A))); const w=rot(u), p={}, d={}, q={};
  for(const n of ['A','B','C','S']){ p[n]=[dot(xy(v[n]),u), e.has('dist-y')?v[n][1]:v[n][2]]; d[n]=e.has('two-z')?v[n][2]:e.has('two-y')?v[n][1]:dot(xy(v[n]),w); }
  if(e.has('s-flip')) d.S=2*d.A-d.S;
  let t=rot(un(sub(p.B,p.A))); if(e.has('ax2-par')) t=un(sub(p.B,p.A)); for(const n in p) q[n]=e.has('one-step')?p[n]:[dot(p[n],t),d[n]];
  let g=ang(sub(q.C,q.A),sub(q.S,q.A)); if(e.has('adjacent')) g=180-g; if(e.has('angle-cs')) g=ang(sub(q.A,q.C),sub(q.S,q.C));
  if(e.has('plan')) g=ang(sub(xy(v.C),xy(v.A)),sub(xy(v.S),xy(v.A)));
  return {m:{dih:g, CA5:dist(q.C,q.A), SA5:dist(q.S,q.A)}, view:{p:q,l:[['A','C'],['A','S']]}}; }

/* точка повёрнута вокруг прямой уровня (через p0, направление hd): новое положение на плане. flat — радиус по проекции, dz — второй катет */
function turn(pt,p0,hd,dz,o){ const w=sub(pt,p0), O=add(p0,mul(hd,dot(w,hd))), r=sub(pt,O), r1=len(r), R=o&&o.R!=null?o.R:Math.hypot(r1,dz); let dir=r1>1e-6?mul(r,1/r1):rot(hd);
  if(o&&o.along) dir=o.along; if(o&&o.vert) dir=[0,Math.sign(r[1])||1]; return {at:add(o&&o.from||O,mul(dir,R)), O, r1, trace:dir}; }

/* в) истинный вид основания: вращение вокруг h = PD. Q — по радиусу, R — через неподвижную точку D (как в шагах) либо тоже по радиусу */
function c(v,e=NONE){ const h=e.has('@a')?through(v,'A')||level(v,2):level(v,2,e.has('d-mid')), p0=xy(v[h.P]), hd=un(sub(xy(h.D),p0)), z0=v[h.P][2], W={[h.P]:p0};
  const go=n=>{ const dz=e.has('z-full')?v[n][2]:e.has('dy')?v[n][1]-v[h.P][1]:v[n][2]-z0, r=turn(xy(v[n]),p0,hd,dz); let o={};
    if(e.has('r-proj')) o.R=Math.max(r.r1,0); if(e.has('r-dz')) o.R=Math.abs(dz); if(e.has('r-sum')) o.R=r.r1+Math.abs(dz); if(e.has('from-pt')) o.from=xy(v[n]); if(e.has('along')) o.along=hd; if(e.has('vert')) o.vert=1; if(e.has('r-vertex')){ o.R=Math.hypot(dist(xy(v[n]),p0),dz); } return turn(xy(v[n]),p0,hd,dz,o).at; };
  W[h.Q]=go(h.Q); if(e.has('side')) W[h.Q]=sub(mul(turn(xy(v[h.Q]),p0,hd,0).O,2),W[h.Q]); const t=turn(xy(v[h.R]),p0,hd,0), D=xy(h.D); let far=h.tie||e.has('side')?null:meet(W[h.Q],sub(D,W[h.Q]),xy(v[h.R]),t.r1>1e-6?t.trace:rot(hd));
  W[h.R]=e.has('one-point')?xy(v[h.R]):far&&dist(far,p0)<400?far:go(h.R);
  const O=turn(xy(v[h.Q]),p0,hd,0).O; return {m:{AB:dist(W.A,W.B),BC:dist(W.B,W.C),CA:dist(W.C,W.A),R:dist(W[h.Q],e.has('r-vertex')?p0:O)}, view:{p:W,l:[['A','B'],['B','C'],['C','A']]}}; }

/* г) угол SA с основанием: перпендикуляр n из S, вращение плоскости (SA, n) вокруг её горизонтали AT, φ = 90° − ψ */
function d(v,e=NONE){ const h=level(v,2,e.has('d-mid')), f=level(v,1), hp=un(sub(xy(h.D),xy(v[h.P]))), fp=un(sub(xz(f.D),xz(v[f.P])));
  let n1=rot(hp), n2=rot(fp); if(e.has('n-edge')) n1=rot(un(sub(xy(v.B),xy(v.A)))); if(e.has('n-edge2')) n2=rot(un(sub(xz(v.B),xz(v.A)))); if(e.has('n-swap')){ n1=rot(fp); n2=rot(hp); }
  /* T: на π₂ n″ встречает высоту A, x — по линии связи, y — на n′ */
  const A=v.A, S=v.S; let T=null; if(Math.abs(n2[1])>1e-6){ const x=S[0]+n2[0]*(A[2]-S[2])/n2[1]; if(Math.abs(n1[0])>1e-6) T=[x,S[1]+n1[1]*(x-S[0])/n1[0]]; }
  if(!T){ const n=cross(sub(v.B,A),sub(v.C,A)); T=Math.abs(n[2])<1e-6?add(xy(S),mul(un(xy(n)),300)):xy(add(S,mul(n,(A[2]-S[2])/n[2]))); }
  const hd=un(sub(T,xy(A))), dz=e.has('z-full')?S[2]:S[2]-A[2], r=turn(xy(S),xy(A),hd,dz), S0=turn(xy(S),xy(A),hd,dz,e.has('from-pt')?{R:r.r1+Math.hypot(r.r1,dz)}:e.has('r-proj')?{R:r.r1}:e.has('r-dz')?{R:Math.abs(dz)}:null).at;
  const psi=ang(sub(xy(A),S0),sub(T,S0)); let phi=90-psi; if(e.has('ax-ang')) phi=acute(ang(sub(S0,xy(A)),hd)); if(e.has('psi')) phi=psi; if(e.has('pi1')) phi=DEG(Math.asin(Math.min(1,Math.abs(S[2]-A[2])/dist(S,A)))); if(e.has('plan')) phi=acute(ang(sub(xy(S),xy(A)),[1,0]));
  return {m:{phi:Math.abs(phi), AS0:dist(xy(A),S0), AT:Math.min(400,dist(xy(A),T))}, view:{p:{A:xy(A),S:S0,T},l:[['A','S'],['S','T'],['T','A']]}}; }

const L='мм', G='°';
/* errs: код → {step — шаг ДЗ, topic — непонятая тема (fp/task.js), w — насколько часто, did — что сделал (без чисел), fix — что верно и почему, kg — ошибка в графе знаний} */
const TASKS={
 a:{title:'Высота пирамиды', run:a, vals:[{id:'H',label:'Высота пирамиды',unit:L,tip:'Длина перпендикуляра на новом виде'},{id:'SA4',label:'Отрезок S₄A₄',unit:L,tip:'Измерь на новом виде от S₄ до A₄'},{id:'alpha',label:'Угол между прямой основания и осью x₁₄',unit:G,tip:'Острый угол между A₄B₄C₄ и новой осью'}], errs:{
  'ax-front':{step:2,topic:'os-zameny',w:2,did:'новая ось x₁₄ проведена параллельно x, а не перпендикулярно h′',fix:'Плоскость станет прямой, только если ось x₁₄ ⟂ h′: тогда горизонталь видна точкой.'},
  'ax-edge':{step:2,topic:'os-zameny',w:3,did:'новая ось x₁₄ проведена перпендикулярно стороне A′B′, а не горизонтали h′',fix:'Сторона основания не параллельна π₁, поэтому точкой не станет. Ось ставят ⟂ h′.'},
  'ax-par':{also:'@bc',step:2,topic:'os-zameny',w:3,did:'новая ось x₁₄ проведена параллельно h′, а не перпендикулярно',fix:'При оси ∥ h′ горизонталь видна в полную длину, а основание остаётся треугольником. Нужна ось ⟂ h′.'},
  'dist-y':{step:3,topic:'rasst-zameny',w:3,kg:'error:ng3/m1',did:'на новый вид перенесены расстояния с горизонтальной проекции, а не с фронтальной',fix:'Меняем π₂ на π₄, π₁ остаётся. Значит, расстояние до π₁ сохраняется — его берут с π₂.'},
  's-from-h':{step:4,topic:'rasst-zameny',w:2,did:'высота точки S отложена от горизонтали, а не от оси x₁₄',fix:'Все точки откладывают от одной и той же оси, иначе S сдвинута относительно основания.'},
  'to-axis':{step:5,topic:'rasst-plosk',w:3,did:'высота измерена от S₄ до оси x₁₄, а не до прямой основания',fix:'Расстояние до плоскости — перпендикуляр к прямой, в которую она превратилась.'},
  'to-vertex':{step:5,topic:'rasst-plosk',w:2,did:'высота измерена до ближайшей вершины основания, а не по перпендикуляру',fix:'Расстояние до плоскости — самый короткий путь: перпендикуляр к её прямой, а не отрезок до вершины.'},
  'old-view':{step:5,topic:'os-zameny',w:1,did:'высота измерена на исходной фронтальной проекции, без замены',fix:'На π₂ основание видно треугольником, прямой угол к нему искажён. Сначала нужна замена.'},
  'proj-h':{step:5,topic:'rasst-plosk',w:1,did:'за высоту взята разность высот S и нижней вершины основания',fix:'Так мерят, только когда основание горизонтально. Здесь оно наклонено.'},
  's-y':{step:4,topic:'rasst-zameny',w:2,kg:'error:ng3/m1',did:'для точки S на новый вид перенесено расстояние с плана, а не с фронтальной проекции',fix:'Для S берут то же, что и для основания: расстояние от S″ до оси x.'},
  's-flip':{step:4,topic:'rasst-zameny',w:1,did:'точка S отложена по другую сторону от оси x₁₄, чем основание',fix:'S выше π₁, как и основание. На новом виде все такие точки — по одну сторону от оси.'},
  'to-A':{step:5,topic:'rasst-plosk',w:2,did:'за высоту взят отрезок S₄A₄, а не перпендикуляр',fix:'S₄A₄ — это ребро на новом виде. Высота — перпендикуляр из S₄ на прямую основания.'},
  'link-h':{step:5,topic:'rasst-plosk',w:2,did:'высота проведена по линии связи, а не перпендикулярно прямой основания',fix:'Прямой угол нужен с прямой основания, а не с осью x₁₄.'},
  'd-mid':{step:1,topic:'gorizontal',w:2,did:'точка D поставлена посередине стороны, а не по линии связи',fix:'Точка D сначала находится на h″, потом по линии связи на плане. Середина стороны тут ни при чём.'}}},
 b:{title:'Угол между гранями SAB и ABC', run:b, vals:[{id:'dih',label:'Угол между гранями',unit:G,tip:'Угол C₅A₅S₅ на последнем виде'},{id:'CA5',label:'Отрезок C₅A₅',unit:L,tip:'Измерь на последнем виде от A₅ до C₅'},{id:'SA5',label:'Отрезок S₅A₅',unit:L,tip:'Измерь на последнем виде от A₅ до S₅'}], errs:{
  'ax-perp':{step:6,topic:'os-zameny',w:2,did:'первая ось x₁₄ проведена перпендикулярно A′B′, а не параллельно',fix:'Сначала ребро AB нужно увидеть в натуральную величину, для этого ось ставят ∥ A′B′.'},
  'ax-other':{step:6,topic:'os-zameny',w:1,did:'первая ось x₁₄ проведена параллельно A′C′, а не A′B′',fix:'Общее ребро граней SAB и ABC — это AB. Ось ставят параллельно ему.'},
  'dist-y':{step:7,topic:'rasst-zameny',w:2,kg:'error:ng3/m1',did:'на первый новый вид перенесены расстояния с плана, а не с фронтальной проекции',fix:'π₁ осталась, поэтому сохраняется расстояние до неё — его берут с π₂, от оси x.'},
  'ax2-par':{step:8,topic:'vtoraya-zamena',w:2,did:'вторая ось x₄₅ проведена параллельно A₄B₄, а не перпендикулярно',fix:'Чтобы ребро стало точкой, вторую ось ставят ⟂ A₄B₄.'},
  'two-z':{step:9,topic:'vtoraya-zamena',w:5,kg:'error:ng3/m2',did:'при второй замене отложены высоты с фронтальной проекции, а не расстояния от x₁₄ до плана',fix:'Теперь остаётся π₄. Сохраняется расстояние до неё, а его видно на плане — от оси x₁₄.'},
  'two-y':{step:9,topic:'vtoraya-zamena',w:3,kg:'error:ng3/m2',did:'при второй замене расстояния взяты от старой оси x, а не от x₁₄',fix:'На плане мерят от той оси, через которую переходили к π₄, — от x₁₄.'},
  's-flip':{step:9,topic:'vtoraya-zamena',w:1,did:'на последнем виде S₅ отложена не с той стороны',fix:'С какой стороны от ребра точка стоит на плане, с той же она и на новом виде.'},
  'plan':{step:10,topic:'dvugr-ugol',w:1,did:'угол измерен прямо на плане',fix:'На плане ребро AB — отрезок, угол граней там не виден. Нужен вид, где AB — точка.'},
  'one-step':{step:10,topic:'dvugr-ugol',w:2,did:'угол измерен уже после первой замены',fix:'После первой замены ребро AB ещё отрезок. Угол граней виден только там, где ребро — точка.'},
  'adjacent':{step:10,topic:'dvugr-ugol',w:2,did:'взят смежный угол, а не угол между самими гранями',fix:'Угол граней — между лучами из A₅ к C₅ и к S₅, он может быть и тупым.'},
  'angle-cs':{step:10,topic:'dvugr-ugol',w:1,did:'угол измерен с вершиной в C₅, а не в точке ребра A₅',fix:'Вершина угла граней — общее ребро, то есть точка A₅ ≡ B₅.'}}},
 c:{title:'Истинный вид основания', run:c, vals:[{id:'AB',label:'Сторона AB на истинном виде',unit:L,tip:'Измерь после вращения'},{id:'BC',label:'Сторона BC на истинном виде',unit:L,tip:'Измерь после вращения'},{id:'CA',label:'Сторона CA на истинном виде',unit:L,tip:'Измерь после вращения'},{id:'R',label:'Радиус, которым ты засёк первую повёрнутую точку',unit:L,tip:'Раствор циркуля: от центра вращения O₁′ до новой точки'}], errs:{
  'd-mid':{step:11,topic:'gorizontal',w:2,did:'точка D поставлена посередине стороны, а не по линии связи',fix:'Точка D сначала находится на h″, потом по линии связи на плане.'},
  'r-proj':{step:12,topic:'radius-vrash',w:5,kg:'error:ng3/m3',did:'радиус вращения взят прямо с плана, без второго катета',fix:'Отрезок от оси до точки наклонён. Его настоящая длина — гипотенуза: катет с плана и разность высот.'},
  'r-sum':{step:12,topic:'radius-vrash',w:1,did:'радиус взят как сумма двух катетов',fix:'Радиус — гипотенуза прямоугольного треугольника, она короче суммы катетов.'},
  'r-dz':{step:12,topic:'radius-vrash',w:1,did:'радиусом взята только разность высот',fix:'Разность высот — лишь один катет. Радиус — гипотенуза.'},
  'z-full':{also:'@a',step:12,topic:'radius-vrash',w:3,did:'вторым катетом взята вся высота точки от оси x, а не разность с осью вращения',fix:'Нужно, насколько точка выше или ниже оси вращения, а не плоскости π₁.'},
  'dy':{step:12,topic:'radius-vrash',w:2,did:'второй катет взят с плана, а не с фронтальной проекции',fix:'Один катет уже на плане. Второй — разность высот, она видна на π₂.'},
  'r-vertex':{step:12,topic:'sled-vrash',w:2,did:'радиус взят от вершины на оси, а не от центра вращения O',fix:'Центр вращения — основание перпендикуляра из точки на ось.'},
  'from-pt':{step:13,topic:'sled-vrash',w:2,did:'радиус отложен от самой точки, а не от центра вращения O′',fix:'Точка ходит по окружности вокруг O′. Радиус откладывают от центра.'},
  'along':{also:'@a',step:13,topic:'sled-vrash',w:1,kg:'error:ng3/m4',did:'радиус отложен вдоль h′, а не перпендикулярно ей',fix:'Плоскость вращения ⟂ оси, поэтому новая точка — на прямой ⟂ h′.'},
  'side':{also:'@a',step:13,topic:'sled-vrash',w:1,did:'одна вершина отложена по другую сторону от оси, чем должна',fix:'Плоскость поворачивается целиком: вершины по разные стороны оси так и остаются по разные стороны.'},
  'vert':{also:'@a',step:13,topic:'sled-vrash',w:3,kg:'error:ng3/m4',did:'новое положение точки отложено по вертикальной линии, а не по перпендикуляру к h′',fix:'Точка вращается в плоскости ⟂ оси, на плане это прямая ⟂ h′.'},
  'one-point':{step:14,topic:'sled-vrash',w:2,did:'повёрнута только одна вершина, вторая осталась на старом месте',fix:'Вместе с плоскостью поворачиваются все её точки, на месте остаются только точки оси.'}}},
 d:{title:'Угол ребра SA с основанием', run:d, vals:[{id:'phi',label:'Угол SA с основанием',unit:G,tip:'Угол φ, который ты записал в ответ'},{id:'AS0',label:'Отрезок от A′ до S после вращения',unit:L,tip:'Измерь от A′ до нового положения S₁′'},{id:'AT',label:'Отрезок A′T′',unit:L,tip:'Ось вращения на плане: от A′ до T′'}], errs:{
  'n-edge':{step:17,topic:'perp-plosk',w:3,did:'на плане перпендикуляр n проведён к стороне A′B′, а не к горизонтали h′',fix:'Прямой угол на π₁ виден без искажения только с горизонталью. Поэтому n′ ⟂ h′.'},
  'n-edge2':{step:17,topic:'perp-plosk',w:2,did:'на π₂ перпендикуляр n проведён к стороне A″B″, а не к фронтали f″',fix:'Прямой угол на π₂ виден без искажения только с фронталью. Поэтому n″ ⟂ f″.'},
  'n-swap':{step:17,topic:'perp-plosk',w:2,did:'перепутаны линии уровня: n′ проведён к фронтали, а n″ — к горизонтали',fix:'n′ ⟂ h′ на плане, n″ ⟂ f″ на фронтальной проекции.'},
  'd-mid':{step:16,topic:'gorizontal',w:1,did:'горизонталь проведена через середину стороны, а не через точку D по линии связи',fix:'Точка D сначала находится на h″, потом по линии связи на плане.'},
  'z-full':{step:19,topic:'radius-vrash',w:3,did:'вторым катетом взята вся высота S от оси x, а не разность с осью вращения',fix:'Нужно, насколько S выше оси вращения AT.'},
  'r-proj':{step:19,topic:'radius-vrash',w:4,kg:'error:ng3/m3',did:'радиус вращения взят прямо с плана, без второго катета',fix:'Радиус — гипотенуза: катет с плана и разность высот.'},
  'r-dz':{step:19,topic:'radius-vrash',w:1,did:'радиусом взята только разность высот',fix:'Разность высот — лишь один катет. Радиус — гипотенуза.'},
  'from-pt':{step:19,topic:'sled-vrash',w:2,did:'радиус отложен от S′, а не от центра вращения O₃′',fix:'Точка ходит по окружности вокруг центра на оси. Радиус откладывают от него.'},
  'ax-ang':{step:21,topic:'ugol-plosk',w:2,did:'измерен угол ребра с осью вращения A′T′, а не с основанием',fix:'AT — только ось вращения. Сначала угол ψ с перпендикуляром n, потом φ = 90° − ψ.'},
  'psi':{step:21,topic:'ugol-plosk',w:4,did:'в ответ записан угол с перпендикуляром n, а не с плоскостью',fix:'После вращения виден ψ — угол SA с n. Угол с плоскостью дополняет его до 90°.'},
  'pi1':{step:16,topic:'ugol-plosk',w:4,kg:'error:ng3/m5',did:'найден угол SA с π₁, а не с основанием',fix:'Основание наклонено, это другая плоскость. Угол считают от неё.'},
  'plan':{step:20,topic:'ugol-plosk',w:1,did:'угол измерен прямо на плане, без вращения',fix:'На плане и ребро, и угол искажены. Нужен вид, где плоскость угла параллельна π₁.'}}}};

/* данные варианта — из условия в пакете шагов: «A(0; 20; 0), …» */
function given(n){ const v=require('../../tutor/pack').variant('ng3',n); if(!v) return null; const o={}; for(const m of String(v.task).matchAll(/([ABCS])\((-?[\d.,]+);\s*(-?[\d.,]+);\s*(-?[\d.,]+)\)/g)) o[m[1]]=[m[2],m[3],m[4]].map(x=>+x.replace(',','.'));
  return o.A&&o.B&&o.C&&o.S?o:null; }
module.exports={id:'ng3',num:3,title:'Пирамида',TASKS,given,N:30};
