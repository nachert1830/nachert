/* «А если подвинуть точку?» — проверка понимания по своему варианту перед защитой: три вопроса без чисел в ответе.
   Меняем одну координату одной точки условия и спрашиваем: величина станет больше, меньше или не изменится.
     make(dz, n, seed)          → {items:[{id, text, options:[{id,label}]}]} | null — верный вариант никак не отмечен
     check(dz, n, seed, answers) → {right:[bool], why:[строка], topic:[тема из book.js]} | null
       answers — по порядку вопросов (id вариантов) или {id вопроса: id варианта}
   seed — соль студента: от неё зависят выбор вопросов, их порядок и id. Охват — ДЗ 1, 2, 3, 5; иначе null.
   Что значит «верный вопрос»:
     больше/меньше — величина меняется не меньше чем на 4 мм или 4° и в ту же сторону при половине сдвига;
     не изменится  — ноль по построению: проверен тремя разными сдвигами;
     новое условие не вырождено; к каждому ответу есть причина — нет причины, нет и вопроса.
   Вопроса «какой шаг переделать первым» нет: сдвиг точки задевает разные ветки построения сразу, строго это не выводится. */
'use strict';
const crypto=require('crypto'), J=require('./index'), {sub,add,mul,dot,len,dist,cross,ang,xy,xz,foot}=require('./geo');
const MIN=4, DELTA=[15,20,25,30], COUNT=3, ZERO=1e-6;
const h=(...a)=>crypto.createHash('sha256').update(a.join('|')).digest('hex');
const LABEL={up:'Станет больше', down:'Станет меньше', same:'Не изменится'};
const set=(v,p,k,d)=>{ const w=Object.assign({},v); w[p]=v[p].slice(); w[p][k]+=d; return w; };
/* что сделали с точкой — словами студента */
const MOVE=[['сдвинули по оси x дальше от O','сдвинули по оси x ближе к O'],['отодвинули от π₂','придвинули к π₂'],['подняли','опустили']];
const said=(p,k,d)=>'Точку '+p+' '+MOVE[k][d>0?0:1]+' на '+Math.abs(d)+' мм, остальное как было.';
const word=(c,more,less)=>c==='up'?more:less;
const PR=['′','″'], PL=['π₁','π₂'], DROP=[2,1], VIEW=[xy,xz];   /* вид 0 — на π₁, 1 — на π₂; DROP — координата, которой на виде не видно */
const acuteX=d=>{ const a=ang(d,[1,0]); return Math.min(a,180-a); };
const run=(dz,t,v)=>J.SETS[dz].TASKS[t].run(v).m;
/* общий вид вопроса: {k — что спрашиваем, q — подлежащее, topic, pts — какие точки двигаем, axes, val(v), why(v,w,ось,ответ,точка) → строка|null, gen — простой, берём не больше одного} */

/* ── отрезок: истинная длина, проекция, угол с плоскостью, прямой угол с линией уровня ── */
const other=(p,a,b)=>p===a?b:a;
const segment=(a,b,q)=>Object.assign({k:'len'+a+b, q:q||'Истинная длина отрезка '+a+b, topic:'nat-vel', gen:true, pts:[a,b], axes:[0,1,2], val:v=>dist(v[a],v[b]),
  why:(v,w,k,c,p)=>{ if(c==='same') return null; const o=other(p,a,b), d=word(c,'больше','меньше'), L=word(c,'длиннее','короче');
    if(k===0) return 'Разность '+p+' и '+o+' по оси x стала '+d+', а по высоте и удалению от π₂ прежняя — отрезок '+L+'.';
    return 'Проекция на '+(k===2?'π₁':'π₂')+' та же, а разность '+(k===2?'высот ':'расстояний до π₂ у точек ')+p+' и '+o+' стала '+d+' — отрезок '+L+'.'; }});
const shadow=(a,b,i)=>({k:'pr'+i+a+b, q:'Проекция '+a+PR[i]+b+PR[i]+' на '+PL[i], topic:'nat-vel', gen:true, pts:[a,b], axes:[0,1,2], val:v=>dist(VIEW[i](v[a]),VIEW[i](v[b])),
  why:(v,w,k,c,p)=>{ const o=other(p,a,b); if(k===DROP[i]) return (i?'Точку '+p+' двигают прямо на наблюдателя': 'Точку '+p+' двигают по вертикали')+': на '+PL[i]+' '+p+PR[i]+' стоит на месте.';
    if(c==='same') return null; return 'На '+PL[i]+' точка '+p+PR[i]+word(c,' отошла дальше от ',' приблизилась к ')+o+PR[i]+'.'; }});
