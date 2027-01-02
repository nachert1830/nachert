/* «Найди ошибку»: студент листает чужое решение и ищет неверный шаг. Чистый модуль: без сети и модели.
     make(topic, seed)        → {title, steps:[{t,d,svg}], wrong, why, rule} | null
     show(topic, seed)        → {title, steps}                 — то, что можно отдать до ответа
     check(topic, seed, i)    → {ok, wrong, why, rule} | null
     topics()                 → темы, для которых задание есть (инженерной графики здесь нет)
   Ошибки — из ng*.js и неверных вариантов task.js. Каждая сцена строится из точек в пространстве (x влево, y на нас, z вверх);
   неверный шаг студента считается честно, а следующие шаги верно продолжают уже неверное. Где можно, считает сам ng3.js.
   Чертёж раскладывается один раз по всему решению: шаги не прыгают, подписи не налезают ни на одном из них. */
'use strict';
const {sub,add,mul,dot,len,dist,un,rot,xy,foot,meet}=require('./geo');
const NG=require('./ng3').TASKS;

const F=P=>[-P[0],-P[2]], H=P=>[-P[0],P[1]], mid=(a,b,t)=>add(a,mul(sub(b,a),t==null?.5:t));
const level=(P,Q,i,v)=>mid(P,Q,(v-P[i])/(Q[i]-P[i]));        /* точка прямой PQ с заданной i-й координатой */
const polar=g=>[Math.cos(g*Math.PI/180),-Math.sin(g*Math.PI/180)];

