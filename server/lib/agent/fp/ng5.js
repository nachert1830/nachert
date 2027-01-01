/* ДЗ 5 (прямая AB и поверхность; касательная плоскость и нормаль): что студент снимет со своего листа, если всё верно и если сделал одну из типичных ошибок.
   Форма — как в ng3.js: run(v, e) → {m:{величина:число}}, v={A,B,type}, e — множество кодов ошибок (пустое — верно); после ошибочного шага всё остальное верно.
   K₁ — точка пересечения с большей координатой x, K₂ — с меньшей. Нормаль студент строит в одной из них, поэтому задачи на нормаль — парами.
   Задачи: kon, cil, pov — точки пересечения (конус, цилиндр, поверхность вращения); kon1/kon2, cil1/cil2, pov1/pov2 — касательная плоскость и нормаль в K₁ и K₂. */
'use strict';
const {sub,add,mul,dot,dist,un,rot,ang,xy,xz,meet}=require('./geo');
const NONE=new Set(), X=[1,0], V=[0,1], S=[90,60,130], O=[90,60,10], R=50, O1=[100,90,0], O2=[45,40,100], RC=35, W=[70,70], RA=120, a60=60;
const toX=u=>{ const g=ang(u,X); return Math.min(g,180-g); }, fin=m=>{ for(const k in m) m[k]=Number.isFinite(m[k])?Math.min(400,Math.max(0,m[k])):400; return {m}; };
const at=(v,t)=>add(v.A,mul(sub(v.B,v.A),t)), byZ=(v,z)=>at(v,(z-v.A[2])/(v.B[2]-v.A[2])), pair=x=>{ x=x.filter(Number.isFinite).sort((a,b)=>b-a); return x.length>1?[x[0],x[x.length-1]]:[0,0]; };
/* где f на прямой AB (с продолжением) меняет знак: x первой и последней такой точки; нет пересечения — 0 и 0 */
function roots(v,f){ const g=t=>f(at(v,t)), out=[]; let a=-1, fa=g(a); for(let i=1;i<=150;i++){ const b=-1+i*.02, fb=g(b); if(fa<0!==fb<0){ let l=a, r=b; for(let j=0;j<30;j++){ const c=(l+r)/2; if(g(c)<0===fa<0) l=c; else r=c; } out.push(at(v,l)[0]); } a=b; fa=fb; } return pair(out); }
/* прямая p+t·u и окружность */
function chord(p,u,c,r){ const d=un(u), w=sub(p,c), b=dot(w,d), k=b*b-dot(w,w)+r*r; return k<0?[]:[-b+Math.sqrt(k),-b-Math.sqrt(k)].map(t=>add(p,mul(d,t))); }
const disk=(c,r)=>p=>r-dist(xy(p),c);

/* точки по следу вспомогательной плоскости: p, u — след, c, r — окружность; gen(P) — направление образующей на π₁ */
function trace(v,p,u,c,r,gen){ const Q=chord(p,u,c,r), ab=sub(xy(v.B),xy(v.A)), x=pair(Q.map(q=>{ const w=meet(xy(v.A),ab,q,gen(q)); return w?w[0]:NaN; })); return {x1:x[0], x2:x[1], PQ:Q.length?dist(Q[0],Q[1]):0, us:toX(u)}; }
const plan=(v,c,r)=>{ const x=roots(v,disk(c,r)), d=sub(xy(v.B),xy(v.A)), Q=chord(xy(v.A),d,c,r); return {x1:x[0], x2:x[1], PQ:Q.length?dist(Q[0],Q[1]):0, us:toX(d)}; }, front=(v,f)=>{ const x=roots(v,f); return {x1:x[0], x2:x[1], PQ:0, us:0}; };
const coneF=p=>Math.min(R*(S[2]-p[2])/120-Math.abs(p[0]-O[0]),p[2]-O[2]), cylF=p=>Math.min(RC-Math.abs(p[0]-(O1[0]-.55*p[2])),p[2],100-p[2]), par=z=>Math.sqrt(Math.max(0,RA*RA-z*z))-a60, ogF=p=>Math.min(par(p[2])-Math.abs(p[0]-W[0]),p[2]);

