/* РК3, задача В: красная линия пересечения поверхностей (09.12, жалоба «линия идёт кусками, местами штрихом»).
   Проверка независима от сборки линии в генераторе: своя нормаль (численный градиент f), своё продолжение концов.
   1. Ветви без разрывов: шаг между соседними точками ≤ 1,5 мм; открытый конец ветви — только там, где кривая уходит за край
      поверхности (продолжение конца на 1,5 мм выходит из in), а не обрыв посреди поверхности; два открытых конца не ближе 3 мм.
   2. На чертеже куски линии стыкуются без зазоров (конец куска — начало соседнего или конец ветви).
   3. Штрих — только у невидимой части: у штрихового куска точки на невидимой половине хотя бы одной поверхности; сплошной кусок —
      на видимых половинах обеих (или линия лежит на вырожденной проекции проецирующей поверхности). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const GEN=require('../lib/rk3/gen');
const d3=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]), d2=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const nrm=(s,p)=>{ const e=1e-4, g=[0,1,2].map(i=>{ const a=p.slice(), b=p.slice(); a[i]+=e; b[i]-=e; return (s.f(a)-s.f(b))/(2*e); }), l=Math.hypot(...g)||1; return g.map(x=>x/l); };
function tasks(){ const out=[];
  for(let s=1;s<=30;s++){ const qv=GEN.ticket(5000+s*37).find(q=>q.L==='В'); if(qv&&qv.tr) out.push(qv); }
  GEN.TICKV.filter(([ty])=>ty!=='lsurf').forEach(([ty,kind],i)=>{ const r=GEN.sheet2(9100+i*13,[ty,kind]); if(r&&r.qv.tr) out.push(r.qv); });
  return out; }
const TS=tasks();
const name=q=>q.type+'/'+q.kind+' #'+q.seed;

test('В: задач с линией пересечения достаточно, все типы на месте',()=>{
  assert.ok(TS.length>=45,'задач: '+TS.length);
  const kinds=new Set(TS.map(q=>q.type+'/'+q.kind)), need=GEN.TICKV.filter(([t])=>t!=='lsurf').map(([t,k])=>t+'/'+k);
  need.forEach(k=>assert.ok(kinds.has(k),'нет '+k)); });

test('В: ветви линии непрерывны, открытые концы — только на краю поверхности',()=>{
  TS.forEach(q=>{ const [A,B]=q.surfs, ends=[];
    q.tr.forEach((t,bi)=>{ const ps=t.closed?t.concat([t[0]]):t;
      for(let i=1;i<ps.length;i++) assert.ok(d3(ps[i-1],ps[i])<=1.5,name(q)+': разрыв '+d3(ps[i-1],ps[i]).toFixed(1)+' мм в ветви '+bi);
      if(t.closed) return; const n=t.length;
      [[t[0],t[Math.min(3,n-1)]],[t[n-1],t[Math.max(0,n-4)]]].forEach(([p,q0])=>{ const dd=d3(p,q0)||1, x=p.map((v,i)=>v+(v-q0[i])/dd*1.5);
        assert.ok(!(A.in(x)&&B.in(x)),name(q)+': ветвь '+bi+' обрывается посреди поверхности у ('+p.map(v=>v.toFixed(1))+')'); ends.push(p); }); });
    for(let i=0;i<ends.length;i++) for(let j=i+1;j<ends.length;j++) assert.ok(d3(ends[i],ends[j])>3,name(q)+': два конца рядом — несшитый зазор'); }); });

test('В: куски на чертеже стыкуются, штрих — только у невидимой части',()=>{
  TS.forEach(q=>{ const [A,B]=q.surfs, polys=[]; q.steps.forEach(s=>(s.it||[]).forEach(it=>{ if(it.t==='poly'&&/^resd?$/.test(it.k)&&it.p.length>1&&it.p[0]._3) polys.push(it); }));
    assert.ok(polys.length,name(q)+': нет линии на чертеже');
    const openEnds=[]; q.tr.forEach(t=>{ if(!t.closed) openEnds.push(t[0],t[t.length-1]); });
    polys.forEach(P=>{ const pl=P.p[0]._pl, all=polys.filter(o=>o.p[0]._pl===pl&&o!==P);
      [P.p[0],P.p[P.p.length-1]].forEach(e=>{ const ok=all.some(o=>d2(o.p[0],e)<.5||d2(o.p[o.p.length-1],e)<.5)||d2(P.p[0],P.p[P.p.length-1])<.5||openEnds.some(x=>d3(x,e._3)<.05)||P.close;
        assert.ok(ok,name(q)+': зазор у конца куска на π'+pl); });
      let vis=0, hid=0, deg=0; for(let i=1;i<P.p.length;i++){ const m=P.p[i-1]._3.map((x,k)=>(x+P.p[i]._3[k])/2), a=nrm(A,m)[pl===2?1:2], b=nrm(B,m)[pl===2?1:2];
        if(Math.abs(a)<.02||Math.abs(b)<.02) deg++; if(a>=-.02&&b>=-.02) vis++; else hid++; }
      const n=P.p.length-1;
      if(P.k==='resd') assert.ok(hid>0&&hid>=vis,name(q)+': штрих на видимой части (π'+pl+', видимых '+vis+' из '+n+')');
      else assert.ok(vis>=hid||deg>=n*.9,name(q)+': сплошная на невидимой части (π'+pl+', невидимых '+hid+' из '+n+')'); }); }); });