/* ── случайность из зерна ── */
function hash(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } h^=h>>>15; h=Math.imul(h,2246822507); return (h^h>>>13)>>>0; }
function rng(s){ let a=hash(s); const r=()=>{ a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
  return {n:r, i:(a,b)=>a+Math.floor(r()*(b-a+1)), pick:L=>L[Math.floor(r()*L.length)], sign:()=>r()<.5?-1:1}; }

/* ── чертёж: элементы в мм, s — номер шага, на котором элемент появился; chk — верное правило этого шага ── */
function Dw(){ const it=[], chk=[], D={it,chk,s:0,
  seg:(p,q,c)=>{ it.push({s:D.s,k:'line',pts:[p,q],c:c||'main'}); return D; },
  poly:(pts,c)=>{ it.push({s:D.s,k:'line',pts,c:c||'main',round:1}); return D; },
  link:(p,q)=>D.seg(p,q,'link'),
  pt:(p,l,o)=>{ it.push({s:D.s,k:'pt',p,l,o:o||{}}); return D; },
  /* прямая с именем у конца */
  name:(p,q,l,c)=>{ D.seg(p,q,c||'aux'); it.push({s:D.s,k:'lab',pts:[p,q],l}); return D; },
  x12:pts=>{ const X=pts.map(p=>p[0]); return D.name([Math.max(...X)+7,0],[Math.min(...X)-7,0],'x','ax'); },
  arc:(v,p,q,r,l)=>{ const a=Math.atan2(p[1]-v[1],p[0]-v[0]); let d=Math.atan2(q[1]-v[1],q[0]-v[0])-a; d=Math.atan2(Math.sin(d),Math.cos(d));
    const pts=Array.from({length:17},(_,i)=>[v[0]+r*Math.cos(a+d*i/16),v[1]+r*Math.sin(a+d*i/16)]); it.push({s:D.s,k:'line',pts,c:'arc',round:1}); it.push({s:D.s,k:'alab',p:pts[8],v,l}); return D; },
  /* правила: perp(a,b,c,d) ab⟂cd · par(a,b,c,d) ab∥cd · on(p,a,b) p на прямой ab · eq(x,y) длины равны · is(p,q) точка там, где должна быть */
  rule:(type,...a)=>{ chk.push({s:D.s,type,a}); return D; } };
  return D; }
const sinA=(a,b)=>Math.abs(a[0]*b[1]-a[1]*b[0])/((len(a)*len(b))||1);
function holds(c){ const a=c.a;
  if(c.type==='perp') return Math.abs(dot(un(sub(a[1],a[0])),un(sub(a[3],a[2]))))<.02;
  if(c.type==='par') return sinA(sub(a[1],a[0]),sub(a[3],a[2]))<.02;
  if(c.type==='on') return dist(a[0],foot(a[0],a[1],a[2]))<.2;
  if(c.type==='eq') return Math.abs(a[0]-a[1])<.2;
  if(c.type==='is') return dist(a[0],a[1])<.2;
  return false; }

/* ═════ общие заготовки ═════ */
/* треугольник, у которого A средняя и по высоте, и по глубине: горизонталь и фронталь через A идут внутри него */
function tri(R){ const xB=R.i(66,74), xC=R.i(0,8), left=R.sign(), m=[R.i(20,25),R.i(20,25)], sg=[R.sign(),R.sign()];
  /* D (горизонталь) и E (фронталь) делят BC по разные стороны от середины — не слипаются ни друг с другом, ни с серединой */
  const lv=(i,near)=>{ const a=near?R.i(8,10):R.i(16,19), b=near?R.i(16,19):R.i(8,10); return {v:[m[i],m[i]+sg[i]*a,m[i]-sg[i]*b], t:a/(a+b)}; };
  const Y=lv(0,left>0), Z=lv(1,left<0), bx=left>0?xB:xC, cx=left>0?xC:xB, xD=bx+Z.t*(cx-bx), xE=bx+Y.t*(cx-bx);
  let xA=R.i(12,62); for(let i=0;i<30&&(Math.abs(xA-xD)<9||Math.abs(xA-xE)<9);i++) xA=R.i(12,62);
  return {A:[xA,Y.v[0],Z.v[0]],B:[bx,Y.v[1],Z.v[1]],C:[cx,Y.v[2],Z.v[2]]}; }
const ABC=['AB','BC','CA'];
function views(D,V,names,edges,o){ o=o||{}; names.forEach(n=>{ D.link(F(V[n]),H(V[n])); }); (edges||[]).forEach(([a,b])=>{ D.seg(F(V[a]),F(V[b])); D.seg(H(V[a]),H(V[b])); });
  names.forEach(n=>{ D.pt(F(V[n]),n+'″'); D.pt(H(V[n]),n+'′'); }); if(o.x!==false) D.x12(names.map(n=>H(V[n]))); }

/* новая ось на чертеже. u — направление оси (в плане или на прошлом виде, уже в координатах листа); n — в сторону нового вида */
function newAxis(pts,u,away,gap){ u=un(u); let n=rot(u); if(dot(n,away)<0) n=mul(n,-1); const t=Math.max(...pts.map(p=>dot(p,n)))+gap;
  const ft=p=>add(p,mul(n,t-dot(p,n))), s=pts.map(p=>dot(p,u)), at=v=>add(mul(u,v),mul(n,t));
  return {u,n,foot:ft,img:(p,h)=>add(ft(p),mul(n,h)),p:at(Math.min(...s)-6),q:at(Math.max(...s)+6)}; }
const drawAxis=(D,X,l)=>D.name(X.q,X.p,l,'ax');

/* замена для высоты: горизонталь, ось x₁₄, вид на π₄. Расчёт положений — ng3.a с тем же набором ошибок */
function zam(R,e){ const V=tri(R); V.S=[R.i(20,52),R.i(12,34),0]; V.S[2]=Math.max(V.A[2],V.B[2],V.C[2])+R.i(8,16);
  if(R.sign()<0) V.S[2]=Math.max(6,V.S[2]-R.i(0,6));
  const right=level(V.B,V.C,2,V.A[2]), E=e==='d-mid'?mid(V.B,V.C):right;
  const h2=sub(H(E),H(V.A)); let u=un(rot(h2));
  if(e==='ax-par') u=un(h2); if(e==='ax-front') u=[-1,0]; if(e==='ax-edge') u=un(rot(sub(H(V.B),H(V.A))));
  const pl=['A','B','C','S'].map(n=>H(V[n])), X=newAxis(pl,u,[0,1],9);
  const run=NG.a.run(V,new Set(e&&NG.a.errs[e]?[e]:[])).view.p, z={}; for(const n of ['A','B','C','S']) z[n]=run[n][1];
  const img={}; for(const n of ['A','B','C','S']) img[n]=X.img(H(V[n]),z[n]);
  return {V,E,right,h2,X,img,e,bad:len(h2)<9}; }

const given=(V,names,edges)=>[D=>views(D,V,names,edges), null];
/* две половины «дано»: сначала π₂, потом π₁ */
function split(V,names,edges){ return [D=>{ edges.forEach(([a,b])=>D.seg(F(V[a]),F(V[b]))); names.forEach(n=>D.pt(F(V[n]),n+'″')); D.x12(names.map(n=>H(V[n]))); },
  D=>{ names.forEach(n=>D.link(F(V[n]),H(V[n]))); edges.forEach(([a,b])=>D.seg(H(V[a]),H(V[b]))); names.forEach(n=>D.pt(H(V[n]),n+'′')); }]; }

const stepH=(z,D)=>{ const {V,E}=z; D.seg(F(V.A),F(z.right),'aux').link(F(z.right),H(z.right)).pt(F(z.right),'D″').name(H(V.A),H(E),'h′').pt(H(E),'D′');
  D.rule('is',H(E),H(z.right)); };
const stepAxis=(z,D)=>{ drawAxis(D,z.X,'x_{14}'); D.rule('perp',z.X.p,z.X.q,H(z.V.A),H(z.E)); };
const stepBase=(z,D,names)=>{ for(const n of names){ const p=H(z.V[n]), q=z.img[n]; D.link(p,q).pt(q,n+'_4'); const m=z.e==='dist-y'&&!names.includes('A')?z.V[n][1]:z.V[n][2]; D.rule('eq',dist(z.X.foot(p),q),Math.abs(m)).rule('is',q,z.X.img(p,m)); }
  if(names.includes('A')) ABC.forEach(([a,b])=>D.seg(z.img[a],z.img[b])); };

const T_H=['Горизонталь h','Провели h через A: точку D взяли на стороне BC.'];
const T_AX=['Новая ось x₁₄','Провели ось новой плоскости π₄.'];
const T_V4=['Вид на π₄','Построили вершины треугольника на новой плоскости.'];
const AX_ERR={
 'ax-par':{at:2,why:'Ось проведена вдоль h′. Так горизонталь остаётся отрезком, и плоскость не становится прямой.',rule:'Чтобы плоскость ABC стала прямой, веди x₁₄ ⟂ h′: горизонталь должна стать точкой.'},
 'ax-front':{at:2,why:'Ось проведена параллельно x, а не поперёк горизонтали.',rule:'Направление новой оси задаёт горизонталь: x₁₄ ⟂ h′.'},
 'ax-edge':{at:2,why:'Ось проведена поперёк стороны A′B′, а сторона не горизонталь.',rule:'Точкой на π₄ станет только линия уровня: веди x₁₄ ⟂ h′.'},
 'd-mid':{at:1,why:'Точка D поставлена в середину стороны, а не по линии связи.',rule:'Сначала D″ на h″, потом по линии связи D′ на той же стороне.'}};

/* ═════ темы ═════ */
const T={};

T['os-zameny']={errs:AX_ERR, scene:(R,e)=>{ const z=zam(R,e), V=z.V;
  return {bad:z.bad, given:split(V,['A','B','C'],ABC), steps:[[...T_H,D=>stepH(z,D)],[...T_AX,D=>stepAxis(z,D)],[...T_V4,D=>stepBase(z,D,['A','B','C'])]]}; }};

T['rasst-zameny']={errs:{
 'dist-y':{at:2,why:'На π₄ перенесены расстояния с π₁, а π₁ как раз осталась.',rule:'Меняешь π₂ на π₄ — бери расстояния от x до проекций на π₂.'},
 's-from-h':{at:3,why:'Высота S отложена не от той базы, что у основания: от уровня горизонтали, а не от x.',rule:'Все точки нового вида откладывай от одной оси: x₁₄ ↔ расстояние от x на π₂.'},
 's-y':{at:3,why:'Для S взято расстояние с π₁, а для основания — с π₂.',rule:'Для любой точки бери расстояние от x до её проекции на π₂.'},
 's-flip':{at:3,why:'S отложена по другую сторону от x₁₄, чем основание.',rule:'Все точки выше π₁ — по одну сторону от новой оси.'}},
 scene:(R,e)=>{ const z=zam(R,e), V=z.V;
  return {bad:z.bad, given:given(V,['A','B','C','S'],ABC), steps:[
    ['Горизонталь и ось x₁₄','Провели h через A и новую ось.',D=>{ stepH(z,D); stepAxis(z,D); }],
    [...T_V4,D=>stepBase(z,D,['A','B','C'])],
    ['Точка S на π₄','Построили вершину S на новой плоскости.',D=>stepBase(z,D,['S'])]]}; }};

const HEIGHT=['Высота на π₄','Отметили расстояние от S до плоскости ABC.'];
T['rasst-plosk']={errs:{
 'to-axis':{at:3,why:'Измерено расстояние от S₄ до оси, а не до плоскости.',rule:'На π₄ плоскость — прямая A₄B₄C₄. Расстояние — перпендикуляр к ней.'},
 'to-vertex':{at:3,why:'Взят отрезок до ближайшей вершины, а не перпендикуляр.',rule:'Расстояние до плоскости — кратчайшее: перпендикуляр из S₄ на прямую основания.'},
 'link-h':{at:3,why:'Отрезок идёт по линии связи, а не перпендикулярно прямой основания.',rule:'Прямой угол нужен с прямой A₄B₄C₄, а не с осью x₁₄.'},
 'd-mid':AX_ERR['d-mid']},
 scene:(R,e)=>{ const z=zam(R,e), V=z.V, I=z.img, S=I.S;
  const sides=ABC.slice().sort((a,b)=>dist(I[b[0]],I[b[1]])-dist(I[a[0]],I[a[1]])), a=I[sides[0][0]], b=I[sides[0][1]];
  let P=foot(S,a,b);
  if(e==='to-axis') P=z.X.foot(S); if(e==='to-vertex') P=['A','B','C'].map(n=>I[n]).sort((p,q)=>dist(S,p)-dist(S,q))[0]; if(e==='link-h') P=meet(S,z.X.n,a,sub(b,a))||z.X.foot(S);
  return {bad:z.bad, given:given(V,['A','B','C','S'],ABC), steps:[
    ['Горизонталь и ось x₁₄','Провели h через A и новую ось.',D=>{ stepH(z,D); stepAxis(z,D); }],
    [...T_V4,D=>{ stepBase(z,D,['A','B','C']); stepBase(z,D,['S']); }],
    [...HEIGHT,D=>{ const all=['A','B','C'].map(n=>I[n]), d=un(sub(b,a)), s=all.concat([P]).map(p=>dot(sub(foot(p,a,b),a),d));
      D.seg(add(a,mul(d,Math.min(...s))),add(a,mul(d,Math.max(...s))),'aux'); D.seg(S,P,'res').pt(P,'K_4'); D.rule('perp',S,P,a,b).rule('on',P,a,b); }]]}; }};

T['gorizontal']={errs:{
 'h-swap':{at:1,why:'Параллельно x проведена проекция на π₁ — это уже фронталь, а не горизонталь.',rule:'У горизонтали h″ ∥ x: начинай её с π₂.'},
 'd-mid':{at:2,why:'Точка D на второй проекции поставлена в середину стороны, а не по линии связи.',rule:'D″ и D′ лежат на одной линии связи и на одноимённых проекциях стороны BC.'},
 'f-mid':{at:3,why:'Точка E фронтали поставлена в середину стороны, а не по линии связи.',rule:'Сначала E′ на f′, потом по линии связи E″ на той же стороне.'}},
 scene:(R,e)=>{ const V=tri(R), Dp=level(V.B,V.C,2,V.A[2]), E=level(V.B,V.C,1,V.A[1]);
  const sw=e==='h-swap', first=sw?H:F, second=sw?F:H, D1=sw?level(V.B,V.C,1,V.A[1]):Dp;
  const D2=e==='d-mid'?mid(second(V.B),second(V.C)):second(D1);
  const E2=e==='f-mid'?mid(F(V.B),F(V.C)):F(E);
  return {bad:dist(F(Dp),F(E))<9||dist(D2,H(E))<6||dist(second(V.A),D2)<9||dist(first(V.A),first(D1))<9, given:split(V,['A','B','C'],ABC), steps:[
    ['Начали горизонталь h','Провели через A первую проекцию h, параллельную x, до стороны BC.',D=>{ D.seg(first(V.A),first(D1),'aux').pt(first(D1),sw?'D′':'D″'); D.rule('par',first(V.A),first(D1),[0,0],[1,0]).rule('is',first(D1),F(Dp)); }],
    ['Вторая проекция h','Перенесли точку D и провели h.',D=>{ D.link(first(D1),D2).name(second(V.A),D2,sw?'h″':'h′').pt(D2,sw?'D″':'D′'); D.rule('is',D2,second(D1)); }],
    ['Фронталь f','Провели через A фронталь: сначала f′, потом f″.',D=>{ D.name(H(V.A),H(E),'f′').link(H(E),E2).name(F(V.A),E2,'f″').pt(H(E),'E′').pt(E2,'E″'); D.rule('par',H(V.A),H(E),[0,0],[1,0]).rule('is',E2,F(E)); }]]}; }};

T['nat-vel']={errs:{
 'k-link':{at:1,why:'Катет пошёл по линии связи, а не под прямым углом к проекции.',rule:'Прямоугольный треугольник строят на A′B′: катет в точке B′ ⟂ A′B′.'},
 'z-full':{at:2,why:'Отложена вся высота точки B, а не разность высот концов.',rule:'Второй катет — насколько B″ выше или ниже A″.'},
 'dy':{at:2,why:'Отложена разность расстояний с π₁ — она уже есть в A′B′.',rule:'Строишь на A′B′ — второй катет Δz бери с π₂.'},
 'proj':{at:3,why:'За натуральную величину взята проекция, а не гипотенуза.',rule:'Натуральная величина — гипотенуза A′B₀.'}},
 scene:(R,e)=>{ const A=[R.i(52,62),R.i(10,28),R.i(8,15)], B=[R.i(8,18),R.i(10,40),R.i(28,40)]; if(R.sign()<0){ const y=A[1]; A[1]=B[1]; B[1]=y; }
  const V={A,B}, a=H(A), b=H(B), dz=B[2]-A[2], dy=Math.abs(B[1]-A[1]);
  let n=un(rot(sub(b,a))); if(n[1]<0) n=mul(n,-1); if(e==='k-link') n=[0,1];
  const L=e==='z-full'?B[2]:e==='dy'?dy:dz, B0=add(b,mul(n,L));
  return {bad:dy<9, given:split(V,['A','B'],[['A','B']]), steps:[
    ['Катет треугольника','Провели из B′ направление второго катета.',D=>{ D.seg(b,add(b,mul(n,dz+7)),'aux'); D.rule('perp',b,add(b,n),a,b); }],
    ['Отложили катет','Отметили точку B₀.',D=>{ D.seg(b,B0,'res').pt(B0,'B_0'); D.link(F(A),F([B[0],0,A[2]])); D.rule('eq',dist(b,B0),dz); }],
    ['Натуральная величина','Выделили натуральную величину AB.',D=>{ D.seg(a,B0,'aux'); const P=e==='proj'?[a,b]:[a,B0]; D.seg(P[0],P[1],'res'); D.rule('is',P[0],a).rule('is',P[1],B0); }]]}; }};

T['perp-plosk']={errs:{
 'd-mid':AX_ERR['d-mid'],
 'n-edge':{at:2,why:'n′ проведена поперёк стороны, а не горизонтали.',rule:'Прямой угол на π₁ виден только с горизонталью: n′ ⟂ h′.'},
 'n-swap':{at:2,why:'n′ проведена поперёк фронтали — линии уровня перепутаны.',rule:'На π₁ работает горизонталь: n′ ⟂ h′.'},
 'n-edge2':{at:3,why:'n″ проведена поперёк стороны, а не фронтали.',rule:'Прямой угол на π₂ виден только с фронталью: n″ ⟂ f″.'},
 'n-swap2':{at:3,why:'n″ проведена поперёк горизонтали — линии уровня перепутаны.',rule:'На π₂ работает фронталь: n″ ⟂ f″.'}},
 scene:(R,e)=>{ const V=tri(R), Dp=level(V.B,V.C,2,V.A[2]), E=level(V.B,V.C,1,V.A[1]), D2=e==='d-mid'?mid(H(V.B),H(V.C)):H(Dp);
  const h1=sub(D2,H(V.A)), f2=sub(F(E),F(V.A));
  let n1=rot(h1), n2=rot(f2); if(e==='n-edge') n1=rot(sub(H(V.B),H(V.A))); if(e==='n-swap') n1=rot(sub(H(E),H(V.A))); if(e==='n-edge2') n2=rot(sub(F(V.B),F(V.A))); if(e==='n-swap2') n2=rot(sub(F(Dp),F(V.A)));
  n1=un(n1); n2=un(n2); if(n1[1]<0) n1=mul(n1,-1); if(n2[1]>0) n2=mul(n2,-1);
  const K1=add(H(V.A),mul(n1,22)), K2=add(F(V.A),mul(n2,22));
  return {bad:K2[1]>-3||K1[1]<3||len(h1)<9||dist(F(Dp),F(E))<9||dist(D2,H(E))<6, given:split(V,['A','B','C'],ABC), steps:[
    ['Линии уровня','Провели через A горизонталь h и фронталь f.',D=>{ D.seg(F(V.A),F(Dp),'aux').pt(F(Dp),'D″').name(H(V.A),D2,'h′').pt(D2,'D′').link(F(Dp),H(Dp)); D.name(H(V.A),H(E),'f′').name(F(V.A),F(E),'f″').link(F(E),H(E)).pt(F(E),'E″').pt(H(E),'E′'); D.rule('is',D2,H(Dp)); }],
    ['Перпендикуляр: π₁','Провели из A′ проекцию n′.',D=>{ D.name(H(V.A),K1,'n′','res'); D.rule('perp',H(V.A),K1,H(V.A),D2); }],
    ['Перпендикуляр: π₂','Провели из A″ проекцию n″.',D=>{ D.name(F(V.A),K2,'n″','res'); D.rule('perp',F(V.A),K2,F(V.A),F(E)); }]]}; }};

/* вращение точки B вокруг горизонтали через A */
const ROT={
 'r-vertex':{at:1,why:'Центром взята точка A на оси, а не основание перпендикуляра из B′.',rule:'Центр вращения O′ — там, где прямая из B′ ⟂ h′ встречает h′.'},
 'o-link':{at:1,why:'Центр найден по линии связи, а не перпендикуляром к оси.',rule:'Точка вращается в плоскости ⟂ h: на π₁ веди из B′ прямую ⟂ h′.'},
 'z-full':{at:2,why:'Вторым катетом взята вся высота B, а не разность с высотой оси.',rule:'Катет — насколько B выше оси h: смотри B″ и h″.'},
 'r-proj':{at:3,why:'Радиусом взята проекция O′B′ без второго катета.',rule:'Радиус вращения — гипотенуза: катет O′B′ и разность высот.'},
 'r-sum':{at:3,why:'Радиус взят как сумма катетов.',rule:'Радиус — гипотенуза треугольника, а не катеты подряд.'},
 'r-dz':{at:3,why:'Радиусом взята только разность высот.',rule:'Разность высот — лишь катет. Радиус — гипотенуза.'},
 'vert':{at:3,why:'Радиус отложен по линии связи, а не поперёк оси.',rule:'Новое положение B — на прямой через O′ ⟂ h′.'},
 'from-pt':{at:3,why:'Радиус отложен от самой точки B′, а не от центра.',rule:'Радиус откладывай от центра вращения O′.'},
 'along':{at:3,why:'Радиус отложен вдоль оси, а не поперёк неё.',rule:'Плоскость вращения ⟂ h: B₀ — на прямой ⟂ h′.'}};
function turnScene(R,e){ const z0=R.i(8,13), A=[R.i(56,64),R.i(6,12),z0], E=[R.i(6,14),R.i(20,30),z0], B=[R.i(28,46),R.i(34,44),z0+R.i(14,22)], V={A,B}, a=H(A), d=H(E), b=H(B), h=un(sub(d,a)), dz=B[2]-z0;
  let O=foot(b,a,d); if(e==='r-vertex') O=a; if(e==='o-link') O=meet(b,[0,1],a,h);
  const r1=dist(b,O), q=un(sub(b,foot(b,a,d)));
  let n=un(rot(sub(b,O))); if(dot(n,h)<0) n=mul(n,-1);
  const leg=e==='z-full'?B[2]:dz, Tp=add(b,mul(n,leg)); let Rr=dist(O,Tp); if(e==='r-proj') Rr=r1; if(e==='r-sum') Rr=r1+leg; if(e==='r-dz') Rr=leg;
  let dir=q, from=O; if(e==='vert') dir=[0,1]; if(e==='along') dir=h; if(e==='from-pt') from=b;
  const B0=add(from,mul(dir,Rr));
  return {given:[D=>{ D.link(F(A),a).link(F(B),b).link(F(E),d); D.name(F(A),F(E),'h″').name(a,d,'h′'); D.pt(F(A),'A″').pt(a,'A′').pt(F(B),'B″').pt(b,'B′'); D.x12([a,b,d]); },null],
    steps:[
    ['Центр вращения','Провели из B′ прямую к оси и отметили центр O′.',D=>{ D.seg(b,O,'aux').pt(O,e==='r-vertex'?'O′≡A′':'O′',{hide:e==='r-vertex'}); if(e==='r-vertex') D.pt(O,'O′',{only:1}); D.rule('perp',O,b,a,d).rule('on',O,a,d); }],
    ['Катет треугольника','Отложили от B′ второй катет и соединили с O′.',D=>{ D.seg(b,Tp,'aux').seg(O,Tp,'aux').pt(Tp,'T'); D.rule('eq',dist(b,Tp),dz).rule('perp',b,Tp,O,b); }],
    ['Новое положение B','Отложили радиус и получили B₀.',D=>{ D.seg(from,B0,'res').pt(B0,'B_0'); D.rule('eq',dist(from,B0),dist(O,Tp)).rule('perp',O,B0,a,d).rule('is',B0,add(O,mul(q,dist(O,Tp)))); }]]}; }
const pickErr=(all,ids)=>Object.fromEntries(ids.map(i=>[i,all[i]]));
T['radius-vrash']={errs:pickErr(ROT,['r-vertex','z-full','r-proj','r-sum','r-dz']), scene:turnScene};
T['sled-vrash']={errs:pickErr(ROT,['r-vertex','o-link','vert','from-pt','along']), scene:turnScene};

T['ugol-plosk']={errs:{
 'n-edge':{at:1,why:'n′ проведена поперёк стороны, а не горизонтали.',rule:'Перпендикуляр к плоскости: n′ ⟂ h′, n″ ⟂ f″.'},
 'z-full':{at:2,why:'Радиус вращения взят по всей высоте S, а не по разности высот S и A.',rule:'Второй катет — насколько S выше оси вращения AT.'},
 'r-proj':{at:2,why:'Радиусом взята проекция на π₁ без разности высот.',rule:'Радиус — гипотенуза: катет с π₁ и разность высот.'},
 'psi':{at:3,why:'Отмечен угол ребра с перпендикуляром n, а не с плоскостью.',rule:'Угол с плоскостью — между SA и следом плоскости: φ = 90° − ψ.'},
 'ax-ang':{at:3,why:'Отмечен угол с осью вращения, а это не весь наклон к плоскости.',rule:'Бери угол между SA и прямой через A ⟂ n.'}},
 scene:(R,e)=>{ const z0=R.i(8,12), A=[R.i(50,58),R.i(14,20),z0], B=[R.i(28,38),R.i(34,40),R.i(26,32)], C=[R.i(4,10),R.i(8,14),R.i(z0+4,z0+10)], S=[R.i(30,50),R.i(16,26),R.i(38,46)], V={A,B,C,S};
  const p=NG.d.run(V,new Set(e&&NG.d.errs[e]?[e]:[])).view.p, a=H(A), s=H(S), T2=[-p.T[0],p.T[1]], S0=[-p.S[0],p.S[1]];
  /* фронтальная проекция T — на той же линии связи, на высоте A */
  const T1=[T2[0],F(A)[1]], Dp=level(B,C,2,z0), E=level(B,C,1,A[1]);
  const ax=un(sub(T2,a)); let t=un(rot(sub(T2,S0))); if(dot(t,sub(S0,a))<0) t=mul(t,-1);
  const ray=e==='ax-ang'?ax:t, P=add(a,mul(ray,Math.max(14,Math.min(22,dist(a,S0)*.7))));
  return {bad:dist(a,T2)>75||dist(a,S0)>70, given:[D=>{ views(D,V,['A','B','C','S'],ABC.concat(['SA'])); D.name(a,H(Dp),'h′').name(F(A),F(E),'f″'); },null], steps:[
    ['Перпендикуляр n','Провели из S перпендикуляр до уровня точки A: получили T.',D=>{ D.seg(s,T2,'aux').seg(F(S),T1,'aux').link(T2,T1).pt(T2,'T′').pt(T1,'T″'); D.rule('perp',s,T2,a,H(Dp)).rule('perp',F(S),T1,F(A),F(E)); }],
    ['Вращение вокруг AT','Повернули треугольник SAT вокруг горизонтали: получили S₀.',D=>{ D.seg(a,T2,'aux').link(s,S0).seg(a,S0).seg(S0,T2).pt(S0,'S_0');
      const O=foot(s,a,T2), r=Math.hypot(dist(s,O),S[2]-z0); D.rule('perp',s,S0,a,T2).rule('eq',dist(O,S0),r); }],
    ['Угол с плоскостью','Отметили искомый угол φ.',D=>{ if(e==='psi'){ D.seg(a,add(a,mul(ray,18)),'aux').arc(S0,a,T2,9,'φ'); D.rule('is',S0,a); }
      else { D.seg(a,P,'aux').arc(a,S0,P,11,'φ'); D.rule('perp',a,P,S0,T2); } }]]}; }};

/* две замены: расчёт видов — ng3.b с тем же набором ошибок */
function two(R,e,withS){ const A=[R.i(46,52),R.i(16,22),R.i(8,12)], B=[R.i(22,28),R.i(30,36),R.i(24,30)], C=[R.i(44,54),R.i(40,46),R.i(30,38)], S=withS?[R.i(8,18),R.i(6,12),R.i(26,36)]:C.slice(), V={A,B,C,S};
  const names=withS?['A','B','C','S']:['A','B','C'], a=H(A), b=H(B);
  let u=un(sub(b,a)); if(e==='ax-perp') u=rot(u);
  const pl=names.map(n=>H(V[n])), X=newAxis(pl,u,[.3,1],8);
  const run=NG.b.run(V,new Set(e&&NG.b.errs[e]?[e]:[])).view.p;
  /* что отложено на π₄: высоты, а при ошибке — расстояния с π₁ */
  const h4=n=>e==='dist-y'?V[n][1]:V[n][2], P4={}; for(const n of names) P4[n]=X.img(H(V[n]),h4(n));
  const e4=un(sub(P4.B,P4.A)), Y=newAxis(names.map(n=>P4[n]),e==='ax2-par'?e4:rot(e4),e4,9);
  const d={}; for(const n of names) d[n]=dist(X.foot(H(V[n])),H(V[n]));
  const h5=n=>e==='two-z'?V[n][2]:e==='two-y'?V[n][1]:d[n], P5={}; for(const n of names) P5[n]=Y.img(P4[n],h5(n));
  return {V,names,X,Y,P4,P5,d,run}; }
const draw4=(z,D,ed)=>{ drawAxis(D,z.X,'x_{14}'); for(const n of z.names){ D.link(H(z.V[n]),z.P4[n]).pt(z.P4[n],n+'_4'); D.rule('eq',dist(z.X.foot(H(z.V[n])),z.P4[n]),z.V[n][2]); }
  ed.forEach(([a,b])=>D.seg(z.P4[a],z.P4[b])); D.rule('par',z.X.p,z.X.q,H(z.V.A),H(z.V.B)); };
const merged=(z)=>dist(z.P5.A,z.P5.B)<.2;
const pts5=(z,D,names)=>{ for(const n of names){ if(merged(z)&&n==='B') continue; D.link(z.P4[n],z.P5[n]).pt(z.P5[n],merged(z)&&n==='A'?'A_5≡B_5':n+'_5'); } };
const T_P4=['Первая замена: π₄','Провели ось x₁₄ и построили новый вид.'], T_X45=['Вторая ось x₄₅','Провели ось следующей плоскости π₅.'];
const TWO={
 'dist-y':{at:1,why:'На π₄ перенесены расстояния с π₁, а π₁ осталась.',rule:'π₂ меняют на π₄: расстояния бери от x до проекций на π₂.'},
 'ax-perp':{at:1,why:'Ось x₁₄ проведена поперёк A′B′, и ребро не стало натуральным.',rule:'Первой заменой получают н. в. ребра: x₁₄ ∥ A′B′.'},
 'ax2-par':{at:2,why:'Ось x₄₅ проведена вдоль A₄B₄, а не поперёк.',rule:'Чтобы ребро стало точкой, веди x₄₅ ⟂ A₄B₄.'},
 'two-z':{at:3,why:'На π₅ отложены высоты с π₂, а π₂ уже заменили.',rule:'На π₅ бери расстояния от x₁₄ до проекций на π₁.'},
 'two-y':{at:3,why:'Расстояния взяты от старой оси x, а не от x₁₄.',rule:'Мерить надо от оси, через которую перешли к π₄: от x₁₄.'},
 'plan':{at:3,why:'Угол отмечен на π₁, где ребро ещё отрезок.',rule:'Угол граней виден там, где общее ребро — точка.'},
 'one-step':{at:3,why:'Угол отмечен после первой замены, где ребро ещё отрезок.',rule:'Нужна вторая замена: ребро AB должно стать точкой.'},
 'adjacent':{at:3,why:'Отмечен смежный угол, а не угол между гранями.',rule:'Угол граней — между лучами из ребра к точкам C и S.'},
 'angle-cs':{at:3,why:'Вершина угла взята в C, а не на общем ребре.',rule:'Вершина угла граней — точка ребра A₅≡B₅.'}};
T['vtoraya-zamena']={errs:pickErr(TWO,['dist-y','ax2-par','two-z','two-y']), scene:(R,e)=>{ const z=two(R,e,false), V=z.V;
  return {given:given(V,['A','B','C'],[['A','B']]), steps:[
    [...T_P4,D=>draw4(z,D,[['A','B']])],
    [...T_X45,D=>{ drawAxis(D,z.Y,'x_{45}'); D.rule('perp',z.Y.p,z.Y.q,z.P4.A,z.P4.B); }],
    ['Вид на π₅','Построили точки на π₅.',D=>{ pts5(z,D,z.names); for(const n of z.names){ D.rule('eq',dist(z.Y.foot(z.P4[n]),z.P5[n]),z.d[n]); } }]]}; }};

T['dvugr-ugol']={errs:pickErr(TWO,['ax-perp','ax2-par','plan','one-step','adjacent','angle-cs']), scene:(R,e)=>{ const z=two(R,e,true), V=z.V, P=z.P5, ed=[['A','B'],['A','C'],['A','S'],['B','C'],['B','S']];
  const angle=D=>{ const v=(Q,r,a,b,c)=>{ const p=add(a,mul(un(sub(b,a)),13)), q=add(a,mul(un(sub(c,a)),13)); D.seg(a,p,'res').seg(a,q,'res').arc(a,p,q,7,'φ'); };
    const ok=()=>{ D.rule('is',P.A,e==='ax-perp'||e==='ax2-par'?P.A:P.B); };
    if(e==='plan'){ v(0,0,H(V.A),H(V.C),H(V.S)); D.rule('is',H(V.A),H(V.B)); }
    else if(e==='one-step'){ v(0,0,z.P4.A,z.P4.C,z.P4.S); D.rule('is',z.P4.A,z.P4.B); }
    else if(e==='angle-cs'){ v(0,0,P.C,P.A,P.S); D.rule('is',P.C,P.A); }
    else if(e==='adjacent'){ const m=sub(mul(P.A,2),P.C); v(0,0,P.A,m,P.S); D.rule('is',add(P.A,mul(un(sub(m,P.A)),13)),add(P.A,mul(un(sub(P.C,P.A)),13))); }
    else { v(0,0,P.A,P.C,P.S); ok(); } };
  return {given:given(V,['A','B','C','S'],ed), steps:[
    [...T_P4,D=>draw4(z,D,ed)],
    ['Вторая замена: π₅','Провели ось x₄₅ и построили следующий вид.',D=>{ drawAxis(D,z.Y,'x_{45}'); pts5(z,D,z.names); D.seg(P.A,P.C).seg(P.A,P.S); D.rule('perp',z.Y.p,z.Y.q,z.P4.A,z.P4.B); }],
    ['Угол между гранями','Отметили угол между гранями ABC и ABS.',angle]]}; }};

T['prinadl']={errs:{
 '1-side':{at:2,why:'Точка 1′ перенесена не на ту сторону.',rule:'1″ на B″C″ — значит, 1′ ищи на B′C′ по линии связи.'},
 '1-mid':{at:2,why:'1′ поставлена в середину стороны, а не по линии связи.',rule:'Проекции одной точки лежат на одной линии связи.'},
 'k-link':{at:3,why:'K′ взята на A′1′, но не на линии связи из K″.',rule:'K′ — там, где линия связи из K″ пересекает A′1′.'},
 'k-side':{at:3,why:'K′ взята на стороне треугольника, а не на прямой A′1′.',rule:'K лежит на прямой A1, значит K′ — на A′1′.'}},
 scene:(R,e)=>{ const V=tri(R), one=mid(V.B,V.C,R.i(28,40)/100*(R.sign()>0?1:-1)+(0)); const M=one[0]>=Math.min(V.B[0],V.C[0])&&one[0]<=Math.max(V.B[0],V.C[0])?one:mid(V.B,V.C,R.i(62,74)/100);
  const K=mid(V.A,M,R.i(48,62)/100), a=H(V.A), m1=H(M), k=H(K);
  let m=m1; if(e==='1-mid') m=mid(H(V.B),H(V.C)); if(e==='1-side') m=meet(H(V.A),sub(H(V.B),H(V.A)),m1,[0,1]);
  if(!m) m=mid(H(V.A),H(V.B));
  const q0=meet(k,[0,1],a,sub(m,a)); let q=q0||mid(a,m);
  if(e==='k-link') q=mid(a,m,dist(a,k)/dist(a,m1)>.6?.25:.88);
  if(e==='k-side') q=meet(k,[0,1],H(V.B),sub(H(V.C),H(V.B)))||mid(H(V.B),H(V.C));
  return {bad:!q0||Math.abs(a[0]-m1[0])*1<16||dist(q,a)>90||q[1]<2, given:[D=>{ views(D,V,['A','B','C'],ABC); D.pt(F(K),'K″'); },null], steps:[
    ['Прямая в плоскости','Провели A″1″ через K″.',D=>{ D.seg(F(V.A),F(M),'aux').pt(F(M),'1″'); D.rule('on',F(K),F(V.A),F(M)); }],
    ['Вторая проекция прямой','Нашли 1′ и провели A′1′.',D=>{ D.link(F(M),m).seg(a,m,'aux').pt(m,'1′'); D.rule('is',m,m1); }],
    ['Точка K′','Отметили вторую проекцию точки K.',D=>{ D.link(F(K),q).pt(q,'K′'); D.rule('on',q,a,m).rule('perp',F(K),q,[0,0],[1,0]); }]]}; }};

/* конус и наклонный цилиндр, оси пересекаются и ∥ π₂: способ сфер */
T['posrednik']={errs:{
 'c-base':{at:1,why:'Центр сфер взят в центре основания конуса, а не там, где пересеклись оси.',rule:'Сфера режет тело по окружности, только если её центр на его оси.'},
 'chord-x':{at:3,why:'Отрезок на цилиндре проведён под прямым углом к x, а ось цилиндра наклонена.',rule:'Сечение сферой на π₂ — отрезок ⟂ оси тела.'},
 'chord-gen':{at:3,why:'На конусе отрезок соединяет точки на разной высоте.',rule:'Сечение сферой на π₂ — отрезок ⟂ оси тела: у конуса он ∥ x.'}},
 scene:(R,e)=>{ const a=R.i(20,24), h=R.i(48,56), zO=R.i(15,19), s=R.sign(), g=R.i(22,34), d=[s*Math.cos(g*Math.PI/180),-Math.sin(g*Math.PI/180)], n=rot(d), r=R.i(8,10), L=R.i(38,44);
  const O=[0,-zO], S=[0,-h], A=[-a,0], B=[a,0], N=add(O,mul(d,L)), w=[1,-1].map(t=>add(O,mul(n,t*r))), side=s>0?B:A;
  const C=e==='c-base'?[0,0]:O;
  /* радиусы, при которых оба сечения в верном решении пересекаются на самих телах */
  const fits=rr=>{ const t=Math.sqrt(rr*rr-r*r), u0=un(sub(side,S)), v=sub(S,O), b=dot(v,u0), q=b*b-dot(v,v)+rr*rr; if(!(t>3&&t<L-2&&q>0)) return false;
    const y=[-b-Math.sqrt(q),-b+Math.sqrt(q)].map(k=>S[1]+u0[1]*k).filter(y=>y>-h+2&&y<-1).pop(); if(y==null) return false;
    const u=(y+zO-d[1]*t)/n[1]; return Math.abs(u)<r-.5&&Math.abs(d[0]*t+n[0]*u)<a*(h+y)/h-1; };
  const ok=[]; for(let rr=r+4;rr<h;rr+=.5) if(fits(rr)) ok.push(rr);
  if(!ok.length) return {bad:true};
  const right=ok[R.i(0,ok.length-1)], more=R.i(3,12), Rr=e==='c-base'?dist(C,foot(C,S,side))+more:right;
  /* точки, где сфера встречает прямую p + t·u */
  const hit=(p,u)=>{ const v=sub(p,C), b=dot(v,u), c=dot(v,v)-Rr*Rr, q=b*b-c; return q<0?null:[-b-Math.sqrt(q),-b+Math.sqrt(q)].map(t=>add(p,mul(u,t))); };
  /* конус: по одной точке на каждой образующей, цилиндр: на каждой крайней образующей — дальняя от вершины оси */
  const cone=[A,B].map(b=>{ const q=hit(S,un(sub(b,S))); if(!q) return null; const ok=q.filter(p=>p[1]>-h+2&&p[1]<-1); return ok.length?ok[ok.length-1]:null; });
  const cyl=w.map(p=>{ const q=hit(p,d); return q?q[1]:null; });
  if(cone.includes(null)||cyl.includes(null)) return {bad:true};
  if(cyl.some(p=>dot(sub(p,O),d)<3||dot(sub(p,O),d)>L-2)) return {bad:true};
  const c2=cone.slice(), k=cyl.slice();
  if(e==='chord-x'){ const P=k[1]; const t=meet(P,[0,1],w[0],d); k[0]=t||k[0]; }
  if(e==='chord-gen'){ const j=side===B?0:1, b=[A,B][j], t=dist(S,c2[j])/dist(S,b); c2[j]=mid(S,b,t<.6?t+.28:t-.28); }
  const M=meet(c2[0],sub(c2[1],c2[0]),k[0],sub(k[1],k[0]));
  if(!M||M[1]>-1||M[1]<-h) return {bad:true};
  const circ=Array.from({length:73},(_,i)=>add(C,mul(polar(i*5),Rr)));
  return {given:[D=>{ D.poly([A,S,B,A]); D.seg(w[0],add(N,mul(n,r))).seg(w[1],add(N,mul(n,-r))).seg(add(N,mul(n,r)),add(N,mul(n,-r))); D.name([0,6],[0,-h-7],'i″','axis').name(add(O,mul(d,-a)),add(N,mul(d,7)),'j″','axis'); },null], steps:[
    ['Центр сфер','Выбрали центр вспомогательных сфер — точку O.',D=>{ D.pt(C,'O″'); D.rule('is',C,O); }],
    ['Сфера-посредник','Провели сферу с центром O: она пересекает оба тела.',D=>{ D.poly(circ,'aux'); D.rule('eq',dist(circ[0],C),Rr); }],
    ['Сечения и общая точка','Провели сечения обоих тел и отметили их общую точку 1.',D=>{ D.seg(c2[0],c2[1],'res').seg(k[0],k[1],'res').pt(M,'1″'); D.rule('perp',c2[0],c2[1],S,[0,0]); if(dist(C,foot(C,O,N))<.2) D.rule('perp',k[0],k[1],O,N); else k.forEach(p=>D.rule('eq',dist(p,C),Rr)); D.rule('on',M,c2[0],c2[1]).rule('on',M,k[0],k[1]); }]]}; }};

/* цилиндр ⟂ π₁ врезан в полусферу, оси не в одной фронтальной плоскости */
function dome(R){ const q=R.i(38,42), r=R.i(15,17), s=R.sign(), ang=R.i(28,52), L=R.i(18,q-r-3), c=[s*L*Math.cos(ang*Math.PI/180),L*Math.sin(ang*Math.PI/180)], y0=6;
  const plan=g=>[c[0]+r*Math.cos(g*Math.PI/180),c[1]+r*Math.sin(g*Math.PI/180)], z=p=>Math.sqrt(Math.max(0,q*q-p[0]*p[0]-p[1]*p[1]));
  const H1=p=>[p[0],p[1]+y0+q*0], F1=p=>[p[0],-z(p)], O=[0,0];
  const g={q,r,c,O,plan,F1,z,H1};
  const near=sub(c,mul(un(c),r)), far=add(c,mul(un(c),r)), left=[c[0]-r,c[1]], right=[c[0]+r,c[1]];
  return Object.assign(g,{near,far,left,right,
    given:[D=>{ D.poly(Array.from({length:61},(_,i)=>mul(polar(i*3),q))).seg([-q,0],[q,0]); D.poly(Array.from({length:73},(_,i)=>g.H1(mul(polar(i*5),q))),'main');
      D.poly(Array.from({length:73},(_,i)=>g.H1(plan(i*5))),'main'); const top=[F1(far)[1],F1(near)[1]].sort((a,b)=>a-b)[0]-9;
      D.seg([left[0],0],[left[0],top]).seg([right[0],0],[right[0],top]); D.pt(g.H1(O),'O′').pt(g.H1(c),'C′'); },null]}); }
/* полусфера на π₁ — целый круг: ось x прямо под π₂, план ниже */
const lower=(g,dy)=>{ g.H1=p=>[p[0],p[1]+dy]; return g; };

T['opornye']={errs:{
 'plane-c':{at:1,why:'Плоскость проведена фронтально через ось цилиндра и не проходит через центр сферы.',rule:'Высшую и низшую точки дают плоскости через обе оси: веди через O′ и C′.'},
 'top-axis':{at:2,why:'Точки 1 и 2 взяты на крайних образующих цилиндра, а не в плоскости осей.',rule:'Высшая и низшая — в плоскости через обе оси, на окружности цилиндра.'},
 'side-near':{at:3,why:'Точки границы видимости взяты на передней и задней образующих.',rule:'На π₂ граница — на крайних левой и правой образующих цилиндра.'}},
 scene:(R,e)=>{ const g=dome(R), {q,r,c,F1,O}=g; lower(g,q+8); const H1=g.H1;
  const P1=e==='plane-c'?[c[0]-r,c[1]]:g.near, P2=e==='plane-c'?[c[0]+r,c[1]]:g.far;
  const one=e==='top-axis'?g.left:P1, two_=e==='top-axis'?g.right:P2;
  const s3=e==='side-near'?[c[0],c[1]+r]:g.left, s4=e==='side-near'?[c[0],c[1]-r]:g.right;
  const plA=e==='plane-c'?[c[0]-r-9,c[1]]:mul(un(c),-8), plB=e==='plane-c'?[c[0]+r+9,c[1]]:mul(un(c),dist(c,O)+r+8);
  return {given:g.given, steps:[
    ['Секущая плоскость Σ','Провели след плоскости для высшей и низшей точек.',D=>{ D.name(H1(plA),H1(plB),'Σ′'); D.rule('on',H1(O),H1(plA),H1(plB)).rule('on',H1(c),H1(plA),H1(plB)); }],
    ['Высшая и низшая точки','Отметили точки 1 и 2 и перенесли на π₂.',D=>{ [[one,'1'],[two_,'2']].forEach(([p,l])=>{ D.link(H1(p),F1(p)).pt(H1(p),l+'′').pt(F1(p),l+'″'); D.rule('on',H1(p),H1(plA),H1(plB)).rule('eq',dist(p,c),r); }); }],
    ['Точки видимости','Отметили точки 3 и 4, где меняется видимость на π₂.',D=>{ [[s3,'3',g.left],[s4,'4',g.right]].forEach(([p,l,w])=>{ D.link(H1(p),F1(p)).pt(H1(p),l+'′').pt(F1(p),l+'″'); D.rule('is',H1(p),H1(w)); }); }]]}; }};

T['vid-linii']={errs:{
 'p-link':{at:1,why:'Точка 2″ поставлена не на поверхности: её высота взята по очерку сферы.',rule:'Точка 2 не на очерке: её высоту находят сечением сферы, а потом — по линии связи.'},
 'order':{at:2,why:'Точки соединены не по порядку обхода окружности.',rule:'Соединяй на π₂ в том же порядке, в каком точки идут по окружности на π₁.'},
 'vis-front':{at:3,why:'Сплошной показана дальняя часть линии, а штриховой — ближняя.',rule:'На π₂ смотрят спереди: видна передняя половина цилиндра.'},
 'vis-edge':{at:3,why:'Видимость меняется не на очерке цилиндра.',rule:'Граница видимости на π₂ — крайние левая и правая образующие.'}},
 scene:(R,e)=>{ const g=dome(R), {q,c,F1}=g; lower(g,q+8); const H1=g.H1, at=i=>g.plan(i*45);   /* 0° — справа, 90° — ближняя (вниз по π₁) */
  const main={0:'1',2:'2',4:'3',6:'4'}, P=i=>{ const p=F1(at(i)); return e==='p-link'&&i===2?[p[0],-Math.sqrt(q*q-p[0]*p[0])]:p; };
  const order=e==='order'?[0,1,2,3,6,5,4,7]:e==='p-link'?[0,2,4,5,6,7]:[0,1,2,3,4,5,6,7];
  const curve=L=>{ const out=[]; for(let i=0;i<L.length-1;i++){ const a=L[i], b=L[i+1]; if((b-a+8)%8===1) for(let j=0;j<=6;j++) out.push(F1(g.plan((a+j/6)*45))); else out.push(P(a),P(b)); } return e==='p-link'?L.filter(i=>order.includes(i)).map(P):out; };
  const seen=e==='vis-front'?[4,5,6,7,0]:e==='vis-edge'?[2,3,4,5,6]:[0,1,2,3,4], hid=e==='vis-front'?[0,1,2,3,4]:e==='vis-edge'?[6,7,0,1,2]:[4,5,6,7,0];
  return {given:g.given, steps:[
    ['Точки линии','Взяли точки 1–4 на окружности и перенесли на π₂.',D=>{ for(const i of [0,2,4,6]){ D.link(H1(at(i)),P(i)).pt(H1(at(i)),main[i]+'′').pt(P(i),main[i]+'″'); D.rule('is',P(i),F1(at(i))); } }],
    ['Соединили точки','Провели линию пересечения на π₂.',D=>{ D.poly(curve(order.concat([order[0]])),'aux'); order.forEach((a,i)=>D.rule('eq',Math.min((order[(i+1)%order.length]-a+8)%8,e==='p-link'?1:2),1)); }],
    ['Видимость','Показали видимую часть сплошной, невидимую — штриховой.',D=>{ D.poly(curve(seen),'res').poly(curve(hid),'dash'); D.rule('eq',seen[0],0).rule('eq',seen[seen.length-1],4); }]]}; }};

/* ═════ раскладка ═════ */
const W=328, HMAX=344, FS=14;
const STYLE={main:['#15161a',1.7],thin:['#15161a',.9],link:['#9dbbe0',.8],aux:['#15161a',1.1],ax:['#15161a',1.2],axis:['#8b919c',.9],arc:['#15161a',1.2],res:['#15161a',2.4],dash:['#15161a',1.6]};
const NEW='#1663c7';
function toks(l){ const out=[]; l.replace(/_\{([^}]*)\}|_(.)|([^_])/g,(m,a,b,c)=>{ out.push(c!=null?{t:c}:{s:a!=null?a:b}); return ''; }); return out; }
const labW=l=>toks(l).reduce((w,x)=>w+(x.s?x.s.length*.44:/[′″]/.test(x.t)?.32:x.t==='≡'?.66:.66),0)*FS;
function labSVG(l){ let out='', down=false; for(const x of toks(l)){ if(x.s){ out+=`<tspan font-size="${FS*.68}" dy="${down?0:3}">${x.s}</tspan>`; down=true; } else { out+=down?`<tspan dy="-3">${x.t}</tspan>`:x.t; down=false; } } return out; }
const segDist=(p,a,b)=>{ const d=sub(b,a), t=Math.max(0,Math.min(1,dot(sub(p,a),d)/(dot(d,d)||1))); return dist(p,add(a,mul(d,t))); };
const boxSeg=(b,a,c)=>{ let t0=0,t1=1; const d=sub(c,a), h=[b[2],b[3]]; for(let i=0;i<2;i++){ const lo=b[i]-h[i]-a[i], hi=b[i]+h[i]-a[i]; if(Math.abs(d[i])<1e-9){ if(lo>0||hi<0) return false; continue; } let u=lo/d[i], v=hi/d[i]; if(u>v) [u,v]=[v,u]; t0=Math.max(t0,u); t1=Math.min(t1,v); if(t0>t1) return false; } return true; };

