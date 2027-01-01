/* «Отпечаток ошибки» (lib/agent/fp) для ДЗ 1, 2 и 5: ядро против ответов сайта, описания ошибок, судья.
   Отчёт о качестве: node server/test/agent-fp-ng125.test.js --report [ng1|ng2|ng5] [подробно] */
'use strict';
const assert=require('node:assert/strict');
const J=require('../lib/agent/fp'), B=require('../lib/agent/fp/book'), PK=require('../lib/tutor/pack');
const DZ=['ng1','ng2','ng5'].filter(d=>J.has(d)), num=s=>+s.replace(/−/g,'-').replace(',','.'), tol=f=>f.unit==='°'?2.25:1.5;

/* имитация: шум линейки, судья просит замеры по одному */
function sim(dz,rep){ let sd=7; const rnd=()=>{ sd=(sd*1103515245+12345)&0x7fffffff; return sd/0x7fffffff; }, gs=()=>Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(6.283185*rnd()), S=J.SETS[dz];
  const go=(t,v,m)=>{ const T=S.TASKS[t], all={}, x={}; T.vals.forEach(f=>all[f.id]=Math.min(400,Math.max(0,m[f.id]+gs()*(f.unit==='°'?1.5:1)))); J.fields(dz,t).forEach(f=>x[f.id]=all[f.id]);
    for(let i=0;i<5;i++){ const r=J.judge({dz,task:t,given:v,values:x}); if(r.kind!=='ask') return Object.assign(r,{n:Object.keys(x).length}); x[r.field.id]=all[r.field.id]; } return {kind:'loop'}; };
  const zero=()=>({right:0,rightN:0,hit:0,wrong:0,miss:0,idk:0,n:0,asked:0,flat:0}), R=zero(), by={}, add=(k,f)=>{ f(R); f(by[k]||(by[k]=zero())); };
  for(let n=1;n<=S.N;n++) for(const t of J.tasksOf(dz,n)){ const T=S.TASKS[t], v=S.given(n), ok=T.run(v).m; for(let r=0;r<rep*4;r++){ const a=go(t,v,ok).kind==='ok'; add(t,o=>{ o.rightN++; if(a) o.right++; }); }
    for(const c in T.errs){ const m=T.run(v,new Set([c])).m; if(T.vals.every(f=>Math.abs(m[f.id]-ok[f.id])<tol(f))){ add(t,o=>o.flat++); add(t+' '+c,o=>o.flat++); continue; }   /* ошибка в этом варианте не меняет чисел */
      for(let r=0;r<rep;r++){ const a=go(t,v,m), k=a.kind==='guess'?(a.code===c?'hit':'wrong'):a.kind==='pick'&&a.options.some(o=>o.code===c)?'hit':a.kind==='ok'?'miss':'idk'; if(a.kind==='loop') R.loop=1; for(const q of [t,t+' '+c]) (by[q]||(by[q]=zero())).n++, by[q][k]++, by[q].asked+=a.n; R.n++; R[k]++; R.asked+=a.n; } } }
  return Object.assign(R,{by}); }

if(process.argv.includes('--report')){ const p=(a,b)=>b?(100*a/b).toFixed(1)+' %':'—', line=(k,R)=>console.log(k.padEnd(18),'верный принят',p(R.right,R.rightN),'| найдена',p(R.hit,R.n),'| чужая',p(R.wrong,R.n),'| не узнал',p(R.idk,R.n),'| пропущена',p(R.miss,R.n),'| замеров',(R.asked/(R.n||1)).toFixed(1),'| вариантов без разницы',R.flat), one=DZ.filter(d=>process.argv.includes(d));
  for(const d of one.length?one:DZ){ const R=sim(d,6); line(d,R); for(const k in R.by) if(process.argv.includes('подробно')||!k.includes(' ')) line('  '+k,R.by[k]); } return; }

