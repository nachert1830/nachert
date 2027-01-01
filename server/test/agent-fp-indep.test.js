/* Независимый расчёт (tests/second/fp-ng1.json, fp-ng2.json — другой исполнитель, наш код не видел) против ядра отпечатков:
   верные величины ДЗ 1 и 2 совпадают на всех вариантах; верный лист не обвиняется; типичные ошибки дают те же числа. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const J=require('../lib/agent/fp'), P1=require('../../tests/second/fp-ng1.json'), P2=require('../../tests/second/fp-ng2.json');
const S1=J.SETS.ng1, S2=J.SETS.ng2, NO=new Set(), fig=n=>n<=10?'tri':n<=20?'par':'trap';
const alongEF=(g,x)=>{ const E=g.E, F=g.F, t=(x-E[0])/(F[0]-E[0]); return Math.abs(t)*Math.hypot(F[0]-E[0],F[1]-E[1]); };
const one=(n,e)=>{ const v=S1.given(n), T=S1.TASKS, f=T[fig(n)].run(v,e).m, h=T.vys.run(v,e).m, p=T.pl.run(v,e).m;
  return {a:{h:f.h,alpha:h.al,beta:h.be}, b:n<=10?{BC:f.a}:n<=20?{KB:f.KB}:{}, c:{plane1:p.al,plane2:p.be}}; };
const two=(n,e)=>{ const v=S2.given(n), T=S2.TASKS;
  if(n<=10){ const m=T.ver.run(v,e).m; return {a:{AN1:m.AN1,AN2:m.AN2,ES1:alongEF(v,m.xS)}}; }
  if(n<=20){ const o=T.osn.run(v,e).m, r=T.rebro.run(v,e).m; return {b:{EA1:alongEF(v,o.xA),AA1plan:r.r1,AA1front:r.r2}}; }
  const g=T.gran.run(v,e).m, k=T.kub.run(v,e).m; return {c:{AB:g.a,AD1:g.AD1,AA1front:k.r2}}; };
const near=(a,b,d)=>Math.abs(Math.min(400,a)-Math.min(400,b))<d;

test('ДЗ 1 и 2: верные величины совпали с независимым расчётом на 30 вариантах',()=>{ let n=0;
  for(const [P,f] of [[P1,one],[P2,two]]) for(let v=1;v<=30;v++) for(const g of Object.values(f(v,NO))) for(const k in g){ n++; assert.ok(near(g[k],P.ok[v][k],.01),v+' '+k+': '+g[k]+' ≠ '+P.ok[v][k]); }
  assert.equal(n,260); });

test('ДЗ 1 и 2: верный лист с округлением до 0,5 не обвиняется',()=>{ const r=o=>Object.fromEntries(Object.entries(o).map(([k,x])=>[k,Math.round(x*2)/2])); let n=0;
  const ask=(dz,v,t,o)=>{ n++; const j=J.judge({dz,task:t,variant:v,values:r(o)}); assert.ok(j.kind==='ok'||j.kind==='ask',dz+' '+v+' '+t+': '+(j.code||j.kind)); };
  for(let v=1;v<=30;v++){ const a=P1.ok[v], b=P2.ok[v], g=S2.given(v), x=d=>g.E[0]+(g.F[0]-g.E[0])*d/Math.hypot(g.F[0]-g.E[0],g.F[1]-g.E[1]);
    ask('ng1',v,fig(v),{h:a.h}); ask('ng1',v,'vys',{al:a.alpha,be:a.beta}); ask('ng1',v,'pl',{al:a.plane1,be:a.plane2});
    if(v<=10) ask('ng2',v,'ver',{xS:x(b.ES1),AN1:b.AN1,AN2:b.AN2}); else if(v<=20){ ask('ng2',v,'osn',{xA:x(b.EA1)}); ask('ng2',v,'rebro',{r1:b.AA1plan,r2:b.AA1front}); } else { ask('ng2',v,'gran',{a:b.AB,AD1:b.AD1}); ask('ng2',v,'kub',{r2:b.AA1front}); } }
  assert.equal(n,140); });

test('ДЗ 1 и 2: те же ошибки дают те же числа у обоих',()=>{
  const SAME=[[P1,one,{a_main:'h-proj',a_other:'h-proj2',a_sum:'h-sum',a_far:'compl',b_main:'h-proj',b_other:'h-proj2',b_delta:'h-dz',c_height:'as-height',c_level:'mn-ang',c_right:'sum90',c_normal:'compl'}],
    [P2,two,{a_ab1:'n-edge',a_ab2:'n-edge2',a_front:'len-p2',b_from_b:'k-end',b_plan:'one-h',b_front:'h-vert',b_length1:'len-p1',b_length2:'len-p2',c_plan:'one-h',c_plan_edge:'a-proj',c_front_edge:'a-proj2',c_ad1:'d-p1',c_ad2:'d-p2',c_aa2:'len-p2'}]];
  for(const [P,f,M] of SAME) for(const c in M){ const t=P.errors[c].task; for(const v in P.bad[c]){ const m=f(+v,new Set([M[c]]))[t], b=P.bad[c][v];
    for(const k in m) if(!(t==='a'&&P===P1&&(k==='h')!==/^a_(main|other|sum)$/.test(c))) assert.ok(near(m[k],b[k],.5),c+' → '+M[c]+', вариант '+v+', '+k+': '+m[k]+' ≠ '+b[k]); } } });
