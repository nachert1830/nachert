/* Проверка итога построения по задаче ядра (gen.js → make): у 11 тем РК3 нет числового ответа, но есть точная геометрия.
   build(q, o) → true | false | null (null — проверить нечем: тема без геометрии или o не по форме).
   o — объекты, снятые с листа студента (мм, оси ядра: x, y — с π₁, z — с π₂):
     касательная плоскость (tsph, tcone, ttor, tocyl): {n:[x,y,z]} — нормаль, или {h:[dx,dy], f:[dx,dz]} — направления h′ на π₁ и f″ на π₂;
       точка касания A дана в условии — проверяется только наклон: угол ≤ ANG.
     точки пересечения прямой с поверхностью (lsurf, lsx без кривой — q.pts): {pts:[[x,y,z],…]} — все точки ядра, каждая в допуске q.tol,
       лишних нет.
     линия пересечения поверхностей (proj, pl, csph, esph, monge, lsx — q.tr): {pts:[…]} — ≥ MIN точек, каждая на кривой ядра (≤ q.tol),
       разнесены (≥ GAP мм), на каждой ветви ≥ 2 (на малой петле — ≥ 1). Видимость, полнота и характерные точки этим не проверяются.
   Чистая функция: ни сети, ни времени. */
'use strict';
const ANG=3, MIN=5, GAP=4, MAXP=60;
const fin=a=>Array.isArray(a)&&a.every(Number.isFinite);
const sub=(a,b)=>a.map((x,i)=>x-b[i]), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), len=a=>Math.sqrt(dot(a,a));
/* угол между прямыми (без знака), градусы */
function ang(a,b){ const la=len(a), lb=len(b); if(!(la>1e-9&&lb>1e-9)) return null; return Math.acos(Math.min(1,Math.abs(dot(a,b))/(la*lb)))*180/Math.PI; }
/* расстояние от точки до ломаной (3D); разрывы (не числа) пропускаются */
function toPoly(p,P){ let m=Infinity;
  for(let i=0;i+1<P.length;i++){ const a=P[i], b=P[i+1]; if(!fin(a)||!fin(b)) continue; const d=sub(b,a), L=dot(d,d);
    const t=L>0?Math.max(0,Math.min(1,dot(sub(p,a),d)/L)):0; m=Math.min(m,len(sub(p,a.map((x,j)=>x+d[j]*t)))); }
  if(P.length===1&&fin(P[0])) m=len(sub(p,P[0])); return m; }
function pts(o,dim){ const a=o&&o.pts; if(!Array.isArray(a)||!a.length||a.length>MAXP) return null; return a.every(p=>fin(p)&&p.length===dim)?a:null; }

function plane(q,o){ if(!fin(q.n)) return null;
  if(fin(o.n)&&o.n.length===3){ const g=ang(o.n,q.n); return g==null?null:g<=ANG; }
  if(fin(o.h)&&o.h.length===2&&fin(o.f)&&o.f.length===2&&fin(q.h)&&fin(q.f)){
    const gh=ang(o.h,[q.h[0],q.h[1]]), gf=ang(o.f,[q.f[0],q.f[2]]); return gh==null||gf==null?null:gh<=ANG&&gf<=ANG; }
  return null; }
function points(q,o){ const P=pts(o,3), tol=+q.tol>0?+q.tol:2; if(!P) return null; const K=q.pts.filter(fin); if(!K.length) return null;
  if(P.length!==K.length) return false; const used=new Set();
  return K.every(k=>{ let j=-1, m=Infinity; P.forEach((p,i)=>{ const d=len(sub(p,k)); if(!used.has(i)&&d<m){ m=d; j=i; } }); if(j<0||m>tol) return false; used.add(j); return true; }); }
function curve(q,o){ const P=pts(o,3), tol=+q.tol>0?+q.tol:2, B=q.tr.filter(b=>Array.isArray(b)&&b.some(fin)); if(!P||!B.length) return null;
  /* на ветви — ≥ 2 точки; на малой петле (короче 4·GAP: две разнесённые точки на ней не поставить) — ≥ 1 */
  const need=B.map(b=>{ let L=0; for(let i=1;i<b.length;i++) if(fin(b[i])&&fin(b[i-1])) L+=len(sub(b[i],b[i-1])); return L<4*GAP?1:2; });
  if(P.length<Math.max(MIN,need.reduce((a,x)=>a+x,0))) return false;
  for(let i=0;i<P.length;i++) for(let j=i+1;j<P.length;j++) if(len(sub(P[i],P[j]))<GAP) return false;
  const near=P.map(p=>B.map(b=>toPoly(p,b)));
  if(!near.every(d=>Math.min.apply(null,d)<=tol)) return false;
  return B.every((b,k)=>near.filter(d=>d[k]<=tol).length>=need[k]); }

/* что ядро умеет проверить у темы: 'plane' | 'points' | 'curve' | null */
function kind(q){ if(!q||Number.isFinite(+q.ans)) return null; if(fin(q.n)&&q.A) return 'plane'; if(Array.isArray(q.tr)&&q.tr.length) return 'curve';
  if(Array.isArray(q.pts)&&q.pts.length) return 'points'; return null; }
function build(q,o){ if(!o||typeof o!=='object') return null; const k=kind(q);
  return k==='plane'?plane(q,o):k==='curve'?curve(q,o):k==='points'?points(q,o):null; }

module.exports={build, kind, toPoly, ang, ANG, MIN, GAP, MAXP};
