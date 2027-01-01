/* «Проверь свой лист» по инженерной графике: вопросы по варианту (ig.js), темы (book-ig.js), короткие задачи (task-ig.js), маршрут без чисел. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const J=require('../lib/agent/fp/index'), L=require('../lib/agent/fp/look'), B=require('../lib/agent/fp/book'), T=require('../lib/agent/fp/task'), IG=require('../lib/agent/fp/ig'), X=require('../lib/agent/fp/task-ig'), TB=require('../lib/agent/fp/book-ig');
const KG=require('../lib/agent/kg');
const DZ=Object.keys(IG), SALT='a1b2c3', BAD=/NaN|undefined|Infinity|null/;
const each=f=>{ for(const dz of DZ) for(let n=1;n<=30;n++) for(const t of J.tasksOf(dz,n)) f(dz,n,t); };
const text=(dz,n)=>J.tasksOf(dz,n).flatMap(t=>J.task(dz,t,n).ask.map(q=>q.q)).join('\n');

test('в каждом варианте 2–5 задач, в каждой — от двух вопросов; шаг, тема и слова на месте', ()=>{
  const ids=new Set([...KG.graph().nodes].map(n=>n.id)); let N=0;
  for(const dz of DZ) for(let n=1;n<=30;n++){ const c=J.tasksOf(dz,n).length; assert.ok(c>=2&&c<=5,`${dz} в.${n}: задач ${c}`); }
  each((dz,n,t)=>{ N++; const D=J.task(dz,t,n), at=`${dz} в.${n} ${t}`; assert.ok(D.title&&D.ask.length>=2&&D.ask.length<=9,at); const codes=D.ask.flatMap(q=>Object.keys(q.errs)); assert.equal(new Set(codes).size,codes.length,at+': код дважды'); assert.deepEqual(codes.sort(),Object.keys(D.errs).sort(),at);
    for(const [c,e] of Object.entries(D.errs)){ assert.match(c,/^[a-z0-9-]{1,20}$/); assert.ok(Number.isInteger(e.step)&&e.step>=1,at+c); assert.ok(TB[e.topic]&&B.known(e.topic),at+c+e.topic); assert.ok(e.w>0&&e.did&&e.fix&&!/\.$/.test(e.did)&&/\.$/.test(e.fix),at+c); if(e.kg) assert.ok(ids.has(e.kg),e.kg); }
    if(dz!=='ig2'){ const S=require('../lib/tutor/'+dz+'.json').variants[n].steps.map(s=>s.k); for(const e of Object.values(D.errs)) assert.ok(S.includes(e.step),at); } });
  assert.ok(N>700); });

test('ответы: верный ведёт дальше, каждый неверный — к своей ошибке, «не помню» — без обвинений', ()=>{
  each((dz,n,t)=>{ const P=L.plan(dz,t,n,SALT); assert.equal(P.Q.length,P.T.ask.length);
    P.Q.forEach((q,i)=>{ const o=L.question(dz,t,n,SALT,i), at=`${dz} в.${n} ${t} №${i}`; assert.equal(new Set(o.options.map(x=>x.id)).size,o.options.length,at); assert.equal(q.L.filter(x=>!x.c).length,1,at);
      assert.ok(o.options.every(x=>o.kind==='pics'?x.svg&&!x.label:x.label&&x.label.length<62&&!x.svg),at); if(o.kind==='pics') assert.equal(new Set(o.options.map(x=>x.svg)).size,o.options.length,at+': рисунки одинаковые');
      for(const x of q.L){ const r=L.answer(dz,t,n,SALT,i,x.id,false); if(!x.c){ assert.equal(r.kind,i+1<P.Q.length?'next':'done',at); if(r.kind==='done'){ assert.equal(r.sure,false); assert.doesNotMatch(r.text,/впиши|числ/i); } } else { assert.equal(r.kind,'guess',at); assert.equal(r.code,x.c); assert.equal(r.step,P.T.errs[x.c].step); } }
      assert.match(L.answer(dz,t,n,SALT,i,'none',false).kind,/^(next|done)$/); }); }); });

test('спрашиваем только про то, что есть в варианте', ()=>{
  assert.match(text('ig3',1),/ребра жёсткости/); assert.doesNotMatch(text('ig3',17),/ребра жёсткости/);
  assert.ok(J.tasksOf('ig3',1).includes('step')); assert.ok(!J.tasksOf('ig3',12).includes('step'));
  assert.match(text('ig4',23),/вершину конуса/); assert.doesNotMatch(text('ig4',3),/конус|кругл/); assert.match(text('ig4',3),/на гранях/); assert.match(text('ig4',5),/вписан в окружность/); assert.doesNotMatch(text('ig4',1),/вписан в окружность/);
  assert.match(text('ig6',1),/полый/); assert.doesNotMatch(text('ig6',9),/полый/); assert.match(text('ig6',3),/Сквозь ближний/); assert.doesNotMatch(text('ig6',1),/Сквозь ближний/);
  assert.match(text('ig2',3),/Б–Б/); assert.doesNotMatch(text('ig2',4),/Б–Б/);
  for(const dz of DZ) for(let n=1;n<=30;n++) assert.doesNotMatch(text(dz,n),/резьб|фаск/i);
  assert.equal(J.task('ig3','step',12),null); assert.deepEqual(J.tasksOf('ig3',99),[]); });

test('мини-чертежи: без NaN, внутри 200×150, имена линий не выдают ответ', ()=>{ const seen=new Set();
  each((dz,n,t)=>J.task(dz,t,n).ask.forEach(q=>[q.right,...Object.values(q.errs)].forEach(o=>{ if(typeof o==='string'||seen.has(o.t)) return; seen.add(o.t); assert.doesNotMatch(o.svg,BAD,o.t); assert.match(o.svg,/viewBox="0 0 200 150"/); assert.doesNotMatch(o.svg,/data-/); inside(o.svg,200,150,o.t); })));
  assert.ok(seen.size>25); });
function inside(svg,w,h,at){ for(const m of svg.matchAll(/ d="([^"]+)"/g)) for(const p of m[1].matchAll(/(-?[\d.]+),(-?[\d.]+)/g)) assert.ok(+p[1]>=0&&+p[1]<=w&&+p[2]>=0&&+p[2]<=h,`${at}: линия за краем ${p[0]}`);
  for(const m of svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)" font-size="([\d.]+)"[^>]*>([^<]+)</g)){ const r=/rotate/.test(m[0])?m[3]/2:m[4].length*m[3]*.28; assert.ok(+m[1]-r>=-1&&+m[1]+r<=w+1&&+m[2]<=h&&+m[2]-m[3]*.7>=-1,`${at}: текст за краем «${m[4]}»`); } }

test('темы: 8–12, понятия есть в графе знаний, задачи видны через book.js и task.js', ()=>{
  const ids=new Set([...KG.graph().nodes].map(n=>n.id)), refs=KG.refs(), R=new Set(Array.isArray(refs)?refs.map(r=>r.ref||r):Object.keys(refs)); const t=Object.keys(TB); assert.ok(t.length>=8&&t.length<=12); assert.deepEqual(X.TOPICS.map(x=>x.id).sort(),[...t].sort());
  for(const k of t){ assert.ok(B.known(k)&&TB[k].title); TB[k].kc.forEach(c=>assert.ok(ids.has(c),c)); assert.ok(R.has(TB[k].ref),TB[k].ref); assert.deepEqual(T.make(k,7),X.make(k,7)); assert.ok(X.TOPICS.find(x=>x.id===k).kinds>=2); } });

/* ── короткие задачи ── */
for(const {id,kinds} of X.TOPICS) test('задача «'+id+'»: 200 зёрен — ровно один верный, чертёж целый, зёрна разные', ()=>{ const svg=new Set(), right=[];
  for(let s=0;s<200;s++){ const q=X.make(id,s), at=id+' '+s; assert.deepEqual(Object.keys(q),['topic','seed','text','svg','options','tap']); assert.deepEqual(q,X.make(id,s)); assert.doesNotMatch(q.svg+q.text,BAD,at); assert.doesNotMatch(q.svg,/data-n|data-p/); assert.ok(q.options.length>=3&&q.options.length<=4,at);
    const res=q.options.map(o=>X.check(id,s,o.id)); assert.equal(res.filter(r=>r.ok).length,1,at); res.forEach(r=>assert.ok(r.why&&!r.ok===!!r.miss,at)); right.push(q.options[res.findIndex(r=>r.ok)].id); assert.equal(X.check(id,s,'9').ok,false);
    const [,w,h]=q.svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/); assert.equal(+w,328); assert.ok(+h<330,at+' высота '+h); assert.equal((q.svg.match(/class="fo"/g)||[]).length,q.tap==='text'?0:q.options.length,at);
    for(const m of q.svg.matchAll(/class="fo-b" cx="([\d.]+)" cy="([\d.]+)"/g)) assert.ok(+m[1]>=10&&+m[1]<=318&&+m[2]>=10&&+m[2]<=+h-10,`${at}: номер за краем ${m[1]},${m[2]}`);
    const b=[...q.svg.matchAll(/class="fo-b" cx="([\d.]+)" cy="([\d.]+)"/g)].map(m=>[+m[1],+m[2]]); b.forEach((p,i)=>b.slice(i+1).forEach(r=>assert.ok(Math.hypot(p[0]-r[0],p[1]-r[1])>=19.5,at+': номера налезли')));
    if(!/<g transform/.test(q.svg)) inside(q.svg,328,+h,at); svg.add(q.svg); }
  assert.ok(svg.size>150,id+': разных чертежей '+svg.size); const c=['1','2','3','4'].map(k=>right.filter(x=>x===k).length); assert.ok(Math.max(...c)<120,id+': верный почти всегда на одном месте '+c); });

