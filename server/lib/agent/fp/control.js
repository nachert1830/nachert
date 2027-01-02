/* Контрольные замеры листа для преподавателя: 1–3 места, куда приложить линейку или транспортир, чтобы решить, смотреть ли лист подробно.
     sheet(dz, variants) → [{variant, items:[{task,title,what,value,unit,tol,finds}], caught, total, share}] или null (нет чисел: ДЗ 4, инж. графика).
   Набор выбирается расчётом по «отпечаткам» (ng*.js): из величин задачи берётся тройка, которая выводит за допуск больше всего известных ошибок.
   Это верные числа ответов: только на сервере, только преподавателю (lib/teacher). Готовых таблиц с ними в репозитории не заводить. */
'use strict';
const SETS={ng1:require('./ng1'),ng2:require('./ng2'),ng3:require('./ng3'),ng5:require('./ng5')};
const TOL={'мм':1.5,'°':2}, MAX=3, MIN_MM=5, FAR=300;
const has=dz=>Object.prototype.hasOwnProperty.call(SETS,dz);

/* что берём в замеры: «задача.величина» → [название, где и чем мерить]. Чего здесь нет, в набор не попадает —
   в том числе всё, что зависит от выбора студента: радиус вращения и ось A′T′ (ДЗ 3), нормаль (ДЗ 5: точку K для неё выбирает сам студент) */
const MAIN='на проекции, где MN наклонена к оси x';
const FIG={h:['Высота AK, натуральная','Линейкой: гипотенуза AK₀ треугольника на проекции высоты.'], AKp:['Проекция высоты AK','Линейкой '+MAIN+': сам отрезок AK.'], BC2:['BC на второй проекции','Линейкой от B до C на проекции, где MN ∥ оси x.']};
const DZ1={
  tri:Object.assign({a:['Сторона BC','Линейкой от B до C '+MAIN+'.']},FIG),
  par:Object.assign({KB:['Отрезок KB','Линейкой по прямой MN от K до B, '+MAIN+'.']},FIG),
  trap:Object.assign({KC:['Отрезок KC','Линейкой по прямой MN от K до C, '+MAIN+'.']},FIG),
  vys:{al:['α высоты AK (с π₁)','Транспортиром: угол α из ответа к пункту о высоте, в треугольнике на A′K′.'], be:['β высоты AK (с π₂)','Транспортиром: угол β из ответа к пункту о высоте, в треугольнике на A″K″.'],
    c1:['Катет треугольника на A′K′','Линейкой: катет, отложенный перпендикулярно A′K′.'], c2:['Катет треугольника на A″K″','Линейкой: катет, отложенный перпендикулярно A″K″.']},
  pl:{al:['α плоскости (с π₁)','Транспортиром: угол α из ответа к пункту о плоскости фигуры.'], be:['β плоскости (с π₂)','Транспортиром: угол β из ответа к пункту о плоскости фигуры.'],
    kq:['Линия ската KQ','Транспортиром: острый угол между KQ и осью x на проекции, где MN ∥ оси x.']}};
const XO=p=>['x точки '+p,'Линейкой вдоль оси x: от O до линии связи точки '+p+'.'];
const R12={r1:['Ребро на π₁: A′A₁′','Линейкой от A′ до A₁′.'], r2:['Ребро на π₂: A″A₁″','Линейкой от A″ до A₁″.'], u1:['Угол n′ с осью x','Транспортиром на π₁: острый угол перпендикуляра n′ с осью x.'], u2:['Угол n″ с осью x','Транспортиром на π₂: острый угол перпендикуляра n″ с осью x.']};
const MU={uh:['Угол h′ плоскости μ','Транспортиром на π₁: острый угол горизонтали плоскости μ с осью x.'], uf:['Угол f″ плоскости μ','Транспортиром на π₂: острый угол фронтали плоскости μ с осью x.']};
const DZ2={
  ver:{xS:XO('S'), AN1:['Высота на π₁: проекция перпендикуляра','Линейкой на π₁: отрезок перпендикуляра, на котором отложена высота.'], AN2:['Высота на π₂: проекция перпендикуляра','Линейкой на π₂: отрезок перпендикуляра, на котором отложена высота.'], u1:R12.u1},
  osn:Object.assign({xA:XO('A')},MU), rebro:R12, bk:Object.assign({xB:XO('B')},MU),
  gran:{a:['Ребро куба','Линейкой: натуральная величина AB (гипотенуза).'], AD1:['Проекция A′D′','Линейкой на π₁ от A′ до D′.'], AKn:['Натуральная величина AK','Линейкой: гипотенуза треугольника на AK.'], xB:XO('B')},
  kub:R12};
const DZ3={
  a:{H:['а) Высота пирамиды','Линейкой на π₄: перпендикуляр из S₄ на прямую основания.'], SA4:['а) Отрезок S₄A₄','Линейкой на π₄ от S₄ до A₄.'], alpha:['а) Наклон основания к оси x₁₄','Транспортиром на π₄: острый угол прямой A₄B₄C₄ с осью x₁₄.']},
  b:{dih:['б) Угол между гранями','Транспортиром на π₅: угол C₅A₅S₅.'], CA5:['б) Отрезок C₅A₅','Линейкой на π₅ от A₅ до C₅.'], SA5:['б) Отрезок S₅A₅','Линейкой на π₅ от A₅ до S₅.']},
  c:{AB:['в) Сторона AB, истинная','Линейкой на повёрнутом основании от A до B.'], BC:['в) Сторона BC, истинная','Линейкой на повёрнутом основании от B до C.'], CA:['в) Сторона CA, истинная','Линейкой на повёрнутом основании от C до A.']},
  d:{phi:['г) Угол SA с основанием','Транспортиром: построенный угол φ из ответа.'], AS0:['г) Ребро SA после вращения','Линейкой от A′ до повёрнутой точки S₁′.']}};