const slope=(a,b,i)=>({k:'ang'+i+a+b, q:'Угол отрезка '+a+b+' с '+PL[i], topic:'ugol-plosk', pts:[a,b], axes:[0,1,2], val:v=>{ const x=v[a], y=v[b], j=DROP[i]; return ang([dist(VIEW[i](x),VIEW[i](y)),0],[dist(VIEW[i](x),VIEW[i](y)),Math.abs(x[j]-y[j])]); },
  why:(v,w,k,c)=>{ if(c==='same') return null; if(k===DROP[i]) return 'Проекция на '+PL[i]+' та же, а разность расстояний концов до '+PL[i]+' стала '+word(c,'больше — отрезок круче.','меньше — отрезок положе.');
    return 'Разность расстояний концов до '+PL[i]+' та же, а проекция на '+PL[i]+' стала '+word(c,'короче — отрезок круче.','длиннее — отрезок положе.'); }});
/* линия уровня плоскости, перпендикулярной отрезку: h′ ⟂ a′b′ (i=0), f″ ⟂ a″b″ (i=1); val — её угол с осью x */
const upright=(a,b,i,val)=>{ const ln=(i?'f″':'h′')+' плоскости μ', on=a+PR[i]+b+PR[i];
  return {k:'mu'+i, q:'Угол между '+ln+' и осью x', topic:'perp-plosk', pts:[a,b], axes:[0,1,2], val,
    why:(v,w,k,c,p)=>k===DROP[i]? 'Линия '+ln.slice(0,2)+' идёт под прямым углом к '+on+', а на '+PL[i]+' точка '+p+' не сдвинулась.'
      :c==='same'?null:'Линия '+ln.slice(0,2)+' всегда ⟂ '+on+': отрезок '+on+' лёг '+word(c,'положе','круче')+' к оси x, значит '+ln.slice(0,2)+' — наоборот.'}; };
const fixed=(k,q,topic,pts,val,why)=>({k,q,topic,pts,axes:[0,1,2],val,why:(v,w,a,c,p)=>c==='same'?(typeof why==='function'?why(p):why):null});