const test=require('node:test'), near=(x,y,w)=>assert.ok(Math.abs(x-y)<=.06,w+': '+x+' и '+y), run=(dz,t,n,e)=>J.SETS[dz].TASKS[t].run(J.SETS[dz].given(n),e&&new Set(e)).m;

test('ДЗ 1: верные числа ядра — те же, что в ответах, во всех 30 вариантах',()=>{ for(let n=1;n<=30;n++){ const V=PK.variant('ng1',n), a=V.answer, w='вариант '+n, t=V.type, m=run('ng1',t,n), g=run('ng1','vys',n), p=run('ng1','pl',n), A=J.SETS.ng1.given(n);
  near(m.h,num(/h = ([\d,]+)/.exec(a)[1]),w+' высота'); if(t==='tri') near(m.a,num(/a = ([\d,]+)/.exec(a)[1]),w+' сторона');
  const q=/Высота AK: α = ([\d,]+).*?β = ([\d,]+)/.exec(a), r=/Плоскость .*?α = ([\d,]+).*?β = ([\d,]+)/.exec(a); near(g.al,num(q[1]),w+' α высоты'); near(g.be,num(q[2]),w+' β высоты'); near(p.al,num(r[1]),w+' α плоскости'); near(p.be,num(r[2]),w+' β плоскости');
  /* вершины в ответе округлены до 0,1 мм — отрезки между ними сходятся до 0,15 */
  const P=k=>k==='A'?A.A:new RegExp(k+'\\((−?[\\d,]+); (−?[\\d,]+); (−?[\\d,]+)\\)').exec(a).slice(1).map(num), fr=A.M[1]===A.N[1], O=x=>[x[0],x[fr?1:2]], d=(x,y)=>Math.hypot(...x.map((c,i)=>c-y[i]));
  assert.ok(Math.abs(m.BC2-d(O(P('B')),O(P('C'))))<.15,w+' BC2'); const K=/K\((−?[\d,]+); (−?[\d,]+); (−?[\d,]+)\)/.exec(V.steps[1].more).slice(1).map(num); if(m.KB!=null) assert.ok(Math.abs(m.KB-d(P('B'),K))<.15,w+' KB'); if(m.KC!=null) assert.ok(Math.abs(m.KC-d(P('C'),K))<.15,w+' KC'); } });

test('ДЗ 2: верные числа ядра — те же, что в ответах и шагах, во всех 30 вариантах',()=>{ for(let n=1;n<=30;n++){ const V=PK.variant('ng2',n), v=J.SETS.ng2.given(n), w='вариант '+n, P=k=>new RegExp('(?:^|[^A-Z])'+k+'\\((−?[\\d,]+); (−?[\\d,]+); (−?[\\d,]+)\\)').exec(V.answer).slice(1).map(num), d1=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]), d2=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]), part=(x,y,q)=>assert.ok(Math.abs(x-y)<.15,w+' '+q+': '+x+' и '+y);   /* отрезки — между округлёнными точками */
  if(V.type==='2a'){ const m=run('ng2','ver',n), N=V.steps[0].points.find(p=>p.n==='N'), q=[N.x,N.y,N.z]; near(m.xS,P('S')[0],w+' S'); part(m.AN1,d1(v.A,q),'A′N′'); part(m.AN2,d2(v.A,q),'A″N″'); }
  if(V.type==='2b'){ const m=run('ng2','osn',n), r=run('ng2','rebro',n), A=P('A'), A1=P('A₁'); near(m.xA,A[0],w+' A'); part(r.r1,d1(A,A1),'A′A₁′'); part(r.r2,d2(A,A1),'A″A₁″'); }
  if(V.type==='2c'){ const m=run('ng2','gran',n), r=run('ng2','kub',n), A1=P('A₁'); near(m.a,num(/a = ([\d,]+)/.exec(V.answer)[1]),w+' ребро'); near(m.xB,P('B')[0],w+' B'); near(run('ng2','bk',n).xB,P('B')[0],w+' B'); part(m.AKn,Math.hypot(...v.K.map((c,i)=>c-v.A[i])),'AK'); part(m.AD1,d1(v.A,P('D')),'A′D′'); part(r.r1,d1(v.A,A1),'A′A₁′'); part(r.r2,d2(v.A,A1),'A″A₁″'); } } });

