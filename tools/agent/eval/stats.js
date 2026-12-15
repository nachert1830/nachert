/* Статистика оценки: перцентильный бутстрэп по единицам (seed), парные разности, размер эффекта. Без зависимостей. */
'use strict';
function rng(seed){ let s=seed>>>0||1; return ()=>{ s=(s+0x6D2B79F5)>>>0; let t=s; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; }; }
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const sd=a=>{ if(a.length<2) return 0; const m=mean(a); return Math.sqrt(a.reduce((s,x)=>s+(x-m)*(x-m),0)/(a.length-1)); };
const quant=(s,q)=>{ const i=(s.length-1)*q, lo=Math.floor(i); return s[lo]+(s[Math.min(s.length-1,lo+1)]-s[lo])*(i-lo); };
const median=a=>a.length?quant(a.slice().sort((x,y)=>x-y),0.5):null;
const BOOT={B:4000, alpha:0.05, seed:20261215};
/* d — вектор значений по единицам (пары уже вычтены); ci среднего + размер эффекта d_z = mean/sd (парный Коэн), доля единиц с d>0 */
function boot(d,o){ o=Object.assign({},BOOT,o||{}); d=d.filter(x=>x!=null&&Number.isFinite(x)); const n=d.length; if(!n) return {n:0, mean:null, lo:null, hi:null, sd:null, dz:null, pos:null};
  const R=rng(o.seed), m=[]; for(let b=0;b<o.B;b++){ let s=0; for(let j=0;j<n;j++) s+=d[Math.floor(R()*n)]; m.push(s/n); } m.sort((x,y)=>x-y);
  const s=sd(d), mu=mean(d); return {n, mean:mu, lo:quant(m,o.alpha/2), hi:quant(m,1-o.alpha/2), sd:s, dz:s>0?mu/s:null, pos:d.filter(x=>x>0).length/n}; }
const sub=(a,b)=>a.map((x,i)=>x==null||b[i]==null?null:x-b[i]);
/* знак вывода по интервалу */
const sign=ci=>ci.n===0?'—':ci.lo>0?'+':ci.hi<0?'−':'0';
const f3=x=>x==null?'—':(x>=0?'+':'')+x.toFixed(3), g3=x=>x==null?'—':x.toFixed(3);
const fmtCI=c=>c.n?f3(c.mean)+' ['+f3(c.lo)+'; '+f3(c.hi)+']':'—';
module.exports={rng, mean, sd, median, quant, boot, sub, sign, f3, g3, fmtCI, BOOT};