/* ── ДЗ 1: фигура со стороной на линии уровня MN ── */
function ng1(n){ const type=J.tasksOf('ng1',n)[0]; if(!type) return null;
  const st=v=>{ const fr=Math.abs(v.M[1]-v.N[1])<1e-9, k=fr?1:2, o=fr?2:1, K=foot(v.A,v.M,v.N), P=x=>[x[0],x[o]], MN=sub(P(v.N),P(v.M)), r=sub(P(v.A),P(v.M));
    return {fr,k,o,K,p:dist(P(v.A),P(K)),dk:Math.abs(v.A[k]-K[k]),sk:v.A[k]-K[k],sp:MN[0]*r[1]-MN[1]*r[0],hh:dist(v.A,K)}; };
  const v0=J.SETS.ng1.given(n), s0=st(v0), {fr}=s0, P=fr?'π₂':'π₁', O=fr?'π₁':'π₂', p=fr?'″':'′', o=fr?'′':'″', MN='M'+p+'N'+p;
  const fig=v=>run('ng1',type,v), iP=fr?1:0;
  /* какой катет меняет сдвиг A — словами; c — куда меняется высота */
  const because=(k,longer)=>k===s0.k?'проекция A'+p+'K'+p+' та же, а разность расстояний A и K до '+P+' стала '+(longer?'больше':'меньше')
    :'разность расстояний A и K до '+P+' та же, а на '+P+' точка A'+p+(longer?' ушла дальше от ':' приблизилась к ')+MN;
  const cap=s=>s.charAt(0).toUpperCase()+s.slice(1), grew=(v,w)=>st(w).hh>st(v).hh;
  const T=[];
  const add1=x=>T.push(Object.assign({pts:['A'],axes:[0,1,2]},x));
  add1({k:'h', q:'Истинная длина высоты AK', topic:'nat-vel', val:v=>fig(v).h, why:(v,w,k,c)=>cap(because(k,c==='up'))+' — гипотенуза '+word(c,'длиннее','короче')+'.'});
  add1({k:'akp', q:'Проекция A'+p+'K'+p+' на '+P, topic:'gorizontal', val:v=>fig(v).AKp, why:(v,w,k,c)=>c==='same'?'A двигают прямо от '+P+' или к ней: A'+p+' и K'+p+' стоят на месте.':'На '+P+' точка A'+p+word(c,' ушла дальше от ',' приблизилась к ')+MN+', а A'+p+'K'+p+' — расстояние до этой прямой.'});
  add1({k:'leg', q:'Разность расстояний A и K до '+P+' (второй катет для высоты AK)', topic:'nat-vel', val:v=>st(v).dk, why:(v,w,k,c)=>c==='same'?'A двигают параллельно '+P+': расстояние до этой плоскости то же, а вся прямая MN от неё на одном расстоянии.':'Расстояние от A до '+P+' изменилось, а у прямой MN нет — разность стала '+word(c,'больше.','меньше.')});
  const tilt=(k,c)=>k===s0.k?'проекция A'+p+'K'+p+' та же, а разность расстояний до '+P+' стала '+word(c,'больше — наклон круче.','меньше — наклон положе.')
    :'разность расстояний до '+P+' та же, а проекция A'+p+'K'+p+' стала '+word(c,'короче — наклон круче.','длиннее — наклон положе.');
  const fn={tri:'треугольника',par:'параллелограмма',trap:'трапеции'}[type];
  add1({k:'plane', q:'Угол плоскости '+fn+' с '+P, topic:'dvugr-ugol', val:v=>run('ng1','pl',v)[fr?'be':'al'], why:(v,w,k,c)=>'MN ∥ '+P+', поэтому плоскость наклонена так же, как AK: '+tilt(k,c)});
  add1({k:'other', q:'Угол высоты AK с '+O, topic:'ugol-plosk', val:v=>run('ng1','vys',v)[fr?'al':'be'], why:(v,w,k,c)=>k!==s0.k?null:'Расстояния A и K до '+O+' не менялись, а проекция A'+o+'K'+o+' стала '+word(c,'короче — отрезок круче.','длиннее — отрезок положе.')});
  if(type==='tri') add1({k:'side', q:'Сторона треугольника BC', topic:'sled-vrash', val:v=>fig(v).a, why:(v,w,k)=>cap(because(k,grew(v,w)))+'. С высотой '+(grew(v,w)?'растёт':'убывает')+' и сторона равностороннего треугольника.'});
  if(type==='par') add1({k:'side', q:'Отрезок KB на прямой MN', topic:'sled-vrash', val:v=>fig(v).KB, why:(v,w)=>'Боковая сторона та же, а высота стала '+(grew(v,w)?'длиннее — вдоль MN от K остаётся меньше.':'короче — вдоль MN от K остаётся больше.')});
  if(type==='trap'){ add1({k:'side', q:'Отрезок KC на прямой MN', topic:'sled-vrash', val:v=>fig(v).KC, why:(v,w)=>'Диагональ та же, а высота стала '+(grew(v,w)?'длиннее — вдоль MN от K остаётся меньше.':'короче — вдоль MN от K остаётся больше.')});
    add1({k:'top', q:'Меньшее основание AD', topic:'nat-vel', val:v=>fig(v).h, why:(v,w,k,c)=>'AD по условию равно высоте, а высота стала '+word(c,'длиннее','короче')+': '+because(k,c==='up')+'.'}); }
  const sane=v=>{ const s=st(v); return Math.abs(v.M[1]-v.N[1])<1e-9===fr&&s.p>=8&&s.hh>=15&&s.hh<={tri:150,par:56,trap:80}[type]; };
  /* точка не должна перескочить через уровень прямой или через саму прямую: иначе «больше/меньше» объяснять нечем */
  const keep=(v,w)=>{ const a=st(v), b=st(w); return a.sk*b.sk>0&&a.sp*b.sp>0; };
  return {v:v0,T,sane,keep}; }

