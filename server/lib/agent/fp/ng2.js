/* ДЗ 2 (пирамида, прямая призма, куб с вершиной на прямой EF): что студент снимет со своего листа, если всё верно и если сделал одну из типичных ошибок.
   Форма — как в ng3.js: run(v, e) → {m:{величина:число}}, e — множество кодов ошибок (пустое — верно); после ошибочного шага всё остальное верно.
   Вспомогательный перпендикуляр можно восставить из любой точки плоскости, призму и куб — построить по любую сторону основания, D — отложить в любую сторону от A.
   Поэтому меряем то, что от этого не зависит: длины проекций рёбер, направления и координату вершины на EF.
   Задачи: 2a — ver; 2b — osn, rebro; 2c — bk, gran, kub. tasksOf(n) — какие из них есть в варианте. */
'use strict';
const {sub,add,mul,dot,len,dist,un,cross,rot,ang,xy,xz,meet}=require('./geo');
const NONE=new Set(), X=[1,0], acute=a=>Math.min(a,180-a), fin=m=>{ for(const k in m) m[k]=Number.isFinite(m[k])?Math.min(400,Math.max(0,m[k])):400; return {m}; }, hyp=Math.hypot, toX=u=>acute(ang(u,X));

/* прямая уровня треугольника через среднюю по координате ax вершину: её направление на «своей» проекции; mid — вместо точки по линии связи взята середина стороны */
function level(T,ax,mid){ const pr=ax===2?xy:xz, [q,p,r]=T.slice().sort((a,b)=>a[ax]-b[ax]), k=r[ax]-q[ax], t=mid?.5:(p[ax]-q[ax])/k, tie=Math.min(p[ax]-q[ax],r[ax]-p[ax])<1e-9;
  return un(sub(pr(tie?(p[ax]-q[ax]<1e-9?q:r):add(q,mul(sub(r,q),t))),pr(p))); }
/* вершина на EF: плоскость задана горизонталью (h — на π₁) и фронталью (f — на π₂) через точку P; посредник ⟂ π₁ (@g2 — ⟂ π₂). → доля t от E к F */
function cut(E,F,P,h,f,e){ const d=sub(F,E), par=(pr,u)=>{ const w=meet(pr(E),pr(d),pr(P),u); return w?(w[0]-E[0])/d[0]:NaN; };
  if(e.has('one-h')) return par(xy,h); if(e.has('one-f')) return par(xz,f);
  if(e.has('cut-swap')){ const g2=e.has('@g2'), a=g2?xz:xy, b=g2?xy:xz, u=g2?f:h, w=g2?h:f, s=w[0]?w[1]/w[0]:1e6;   /* 1 — на h (по u), 2 — на f; на второй проекции точки поставлены не на свои прямые */
    const t1=par(a,u), t2=(P[g2?2:1]-E[g2?2:1])/d[g2?2:1], x1=E[0]+t1*d[0], x2=E[0]+t2*d[0], p=b(P), q1=[x1,p[1]+s*(x1-P[0])], q2=[x2,p[1]], m=meet(b(E),b(d),q1,sub(q2,q1)); return m?(m[0]-E[0])/d[0]:NaN; }
  const n=cross([h[0],h[1],0],[f[0],0,f[1]]); return dot(sub(P,E),n)/dot(d,n); }

/* перпендикуляр к плоскости T и отрезок длины L на нём → вектор AN */
function normal(T,L,e){ let n1=rot(level(T,2,e.has('h-mid'))), n2=rot(level(T,1,e.has('f-mid'))); const o=T[e.has('@ac')?2:1], t1=n1;
  if(e.has('n-edge')) n1=rot(un(sub(xy(o),xy(T[0])))); if(e.has('n-edge2')) n2=rot(un(sub(xz(o),xz(T[0])))); if(e.has('n-swap')){ n1=n2; n2=t1; }
  if(e.has('n-par')){ n1=rot(n1); n2=rot(n2); }
  const s=(u)=>{ const c=Math.abs(u[0])<1e-3?1e-3:u[0]; return u[1]/c; }, m=[1,s(n1),s(n2)], a=len(xy(m)), b=len(xz(m)), g2=e.has('@g2');
  let k=len(m); if(e.has('len-p1')) k=a; if(e.has('len-p2')) k=b; if(e.has('leg-own')) k=g2?hyp(b,m[2]):hyp(a,m[1]); if(e.has('leg-proj')) k=hyp(a,b); if(e.has('by-z')) k=Math.abs(m[2]); if(e.has('by-y')) k=Math.abs(m[1]);
  return {AN:mul(m,Math.min(400,L/Math.max(k,1e-6))), n1, n2}; }