function kon(v,e=NONE){ if(e.has('k-front')) return fin(front(v,coneF)); if(e.has('k-circle')) return fin(plan(v,xy(O),R));
  const top=e.has('apex')?120:S[2], E=byZ(v,top), P=e.has('at-end')?(e.has('@a')?v.A:v.B):byZ(v,e.has('at-0')?0:O[2]); let u=sub(xy(E),xy(S)); if(e.has('tr-end')) u=sub(xy(e.has('@b')?v.B:v.A),xy(S)); if(e.has('tr-perp')) u=rot(u);
  return fin(trace(v,xy(P),u,xy(O),e.has('r-d')?2*R:R,q=>sub(q,xy(S)))); }
function cil(v,e=NONE){ if(e.has('k-front')) return fin(front(v,cylF)); if(e.has('k-circle')) return fin(plan(v,xy(O1),RC));
  const l=mul(sub(O2,O1),.01), lv=e.has('top')?100:0, P=e.has('at-end')?(e.has('@a')?v.A:v.B):byZ(v,lv), M=add(v.A,mul(e.has('l-back')?[-l[0],l[1],l[2]]:l,lv-v.A[2])); let u=sub(xy(M),xy(P)); if(e.has('tr-l')) u=xy(l);
  return fin(trace(v,xy(P),u,xy(e.has('c-top')?O2:O1),e.has('r-d')?2*RC:RC,q=>e.has('to-O2')?sub(xy(O2),q):xy(l))); }
/* поверхность вращения: радиус параллели rad(z) и точка на ней */
function pov(v,e=NONE){ let x; const rad=z=>e.has('r-cone')?a60*(1-z/103.923):e.has('r-60')?Math.sqrt(Math.max(0,a60*a60-z*z)):e.has('r-d')?2*par(z):par(z);
  if(e.has('k-front')) x=roots(v,ogF); else if(e.has('k-circle')) x=roots(v,disk(W,a60)); else x=roots(v,p=>rad(p[2])-(e.has('r-from-i')?Math.abs(p[0]-W[0]):0)-dist(xy(p),W));
  const d=sub(v.B,v.A), rr=k=>e.has('k-front')||!x[k]?0:dist(xy(at(v,(x[k]-v.A[0])/d[0])),W); return fin({x1:x[0], x2:x[1], rp:rr(0), rq:rr(1)}); }

/* нормаль в точке K (i — какая из двух): n′, n″, касательная к окружности основания или параллели t′, фронталь касательной плоскости f″ */
/* точки пересечения нужны в каждой догадке о нормали — считаем один раз на вариант */
const RUN={kon,cil,pov}, KEEP=new WeakMap(), ends=(v,t,c)=>{ const o=KEEP.get(v)||KEEP.set(v,{}).get(v), k=t+c.join(); return o[k]||(o[k]=RUN[t](v,new Set(c)).m); };
const point=(v,t,i,e)=>{ const x=ends(v,t,['k-front','k-circle'].filter(c=>e.has(c)))[i?'x2':'x1']; return at(v,(x-v.A[0])/(v.B[0]-v.A[0])); };
const own=(v,e,n1,n2,t)=>{ if(e.has('n2-AB')) n2=rot(sub(xz(v.B),xz(v.A))); if(e.has('n1-AB')) n1=rot(sub(xy(v.B),xy(v.A))); if(e.has('n1-t')) n1=t; if(e.has('n2-vert')) n2=V; if(e.has('n2-hor')) n2=X; return {n1,n2}; };
const tang=(v,e,t,other)=>{ if(e.has('t-vert')) return V; if(e.has('t-AB')) return sub(xy(v.B),xy(v.A)); if(e.has('t-chord')) return other; return t; };
/* f″ плоскости с касательной t (на уровне основания) и образующей g: направление с постоянным y */
const frontal=(t,g)=>Math.abs(t[1])<1e-6?X:xz(sub(g,mul([t[0],t[1],0],g[1]/t[1])));
function kn(v,i,e=NONE){ const K=point(v,'kon',i,e), r=un(sub(xy(K),xy(S))), T=add(xy(O),mul(r,R)), P=byZ(v,O[2]), E=byZ(v,S[2]), t=tang(v,e,rot(r),sub(xy(E),xy(S))), g=sub([T[0],T[1],O[2]],S); let f=frontal(t,g);
  if(e.has('f-gen')) f=xz(g); if(e.has('f-edge')) f=[Math.sign(r[0])*R,-120]; const n=own(v,e,rot(t),rot(f),t); return fin({n1:toX(n.n1), n2:toX(n.n2), ut:toX(t), uf:toX(f)}); }
