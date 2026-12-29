/* Причина ошибки по числам: куда попала бы точка при типовой ошибке. Причину называем, только если подошла ровно одна («похоже»). Чисел в тексте нет.
   find(v, p, o) → {key, text} | null. v — что прислали (null — не прислано), p — верная точка; o: {tol, ig, refs: точки условия, near: соседние точки, centers: центры симметрии} */
'use strict';
const AXN=['x','y','z'];
const WHERE={x:'x — одна на обоих видах, вдоль оси', y:'y меряют на π₁ — от оси x до горизонтальной проекции', z:'z меряют на π₂ — от оси x до фронтальной проекции'};
const WHEREIG={x:'x — от вертикальной оси на главном виде', y:'y — это глубина: на виде сверху и слева, от оси симметрии', z:'z — это высота: на главном виде и слева'};
function find(v,p,o){ o=o||{}; const T=o.tol||2, W=o.ig?WHEREIG:WHERE, have=[0,1,2].filter(i=>v[i]!=null), B=have.filter(i=>Math.abs(p[i]-v[i])>T); if(!B.length) return null;
  const at=(a,b)=>Math.abs(a-b)<=T, far=(a,b)=>Math.abs(a-b)>2*T, H=new Map(), put=(key,text)=>{ if(!H.has(key)) H.set(key,{key,text}); }, one=B.length===1?B[0]:null;
  for(const [i,j] of [[1,2],[0,1],[0,2]]) if(v[i]!=null&&v[j]!=null&&far(p[i],p[j])&&at(p[i],v[j])&&at(p[j],v[i])&&B.every(b=>b===i||b===j)) put('swap'+i+j,'похоже, ты поменял местами '+AXN[i]+' и '+AXN[j]);
  if(one===1||one===2){ const i=one, j=3-i;
    if(far(p[i],p[j])&&at(v[i],p[j])) put('proj'+i,'похоже, перпендикуляр взят не на той проекции'+(o.ig?' (не с того вида)':'')+': '+W[AXN[i]]);
    if(!o.ig) for(const R of o.refs||[]){ const dj=p[j]-R[j], di=p[i]-R[i]; if(Math.abs(dj)>2*T&&far(Math.abs(di),Math.abs(dj))&&(at(v[i],R[i]+dj)||at(v[i],R[i]-dj))) put('delta'+i,'похоже, вместо Δ'+AXN[i]+' отложено Δ'+AXN[j]); } }
  if(one!=null){ const i=one, C=(o.ig&&i<2?[[0,0,0]]:[]).concat(o.centers||[]);
    for(const c of C) if(c[i]!=null&&far(v[i],p[i])&&at(v[i],2*c[i]-p[i])) put('mirror'+i,'похоже, ты отложил в другую сторону: точка получилась симметричной по '+AXN[i]);
    if((o.near||[]).some(q=>far(q[i],p[i])&&at(v[i],q[i]))) put('near'+i,'похоже, '+AXN[i]+' снят с соседней точки: проверь, по какой линии связи шёл');
    if(Math.abs(Math.abs(v[i]-p[i])-10)<=1) put('ruler'+i,'похоже на неверный отсчёт по линейке: перемерь '+AXN[i]+' от самого начала отсчёта и проверь, с какого деления начинал'); }
  /* длина на проекции вместо натуральной: точка на луче от точки условия, растянутая или сжатая во столько раз, во сколько искажает проекция */
  if(!o.ig&&have.length===3) for(const R of o.refs||[]){ const d=[0,1,2].map(i=>p[i]-R[i]), L=Math.hypot(...d); if(L<10) continue;
    for(const l of [Math.hypot(d[0],d[1]),Math.hypot(d[0],d[2])]) if(l>0.3*L&&L/l>1.03) for(const k of [l/L,L/l]){ const q=d.map((x,i)=>R[i]+x*k); if([0,1,2].every(i=>Math.abs(v[i]-q[i])<=T/2)) put('len','похоже, длина на проекции принята за натуральную: натуральную величину откладывают только там, где отрезок не искажён'); } }
  return H.size===1?[...H.values()][0]:null; }
/* причина по длине или углу: alts — [[ключ, значение при этой ошибке]]. Называем, только если число подошло ровно к одной и не к верному (vals) */
function pick(v,vals,alts,tol){ const hit=new Set(); for(const [k,x] of alts) if(Number.isFinite(x)&&x>0&&Math.abs(v-x)<=Math.min(tol,Math.max(0.6,0.08*x))&&!vals.some(a=>Math.abs(a-x)<=Math.min(1,tol))) hit.add(k); return hit.size===1?[...hit][0]:null; }
module.exports={find, pick, WHERE, WHEREIG, AXN};