/* 2а) пирамида: плоскость β на расстоянии 80 мм, S = EF ∩ β (S — между E и F) */
function ver(v,e=NONE){ const T=[v.A,v.B,v.C], up=normal(T,80,NONE).AN, n=normal(T,80,e); let N=n.AN; const d=sub(v.F,v.E), nn=cross(sub(v.B,v.A),sub(v.C,v.A)), t0=dot(sub(add(v.A,up),v.E),nn)/dot(d,nn), side=t0>=-1e-9&&t0<=1+1e-9?up:mul(up,-1);
  if(dot(N,side)<0) N=mul(N,-1); let h=level(T,2,e.has('h-mid')), f=level(T,1,e.has('f-mid')); if(e.has('b-edge')) h=un(sub(xy(v.B),xy(v.A))); if(e.has('b-edge2')) f=un(sub(xz(v.B),xz(v.A)));
  const t=cut(v.E,v.F,add(v.A,N),h,f,e); return fin({xS:v.E[0]+t*d[0], AN1:len(xy(N)), AN2:len(xz(N)), u1:toX(n.n1)}); }

/* плоскость μ ⟂ AK (или BC) через P: направления её горизонтали и фронтали */
function mu(a,b,e){ let h=rot(un(sub(xy(b),xy(a)))), f=rot(un(sub(xz(b),xz(a)))); const q=h; if(e.has('mu-swap')){ h=f; f=q; } if(e.has('mu-par')){ h=rot(h); f=rot(f); } if(e.has('mu-h')) h=rot(h); if(e.has('mu-f')) f=rot(f); if(e.has('h-vert')) h=[0,1]; return {h,f}; }
/* 2б) призма: A на EF, AB = AC */
function apex(v,e){ const K=e.has('k-end')?(e.has('@c')?v.C:v.B):mul(add(v.B,v.C),.5), {h,f}=mu(v.B,v.C,e), t=e.has('a-mid')?.5:cut(v.E,v.F,K,h,f,e); return {A:add(v.E,mul(sub(v.F,v.E),t)),h,f}; }
function osn(v,e=NONE){ const a=apex(v,e); return fin({xA:a.A[0], uh:toX(a.h), uf:toX(a.f)}); }
const edge=(T,L,e,more)=>{ const n=normal(T,L,e); return fin(Object.assign({r1:len(xy(n.AN)), r2:len(xz(n.AN)), u1:toX(n.n1), u2:toX(n.n2)},more)); };
const rebro=(v,e=NONE)=>{ const A=apex(v,e).A.map(x=>Number.isFinite(x)?x:0); return edge([A,v.B,v.C],70,e); };

/* 2в) куб: B на EF, AB ⟂ AK; |AD| = |AB|; AA₁ ⟂ грани. bk — вершина B, gran — ребро и D, kub — AA₁ */
function face(v,e){ const {A,K,E,F}=v, {h,f}=mu(A,K,e), t=cut(E,F,e.has('mu-K')?K:A,h,f,e), B=add(E,mul(sub(F,E),Number.isFinite(t)?Math.max(-9,Math.min(9,t)):9)), w=sub(B,A), p=len(xy(w)), q=len(xz(w)), g2=e.has('@g2'); let a=len(w);
  if(e.has('a-proj')) a=p; if(e.has('a-proj2')) a=q; if(e.has('a-full')) a=g2?hyp(q,B[1]):hyp(p,B[2]); if(e.has('a-own')) a=g2?hyp(q,w[2]):hyp(p,w[1]); if(e.has('a-leg')) a=hyp(p,q); if(e.has('a-sum')) a=g2?q+Math.abs(w[1]):p+Math.abs(w[2]);
  const k=sub(K,A), k1=len(xy(k)), k2=len(xz(k)); let c=len(k); if(e.has('d-p1')) c=k1; if(e.has('d-p2')) c=k2; if(e.has('d-own')) c=g2?hyp(k2,k[2]):hyp(k1,k[1]); if(e.has('d-full')) c=g2?hyp(k2,A[1]):hyp(k1,A[2]);
  const u=mul(k,a/c); return {A,B,D:add(A,u),a,ad:len(xy(u)),h,f,kn:e.has('d-p1')||e.has('d-p2')?0:c}; }
function bk(v,e=NONE){ const g=face(v,e); return fin({xB:e.has('b-mid')?(v.E[0]+v.F[0])/2:g.B[0], uh:toX(g.h), uf:toX(g.f)}); }
function gran(v,e=NONE){ const g=face(v,e); return fin({a:g.a, AD1:g.ad, AKn:g.kn, xB:g.B[0]}); }   /* AKn — гипотенуза на AK; не строил её — 0 */
function kub(v,e=NONE){ const g=face(v,e); return edge([g.A,g.B,g.D],g.a,e); }