function cn(v,i,e=NONE){ const K=point(v,'cil',i,e), l=mul(sub(O2,O1),.01), low=q=>sub(xy(q),mul(xy(l),q[2])), T=e.has('T-K')?xy(K):low(e.has('T-two')?point(v,'cil',1-i,e):K), ax=xy(l), t=tang(v,e,e.has('t-axis')?rot(ax):rot(sub(T,xy(O1))),sub(low(v.B),low(v.A))); let f=frontal(t,l);
  if(e.has('f-gen')) f=xz(l); const n=own(v,e,e.has('n1-axis')?rot(ax):rot(t),rot(f),t); return fin({n1:toX(n.n1), n2:toX(n.n2), ut:toX(t), uf:toX(f)}); }
function pn(v,i,e=NONE){ const K=point(v,'pov',i,e), w=sub(xy(K),W), r=un(w), t=tang(v,e,rot(r)); let C=add(W,mul(r,-a60)); if(e.has('c-O')) C=W; if(e.has('c-120')) C=add(W,mul(r,-RA)); if(e.has('c-near')) C=add(W,mul(r,a60)); if(e.has('c-K')) C=add(xy(K),mul(r,-a60));
  let n2=[C[0]-K[0],-K[2]]; if(e.has('c-edge')) n2=[W[0]-Math.sign(r[0])*a60-K[0],-K[2]]; const n=own(v,e,r,n2,t); return fin({n1:toX(n.n1), n2:toX(n.n2), kc:dist(C,xy(K)), ut:toX(t)}); }

const L='мм', G='°', OX='По оси x от точки O. Нет точки — впиши 0', PT=[{id:'x1',label:'Координата x точки K, которая левее',unit:L,tip:OX},{id:'x2',label:'Координата x точки K, которая правее',unit:L,tip:OX}];
const PQ={id:'PQ',label:'Отрезок P′Q′ на π₁',unit:L,tip:'Между точками, где след вспомогательной плоскости пересёк окружность основания. Не строил след — впиши 0'}, US={id:'us',label:'Угол между следом вспомогательной плоскости и осью x',unit:G,tip:'Острый угол на π₁. Не строил след — впиши 0'};
const NN=[{id:'n1',label:'Угол между n′ и осью x',unit:G,tip:'Острый угол на π₁'},{id:'n2',label:'Угол между n″ и осью x',unit:G,tip:'Острый угол на π₂'}], UT={id:'ut',label:'Угол между t′ и осью x',unit:G,tip:'Касательная к окружности на π₁, острый угол'}, UF={id:'uf',label:'Угол между фронталью касательной плоскости и осью x',unit:G,tip:'Острый угол на π₂'};
const seen=(k,body)=>({
  'k-front':{step:k,topic:'prinadl',w:4,did:'за точки пересечения взяты точки, где A″B″ пересекла очерк '+body,fix:'Очерк — это лишь крайние линии поверхности, AB проходит ближе или дальше них. Точку ищут на линии, которая лежит и на поверхности, и в одной плоскости с AB.'},
  'k-circle':{step:k,topic:'prinadl',w:4,did:'за точки пересечения взяты точки, где A′B′ пересекла окружность основания',fix:'Там пересеклись только проекции: прямая в этом месте выше основания. Точку ищут на линии, которая лежит и на поверхности, и в одной плоскости с AB.'}});