test('ДЗ 5: точки пересечения — те же, что в ответах; нормаль — по градиенту поверхности и по шагам, во всех 30 вариантах',()=>{ const F={cone:p=>Math.hypot(p[0]-90,p[1]-60)-50*(130-p[2])/120, cyl:p=>Math.hypot(p[0]-100+.55*p[2],p[1]-90+.5*p[2])-35, ogive:p=>Math.hypot(Math.hypot(p[0]-70,p[1]-70)+60,p[2])-120}, key={cone:'kon',cyl:'cil',ogive:'pov'}, toX=(x,y)=>{ const g=Math.abs(Math.atan2(y,x)*180/Math.PI); return Math.min(g,180-g); };
  for(let n=1;n<=30;n++){ const V=PK.variant('ng5',n), w='вариант '+n, t=key[V.type], v=J.SETS.ng5.given(n), m=run('ng5',t,n), K=[...V.answer.matchAll(/K[₁₂]\((−?[\d,]+); (−?[\d,]+); (−?[\d,]+)\)/g)].map(r=>r.slice(1).map(num)); near(m.x1,K[0][0],w+' K₁'); near(m.x2,K[1][0],w+' K₂');
    const N=[1,2].map(i=>{ const q=run('ng5',t+i,n), x=m['x'+i], s=(x-v.A[0])/(v.B[0]-v.A[0]), k=v.A.map((c,j)=>c+s*(v.B[j]-c)), g=k.map((_,j)=>{ const a=k.slice(), b=k.slice(); a[j]+=1e-4; b[j]-=1e-4; return F[V.type](a)-F[V.type](b); }); assert.ok(Math.abs(F[V.type](k))<1e-3,w+' K на поверхности'); near(q.n1,toX(g[0],g[1]),w+' n′ '+i); near(q.n2,toX(g[0],g[2]),w+' n″ '+i); return q; });
    const txt=V.steps.map(x=>x.more).join(' '), z=/n₀ = \((−?[\d,]+); (−?[\d,]+); (−?[\d,]+)\)/.exec(txt), C=/C\((−?[\d,]+); (−?[\d,]+); 0\)/.exec(V.answer);   /* в шагах нормаль — в одной из точек, округлена до сотых */
    if(z){ const g=z.slice(1).map(num); assert.ok(N.some(q=>Math.abs(q.n1-toX(g[0],g[1]))<1&&Math.abs(q.n2-toX(g[0],g[2]))<1),w+' n₀'); } else { const c=C.slice(1).map(num); assert.ok(K.some((k,i)=>Math.abs(N[i].kc-Math.hypot(k[0]-c[0],k[1]-c[1]))<.15&&Math.abs(N[i].n2-toX(k[0]-c[0],k[2]))<.15),w+' C'); } } });

test('ошибки описаны: шаг есть в пакете, тема известна, без чисел ответа; числа конечны; задача есть не в каждом варианте',()=>{ const KG=require('../lib/agent/kg');
  for(const dz of DZ){ const S=J.SETS[dz], seen=new Set(); for(let n=1;n<=S.N;n++){ const ts=J.tasksOf(dz,n), steps=PK.variant(dz,n).steps.length; assert.ok(ts.length,dz+' '+n); for(const t of ts){ seen.add(t); const T=S.TASKS[t], v=S.given(n); assert.ok(Object.keys(T.errs).length>=6,t);
      for(const c in T.errs){ const e=T.errs[c], w=dz+' '+t+' '+c; assert.ok(e.step>=1&&e.step<=steps,w+' шаг'); for(const al of [[c],e.also?[c,e.also]:[c]]) for(const k of T.vals){ const x=T.run(v,new Set(al)).m[k.id]; assert.ok(isFinite(x)&&x>=0&&x<=400,w+' '+n+' '+k.id+' '+x); } } } }
    for(const t in S.TASKS){ assert.ok(seen.has(t),dz+' '+t+' нигде не встречается'); for(const c in S.TASKS[t].errs){ const e=S.TASKS[t].errs[c], w=dz+' '+t+' '+c; assert.ok(B.known(e.topic),w+' тема'); assert.ok(e.did&&e.fix&&/^[a-zа-яё«n]/i.test(e.did)&&!/\d{2,}[,.]?\d*\s*(мм|°)/.test((e.did+e.fix).replace(/(90|60)°/g,'')),w); if(e.kg) assert.ok(KG.node(e.kg),e.kg); } } } });