/* ── ДЗ 2: пирамида, призма, куб с вершиной на EF ── */
const area=(a,b,c)=>len(cross(sub(b,a),sub(c,a)))/2, height=(S,A,B,C)=>{ const m=cross(sub(B,A),sub(C,A)); return Math.abs(dot(sub(S,A),m))/len(m); };
/* точка на EF в плоскости через P ⟂ d: доля от E к F */
const onEF=(v,P,d)=>dot(sub(P,v.E),d)/dot(sub(v.F,v.E),d), point=(v,t)=>add(v.E,mul(sub(v.F,v.E),t));
function ng2(n){ const kinds=J.tasksOf('ng2',n), v0=kinds.length&&J.SETS.ng2.given(n); if(!v0) return null; const T=[]; let sane;
  /* наклон плоскости abc к π₁ (i=0) или π₂ — от него длина проекции перпендикуляра */
  const foreshort=(k,q,i,val,plane,what)=>({k,q,topic:'perp-plosk',pts:['A','B','C'],axes:[0,1,2],val,
    why:(v,w,a,c)=>'Плоскость '+plane+' стала '+word(c,'круче','положе')+' к '+PL[i]+', а '+what+' та же: чем круче плоскость, тем длиннее эта проекция.'});
  if(kinds[0]==='ver'){
    for(const i of [0,1]){ const key=i?'AN2':'AN1', q='Проекция высоты пирамиды на '+PL[i], val=v=>run('ng2','ver',v)[key];
      T.push(foreshort('n'+i,q,i,val,'ABC','высота пирамиды'), fixed('n'+i,q,'perp-plosk',['E','F'],val,'Перпендикуляр восставляют к плоскости ABC и на нём откладывают высоту — прямая EF в этом не участвует.')); }
    T.push(fixed('hgt','Высота пирамиды SABC','rasst-plosk',['A','B','C','E','F'],v=>{ const m=cross(sub(v.B,v.A),sub(v.C,v.A)), t=run('ng2','ver',v).xS; return height(point(v,(t-v.E[0])/(v.F[0]-v.E[0])),v.A,v.B,v.C); },'Высота задана в условии: точка S на EF переезжает так, чтобы расстояние до ABC осталось прежним.'),
      segment('A','B'), segment('B','C'), segment('A','C'), shadow('A','B',0), shadow('B','C',1));
    sane=v=>{ if(area(v.A,v.B,v.C)<600) return false; const x=run('ng2','ver',v).xS, t=(x-v.E[0])/(v.F[0]-v.E[0]); return x<399&&t>=-.02&&t<=1.02; }; }
  else if(kinds[0]==='osn'){ const A=v=>point(v,onEF(v,mul(add(v.B,v.C),.5),sub(v.C,v.B)));
    for(const i of [0,1]) T.push(upright('B','C',i,v=>run('ng2','osn',v)[i?'uf':'uh']),
      fixed('mu'+i,'Угол между '+(i?'f″':'h′')+' плоскости μ и осью x','perp-plosk',['E','F'],v=>run('ng2','osn',v)[i?'uf':'uh'],'Плоскость μ перпендикулярна BC, а точки B и C не трогали.'));
    for(const i of [0,1]) T.push({k:'r'+i, q:'Проекция бокового ребра призмы на '+PL[i], topic:'perp-plosk', pts:['B','C','E','F'], axes:[0,1,2], val:v=>run('ng2','rebro',v)[i?'r2':'r1'],
      why:(v,w,a,c,p)=>(p==='E'||p==='F'?'Вершина A переехала по плоскости μ, и основание':'Основание')+' ABC стало '+word(c,'круче','положе')+' к '+PL[i]+', а высота призмы та же: чем круче основание, тем длиннее эта проекция.'});
    T.push(fixed('hgt','Высота призмы','rasst-plosk',['B','C','E','F'],v=>{ const m=run('ng2','rebro',v), x=m.r1*Math.cos(m.u1*Math.PI/180); return Math.sqrt(m.r1*m.r1+m.r2*m.r2-x*x); },   /* длина ребра по его проекциям */
      'Высота задана в условии: ребро откладывают той же длины, меняется только его направление.'),
      segment('B','C'), shadow('B','C',0), shadow('B','C',1));
    sane=v=>{ const t=onEF(v,mul(add(v.B,v.C),.5),sub(v.C,v.B)); return t>=-.3&&t<=1.3&&dist(v.B,v.C)>=25&&area(A(v),v.B,v.C)>=600; }; }
  else { const t=v=>onEF(v,v.A,sub(v.K,v.A)), B=v=>point(v,t(v)), a=v=>run('ng2','gran',v).a;
    
    T.push({k:'edge', q:'Ребро куба', topic:'prinadl', pts:['E','F'], axes:[0,1,2], val:a, why:(v,w,k,c)=>'Плоскость μ на месте (A и K не трогали), а B — точка, где EF её встречает, — переехала '+word(c,'дальше от A.','ближе к A.')});
    for(const i of [0,1]) T.push({k:'ad'+i, q:'Проекция ребра AD на '+PL[i], topic:'nat-vel', pts:['E','F'], axes:[0,1,2], val:v=>{ const u=sub(v.K,v.A), d=mul(u,dist(v.A,B(v))/len(u)); return len(VIEW[i](d)); },
        why:(v,w,k,c)=>'Направление AD то же — по прямой AK, а ребро куба (отрезок AB) стало '+word(c,'длиннее.','короче.')},
      upright('A','K',i,v=>run('ng2','bk',v)[i?'uf':'uh']),
      fixed('mu'+i,'Угол между '+(i?'f″':'h′')+' плоскости μ и осью x','perp-plosk',['E','F'],v=>run('ng2','bk',v)[i?'uf':'uh'],'Плоскость μ перпендикулярна AK, а точки A и K не трогали.'));
    T.push(segment('A','K'), shadow('A','K',0), shadow('A','K',1));
    sane=v=>{ const s=t(v); return s>=-.5&&s<=1.5&&dist(v.A,B(v))>=20&&dist(v.A,B(v))<=150&&dist(v.A,v.K)>=25; }; }
  return {v:v0,T,sane,keep:()=>true}; }