const AT={'at-end':{also:'@a',step:2,topic:'prinadl',w:2,did:'след вспомогательной плоскости проведён через конец отрезка AB, а не через точку AB на плоскости основания',fix:'След лежит в плоскости основания. Сначала продолжи A″B″ до неё, потом перенеси точку на A′B′ по линии связи.'}}, RD={'r-d':{step:3,topic:'prinadl',w:1,did:'окружность основания проведена радиусом, равным диаметру',fix:'В условии дан диаметр. Радиус — его половина.'}};
/* ошибки нормали: q — как называется поверхность, s — шаги: точка K, касательная, фронталь, нормаль */
const common=(s,body)=>({
  'k-front':Object.assign({},seen(s[0],body)['k-front'],{w:2}), 'k-circle':Object.assign({},seen(s[0],body)['k-circle'],{w:2}),
  'n1-t':{step:s[3],topic:'perp-plosk',w:2,did:'n′ проведена вдоль касательной t′, а не перпендикулярно ей',fix:'Касательная t — горизонталь касательной плоскости. Нормаль ⟂ плоскости, поэтому n′ ⟂ t′.'},
  'n1-AB':{step:s[3],topic:'perp-plosk',w:1,did:'n′ проведена перпендикулярно A′B′',fix:'Нормаль перпендикулярна касательной плоскости, а не прямой AB. На π₁ она ⟂ t′.'},
  'n2-AB':{step:s[3],topic:'perp-plosk',w:2,did:'n″ проведена перпендикулярно A″B″',fix:'Нормаль перпендикулярна касательной плоскости, а не прямой AB.'}});
const plane=(s,body)=>Object.assign(common(s,body),{
  't-vert':{step:s[1],topic:'perp-plosk',w:2,kg:'error:ng5/m3',did:'касательная t′ проведена перпендикулярно оси x, а не радиусу',fix:'Касательная к окружности перпендикулярна радиусу, проведённому в точку касания.'},
  't-chord':{step:s[1],topic:'perp-plosk',w:2,kg:'error:ng5/m3',did:'за касательную взят след вспомогательной плоскости',fix:'След пересекает окружность в двух точках. Касательная имеет с ней одну общую точку и ⟂ радиусу.'},
  'f-gen':{step:s[2],topic:'gorizontal',w:4,kg:'error:ng5/m4',did:'n″ проведена перпендикулярно образующей, а не фронтали касательной плоскости',fix:'Образующая — не фронталь, прямой угол с ней на π₂ искажён. Построй фронталь касательной плоскости и проведи n″ ⟂ f″.'},
  'n2-vert':{step:s[3],topic:'perp-plosk',w:3,did:'n″ проведена перпендикулярно оси x, то есть к t″',fix:'t — горизонталь, прямой угол с ней виден только на π₁. На π₂ нормаль ⟂ фронтали.'}});
const norm=(name,fn,i,last,errs)=>({title:'Нормаль '+name+' в точке K, которая '+(i?'правее':'левее'),first:2,run:(v,e=NONE)=>fn(v,i,e),vals:[...NN,...last],errs});
/* нет ошибки «T по другую сторону от вершины»: фронталь и n″ тогда зеркальны, острые углы с осью x те же */
const KN=Object.assign(plane([5,8,10,11],'конуса'),{
  'f-edge':{step:10,topic:'gorizontal',w:3,kg:'error:ng5/m4',did:'n″ проведена перпендикулярно очерковой образующей конуса',fix:'Это верно только для точек на самом очерке. Точка U фронтали лежит на касательной t, а не на окружности.'}});
const CN=Object.assign(plane([4,7,9,10],'цилиндра'),{
  'T-K':{step:6,topic:'prinadl',w:4,did:'радиус проведён в K′, а не в точку T на основании',fix:'K лежит не на основании. Спусти её по образующей до окружности — получишь T, и уже к радиусу O₁′T′ строй касательную.'},
  'T-two':{step:6,topic:'prinadl',w:2,did:'взята образующая второй точки пересечения',fix:'Касательная плоскость проходит через образующую той точки, в которой строишь нормаль.'},
  't-axis':{step:7,topic:'perp-plosk',w:2,kg:'error:ng5/m3',did:'касательная t′ проведена перпендикулярно оси цилиндра, а не радиусу',fix:'Касательная к окружности основания ⟂ радиусу O₁′T′. Направление оси тут ни при чём.'},
  'n1-axis':{step:10,topic:'perp-plosk',w:3,did:'n′ проведена перпендикулярно оси цилиндра, а не касательной t′',fix:'Ось наклонена, прямой угол с ней на π₁ искажён. Без искажения он виден с горизонталью, то есть с t′.'}});