const L='мм', G='°', W1=s=>'вторым катетом взята разность с той же проекции, на которой строится треугольник'+(s||'');
const U1={id:'u1',label:'Угол между n′ и осью x',unit:G,tip:'Острый угол на π₁'}, U2={id:'u2',label:'Угол между n″ и осью x',unit:G,tip:'Острый угол на π₂'}, UH={id:'uh',label:'Угол между h′ плоскости μ и осью x',unit:G,tip:'Острый угол на π₁'};
const UF={id:'uf',label:'Угол между f″ плоскости μ и осью x',unit:G,tip:'Острый угол на π₂'};
const R1={id:'r1',label:'Отрезок A′A₁′ на π₁',unit:L,tip:'Проекция бокового ребра'}, R2={id:'r2',label:'Отрезок A″A₁″ на π₂',unit:L,tip:'Проекция бокового ребра'};
/* ошибки перпендикуляра: a, b, c — шаги «горизонталь и фронталь», «перпендикуляр», «длина на нём» */
const perp=(a,b,c,what)=>({
  'h-mid':{step:a,topic:'gorizontal',w:2,did:'точка горизонтали поставлена посередине стороны, а не по линии связи',fix:'Сначала h″ ∥ x пересекает сторону на π₂, потом точку переносят по линии связи на π₁.'},
  'f-mid':{step:a,topic:'gorizontal',w:2,did:'точка фронтали поставлена посередине стороны, а не по линии связи',fix:'Сначала f′ ∥ x пересекает сторону на π₁, потом точку переносят по линии связи на π₂.'},
  'n-edge':{also:'@ac',step:b,topic:'perp-plosk',w:4,did:'на π₁ перпендикуляр n′ проведён к стороне, а не к горизонтали h′',fix:'Прямой угол на π₁ виден без искажения только с горизонталью. Поэтому n′ ⟂ h′.'},
  'n-edge2':{also:'@ac',step:b,topic:'perp-plosk',w:4,did:'на π₂ перпендикуляр n″ проведён к стороне, а не к фронтали f″',fix:'Прямой угол на π₂ виден без искажения только с фронталью. Поэтому n″ ⟂ f″.'},
  'n-swap':{step:b,topic:'perp-plosk',w:2,did:'перепутаны линии уровня: n′ проведён по фронтали, а n″ — по горизонтали',fix:'На π₁ перпендикуляр проводят к h′, на π₂ — к f″.'},
  'len-p1':{step:c,topic:'nat-vel',w:5,did:what+' отложена прямо на n′, без натуральной величины',fix:'n′ короче самого перпендикуляра. Длину откладывают на гипотенузе и потом возвращают на n′ параллельно катету.'},
  'len-p2':{step:c,topic:'nat-vel',w:3,did:what+' отложена прямо на n″, без натуральной величины',fix:'n″ короче самого перпендикуляра. Длину откладывают на гипотенузе и потом возвращают на n″ параллельно катету.'},
  'leg-own':{also:'@g2',step:c,topic:'nat-vel',w:3,did:W1(),fix:'Эта разность уже есть в самой проекции. Второй катет — разность недостающей координаты, её берут с другой проекции.'},
  'leg-proj':{step:c,topic:'nat-vel',w:3,did:'вторым катетом взята вся вторая проекция отрезка, а не разность расстояний до оси x',fix:'Второй катет — разность одной координаты, её мерят перпендикулярно оси x.'},
  'by-z':{step:c,topic:'nat-vel',w:2,did:what+' отложена по вертикали, как разность высот',fix:'Плоскость наклонена, поэтому перпендикуляр к ней не вертикален. Длину откладывают вдоль него, на гипотенузе.'}});
/* ошибки плоскости μ и точки на EF: a — шаг «плоскость μ», b — шаг «точка на EF»; pl — чья плоскость, X — вершина */
const onEF=(b,pl,X)=>({
  'cut-swap':{also:'@g2',step:b,topic:'prinadl',w:3,did:'точки посредника перенесены не на свои прямые: точка горизонтали — на фронталь, а точка фронтали — на горизонталь',fix:'Точка на h′ и на другой проекции лежит на h″, точка на f′ — на f″. Подпиши их и переноси по линиям связи.'},
  'one-h':{step:b,topic:'prinadl',w:4,did:'за '+X+' взята точка, где на π₁ пересеклись проекции EF и горизонтали плоскости '+pl,fix:'Эти прямые скрещиваются, пересеклись только их проекции. Нужна плоскость-посредник через EF и две её точки.'},
  'one-f':{step:b,topic:'prinadl',w:3,did:'за '+X+' взята точка, где на π₂ пересеклись проекции EF и фронтали плоскости '+pl,fix:'Эти прямые скрещиваются, пересеклись только их проекции. Нужна плоскость-посредник через EF и две её точки.'}});