/* ── ДЗ 3: пирамида SABC ── */
function ng3(n){ const v0=J.SETS.ng3.given(n); if(!v0) return null; const T=[];
  const side=v=>{ const m=cross(sub(v.B,v.A),sub(v.C,v.A)); return dot(sub(v.S,v.A),m)*Math.sign(m[2]||1)/len(m); };   /* >0 — S выше плоскости основания */
  T.push({k:'H', q:'Высота пирамиды', topic:'rasst-plosk', pts:['S'], axes:[0,1,2], val:v=>run('ng3','a',v).H,
    why:(v,w,k,c)=>k===2? 'S '+(side(v)>0?'выше':'ниже')+' плоскости основания, и этот сдвиг '+word(c,'уводит её дальше от плоскости ABC.','приближает её к плоскости ABC.')
      :'Высота — это расстояние от S до плоскости ABC: основание на месте, а S этим сдвигом '+word(c,'уходит от неё дальше.','к ней приближается.')});
  T.push({k:'dih', q:'Угол между гранью SAB и основанием', topic:'dvugr-ugol', pts:['S'], axes:[0,1,2], val:v=>run('ng3','b',v).dih,
    why:(v,w,k,c)=>'Ребро AB и основание на месте, а грань SAB повернулась вокруг AB вслед за S и '+word(c,'сильнее отошла от основания.','прижалась к основанию.')});
  T.push({k:'dih', q:'Угол между гранью SAB и основанием', topic:'dvugr-ugol', pts:['C'], axes:[0,1,2], val:v=>run('ng3','b',v).dih,
    why:(v,w,k,c)=>'Грань SAB на месте, а основание повернулось вокруг AB вслед за C и '+word(c,'сильнее отошло от неё.','приблизилось к ней.')});
  for(const s of ['AB','BC','CA']) T.push(fixed('base','Сторона '+s+' на истинном виде основания','radius-vrash',['S'],v=>run('ng3','c',v)[s],'Точка S не лежит в основании, а само основание не трогали.'));
  T.push(fixed('x14','Угол между новой осью x₁₄ и осью x','os-zameny',['S'],v=>{ const m=cross(sub(v.B,v.A),sub(v.C,v.A)); return acuteX([m[0],m[1]]); },'Ось x₁₄ ставят ⟂ горизонтали основания, а основание не трогали.'));
  for(const p of ['A','B','C']) T.push(segment('S',p,'Истинная длина ребра S'+p), shadow('S',p,0), shadow('S',p,1));
  T.push(Object.assign(slope('S','A',0),{q:'Угол ребра SA с π₁'}), Object.assign(slope('S','A',1),{q:'Угол ребра SA с π₂'}));
  const sane=v=>area(v.A,v.B,v.C)>=600&&height(v.S,v.A,v.B,v.C)>=12;
  return {v:v0,T,sane,keep:(v,w)=>side(v)*side(w)>0}; }