/* null — не читается: берём другие данные */
function layout(it){ const all=[]; for(const o of it){ if(o.pts) all.push(...o.pts); else all.push(o.p); }
  const X=all.map(p=>p[0]), Y=all.map(p=>p[1]), x0=Math.min(...X), x1=Math.max(...X), y0=Math.min(...Y), y1=Math.max(...Y);
  const k=Math.min((W-40)/(x1-x0), (HMAX-36)/(y1-y0), 4.5); if(!(k>=1.75)) return null;
  const px=p=>[(p[0]-(x0+x1)/2)*k+W/2, (p[1]-y0)*k+18], Hh=Math.round((y1-y0)*k+36);
  const segs=[], pts=[]; for(const o of it){ if(o.k==='line'){ const P=o.pts.map(px); for(let i=1;i<P.length;i++) segs.push({a:P[i-1],b:P[i],c:o.c}); } else if(o.k==='pt'&&!o.o.only) pts.push({p:px(o.p),l:o.l}); }
  for(let i=0;i<pts.length;i++) for(let j=i+1;j<pts.length;j++){ const d=dist(pts[i].p,pts[j].p); if(d>.8&&d<10) return null; }
  /* оси не пересекаются друг с другом */
  const AX=segs.filter(s=>s.c==='ax'); for(let i=0;i<AX.length;i++) for(let j=i+1;j<AX.length;j++){ const a=AX[i], b=AX[j], q=meet(a.a,sub(a.b,a.a),b.a,sub(b.b,b.a)); if(q&&segDist(q,a.a,a.b)<1&&segDist(q,b.a,b.b)<1) return null; }
  const boxes=[], text=new Map();
  const free=(b,own,soft)=>{ if(b[0]-b[2]<1||b[0]+b[2]>W-1||b[1]-b[3]<1||b[1]+b[3]>Hh-1) return -1;
    for(const x of boxes) if(Math.abs(b[0]-x[0])<b[2]+x[2]+1&&Math.abs(b[1]-x[1])<b[3]+x[3]+1) return -1;
    for(const q of pts) if(Math.abs(b[0]-q.p[0])<b[2]+3.5&&Math.abs(b[1]-q.p[1])<b[3]+3.5) return -1;
    let cost=0; for(const s of segs) if(boxSeg([b[0],b[1],b[2]-1,b[3]-1.5],s.a,s.b)){ if(s.c==='link') cost+=.4; else if(soft) cost+=3; else return -1; }
    /* подпись точки ближе к своей, чем к чужой */
    if(own){ const d=dist([b[0],b[1]],own); for(const q of pts) if(dist(q.p,own)>1&&dist([b[0],b[1]],q.p)<d+1) return -1; }
    return cost; };
  const put=(o,cands,own)=>{ for(const soft of [false,true]){ let best=null; cands.forEach((b,i)=>{ const c=free(b,own,soft); if(c<0) return; const v=c+i*.02; if(!best||v<best.v) best={v,b}; }); if(best){ boxes.push(best.b); text.set(o,best.b); return true; } if(own) break; } return false; };
  const ring=(p,w,h)=>{ const out=[]; for(const g of [3,6,10,15]) for(const a of [1,15,7,9,4,12,0,8,2,14,6,10,3,13,5,11]){ const d=[Math.cos(a*Math.PI/8),-Math.sin(a*Math.PI/8)]; out.push([p[0]+d[0]*(w+g),p[1]+d[1]*(h+g),w,h]); } return out; };
  const h=FS*.46;
  for(const o of it){ if(o.k!=='pt'||!o.l||o.o.hide) continue; const p=px(o.p); if(!put(o,ring(p,labW(o.l)/2,h),p)) return null; }
  for(const o of it){ if(o.k==='alab'){ const p=px(o.p), d=un(sub(p,px(o.v))), w=labW(o.l)/2; if(!put(o,[5,9,14,20].map(g=>[...add(p,mul(d,g+4)),w,h]).concat(ring(p,w,h)))) return null; } }
  for(const o of it){ if(o.k!=='lab') continue; const [a,b]=o.pts.map(px), d=un(sub(b,a)), n=rot(d), w=labW(o.l)/2, c=[];
    for(const [e,s] of [[b,1],[a,-1]]){ c.push([...add(e,mul(d,s*(w+3))),w,h]); for(const back of [0,10,22]) for(const t of [1,-1]) c.push([...add(add(e,mul(d,-s*back)),mul(n,t*(w*Math.abs(n[0])+h*Math.abs(n[1])+4))),w,h]); }
    if(!put(o,c)) return null; }
  return {k,px,H:Hh,text}; }