/* верный ответ пересчитываем по линиям самого чертежа, не веря генератору */
const geo=(id,s)=>{ const b=X._build(id,s), P=n=>{ const m=b.svg.match(new RegExp('<path d="([^"]+)" data-n="'+n+'"')); return m&&[...m[1].matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(p=>[+p[1],+p[2]]); }, C=n=>{ const m=b.svg.match(new RegExp('<circle cx="([^"]+)" cy="([^"]+)" r="([^"]+)" data-n="'+n+'"')); return m&&m.slice(1).map(Number); };
  const o=b.ops.find(o=>!o.miss), line=()=>o.m.match(/points="([^"]+)"/)[1].split(' ').map(p=>p.split(',').map(Number)), dot=()=>[+o.m.match(/cx="([^"]+)"/)[1],+o.m.match(/cy="([^"]+)"/)[1]]; return {b,P,C,o,line,dot}; };
const near=(a,b,at)=>assert.ok(Math.abs(a-b)<.6,`${at}: ${a} и ${b}`), loop=(id,k,f)=>{ const n=X.TOPICS.find(t=>t.id===id).kinds; for(let s=k;s<200;s+=n) f(geo(id,s),id+' '+s); };
test('верный ответ сходится с чертежом', ()=>{
  loop('ig-glubina',0,(g,at)=>near(g.line()[0][0]-g.P('La')[0][0],g.P('Th')[0][1]-g.P('Ta')[0][1],at));
  loop('ig-stupen',0,(g,at)=>{ const t=g.P('trace'), on=h=>t.slice(1).some((q,i)=>{ const p=t[i]; return Math.abs(p[1]-q[1])<.1&&Math.abs(h[1]-p[1])<.1&&h[0]>=p[0]&&h[0]<=q[0]; }); const off=[0,1,2,3].map(i=>g.C('h'+i)).filter(h=>!on(h)); assert.equal(off.length,1,at); near(off[0][0],g.dot()[0],at); });
  loop('ig-shtrih',0,(g,at)=>{ const H=[0,1,2].map(i=>g.C('h'+i)), inn=x=>H.some(h=>Math.abs(x-h[0])<h[2]); g.b.ops.forEach(o=>assert.equal(inn(+o.m.match(/cx="([^"]+)"/)[1]),!o.miss,at)); });
  loop('ig-volna',0,(g,at)=>{ const on=n=>{ const p=g.P(n); return !!p&&p.some(q=>Math.abs(q[0]-164)<.1); }; assert.ok(!(on('in')&&on('out')),at); assert.match(g.o.label,on('in')?/левее/:on('out')?/правее/:/По оси/,at); });
  loop('ig-oboznach',1,(g,at)=>{ const t=g.P('T'), off=Math.abs(g.P('plane')[0][1]-g.P('sym')[0][1])>1; assert.match(g.o.label,t.length>4?/не симметрична/:off?/не по оси/:/^Можно/,at); });
  loop('ig-vyrez',0,(g,at)=>{ const [A,Bp,Cp]=g.P('cone'), [p,q]=g.P('plane'), dx=q[0]-p[0], dy=q[1]-p[1], sl=Math.abs(dy/(dx||1e-9)), gen=(Bp[1]-A[1])/(Bp[0]-A[0]), dist=Math.abs(dx*(A[1]-p[1])-dy*(A[0]-p[0]))/Math.hypot(dx,dy); assert.match(g.o.label,dist<.5?/прямые/:Math.abs(dy)<.1?/Окружность/:Math.abs(sl-gen)<gen*.02?/Парабола/:sl<gen?/Эллипс/:/Гипербола/,at); });
  loop('ig-vyrez',1,(g,at)=>{ const [A,Bp]=g.P('cone'), K=g.P('K'), kx=(K[0][0]+K[1][0])/2, ky=(K[0][1]+K[1][1])/2, r=(Bp[0]-A[0])*(ky-A[1])/(Bp[1]-A[1]), c=g.C('base'), d=g.dot(); near(d[0],kx,at); near(Math.hypot(d[0]-c[0],d[1]-c[1]),r,at); assert.ok(d[1]>c[1]); });
  loop('ig-vyrez',2,(g,at)=>{ const c=g.P('chord'); near(g.line()[0][0]-g.P('La')[0][0],Math.abs(c[1][1]-c[0][1])/2,at); });
  loop('ig-shar',0,(g,at)=>{ const F=g.C('F'), T=g.C('T'), d=g.P('plane')[0][1]-F[1]; near(Math.hypot(g.line()[0][0]-T[0],g.line()[0][1]-T[1]),Math.sqrt(F[2]**2-d*d),at); });
  loop('ig-shar',1,(g,at)=>{ const c=g.C('C'), d=Math.abs(g.P('plane')[0][1]-c[1]); assert.match(g.o.label,d<c[2]?/две окружности/:/одна окружность/,at); });
  loop('ig-naklon',1,(g,at)=>{ near(g.line()[0][0],g.C('K')[0],at); }); });

/* ── маршрут ── */
test('маршрут: start без полей, judge — 400 словами, рассказ доводит до темы в пробелах, короткая задача решается', async()=>{
  const rows=new Map(), K=(t,k)=>t+JSON.stringify(k), clone=x=>x&&JSON.parse(JSON.stringify(x)), rec=[]; const store={get:async(t,k)=>clone(rows.get(K(t,{h:k.h,r:k.r}))||null), put:async(t,r,o)=>{ const k=K(t,{h:r.h,r:r.r}); if(o&&o.ifNotExists&&rows.has(k)) return false; rows.set(k,clone(r)); return true; }, update:async(t,k,p)=>{ const q=K(t,{h:k.h,r:k.r}); rows.set(q,Object.assign({},rows.get(q),clone(p))); return true; }};
  const A={}, fail=(s,m)=>{ throw Object.assign(new Error(m),{status:s}); }; require('../lib/agent/fp/route').register(A,{get:()=>({learner:{record:async e=>{ rec.push(e); }}}),fail,body:r=>r,json:(s,b)=>b,limit:async()=>{},now:()=>1e12,SID:/^[a-z0-9]+$/i,store}); const call=b=>A['POST /api/agent/fp'](b,{user:{id:'u1'}});
  const q={dz:'ig4',task:'k',n:10}; const s=await call({a:'start',...q}); assert.deepEqual(s.fields,[]); assert.equal(s.title,'Вырез K');
  for(const b of [{a:'judge',...q,values:{}},{a:'yes',...q,code:'k-ell',values:{}}]) await assert.rejects(call(b),e=>e.status===400&&/[а-я]{4}/i.test(e.message));
  await assert.rejects(call({a:'start',dz:'ig3',task:'step',n:12}),e=>e.status===400);
  const P=L.plan('ig4','k',10,'u1'), i=P.Q.findIndex(x=>x.L.some(o=>o.c==='k-ell')); let r=await call({a:'ask',...q,i:0}); for(let j=0;j<i;j++) r=await call({a:'tell',...q,i:j,pick:P.Q[j].L.find(o=>!o.c).id}); assert.equal(r.i,i);
  r=await call({a:'tell',...q,i,pick:P.Q[i].L.find(o=>o.c==='k-ell').id}); assert.equal(r.code,'k-ell'); const y=await call({a:'yes',via:'tell',...q,code:'k-ell',sure:true}); assert.equal(y.topic,'ig-vyrez'); assert.equal(y.step,r.step);
  await assert.rejects(call({a:'yes',via:'tell',...q,n:3,code:'k-ell'}),e=>e.status===400);
  const list=await A['GET /api/agent/fp']({}, {user:{id:'u1'}}); assert.equal(list.items[0].id,'ig-vyrez'); const t=await call({a:'task',topic:'ig-vyrez'}); assert.ok(t.svg&&t.options.length>2&&!('why' in t)); const seed=rows.get(K('ag_ix',{h:'fp|u1',r:'0'})).topics['ig-vyrez'].seed, ok=t.options.find(o=>T.check('ig-vyrez',seed,o.id).ok); const d=await call({a:'pick',topic:'ig-vyrez',pick:ok.id}); assert.equal(d.right,true); assert.equal(rec.at(-1).ref,'dz:ig4:ans'); });
