/* Пропорции чертежей РК3 (05.12, жалоба автора: тема perp, шаг 2 — прямая условия через весь лист, построения в углу).
   gen.js → fitLines: прямые условия обрезаны по области построений всех шагов + небольшой выход.
   Проверяем на 11 темах × 40 задач:
   1) доля площади чертежа, занятая построениями (рамка точек, поверхностей и построений ÷ рамка всего чертежа):
      в каждой задаче ≥ 0,5, медиана темы ≥ 0,7 (до правки у perp медиана 0,36, худшая 0,22);
   2) ничего не обрезано: каждая точка чертежа, лежащая на прямой условия, — на её видимом отрезке;
   3) концы a″ и a′ — на одной линии связи; подпись прямой — на отрезке; 3D-точки концов совпадают с проекциями. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const GEN=require('../lib/rk3/gen');
const N=+process.env.RK3_SEEDS||40, S=3.2;
function pts(it){ const o=[], P=p=>{ if(p&&isFinite(p[0])&&isFinite(p[1])) o.push(p); };
  switch(it.t){ case 'pt': P(it.at); break; case 'circ': P([it.c[0]-it.r,it.c[1]-it.r]); P([it.c[0]+it.r,it.c[1]+it.r]); break;
    case 'ell': { const R=Math.max(it.rx,it.ry); P([it.c[0]-R,it.c[1]-R]); P([it.c[0]+R,it.c[1]+R]); break; }
    case 'poly': case 'curve': case 'hatch': (it.p||[]).forEach(P); break;
    default: P(it.a); P(it.b); P(it.at); if(it.t!=='sq') P(it.c); }
  return o; }
const box=ps=>ps.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[1e9,1e9,-1e9,-1e9]);
const area=b=>Math.max(1,b[2]-b[0])*Math.max(1,b[3]-b[1]);
const isLine=it=>it.t==='seg'&&it.lat;
function share(q){ const all=[], core=[];
  q.given.forEach(it=>{ const p=pts(it); all.push(...p); if(!isLine(it)&&it.t!=='conn'&&!it.nodot) core.push(...p); });
  q.steps.forEach(s=>s.it.forEach(it=>{ const p=pts(it); all.push(...p); if(it.t!=='conn'&&!it.nodot) core.push(...p); }));
  return area(box(core))/area(box(all)); }
const proj=(p,pl)=>pl===2?[-p[0]*S,-p[2]*S]:[-p[0]*S,p[1]*S];
const d2=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

for(const T of GEN.TOPICS) test('РК3 · '+T.id+': чертёж без пустот, ничего не обрезано',()=>{ const r=[], bad=[];
  for(let i=1;i<=N;i++){ const seed=i*37+11, q=GEN.make(T.id,seed,i%3===0); assert.ok(q,'нет задачи '+T.id+' '+seed);
    const k=share(q); r.push(k); if(k<.5) bad.push(seed+': доля построений '+k.toFixed(2));
    const L=q.given.filter(isLine), on=[];
    q.given.concat(...q.steps.map(s=>s.it)).forEach(it=>{ if(it.t==='pt'&&!it.nodot) on.push(it.at); });
    L.forEach(it=>{ const d=[it.b[0]-it.a[0],it.b[1]-it.a[1]], L2=d[0]*d[0]+d[1]*d[1];
      if(Math.sqrt(L2)<10*S) bad.push(seed+': '+it.l+' короче 10 мм');
      /* точка на прямой (в пределах 0,3 мм) — на видимом отрезке */
      on.forEach(p=>{ const t=((p[0]-it.a[0])*d[0]+(p[1]-it.a[1])*d[1])/L2, f=[it.a[0]+d[0]*t,it.a[1]+d[1]*t];
        if(d2(f,p)<1&&(t<-1e-3||t>1+1e-3)) bad.push(seed+': точка ['+p.map(v=>v.toFixed(0))+'] на '+it.l+' за концом прямой (t = '+t.toFixed(2)+')'); });
      const t=((it.lat[0]-it.a[0])*d[0]+(it.lat[1]-it.a[1])*d[1])/L2; if(t<0||t>1) bad.push(seed+': подпись '+it.l+' не на прямой');
      if(it.a._3&&d2(proj(it.a._3,it.a._pl),it.a)>.01) bad.push(seed+': 3D-конец '+it.l+' не совпадает с проекцией'); });
    /* метка Σ″ (Σ″ = a″) — у конца a″, а не посреди чертежа */
    const ends2=L.filter(it=>it.a._pl===2).flatMap(it=>[it.a,it.b]);
    q.steps.forEach(s=>s.it.forEach(it=>{ if(it.t==='pt'&&it.nodot&&it.l==='Σ″'&&ends2.length&&Math.min(...ends2.map(e=>d2(e,it.at)))>20) bad.push(seed+': Σ″ далеко от конца a″'); }));
    /* a″ и a′ — концы на одной линии связи */
    const by={}; L.forEach(it=>{ const n=String(it.l||'').replace(/[″′]/g,''); (by[n]=by[n]||[]).push(it); });
    Object.entries(by).forEach(([n,G])=>{ if(G.length===2){ const xs=G.map(it=>[it.a[0],it.b[0]].sort((a,b)=>a-b));
      if(Math.abs(xs[0][0]-xs[1][0])>.05||Math.abs(xs[0][1]-xs[1][1])>.05) bad.push(seed+': концы '+n+'″ и '+n+'′ не на одной линии связи'); } }); }
  r.sort((a,b)=>a-b); const med=r[r.length>>1];
  assert.ok(med>=.7,T.id+': медиана доли построений '+med.toFixed(2));
  assert.deepEqual(bad.slice(0,8),[]); });