const PN=Object.assign(common([4,6,7,7],'поверхности'),{
  'c-O':{step:7,topic:'perp-plosk',w:4,did:'нормаль проведена в центр основания O, как у сферы',fix:'Нормаль идёт в центр дуги меридиана. Он лежит не на оси, а за ней.'},
  'c-120':{step:7,topic:'perp-plosk',w:2,did:'центр дуги отложен от оси на весь радиус дуги',fix:'Радиус дуги считают от самой дуги. От оси до её центра — радиус основания.'},
  'c-near':{step:7,topic:'perp-plosk',w:3,did:'центр дуги поставлен с той же стороны от оси, что и K',fix:'Дуга очерка проведена из противоположного конца диаметра, поэтому центр — за осью.'},
  'c-K':{step:7,topic:'perp-plosk',w:2,did:'расстояние до центра дуги отложено от K′, а не от оси O′',fix:'На плане центр дуги отстоит на радиус основания от оси O′, а не от точки K′.'},
  'c-edge':{step:7,topic:'sled-vrash',w:3,did:'на π₂ центр дуги взят прямо с очерка, без поворота',fix:'Очерк — меридиан, параллельный π₂. Меридиан точки K повёрнут, и его центр переносят с плана по линии связи.'},
  'n2-vert':{step:7,topic:'perp-plosk',w:2,did:'n″ проведена перпендикулярно оси x, то есть к t₁″',fix:'t₁ — горизонталь, прямой угол с ней виден только на π₁. На π₂ нормаль идёт в C″.'},
  'n2-hor':{step:7,topic:'perp-plosk',w:2,did:'n″ проведена параллельно оси x, как у вертикального цилиндра',fix:'Поверхность сужается кверху, поэтому нормаль наклонена. Её направление задаёт центр дуги C.'}}), KC={id:'kc',label:'Отрезок K′C′ на π₁',unit:L,tip:'От точки K до центра дуги меридиана'};
