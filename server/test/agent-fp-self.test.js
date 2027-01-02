/* «А если подвинуть точку?» (server/lib/agent/fp/self.js). node --test server/test/agent-fp-self.test.js
   Верный ответ считаем заново своими формулами из пространственных координат: ни run() задач ДЗ, ни величины генератора здесь не используются. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const S=require('../lib/agent/fp/self.js'), J=require('../lib/agent/fp'), {TOPICS}=require('../lib/agent/fp/book');
const DZ=['ng1','ng2','ng3','ng5'], SEEDS=['u1','u2','u3','u4','u5','u6'];

/* ── своя геометрия ── */
const sub=(a,b)=>a.map((x,i)=>x-b[i]), add=(a,b)=>a.map((x,i)=>x+b[i]), mul=(a,k)=>a.map(x=>x*k), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), L=a=>Math.hypot(...a), D=(a,b)=>L(sub(a,b));
const X=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], DEG=180/Math.PI;
const view=(p,i)=>i?[p[0],p[2]]:[p[0],p[1]], drop=i=>i?1:2;
const offLine=(p,a,b)=>{ const d=sub(b,a); return D(p,add(a,mul(d,dot(sub(p,a),d)/dot(d,d)))); };
const normal=(A,B,C)=>X(sub(B,A),sub(C,A)), offPlane=(p,A,B,C)=>{ const n=normal(A,B,C); return Math.abs(dot(sub(p,A),n))/L(n); };
const acute=(x,y)=>Math.atan2(Math.abs(y),Math.abs(x))*DEG;
const onLine=(E,F,P,d)=>{ const u=sub(F,E); return add(E,mul(u,dot(sub(P,E),d)/dot(u,d))); };   /* точка EF в плоскости через P ⟂ d */
const slope=(a,b,i)=>Math.asin(Math.abs(a[drop(i)]-b[drop(i)])/D(a,b))*DEG, shadow=(a,b,i)=>D(view(a,i),view(b,i));

/* точки пересечения прямой AB с поверхностью ДЗ 5; левая — с большей x */
const R=z=>({cone:z>=10&&z<=130?50*(130-z)/120:-1, ogive:z>=0?Math.sqrt(Math.max(0,14400-z*z))-60:-1});
const AXIS={cone:[90,60],ogive:[70,70]};
function hits(v){ const at=t=>add(v.A,mul(sub(v.B,v.A),t)), f=t=>{ const p=at(t); return R(p[2])[v.type]-Math.hypot(p[0]-AXIS[v.type][0],p[1]-AXIS[v.type][1]); }, out=[];
  for(let t=-1,a=f(-1);t<2;t+=.004){ const b=f(t+.004); if(a<0!==b<0){ let l=t, r=t+.004; for(let i=0;i<50;i++){ const m=(l+r)/2; if(f(m)<0===a<0) l=m; else r=m; } out.push(at(l)); } a=b; }
  out.sort((p,q)=>q[0]-p[0]); return [out[0],out[out.length-1]]; }
/* хорда окружности основания, отсечённая плоскостью (нормаль n, точка P) на высоте z0 */
const chord=(n,P,z0,c,r)=>{ const d=Math.abs(n[0]*(c[0]-P[0])+n[1]*(c[1]-P[1])+n[2]*(z0-P[2]))/Math.hypot(n[0],n[1]); return d<r?2*Math.sqrt(r*r-d*d):0; };

