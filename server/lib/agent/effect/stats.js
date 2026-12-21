/* Учит ли Мармелад: статистика метрик эффекта. Единица анализа — УЧЕНИК (среднее по его наблюдениям), не попытка:
   иначе один усердный ученик входил бы в интервал десятком зависимых строк и ДИ был бы слишком узким (тот же урок, что в breakerNight).
     tq(p, df)        — квантиль t-распределения (Корниш — Фишер от нормального; ошибка < 1 % при df ≥ 2)
     mci(xs, a?)      — {n, m, lo, hi}: среднее и двусторонний ДИ (1 − a, по умолчанию 95 %) по t; n < 2 — без границ
     welch(a, b, a?)  — {d, lo, hi, n:[na, nb]}: разность средних a − b и ДИ Уэлча (df Саттертуэйта); нужно ≥ 2 в каждом плече
     paired(ds, a?)   — то же для парных разностей внутри ученика (РКИ по задаче) — это mci над разностями. */
'use strict';
const {normInv}=require('../safety/breaker');
const r4=x=>x==null||!isFinite(x)?null:+x.toFixed(4);

function tq(p,df){ const z=normInv(p); if(!(df>0)||df>1e7) return z; df=Math.max(1,df);
  const z3=z*z*z, z5=z3*z*z, z7=z5*z*z, z9=z7*z*z;
  return z+(z3+z)/4/df+(5*z5+16*z3+3*z)/96/df/df+(3*z7+19*z5+17*z3-15*z)/384/df**3+(79*z9+776*z7+1482*z5-1920*z3-945*z)/92160/df**4; }

const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length;
const vr=(xs,m)=>xs.length>1?xs.reduce((s,x)=>s+(x-m)*(x-m),0)/(xs.length-1):0;

function mci(xs,a){ a=a||0.05; const n=xs.length; if(!n) return {n:0, m:null, lo:null, hi:null};
  const m=mean(xs); if(n<2) return {n, m:r4(m), lo:null, hi:null};
  const h=tq(1-a/2,n-1)*Math.sqrt(vr(xs,m)/n); return {n, m:r4(m), lo:r4(m-h), hi:r4(m+h)}; }

function welch(A,B,a){ a=a||0.05; if(A.length<2||B.length<2) return null;
  const ma=mean(A), mb=mean(B), va=vr(A,ma)/A.length, vb=vr(B,mb)/B.length, se=Math.sqrt(va+vb), d=ma-mb;
  if(!(se>0)) return {d:r4(d), lo:r4(d), hi:r4(d), n:[A.length,B.length]};
  const df=(va+vb)**2/((va*va)/Math.max(1,A.length-1)+(vb*vb)/Math.max(1,B.length-1)), h=tq(1-a/2,df)*se;
  return {d:r4(d), lo:r4(d-h), hi:r4(d+h), n:[A.length,B.length]}; }

const paired=(ds,a)=>{ const c=mci(ds,a); return c.n<2?null:{d:c.m, lo:c.lo, hi:c.hi, n:[c.n]}; };

module.exports={tq, mci, welch, paired, mean, r4};
