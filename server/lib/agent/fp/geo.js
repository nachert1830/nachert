/* Отпечаток ошибки: общая геометрия (векторы любой размерности). Без зависимостей. */
'use strict';
const sub=(a,b)=>a.map((x,i)=>x-b[i]), add=(a,b)=>a.map((x,i)=>x+b[i]), mul=(a,k)=>a.map(x=>x*k), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const len=a=>Math.hypot(...a), dist=(a,b)=>len(sub(a,b)), un=a=>{ const l=len(a); return l<1e-9?a.map((x,i)=>i?0:1):mul(a,1/l); };
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], rot=v=>[-v[1],v[0]];
const DEG=x=>x*180/Math.PI, ang=(a,b)=>{ const l=len(a)*len(b); return l<1e-9?0:DEG(Math.acos(Math.max(-1,Math.min(1,dot(a,b)/l)))); };
const xy=p=>[p[0],p[1]], xz=p=>[p[0],p[2]], yz=p=>[p[1],p[2]];
/* расстояние от точки до прямой на плоскости; основание перпендикуляра; пересечение прямых p+t·u и q+s·v (null — параллельны) */
const foot=(p,a,b)=>{ const d=sub(b,a), l=dot(d,d); return l<1e-9?a:add(a,mul(d,dot(sub(p,a),d)/l)); }, toLine=(p,a,b)=>dist(p,foot(p,a,b));
const meet=(p,u,q,v)=>{ const k=u[0]*v[1]-u[1]*v[0]; if(Math.abs(k)<1e-9) return null; const w=sub(q,p); return add(p,mul(u,(w[0]*v[1]-w[1]*v[0])/k)); };
module.exports={sub,add,mul,dot,len,dist,un,cross,rot,DEG,ang,xy,xz,yz,foot,toLine,meet};