function value(dz,n,key,v){ let m;
  const i=+(/[01]/.exec(key)||[0])[0];
  if((m=/^len(\w)(\w)$/.exec(key))) return D(v[m[1]],v[m[2]]);
  if((m=/^pr([01])(\w)(\w)$/.exec(key))) return shadow(v[m[2]],v[m[3]],+m[1]);
  if((m=/^ang([01])(\w)(\w)$/.exec(key))) return slope(v[m[2]],v[m[3]],+m[1]);
  if(dz==='ng1'){ const {A,M,N}=v, fr=Math.abs(M[1]-N[1])<1e-9, k=fr?1:2, P=fr?1:0, h=offLine(A,M,N), dk=Math.abs(A[k]-M[k]), type=J.tasksOf(dz,n)[0];
    const K=add(M,mul(sub(N,M),dot(sub(A,M),sub(N,M))/dot(sub(N,M),sub(N,M))));
    return {h, top:h, akp:shadow(A,K,P), leg:dk, plane:Math.asin(dk/h)*DEG, other:slope(A,K,1-P), side:type==='tri'?2*h/Math.sqrt(3):Math.sqrt((type==='par'?3600:14400)-h*h)}[key]; }
  if(dz==='ng2'){ const {A,B,C,K,E,F}=v, kind=J.tasksOf(dz,n)[0];
    if(kind==='ver'){ const nn=normal(A,B,C); if(key==='hgt'){ /* S на EF на том же расстоянии от ABC, что требует условие */ return 80; } return 80*shadow(nn,[0,0,0],i)/L(nn); }
    if(kind==='osn'){ const bc=sub(C,B), top=onLine(E,F,mul(add(B,C),.5),bc);
      if(key.startsWith('mu')) return acute(bc[i?2:1],bc[0]);
      if(key==='hgt') return 70; const nn=normal(top,B,C); return 70*shadow(nn,[0,0,0],i)/L(nn); }
    const top=onLine(E,F,A,sub(K,A)), ak=sub(K,A);
    if(key==='edge') return D(A,top); if(key.startsWith('ad')) return D(A,top)*shadow(A,K,i)/L(ak); if(key.startsWith('mu')) return acute(ak[i?2:1],ak[0]); }
  if(dz==='ng3'){ const {A,B,C,S:s}=v, nn=normal(A,B,C);
    if(key==='H') return offPlane(s,A,B,C); if(key==='x14') return acute(nn[0],nn[1]);
    if(key==='dih'){ const e=mul(sub(B,A),1/D(A,B)), perp=p=>{ const w=sub(p,A); return sub(w,mul(e,dot(w,e))); }, c=perp(C), d=perp(s); return Math.acos(dot(c,d)/L(c)/L(d))*DEG; } }
  if(dz==='ng5'){ const cyl=v.type==='cyl', cone=v.type==='cone', z0=cone?10:0;
    if(key==='right') return 90; if(/^l[01]$/.test(key)) return acute(i?-55:-55,i?100:-50);
    if(key==='rad') return 35;
    if(key==='pq'){ const nn=X(sub(v.B,v.A),cone?sub([90,60,130],v.A):[-55,-50,100]); return chord(nn,v.A,z0,cone?[90,60]:[100,90],cone?50:35); } }
  return null; }

/* величины, где важно, какая точка K или какой конец отрезка, — по тексту вопроса */
function asked(dz,n,q,v){ const t=q.text;
  if(dz==='ng5'&&q.key==='rad'&&v.type!=='cyl'){ const K=hits(v)[/правая/.test(t)?1:0]; return Math.hypot(K[0]-AXIS[v.type][0],K[1]-AXIS[v.type][1]); }
  if(dz==='ng5'&&q.key==='trace'){ const o=/от ([AB])′ до/.exec(t)[1], z0=v.type==='cone'?10:0, M=add(v.A,mul(sub(v.B,v.A),(z0-v.A[2])/(v.B[2]-v.A[2]))); return shadow(v[o],M,0); }
  if(dz==='ng3'&&q.key==='base'){ const s=/Сторона (\w)(\w)/.exec(t); return D(v[s[1]],v[s[2]]); }
  return value(dz,n,q.key,v); }

const moved=(v,m,d)=>{ const w=Object.assign({},v); w[m.point]=v[m.point].slice(); w[m.point][m.axis]+=d; return w; };
const every=fn=>{ for(const dz of DZ) for(let n=1;n<=30;n++) for(const seed of SEEDS) fn(dz,n,seed,S.plan(dz,n,seed),dz+' №'+n+' '+seed); };

test('у каждого из 30 вариантов ДЗ 1, 2, 3, 5 есть три вопроса', ()=>{
  every((dz,n,seed,P,id)=>{ assert.ok(P,id); assert.equal(P.length,3,id); assert.equal(new Set(P.map(q=>q.id)).size,3,id); assert.equal(new Set(P.map(q=>q.key)).size,3,id+': про одно и то же дважды');
    for(const q of P){ assert.ok(TOPICS[q.topic],id+': тема '+q.topic); assert.ok(q.why.length>20&&q.why.length<=190,id+': '+q.why); assert.deepEqual(q.options.map(o=>o.label).sort(),['Не изменится','Станет больше','Станет меньше']); } }); });

test('верный ответ совпадает с независимым пересчётом, изменение заметное или строго нулевое', ()=>{ let checked=0;
  every((dz,n,seed,P,id)=>{ const v=J.SETS[dz].given(n);
    for(const q of P){ const a=asked(dz,n,q,v), b=asked(dz,n,q,moved(v,q.move,q.move.delta)), say=id+': '+q.text+' ['+q.key+'] '+a+' → '+b;
      assert.ok(Number.isFinite(a)&&Number.isFinite(b),'нет проверки '+say); checked++;
      if(q.c==='same'){ for(const d of [q.move.delta,q.move.delta/2,-q.move.delta/3]) assert.ok(Math.abs(asked(dz,n,q,moved(v,q.move,d))-a)<1e-6,say); }
      else { assert.equal(b>a?'up':'down',q.c,say); assert.ok(Math.abs(b-a)>=4-1e-6,'незаметно: '+say); }
      for(const p of Object.values(moved(v,q.move,q.move.delta))) if(Array.isArray(p)) assert.ok(p.every(x=>x>=0),'точка ушла за плоскость проекций: '+say); } });
  assert.ok(checked>=2000,String(checked)); });

