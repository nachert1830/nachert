/* Сэндвич (S1): объекты чертежа задачи из данных ядра (rk3/gen → C.q). Подписи — поле l элементов чертежа: условие (q.given) и шаги (q.steps[j].it);
   элемент шага с k: 'res' — построен на этом шаге (результат), иначе — вспомогательный. Ответ задачи сюда не попадает. */
'use strict';
const F=require('./form');
const KIND={pt:'pt', seg:'line', circ:'circ'};
const memo=new Map();
/* index(C) → {items:[{key, l, pr, kind, step (−1 — условие), res}], keys:[...], n} */
function index(C){ const q=C&&C.q; if(!q) return {items:[], keys:[], n:0}; const mk=q.type+'|'+q.seed+'|'+(q.kind||'');
  if(memo.has(mk)) return memo.get(mk); const items=[];
  const add=(x,step)=>{ if(!x||!x.l||!KIND[x.t]) return; const {key,pr}=F.keyOf(x.l); if(!key) return; items.push({key, l:String(x.l), pr, kind:KIND[x.t], step, res:x.k==='res'}); };
  (q.given||[]).forEach(x=>add(x,-1)); (q.steps||[]).forEach((s,j)=>(s.it||[]).forEach(x=>add(x,j)));
  const r={items, keys:[...new Set(items.map(x=>x.key))], n:(q.steps||[]).length};
  if(memo.size>500) memo.clear(); memo.set(mk,r); return r; }
/* подписи, видимые студенту на шаге k: условие и шаги 0..k */
const visible=(C,k)=>index(C).items.filter(x=>x.step<=k);
/* шаги, где объект с ключом key строится: сначала шаги с результатом (res), по порядку; затем вспомогательные; pr — проекция, если названа */
function stepsOf(C,key,pr){ const I=index(C).items.filter(x=>x.key===key), P=pr?I.filter(x=>x.pr===pr):I, L=P.length?P:I;
  const st=L.filter(x=>x.step>=0), res=[...new Set(st.filter(x=>x.res).map(x=>x.step))], aux=[...new Set(st.map(x=>x.step))].filter(j=>res.indexOf(j)<0);
  return {steps:res.concat(aux), given:L.some(x=>x.step<0), known:I.length>0}; }
/* подписи шага j (для подсветки ui.hl) */
const labelsOf=(C,j)=>index(C).items.filter(x=>x.step===j).map(x=>x.l).filter((x,i,a)=>a.indexOf(x)===i);

module.exports={index, visible, stepsOf, labelsOf};