/* ── ДЗ 5: прямая AB и поверхность ── */
function ng5(n){ const v0=J.SETS.ng5.given(n); if(!v0) return null; const type=v0.type, K={cone:'kon',cyl:'cil',ogive:'pov'}[type], T=[];
  const atX=(v,x)=>add(v.A,mul(sub(v.B,v.A),(x-v.A[0])/(v.B[0]-v.A[0]))), hit=(v,i)=>atX(v,run('ng5',K,v)[i?'x2':'x1']);
  const sane=v=>{ if(Math.abs(v.B[0]-v.A[0])<8||Math.abs(v.B[2]-v.A[2])<8) return false; const m=run('ng5',K,v); return m.x1>0&&m.x2>0&&m.x1-m.x2>8; };
  const name=['левая','правая'];
  for(const i of [0,1]){ const N=K+(i+1);
    T.push(fixed('right','Угол между n′ и касательной t′ на π₁ (для точки K, которая '+(i?'правее':'левее')+')','perp-plosk',['A','B'],v=>{ const m=run('ng5',N,v); return m.n1+m.ut; },'Касательная t — горизонталь касательной плоскости, а прямой угол с горизонталью на π₁ виден всегда.'));
    if(type==='cyl') T.push(fixed('rad','Радиус горизонтального сечения цилиндра на высоте точки K ('+name[i]+')','prinadl',['A','B'],v=>{ const q=hit(v,i), z=q[2]; return dist(xy(q),[100-.55*z,90-.5*z]); },'Точка K остаётся на поверхности, а у этого цилиндра все горизонтальные сечения — одинаковые окружности.'));
    else T.push({k:'rad', q:'Радиус параллели, на которой лежит '+name[i]+' точка K', topic:'prinadl', pts:['A','B'], axes:[0,1,2], val:v=>type==='ogive'?run('ng5','pov',v)[i?'rq':'rp']:50*(130-hit(v,i)[2])/120,
      why:(v,w,k,c)=>'Точка K переехала '+word(c,'ниже','выше')+', а эта поверхность '+word(c,'книзу шире.','кверху уже.')}); }
  if(type==='cyl') for(const i of [0,1]) T.push(fixed('l'+i,'Угол между прямой l'+PR[i]+' (она ∥ оси цилиндра) и осью x','prinadl',['A','B'],v=>acuteX(VIEW[i]([-55,-50,100])),'Прямая l параллельна образующим, а цилиндр не трогали — двигают только прямую AB.'));
  if(type!=='ogive'){ const z0=type==='cone'?10:0, mark=v=>{ const t=(z0-v.A[2])/(v.B[2]-v.A[2]); return add(v.A,mul(sub(v.B,v.A),t)); };
    for(const [m,o] of [['A','B'],['B','A']]) T.push({k:'trace', q:'Расстояние на плане от '+o+'′ до точки прямой AB на уровне основания (через неё идёт след)', topic:'prinadl', pts:[m], axes:[2], val:v=>dist(xy(v[o]),xy(mark(v))),
      why:(v,w,k,c)=>c==='same'?'Точка '+o+' сама на уровне основания, и прямая по-прежнему проходит через неё.'
        :'От '+o+' до уровня основания по высоте столько же, а прямая стала '+word(c,'положе — по плану до этой точки дальше.','круче — по плану до этой точки ближе.')});
    T.push({k:'pq', q:'Хорда P′Q′ (её след вспомогательной плоскости отсекает от окружности основания)', topic:'posrednik', pts:['A','B'], axes:[0,1,2], val:v=>run('ng5',K,v).PQ,
      why:(v,w,k,c)=>'След прошёл '+word(c,'ближе к центру окружности — хорда длиннее.','дальше от центра окружности — хорда короче.')}); }
  T.push(segment('A','B'), shadow('A','B',0), shadow('A','B',1), slope('A','B',0), slope('A','B',1));
  const keep=(v,w)=>{ const z0=type==='cone'?10:0; return (v.A[2]-v.B[2])*(w.A[2]-w.B[2])>0&&(v.A[2]-z0)*(w.A[2]-z0)>=0&&(v.B[2]-z0)*(w.B[2]-z0)>=0; };
  return {v:v0,T,sane,keep}; }

const SETS={ng1,ng2,ng3,ng5};
const inside=w=>Object.values(w).every(p=>!Array.isArray(p)||p.every(x=>x>=0&&x<=220));