test('новое условие не вырождено', ()=>{
  every((dz,n,seed,P,id)=>{ const v=J.SETS[dz].given(n);
    for(const q of P){ const w=moved(v,q.move,q.move.delta), say=id+': '+q.text;
      if(dz==='ng1') assert.ok(offLine(w.A,w.M,w.N)>=15,say);
      if(dz==='ng3') assert.ok(L(normal(w.A,w.B,w.C))/2>=600&&offPlane(w.S,w.A,w.B,w.C)>=12,say);
      if(dz==='ng2'&&w.A&&w.B&&w.C) assert.ok(L(normal(w.A,w.B,w.C))/2>=600,say);
      if(dz==='ng5'){ if(w.type==='cyl'){ const d=sub(w.B,w.A); assert.ok(L(d)>20,say); } else { const [p,r]=hits(w); assert.ok(p&&r&&D(p,r)>4,say); } } } }); });

test('ответы разные, есть хотя бы один «не изменится», порядок перемешан', ()=>{ const where=[0,0,0], what={};
  every((dz,n,seed,P,id)=>{ const c=P.map(q=>q.c); assert.ok(c.includes('same'),id+' '+c); assert.ok(new Set(c).size>=2,id+' '+c);
    P.forEach((q,j)=>{ where[q.options.findIndex(o=>o.id===q.answer)]++; if(q.c==='same') what[j]=(what[j]|0)+1; }); });
  const all=where[0]+where[1]+where[2]; for(const x of where) assert.ok(x/all>.28&&x/all<.39,'место верного варианта: '+where);
  for(let j=0;j<3;j++) assert.ok(what[j]>100,'«не изменится» всегда на одном месте: '+JSON.stringify(what)); });

test('чисел ответа нет ни в тексте, ни в объяснениях: только величина сдвига', ()=>{
  every((dz,n,seed,P,id)=>{ for(const q of P){ const t=q.text.replace(/на \d+ мм/,''); assert.ok(!/\d/.test(t),id+': '+q.text); assert.ok(!/\d/.test(q.why),id+': '+q.why);
    assert.ok(!/undefined|NaN|null|списа|подозр/i.test(q.text+q.why),id+': '+q.text+' '+q.why); } }); });

test('наружу не уходит ничего про верный вариант; соль меняет id', ()=>{ const ids=new Set();
  for(const seed of SEEDS){ const m=S.make('ng3',4,seed); assert.deepEqual(Object.keys(m),['items']);
    for(const q of m.items){ assert.deepEqual(Object.keys(q),['id','text','options']); for(const o of q.options){ assert.deepEqual(Object.keys(o),['id','label']); assert.match(o.id,/^[0-9a-f]{8}$/); ids.add(o.id); } } }
  assert.equal(ids.size,SEEDS.length*9); assert.deepEqual(S.make('ng3',4,'x'),S.make('ng3',4,'x')); assert.notDeepEqual(S.make('ng3',4,'x'),S.make('ng3',4,'y')); });

test('check: по порядку и по id, чужое и пустое — мимо', ()=>{
  every((dz,n,seed,P)=>{ const right=P.map(q=>q.answer); assert.deepEqual(S.check(dz,n,seed,right).right,[true,true,true]);
    assert.deepEqual(S.check(dz,n,seed,Object.fromEntries(P.map(q=>[q.id,q.answer]))).right,[true,true,true]); });
  const r=S.check('ng1',1,'s',['zzz']); assert.deepEqual(r.right,[false,false,false]); assert.equal(r.why.length,3); assert.equal(r.topic.length,3);
  assert.deepEqual(S.check('ng1',1,'s').right,[false,false,false]); });

test('вне охвата — null', ()=>{
  for(const [dz,n] of [['ng4',1],['ig1',1],['__proto__',1],['constructor',1],['ng1',0],['ng1',31],['ng1',1.5],['ng1','x']]){ assert.equal(S.make(dz,n,'s'),null,dz+n); assert.equal(S.check(dz,n,'s',[]),null,dz+n); }
  assert.ok(S.make('ng1','7','s')); });
