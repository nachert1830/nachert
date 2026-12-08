/* ═══ Кластерный бутстреп разницы долей — для разборов волны 2, где единица не студент (docs/PREREG-2026-12-07.md §8) ═══
   V5 e12-explain — единица шаг, кластер студент (tools/lab/step-ab.js); V4 e14-first — единица эпизод, кластер аккаунт (tools/lab/tutor-ab.js).
   units: [{c: кластер, a: 1 — лечение | 0 — контроль, y: 0 | 1}]. Разница d = доля(a=1) − доля(a=0) по всем единицам.
   Бутстреп: B раз кластеры берутся с возвращением (все единицы кластера вместе), d* пересчитывается; ДИ — перцентили 2,5 % и 97,5 %;
   p — удвоенная доля d* по другую сторону нуля (не больше 1). Генератор — тот же LCG, что в lk/lib/ab.js (воспроизводимо по seed). */
'use strict';
const AB=require('../../lk/lib/ab.js');
function rng(seed){ let s=seed>>>0||1; return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296); }
function boot(units,o){ o=o||{}; const B=o.B||10000, r=rng(o.seed||1), by=new Map();
  for(const u of units){ let g=by.get(u.c); if(!g){ g=[0,0,0,0]; by.set(u.c,g); } g[u.a?2:0]++; g[u.a?3:1]+=u.y?1:0; }   /* n0, k0, n1, k1 по кластеру */
  const G=[...by.values()], sum=L=>L.reduce((s,g)=>{ s[0]+=g[0]; s[1]+=g[1]; s[2]+=g[2]; s[3]+=g[3]; return s; },[0,0,0,0]);
  const T=sum(G), out={n0:T[0],k0:T[1],n1:T[2],k1:T[3],clusters:G.length,p0:T[0]?T[1]/T[0]:null,p1:T[2]?T[3]/T[2]:null,d:null,lo:null,hi:null,p:null,B};
  if(!T[0]||!T[2]) return out; out.d=out.p1-out.p0;
  const D=[]; for(let b=0;b<B;b++){ let n0=0,k0=0,n1=0,k1=0; for(let i=0;i<G.length;i++){ const g=G[Math.floor(r()*G.length)]; n0+=g[0]; k0+=g[1]; n1+=g[2]; k1+=g[3]; }
    if(n0&&n1) D.push(k1/n1-k0/n0); }
  D.sort((a,b)=>a-b); const q=f=>D[Math.min(D.length-1,Math.max(0,Math.floor(f*D.length)))];
  out.lo=q(0.025); out.hi=q(0.975); const le=D.filter(x=>x<=0).length/D.length, ge=D.filter(x=>x>=0).length/D.length; out.p=Math.min(1,2*Math.min(le,ge));
  return out; }
/* чувствительность: одна единица на кластер (первая) — обычная разница долей, ДИ Ньюкомба, z-тест / Фишер */
function firstPer(units){ const seen=new Set(), L=[]; for(const u of units){ if(seen.has(u.c)) continue; seen.add(u.c); L.push(u); }
  const n1=L.filter(u=>u.a).length, k1=L.filter(u=>u.a&&u.y).length, n0=L.length-n1, k0=L.filter(u=>!u.a&&u.y).length;
  if(!n1||!n0) return {n0,k0,n1,k1,d:null,lo:null,hi:null,p:null};
  const D=AB.stat.newcombe(k1,n1,k0,n0), P=AB.stat.pBin(k1,n1,k0,n0); return {n0,k0,n1,k1,d:D.d,lo:D.lo,hi:D.hi,p:P.p,test:P.test}; }
function readRows(file){ const fs=require('fs'), raw=fs.readFileSync(file,'utf8').trim(); if(!raw) return []; if(raw[0]==='[') return JSON.parse(raw);
  return raw.split(/\r?\n/).filter(s=>s.trim()).map(s=>JSON.parse(s)); }
const pct=v=>v==null?'—':(Math.round(v*1000)/10).toFixed(1).replace('.',',')+' %';
const pp=v=>v==null?'—':((v>0?'+':'')+(Math.round(v*1000)/10).toFixed(1).replace('.',','));
const fp=v=>v==null?'—':v<0.001?'<0,001':v.toFixed(3).replace('.',',');
module.exports={rng,boot,firstPer,readRows,pct,pp,fp};