/* вопрос из шаблона и сдвига, либо null — тогда такого вопроса не задаём */
function probe(S,t,p,k,d){ const v=S.v, at=x=>{ const w=set(v,p,k,x); return inside(w)&&S.sane(w)&&S.keep(v,w)?w:null; };
  const w=at(d), half=at(d/2); if(!w||!half) return null; const a=t.val(v), b=t.val(w), m=t.val(half); if(![a,b,m].every(Number.isFinite)) return null;
  let c; if(Math.abs(b-a)<ZERO){ if(Math.abs(m-a)>=ZERO) return null; const back=at(-d)||at(d/3); if(!back||Math.abs(t.val(back)-a)>=ZERO) return null; c='same'; }
  else { if(Math.abs(b-a)<MIN||(m-a)*(b-a)<=0) return null; c=b>a?'up':'down'; }
  const why=t.why(v,w,k,c,p); return why?{t,p,k,d,c,why}:null; }

/* все годные вопросы варианта: [шаблон → его сдвиги] */
const CACHE=new Map();
function pool(dz,n){ const key=dz+':'+n; if(CACHE.has(key)) return CACHE.get(key); const S=SETS[dz](n); let out=null;
  if(S&&S.sane(S.v)){ out=[]; S.T.forEach((t,ti)=>{ const L={up:[],down:[],same:[]}; for(const p of t.pts) for(const k of t.axes) for(const D of DELTA) for(const d of [D,-D]){ const x=probe(S,t,p,k,d); if(x) L[x.c].push(x); }
      for(const c in L) if(L[c].length) out.push({ti,k:t.k,gen:!!t.gen,c,L:L[c]}); }); }
  CACHE.set(key,out); return out; }

const ok=(dz,n)=>Object.prototype.hasOwnProperty.call(SETS,dz)&&Number.isInteger(n)&&n>=1&&n<=30;
function plan(dz,n,seed){ n=+n; if(!ok(dz,n)) return null; const P=pool(dz,n); if(!P) return null;
  let i=0; const rnd=m=>parseInt(h(seed,dz,n,i++).slice(0,8),16)%m, pick=L=>L[rnd(L.length)], got=[];
  const free=g=>!got.some(x=>x.k===g.k), simple=()=>got.some(x=>x.gen);
  const take=c=>{ let L=P.filter(g=>free(g)&&(!c||g.c===c)&&!g.gen); if(!L.length&&!simple()) L=P.filter(g=>free(g)&&(!c||g.c===c)); if(!L.length) return false;
    /* сначала — что спрашиваем, потом — каким сдвигом: иначе вопросы с большим числом сдвигов вытеснят остальные */
    const key=pick([...new Set(L.map(g=>g.k))]), g=pick(L.filter(x=>x.k===key)); got.push({k:g.k,gen:g.gen,q:pick(g.L)}); return true; };
  take('same'); const first=rnd(2); take(first?'up':'down'); if(!take(first?'down':'up')) take();
  while(got.length<COUNT&&take());
  if(got.length<COUNT) return null;
  for(let a=got.length-1;a>0;a--){ const b=rnd(a+1); [got[a],got[b]]=[got[b],got[a]]; }
  return got.map((x,j)=>{ const q=x.q, options=Object.keys(LABEL).map(c=>({c, id:h(seed,dz,n,'o',j,c).slice(0,8), label:LABEL[c]})).sort((a,b)=>a.id<b.id?-1:1);
    return {id:h(seed,dz,n,'q',j).slice(0,8), text:said(q.p,q.k,q.d)+' '+q.t.q+'…', options, answer:options.find(o=>o.c===q.c).id, why:q.why, topic:q.t.topic, move:{point:q.p,axis:q.k,delta:q.d}, key:x.k, c:q.c}; }); }

function make(dz,n,seed){ const P=plan(dz,n,seed); return P?{items:P.map(q=>({id:q.id, text:q.text, options:q.options.map(o=>({id:o.id,label:o.label}))}))}:null; }
function check(dz,n,seed,answers){ const P=plan(dz,n,seed); if(!P) return null; const a=answers||{}, got=(q,j)=>Array.isArray(a)?a[j]:a[q.id];
  return {right:P.map((q,j)=>got(q,j)===q.answer), why:P.map(q=>q.why), topic:P.map(q=>q.topic)}; }

module.exports={make,check,plan,pool,MIN};