const TASKS={
 kon:{title:'Точки пересечения прямой с конусом', first:2, run:kon, vals:[...PT,PQ,US], errs:Object.assign(seen(1,'конуса'),AT,RD,{
  'tr-end':{also:'@b',step:2,topic:'prinadl',w:3,did:'след проведён параллельно S′A′ или S′B′, а не S′E′',fix:'След параллелен только горизонтали плоскости. Это SE: точка E — на AB, на одном уровне с S.'},
  'at-0':{step:2,topic:'prinadl',w:3,did:'след найден на оси x, а не на плоскости основания конуса',fix:'Основание поднято над π₁. Точку AB берут на уровне основания.'},
  'tr-perp':{step:2,topic:'prinadl',w:1,did:'след проведён перпендикулярно S′E′, а не параллельно',fix:'Плоскость основания горизонтальна, поэтому пересекает вспомогательную плоскость по прямой ∥ SE.'},
  'apex':{step:1,topic:'prinadl',w:2,did:'вершина отложена на высоту конуса от оси x, а не от основания',fix:'Высоту конуса считают от плоскости основания, а она поднята над π₁.'}})},
 cil:{title:'Точки пересечения прямой с цилиндром', first:2, run:cil, vals:[...PT,PQ,US], errs:Object.assign(seen(1,'цилиндра'),AT,RD,{
  'l-back':{step:1,topic:'prinadl',w:2,did:'прямая l на π₂ наклонена в другую сторону от оси цилиндра',fix:'l ∥ образующим на обеих проекциях: l′ ∥ O₁′O₂′ и l″ ∥ O₁″O₂″.'},
  'tr-l':{step:2,topic:'prinadl',w:3,did:'след проведён параллельно O₁′O₂′',fix:'След соединяет две точки на плоскости основания: AB и прямой l. Параллельны оси образующие, а не след.'},
  'top':{step:2,topic:'prinadl',w:2,did:'след найден на плоскости верхнего основания, а пересечён с нижней окружностью',fix:'След и окружность должны лежать в одной плоскости. Для нижней окружности точки берут на оси x.'},
  'c-top':{step:3,topic:'prinadl',w:2,did:'след нижнего основания пересечён с окружностью верхнего',fix:'След и окружность должны лежать в одной плоскости. Этот след — на уровне нижнего основания.'},
  'to-O2':{step:3,topic:'prinadl',w:2,did:'образующие сведены в центр верхнего основания, как у конуса',fix:'У цилиндра образующие параллельны оси и между собой.'}})},
 pov:{title:'Точки пересечения прямой с поверхностью вращения', first:2, run:pov, vals:[...PT,{id:'rp',label:'Радиус параллели, на которой лежит левая точка K',unit:L,tip:'Радиус окружности на π₁. Не строил параллели — впиши 0'},{id:'rq',label:'Радиус параллели, на которой лежит правая точка K',unit:L,tip:'Радиус окружности на π₁. Не строил параллели — впиши 0'}], errs:Object.assign(seen(1,'поверхности'),{
  'r-cone':{step:2,topic:'prinadl',w:2,did:'очерк поверхности проведён прямыми, как у конуса',fix:'Очерк здесь — дуги, он выпуклый. Радиусы параллелей берут с дуг.'},
  'r-60':{step:2,topic:'prinadl',w:2,did:'дуги очерка проведены радиусом основания, как у полусферы',fix:'Радиус дуги равен диаметру основания, её центр — в противоположном конце диаметра.'},
  'r-d':{step:2,topic:'prinadl',w:2,did:'радиусом параллели взята вся её ширина на π₂',fix:'Ширина от очерка до очерка — это диаметр. Радиус — от оси до очерка.'},
  'r-from-i':{step:2,topic:'prinadl',w:3,did:'радиус параллели измерен от точки на A″B″ до очерка, а не от оси',fix:'Центр параллели — на оси вращения. Радиус — от оси до очерка на этой высоте.'}})}};
for(const i of [0,1]){ TASKS['kon'+(i+1)]=norm('к конусу',kn,i,[UT,UF],KN); TASKS['cil'+(i+1)]=norm('к цилиндру',cn,i,[UT,UF],CN); TASKS['pov'+(i+1)]=norm('к поверхности вращения',pn,i,[KC,UT],PN); }

/* «Расскажу, как делал» (look.js) */
const Q_K=(right,errs)=>({q:'Как ты искал точки пересечения K?',right,errs:Object.assign({'k-front':'Взял, где A″B″ пересекла очерк на π₂','k-circle':'Взял, где A′B′ пересекла окружность основания'},errs)});
const Q_N1=(right,errs)=>({q:'Как ты провёл n′?',right,errs:Object.assign({'n1-t':'Вдоль касательной t′','n1-AB':'⟂ A′B′'},errs)});
const Q_N2=(right,errs)=>({q:'Как ты провёл n″?',right,errs});
const ASK={
 kon:[{q:'Откуда ты отложил высоту конуса?',right:'От плоскости основания',errs:{'apex':'От оси x'}},Q_K('Взял плоскость через AB и вершину S'),
  {q:'Через какую точку AB ты провёл след плоскости?',right:'Через точку на уровне основания конуса',errs:{'at-0':'Через точку на оси x','at-end':'Через конец отрезка — A или B'}},
  {q:'Куда ты направил след?',right:'∥ S′E′: E — на AB, на уровне S',errs:{'tr-end':'∥ S′A′ или S′B′','tr-perp':'⟂ S′E′: E — на AB, на уровне S'}}],
 cil:[Q_K('Взял плоскость через AB и прямую l ∥ оси цилиндра',{'l-back':'Взял плоскость через AB и l, но на π₂ l наклонил навстречу оси'}),
  {q:'Как ты провёл след плоскости на π₁?',right:'Через точки AB и l на оси x',errs:{'top':'Через точки AB и l на уровне верхнего основания','tr-l':'Через точку AB параллельно O₁′O₂′','at-end':'Через A или B и точку l на оси x'}},
  {q:'Что ты сделал со следом дальше?',right:'Пересёк нижнюю окружность, образующие повёл ∥ оси',errs:{'c-top':'Пересёк верхнюю окружность, образующие повёл ∥ оси','to-O2':'Пересёк нижнюю окружность, образующие свёл в O₂'}}],
 pov:[Q_K('Построил линию сечения по параллелям'),{q:'Как ты провёл очерк поверхности на π₂?',right:'Дугами, радиус равен диаметру основания',errs:{'r-cone':'Прямыми от основания к вершине','r-60':'Дугами, радиус равен радиусу основания'}},
  {q:'Как ты взял радиус параллели?',right:'От оси до очерка',errs:{'r-from-i':'От точки на A″B″ до очерка','r-d':'От очерка до очерка'}}]};
