/* Пробный РК3 (09.12): билет повторяет раскладку типов задач кафедры (GEN.TICKA — задача А, GEN.TICKV — способ и поверхности В).
   Каждый тип собирается, у каждого шага есть подробное объяснение, разборы разных типов не повторяют друг друга,
   новые поверхности (наклонный цилиндр, тор с осью ⟂ π₂) решены верно численно. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const GEN=require('../lib/rk3/gen');
const uniq=a=>[...new Set(a.map(x=>x.join(':')))].map(k=>k.split(':'));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

test('пробный РК3 · каждый тип задачи А собирается, шаги с объяснениями',()=>{ const bad=[];
  for(const [t,k] of uniq(GEN.TICKA)) for(let s=1;s<=5;s++){ const q=GEN.make(t,s*11+3,false,k); if(!q){ bad.push(t+':'+k+' #'+s+' — нет'); continue; }
    if(!(q.ans>0)) bad.push(t+':'+k+' — нет числового ответа');
    q.steps.forEach((st,i)=>{ if(!st.t||!st.x||!st.x.goal||!st.x.how||!st.x.how.length) bad.push(t+':'+k+' шаг '+(i+1)+' без объяснения'); }); }
  assert.deepEqual(bad,[]); });

test('пробный РК3 · каждый способ и пара поверхностей В собирается вместе с Б',()=>{ const bad=[];
  for(const p of uniq(GEN.TICKV)) for(let s=1;s<=3;s++){ const r=GEN.sheet2(s*17+5,p); if(!r){ bad.push(p.join(':')+' #'+s); continue; }
    [r.qb,r.qv].forEach(q=>q.steps.forEach((st,i)=>{ if(!st.t||!st.x||!st.x.goal) bad.push(p.join(':')+' '+q.type+' шаг '+(i+1)+' без объяснения'); })); }
  assert.deepEqual(bad,[]); });

test('пробный РК3 · 40 билетов: три задачи, новые типы встречаются',()=>{ const kinds=new Set();
  for(let s=1;s<=40;s++){ const qs=GEN.ticket(s); assert.equal(qs.length,3,'билет '+s); assert.deepEqual(qs.map(q=>q.L),['А','Б','В']); qs.forEach(q=>kinds.add(q.type+':'+q.kind)); }
  assert.ok(kinds.size>=15,'разнообразие типов: '+kinds.size); });

test('пробный РК3 · разборы разных типов не одинаковые',()=>{ const first=new Map();
  for(const [t,k] of uniq(GEN.TICKA)){ const q=GEN.make(t,7,false,k); const key=q.steps.map(s=>s.t.slice(0,60)).join('|'); first.set(t+':'+k,key); }
  const vals=[...first.values()]; assert.equal(new Set(vals).size,vals.length,'есть типы А с одинаковым разбором');
  const lead=new Map(); for(const p of uniq(GEN.TICKV)){ const r=GEN.sheet2(29,p); lead.set(p.join(':'),r.qv.steps[0].t.slice(0,50)); }
  assert.ok(new Set(lead.values()).size>=8,'первые шаги задач В слишком похожи'); });

test('наклонный цилиндр · касательная плоскость содержит образующую и касательную к основанию; точки прямой — на поверхности',()=>{
  for(let s=1;s<=12;s++){ const r=GEN.sheet2(s*7,['lsurf','ocyl']); assert.ok(r); const q=r.qb, S=q.surf, A=q.A, w=S.w;
    const B=[A[0]-w[0]*(A[2]-S.Q[2]),A[1],S.Q[2]], g=[A[0]-B[0],A[1]-B[1],A[2]-B[2]], t=[-(B[1]-S.Q[1]),B[0]-S.Q[0],0];
    assert.ok(Math.abs(S.f(A))<1e-6); assert.ok(Math.abs(dot(q.n,g))/Math.hypot(...g)<1e-3,'n ⟂ образующей'); assert.ok(Math.abs(dot(q.n,t))/Math.hypot(...t)<1e-3,'n ⟂ касательной');
    r.qv.pts.forEach(p=>assert.ok(Math.abs(S.f(p))<1e-4)); } });

test('тор с осью ⟂ π₂ · точки прямой лежат на торе и на прямой',()=>{
  for(let s=1;s<=8;s++){ const q=GEN.make('lsurf',s*5,false,'torY'); assert.ok(q); const [P1,P2]=q.line, u=[P2[0]-P1[0],P2[1]-P1[1],P2[2]-P1[2]];
    q.pts.forEach(p=>{ assert.ok(Math.abs(q.surf.f(p))<1e-3); const w=[p[0]-P1[0],p[1]-P1[1],p[2]-P1[2]], c=[w[1]*u[2]-w[2]*u[1],w[2]*u[0]-w[0]*u[2],w[0]*u[1]-w[1]*u[0]]; assert.ok(Math.hypot(...c)/Math.hypot(...u)<1e-3); }); } });

test('отношения в условиях А совпадают с ответом',()=>{
  const r34=GEN.make('fig',3,false,'rhomb34'), rs=GEN.make('fig',3,false,'rhombS'), pk=GEN.make('fig',3,false,'parK'), ib=GEN.make('apex',3,false,'isoB');
  const d=r34.meta.d, m=r34.ans; assert.ok(Math.abs(Math.sqrt(m*m-d*d)/d-.75)<1e-6,'ромб 3 : 4');
  assert.ok(Math.abs(rs.ans-2*Math.sqrt(rs.ans*rs.ans-rs.meta.d*rs.meta.d))<1e-6,'ромб: диагональ = стороне');
  assert.ok(Math.abs(pk.ans/pk.meta.d-pk.k)<1e-6,'прямоугольник: отношение сторон');
  assert.ok(Math.abs(ib.ans/ib.meta.h-ib.k)<1e-6,'основание = k·высота'); });

test('пробный РК3 · всё, что текст шага называет (O′, C″, 1″…), подписано на чертеже',()=>{ const strip=s=>String(s||'').replace(/<[^>]+>/g,''), bad=[];
  const chk=(q,nm)=>{ const labs=new Set(), add=L=>(L||[]).forEach(x=>{ if(x.l) labs.add(strip(x.l).replace(/\s/g,'')); }); add(q.given);
    q.steps.forEach((s,k)=>{ add(s.it); if(!s.it||!s.it.length) bad.push(nm+' шаг '+(k+1)+': ничего не рисует');
      (strip(s.t).match(/(?<![A-Za-zА-Яа-я])[A-ZА-Я0-9][₀-₉0-9]?[′″‴]/g)||[]).forEach(tk=>{ if(!labs.has(tk)) bad.push(nm+' шаг '+(k+1)+': «'+tk+'»'); }); }); };
  for(const [t,k] of uniq(GEN.TICKA)) for(let s=1;s<=4;s++) chk(GEN.make(t,s,false,k),t+':'+k+' #'+s);
  for(const p of uniq(GEN.TICKV)) for(let s=1;s<=3;s++){ const r=GEN.sheet2(s*3+1,p); chk(r.qb,'Б '+p.join(':')+' #'+s); chk(r.qv,'В '+p.join(':')+' #'+s); }
  assert.deepEqual([...new Set(bad)].slice(0,10),[]); });