test('задачи по типу варианта: чужой задачи у варианта нет; ДЗ 3 — без изменений',()=>{ assert.equal(J.judge({dz:'ng1',task:'par',variant:1,values:{h:80}}),null); assert.ok(J.judge({dz:'ng1',task:'tri',variant:1,values:{h:80}})); assert.deepEqual(J.tasksOf('ng3',5),['a','b','c','d']); assert.equal(J.fields('ng3','c').length,3); assert.equal(J.fields('ng3','a').length,1); assert.deepEqual(J.tasksOf('__proto__',1),[]); });

test('маршруты: задача проверяется по типу варианта, ответ — без служебных полей',async()=>{ const R=require('../lib/agent/route'), {serve}=require('./agent-e2e-harness'), {memoryStore}=require('../lib/store/memory'), H=await serve({store:memoryStore(), cfg:{agent:Object.assign(R.fromEnv({AGENT_V2:'1',AGENT_SHARE:'100',AGENT_HOLD:'0'}),{perHour:1e6,perDay:1e6})}});
  try{ const [s]=await H.enroll(1), P=b=>H.http(s,'POST','/api/agent/fp',b); for(const b of [{dz:'ng1',task:'par',n:1},{dz:'ng2',task:'kub',n:5},{dz:'ng5',task:'kon',n:30}]) assert.equal((await P({a:'start',...b})).status,400,JSON.stringify(b));
    for(const [dz,task,n,c] of [['ng1','tri',1,'h-proj'],['ng2','ver',1,'len-p1'],['ng5','kon',1,'k-front']]){ const q={dz,task,n}, values=run(dz,task,n,[c]), st=(await P({a:'start',...q})).data; assert.equal(st.fields.length,J.SETS[dz].TASKS[task].first); const j=(await P({a:'judge',...q,values})).data; assert.equal(j.code,c); assert.equal(j.p,undefined); assert.equal(j.kg,undefined); const y=(await P({a:'yes',...q,values,code:c,sure:false})).data; assert.equal(y.topic,J.SETS[dz].TASKS[task].errs[c].topic); } }finally{ await H.close(); } });

for(const dz of DZ) test(dz+': верный лист — «сошлось», ошибка узнаётся, чужая называется редко, чисел в ответе нет',()=>{ const R=sim(dz,1); assert.ok(!R.loop); assert.ok(R.right/R.rightN>.96,'верный '+R.right/R.rightN); assert.ok(R.hit/R.n>.84,'найдена '+R.hit/R.n); assert.ok(R.wrong/R.n<.035,'чужая '+R.wrong/R.n);
  const S=J.SETS[dz]; for(const n of [1,6,11,16,21,26]) for(const t of J.tasksOf(dz,n)){ const T=S.TASKS[t], ok=run(dz,t,n); for(const c in T.errs){ const s=JSON.stringify(Object.assign({},J.judge({dz,task:t,variant:n,values:run(dz,t,n,[c]),last:true}),{p:0})); for(const k in ok) assert.ok(!s.includes(ok[k].toFixed(1))&&!s.includes(ok[k].toFixed(1).replace('.',',')),t+' '+c+': число в ответе'); } } });