const f=v=>String(Math.round(v*10)/10);
function render(it,L,step){ let lines='', dots='', txt=''; const xy_=p=>{ const q=L.px(p); return f(q[0])+','+f(q[1]); };
  for(const o of it){ if(o.s>step) continue; const now=o.s===step&&step>0;
    if(o.k==='line'){ const s=STYLE[o.c]||STYLE.main, col=now&&o.c!=='link'?NEW:s[0];
      lines+=`<path d="M${o.pts.map(xy_).join('L')}" stroke="${col}" stroke-width="${now&&o.c!=='link'?Math.max(s[1],2):s[1]}"${o.c==='dash'?' stroke-dasharray="5 4"':''}/>`; }
    else { if(o.k==='pt'&&!o.o.only){ const q=L.px(o.p); dots+=`<circle cx="${f(q[0])}" cy="${f(q[1])}" r="2.7" fill="${now?NEW:'#15161a'}"/>`; }
      const b=L.text.get(o); if(b) txt+=`<text x="${f(b[0])}" y="${f(b[1]+FS*.34)}" fill="${now?NEW:'#15161a'}">${labSVG(o.l)}</text>`; } }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${L.H}" width="${W}" height="${L.H}" role="img" aria-label="Чертёж после шага ${step+1}" font-family="'NchGost','NchSerif',serif" font-weight="700" font-size="${FS}"><g fill="none" stroke-linecap="round" stroke-linejoin="round">${lines}</g>${dots}<g text-anchor="middle" stroke="#fff" stroke-width="2.6" paint-order="stroke" stroke-linejoin="round">${txt}</g></svg>`; }

/* ═════ сборка ═════ */
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const titleOf=t=>require('./book').TOPICS[t].title;
/* одно и то же решение с ошибкой e (или без: null). pad — «дано» двумя шагами */
function draw(topic,key,e,pad){ const q=T[topic].scene(rng(key),e); if(q.bad) return null;
  const D=Dw(), steps=[], [g1,g2]=q.given;
  if(pad&&g2){ D.s=0; g1(D); D.s=1; g2(D); steps.push(['Дано: π₂','Вот что дано на π₂.'],['Дано: π₁','Добавили проекции на π₁.']); }
  else if(pad){ D.s=0; g1(D); const k=D.it.length; D.s=1; const first=D.it.filter(o=>o.k==='pt'||o.k==='lab'); first.forEach(o=>{ o.s=1; }); steps.push(['Дано: фигуры','Вот контуры из условия.'],['Обозначения','Подписали, что дано.']); }
  else { D.s=0; g1(D); if(g2) g2(D); steps.push(['Дано','Вот что дано в задаче.']); }
  for(const [t,d,fn] of q.steps){ D.s=steps.length; fn(D); steps.push([t,d]); }
  return {D,steps}; }
/* насколько неверный шаг отличается от верного, в мм: самая дальняя новая точка одного от нового другого */
function gapOf(a,b,s){ const sample=it=>{ const out=[]; for(const o of it){ if(o.s!==s||o.c==='link') continue; if(o.k==='pt') out.push(o.p); else if(o.k==='line') for(let i=1;i<o.pts.length;i++) for(let j=0;j<=8;j++) out.push(mid(o.pts[i-1],o.pts[i],j/8)); } return out; };
  const A=sample(a), B=sample(b); if(!A.length||!B.length) return 0; const far=(P,Q)=>Math.max(...P.map(p=>Math.min(...Q.map(q=>dist(p,q)))));
  let g=Math.max(far(A,B),far(B,A));
  /* штриховая вместо сплошной — тоже разница */
  const by=(it,c)=>sample(it.filter(o=>o.c===c)); for(const c of ['res','dash']){ const x=by(a,c), y=by(b,c); if(x.length&&y.length) g=Math.max(g,far(x,y),far(y,x)); }
  return g; }

/* какая ошибка и сколько шагов «дано»: сначала номер неверного шага поровну, потом ошибка на этом номере */
function choose(topic,seed){ const h=hash(topic+'|'+seed+'|шаг'), by={};
  for(const [code,e] of Object.entries(T[topic].errs)) for(const pad of [0,1]) (by[e.at+pad]=by[e.at+pad]||[]).push({code,pad});
  const at=Object.keys(by).sort(), L=by[at[h%at.length]]; return L[Math.floor(h/at.length)%L.length]; }

const MEM=new Map();
function build(topic,seed){ topic=String(topic); if(!own(T,topic)) return null; const key=topic+'|'+String(seed); if(MEM.has(key)) return MEM.get(key);
  const {code,pad}=choose(topic,String(seed)), E=T[topic].errs[code], wrong=E.at+pad; let out=null;
  for(let i=0;i<600&&!out;i++){ const k=key+'|'+i, bad=draw(topic,k,code,pad); if(!bad) continue; const good=draw(topic,k,null,pad); if(!good) continue;
    const L=layout(bad.D.it); if(!L) continue; if(gapOf(bad.D.it,good.D.it,wrong)*L.k*320/W<9) continue;
    out={code, wrong, why:E.why, rule:E.rule, n:i+1, k:L.k, bad:bad.D, good:good.D, steps:bad.steps.map(([t,d],s)=>({t,d,svg:render(bad.D.it,L,s)}))}; }
  if(!out) throw new Error('fp/find: чертёж не собрался — '+key);
  if(MEM.size>100) MEM.clear(); MEM.set(key,out); return out; }

const topics=()=>Object.keys(T);
const show=(topic,seed)=>{ const b=build(topic,seed); return b&&{title:titleOf(topic), steps:b.steps.map(s=>({...s}))}; };
const make=(topic,seed)=>{ const b=build(topic,seed); return b&&{...show(topic,seed), wrong:b.wrong, why:b.why, rule:b.rule}; };
const check=(topic,seed,i)=>{ const b=build(topic,seed); if(!b||!Number.isInteger(i)||i<0||i>=b.steps.length) return null; return {ok:i===b.wrong, wrong:b.wrong, why:b.why, rule:b.rule}; };

module.exports={make,show,check,topics,_build:build,_errs:t=>T[t].errs,_holds:holds,_gap:gapOf};