const muErr=(a,b,line,X)=>Object.assign({
  'mu-swap':{step:a,topic:'perp-plosk',w:2,did:'для плоскости μ перепутаны прямые углы: h′ построена по фронтальной проекции '+line+', а f″ — по горизонтальной',fix:'Прямой угол строят на своей проекции: h′ ⟂ горизонтальной проекции прямой, f″ ⟂ фронтальной.'},
  'mu-h':{step:a,topic:'perp-plosk',w:2,did:'горизонталь плоскости μ на π₁ проведена параллельно '+line+', а не перпендикулярно',fix:'Плоскость μ перпендикулярна прямой, поэтому и её горизонталь ей перпендикулярна. На π₁ этот угол прямой.'},
  'mu-f':{step:a,topic:'perp-plosk',w:2,did:'фронталь плоскости μ на π₂ проведена параллельно '+line+', а не перпендикулярно',fix:'Плоскость μ перпендикулярна прямой, поэтому и её фронталь ей перпендикулярна. На π₂ этот угол прямой.'},
  'h-vert':{step:a,topic:'perp-plosk',w:1,did:'горизонталь плоскости μ на π₁ проведена перпендикулярно оси x, а не '+line,fix:'Прямой угол нужен с самой прямой: h′ ⟂ её горизонтальной проекции.'}},onEF(b,'μ',X));