const K12={x1:['x точки K, которая левее','Линейкой вдоль оси x: от O до левой точки пересечения.'], x2:['x точки K, которая правее','Линейкой вдоль оси x: от O до правой точки пересечения.']};
const TRACE=Object.assign({PQ:['Отрезок P′Q′','Линейкой на π₁: между точками следа на окружности основания.'], us:['Угол следа с осью x','Транспортиром на π₁: острый угол следа вспомогательной плоскости с осью x.']},K12);
const DZ5={kon:TRACE, cil:TRACE, pov:Object.assign({rp:['Радиус параллели левой K','Линейкой на π₁: радиус окружности, на которой лежит левая K.'], rq:['Радиус параллели правой K','Линейкой на π₁: радиус окружности, на которой лежит правая K.']},K12)};
const WHAT={ng1:DZ1,ng2:DZ2,ng3:DZ3,ng5:DZ5};

/* коды, которые считаются в задаче. ДЗ 5: нормаль строят в одной из точек — две задачи считаем одной, а ошибки самой точки K уже есть в пересечении */
function known(S,tasks){ const out=[], seen=new Set();
  for(const t of tasks){ const norm=S.id==='ng5'&&/[12]$/.test(t), g=norm?t.slice(0,-1)+'n':t, base=norm?S.TASKS[t.slice(0,-1)].errs:null, E=S.TASKS[t].errs;
    for(const c in E) if(E[c].num!==false&&!(base&&base[c])&&!seen.has(g+':'+c)){ seen.add(g+':'+c); out.push({task:t, code:c, w:E[c].w||1}); } }
  return out; }
/* другой верный выбор («@…» в also): замер верного листа от него меняться не должен */
const freeFlags=T=>[...new Set(Object.values(T.errs).map(e=>e.also).filter(a=>a&&a[0]==='@'))];
/* насколько каждая форма ошибки уходит от напечатанного числа, в допусках: ловится, только если уходят все */
function away(T,v,code,id,ok,tol){ const also=T.errs[code].also, forms=[new Set([code])]; if(also) forms.push(new Set([code,also]));
  return Math.min(...forms.map(e=>Math.abs(T.run(v,e).m[id]-ok)/tol)); }

function candidates(S,dz,v,tasks,errs){ const out=[], twin=new Set();
  for(const t of tasks){ const T=S.TASKS[t], W=WHAT[dz][t]; if(!W) continue; const m=T.run(v,new Set()).m, alt=freeFlags(T).map(f=>T.run(v,new Set([f])).m);
    for(const f of T.vals){ const w=W[f.id], ok=m[f.id], tol=TOL[f.unit]; if(!w||!Number.isFinite(ok)||ok>=FAR||f.unit==='мм'&&ok<MIN_MM) continue;
      if(alt.some(a=>!(Math.abs(a[f.id]-ok)<=.1))) continue;
      const value=Math.round(ok*10)/10, key=w[0]+'|'+value; if(twin.has(key)) continue; twin.add(key);   /* тот же отрезок листа в двух задачах */
      const hit=new Map(); errs.forEach((e,i)=>{ if(e.task!==t) return; const d=away(T,v,e.code,f.id,value,tol); if(d>1) hit.set(i,Math.min(d,3)); });
      if(hit.size) out.push({task:t, id:f.id, title:w[0], what:w[1], value, unit:f.unit, tol, hit}); } }
  return out; }

/* перебор всех наборов до трёх величин: больше ошибок → чаще встречающиеся → короче набор → с большим запасом */
function best(C,errs){ let top=null;
  const score=set=>{ const got=new Map(); for(const c of set) for(const [i,d] of c.hit) got.set(i,Math.max(d,got.get(i)||0)); let w=0, room=0; for(const [i,d] of got){ w+=errs[i].w; room+=d; } return {set, got, s:[got.size,w,-set.length,room]}; };
  const more=(a,b)=>{ for(let i=0;i<a.length;i++) if(Math.abs(a[i]-b[i])>1e-9) return a[i]>b[i]; return false; };
  const walk=(from,set)=>{ for(let i=from;i<C.length;i++){ const next=set.concat(C[i]), x=score(next); if(!top||more(x.s,top.s)) top=x; if(next.length<MAX) walk(i+1,next); } };
  walk(0,[]); return top; }

const CACHE=new Map();
function one(dz,n){ const key=dz+':'+n; if(CACHE.has(key)) return CACHE.get(key); const S=SETS[dz], v=S.given(n); if(!v) return null;
  const tasks=S.tasksOf?S.tasksOf(n):Object.keys(S.TASKS), errs=known(S,tasks), top=best(candidates(S,dz,v,tasks,errs),errs), set=top?top.set:[];
  const items=set.map(c=>({task:c.task, id:c.id, title:c.title, what:c.what, value:c.value, unit:c.unit, tol:c.tol, finds:[...c.hit.keys()].map(i=>errs[i].code)}));
  const caught=top?top.got.size:0, out={variant:n, items, caught, total:errs.length, share:errs.length?caught/errs.length:0};
  CACHE.set(key,out); return out; }

function sheet(dz,variants){ if(!has(dz)) return null; return (variants||[]).map(n=>one(dz,+n)).filter(Boolean).map(r=>Object.assign({},r,{items:r.items.map(x=>Object.assign({},x,{finds:x.finds.slice()}))})); }
module.exports={sheet, known, TOL, N:30, DZ:Object.keys(SETS)};