const N_KON=[Q_K('Построил через образующие конуса'),{q:'Как ты провёл касательную t′?',right:'⟂ радиусу S′T′',errs:{'t-vert':'⟂ оси x','t-chord':'По следу плоскости, через P′ и Q′'}},Q_N1('⟂ касательной t′'),
  Q_N2('⟂ фронтали S″U″',{'f-gen':'⟂ образующей S″T″','f-edge':'⟂ очерковой образующей','n2-vert':'⟂ оси x'})];
const N_CIL=[{q:'Как ты нашёл точку T на окружности основания?',right:'Спустил K по её образующей',errs:{'T-K':'Не искал: радиус провёл прямо в K′','T-two':'Взял низ другой образующей, не той, где K','k-circle':'K′ и так на окружности: там её пересекла A′B′'}},
  {q:'Как ты провёл касательную t′?',right:'⟂ радиусу O₁′T′',errs:{'t-axis':'⟂ оси цилиндра O₁′O₂′','t-vert':'⟂ оси x','t-chord':'По следу плоскости, через P′ и Q′'}},Q_N1('⟂ касательной t′',{'n1-axis':'⟂ оси цилиндра O₁′O₂′'}),
  Q_N2('⟂ фронтали f″',{'f-gen':'⟂ образующей на π₂','n2-AB':'⟂ A″B″','n2-vert':'⟂ оси x'})];
const N_POV=[Q_K('Построил линию сечения по параллелям'),Q_N1('По прямой K′O′ и дальше, за ось',{'c-O':'По прямой K′O′ только до оси: там центр'}),
  {q:'Где ты поставил центр дуги C′?',right:'За осью, от O′ на радиус основания',errs:{'c-near':'Перед осью, с той же стороны, что K','c-120':'За осью, от O′ на весь радиус дуги','c-K':'За осью, но расстояние отложил от K′'}},
  Q_N2('В C″, её перенёс с π₁',{'c-edge':'В центр дуги очерка на π₂','n2-vert':'⟂ оси x','n2-hor':'∥ оси x'})];
for(const t in TASKS) TASKS[t].ask=ASK[t]||{kon:N_KON,cil:N_CIL,pov:N_POV}[t.slice(0,3)];

const KIND={cone:'kon',cyl:'cil',ogive:'pov'}, variant=n=>require('../../tutor/pack').variant('ng5',n);
/* данные варианта — из условия в пакете шагов; поверхность одна на тип, её размеры — константы сверху */
function given(n){ const v=variant(n); if(!v) return null; const o={type:v.type}; for(const m of String(v.task).matchAll(/([AB])\((-?[\d.,]+);\s*(-?[\d.,]+);\s*(-?[\d.,]+)\)/g)) o[m[1]]=[m[2],m[3],m[4]].map(x=>+x.replace(',','.')); return o.A&&o.B&&KIND[v.type]?o:null; }
const tasksOf=n=>{ const v=variant(n), k=v&&KIND[v.type]; return k?[k,k+'1',k+'2']:[]; };
module.exports={id:'ng5',num:5,title:'Прямая и поверхность',TASKS,given,N:30,tasksOf};