/* нет ошибки «D взята в самой точке K»: в вариантах куба A″K″ почти равна ребру, и числа те же, что у d-p2 */
const TASKS={
 ver:{title:'Вершина пирамиды на прямой EF', first:1, run:ver, vals:[{id:'xS',label:'Координата x вершины S',unit:L,tip:'По оси x от точки O. Бери ту S, что лежит между E и F'},{id:'AN1',label:'Отрезок A′N′ на π₁',unit:L,tip:'Проекция перпендикуляра, на котором отложена высота'},{id:'AN2',label:'Отрезок A″N″ на π₂',unit:L,tip:'Проекция перпендикуляра, на котором отложена высота'},U1], errs:Object.assign(perp(2,3,4,'высота пирамиды'),{
  'b-edge':{step:5,topic:'gorizontal',w:2,did:'горизонталь плоскости β на π₁ проведена параллельно стороне, а не горизонтали плоскости ABC',fix:'У параллельных плоскостей параллельны одноимённые линии уровня: h′ одной ∥ h′ другой.'},
  'b-edge2':{step:5,topic:'gorizontal',w:2,did:'фронталь плоскости β на π₂ проведена параллельно стороне, а не фронтали плоскости ABC',fix:'У параллельных плоскостей параллельны одноимённые линии уровня: f″ одной ∥ f″ другой.'}},onEF(6,'β','S'))},
 osn:{title:'Вершина A основания призмы', first:1, run:osn, vals:[{id:'xA',label:'Координата x вершины A',unit:L,tip:'По оси x от точки O'},UH,UF], errs:Object.assign({
  'k-end':{also:'@c',step:3,topic:'prinadl',w:2,did:'плоскость μ проведена через конец отрезка BC, а не через его середину',fix:'Одинаково удалены от B и C точки плоскости, которая проходит через середину BC.'}},muErr(3,5,'BC','A'),{
  'a-mid':{step:1,topic:'prinadl',w:1,did:'A взята посередине EF',fix:'Из точек EF подходит только та, что одинаково удалена от B и C. Она лежит в плоскости μ.'}})},
 rebro:{title:'Боковое ребро призмы', first:2, run:rebro, vals:[R1,R2,U1,U2], errs:Object.assign(perp(6,7,8,'высота призмы'),{'one-h':onEF(5,'μ','A')['one-h']})},
 bk:{title:'Вершина B куба', first:1, run:bk, vals:[{id:'xB',label:'Координата x вершины B',unit:L,tip:'По оси x от точки O'},UH,UF], errs:Object.assign({
  'mu-K':{step:2,topic:'perp-plosk',w:2,did:'плоскость μ проведена через K, а не через A',fix:'Прямой угол куба — при вершине A, поэтому и плоскость, перпендикулярную AK, проводят через A.'}},muErr(2,3,'AK','B'),{
  'b-mid':{step:1,topic:'prinadl',w:1,did:'B взята посередине EF',fix:'Из точек EF подходит только та, для которой AB ⟂ AK. Она лежит в плоскости μ.'}})},
 gran:{title:'Ребро куба и грань ABCD', first:2, run:gran, vals:[{id:'a',label:'Ребро куба',unit:L,tip:'Натуральная величина AB — гипотенуза'},{id:'AD1',label:'Отрезок A′D′ на π₁',unit:L,tip:'Проекция ребра AD'},{id:'AKn',label:'Натуральная величина отрезка AK',unit:L,tip:'Гипотенуза в треугольнике на AK. Не строил его — впиши 0'},{id:'xB',label:'Координата x вершины B',unit:L,tip:'По оси x от точки O'}], errs:{
  'one-h':onEF(3,'μ','B')['one-h'],
  'a-proj':{step:4,topic:'nat-vel',w:5,did:'за ребро куба взята горизонтальная проекция AB',fix:'AB наклонена, проекция короче. Ребро — гипотенуза: катет — проекция, второй — разность высот.'},
  'a-proj2':{step:4,topic:'nat-vel',w:3,did:'за ребро куба взята фронтальная проекция AB',fix:'AB наклонена, проекция короче. Ребро — гипотенуза прямоугольного треугольника.'},
  'a-full':{also:'@g2',step:4,topic:'nat-vel',w:3,did:'вторым катетом взято всё расстояние от B до оси x, а не разность расстояний A и B',fix:'A тоже не на оси. Второй катет — насколько одна точка дальше от плоскости проекций, чем другая.'},
  'a-own':{also:'@g2',step:4,topic:'nat-vel',w:2,did:W1(' AB'),fix:'Эта разность уже есть в проекции. Второй катет берут с другой проекции.'},
  'a-leg':{step:4,topic:'nat-vel',w:2,did:'вторым катетом взята вся вторая проекция AB, а не разность расстояний до оси x',fix:'Второй катет — разность одной координаты, её мерят перпендикулярно оси x.'},
  'a-sum':{also:'@g2',step:4,topic:'nat-vel',w:1,did:'ребро взято как сумма катетов',fix:'Натуральная величина — гипотенуза, она короче суммы катетов.'},
  'd-p1':{step:5,topic:'nat-vel',w:5,did:'ребро AD отложено прямо на горизонтальной проекции AK',fix:'A′K′ короче самой AK. Ребро откладывают на натуральной величине AK и возвращают параллельно катету.'},
  'd-p2':{step:5,topic:'nat-vel',w:3,did:'ребро AD отложено прямо на фронтальной проекции AK',fix:'A″K″ короче самой AK. Ребро откладывают на натуральной величине AK и возвращают параллельно катету.'},
  'd-own':{also:'@g2',step:5,topic:'nat-vel',w:2,did:W1(' AK'),fix:'Эта разность уже есть в проекции. Второй катет берут с другой проекции.'},
  'd-full':{also:'@g2',step:5,topic:'nat-vel',w:2,did:'в треугольнике на AK вторым катетом взято всё расстояние от A до оси x, а не разность',fix:'K тоже не на оси. Второй катет — разность расстояний A и K до неё.'}}},
 kub:{title:'Ребро AA₁ куба', first:2, run:kub, vals:[R1,R2,U1,U2], errs:Object.assign(perp(7,8,8,'длина ребра'),{
  'a-proj':{step:4,topic:'nat-vel',w:3,did:'за ребро куба взята горизонтальная проекция AB',fix:'AB наклонена, проекция короче. Ребро — гипотенуза: катет — проекция, второй — разность высот.'},
  'one-h':onEF(3,'μ','B')['one-h']})}};

const KIND={'2a':['ver'],'2b':['osn','rebro'],'2c':['bk','gran','kub']}, NEED={'2a':'ABCEF','2b':'BCEF','2c':'AKEF'}, variant=n=>require('../../tutor/pack').variant('ng2',n);
/* данные варианта — из условия в пакете шагов: «A(140; 30; 80), …» */
function given(n){ const v=variant(n); if(!v) return null; const o={}; for(const m of String(v.task).matchAll(/([A-Z])\((-?[\d.,]+);\s*(-?[\d.,]+);\s*(-?[\d.,]+)\)/g)) o[m[1]]=[m[2],m[3],m[4]].map(x=>+x.replace(',','.'));
  return [...NEED[v.type]||'-'].every(k=>o[k])?o:null; }
const tasksOf=n=>{ const v=variant(n); return v&&KIND[v.type]||[]; };
module.exports={id:'ng2',num:2,title:'Пирамида, призма, куб',TASKS,given,N:30,tasksOf};
