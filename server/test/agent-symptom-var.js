/* Независимый расчёт для симптомов, решаемых по варианту: другими способами, чем live/symptom.js (расстояния вместо параметра, луч к наблюдателю вместо нормалей,
   нормали граней вместо перпендикуляров к ребру). sweep() → [{id, what, got, want}] по всем вариантам. */
'use strict';
const P=require('../lib/tutor/pack'), Si=require('../lib/agent/sites'), RK=require('../lib/rk3/tutor'), SY=require('../lib/agent/ask/live/symptom');
const plain=s=>String(s||'').replace(/<[^>]+>/g,' ').replace(/−/g,'-');
const data=t=>{ const o={}; for(const m of plain(t).matchAll(/([A-Z][₁₂]?)\(([^();]+); ([^();]+); ([^();]+)\)/g)) if(!o[m[1]]) o[m[1]]=m.slice(2,5).map(x=>Number(x.trim().replace(',','.'))); return o; };
const d=(a,b)=>Math.sqrt(a.reduce((s,x,i)=>s+(x-b[i])**2,0)), between=(p,a,b)=>d(a,p)+d(p,b)-d(a,b)<0.2;
const v3={sub:(a,b)=>a.map((x,i)=>x-b[i]), add:(a,b)=>a.map((x,i)=>x+b[i]), mul:(a,k)=>a.map(x=>x*k), dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]};
const {sub,add,mul,dot,cross}=v3, unit=a=>mul(a,1/Math.hypot(...a));
const foot=(p,a,b)=>{ const u=unit(sub(b,a)); return add(a,mul(u,dot(sub(p,a),u))); };
const det=(a,b,c)=>dot(a,cross(b,c));
const insideTet=(p,V)=>{ const [a,b,c,e]=V, D=det(sub(b,a),sub(c,a),sub(e,a)); const w=[det(sub(p,a),sub(c,a),sub(e,a))/D, det(sub(b,a),sub(p,a),sub(e,a))/D, det(sub(b,a),sub(c,a),sub(p,a))/D]; return w.every(x=>x>1e-9)&&w[0]+w[1]+w[2]<1-1e-9; };
/* ребро видно, если от его середины луч к наблюдателю не уходит внутрь тела */
const allSeen=(V,eye)=>{ for(let i=0;i<4;i++) for(let j=i+1;j<4;j++){ const m=mul(add(V[i],V[j]),0.5); for(let t=0.02;t<400;t*=1.25) if(insideTet(add(m,mul(eye,t)),V)) return false; } return true; };
const site=(dz,n)=>{ const v=P.pack(dz).variants[n]; return {C:Si.taskOf({id:'d'+dz+'v'+n}), q:data(v.task+' '+(v.note||'')), a:data(v.answer), v}; };
function sweep(){ const out=[];
  const run=(id,C,k,what,want)=>{ const m=SY.match(what,C,k); out.push({id, at:C.q.type, what, got:m?m.v:null, want, rule:m&&m.id}); };
  for(let n=1;n<=30;n++){ const {C,q,a}=site('ng1',n), M=q.M, N=q.N, A=q.A, K=foot(A,M,N);
    /* прямоугольный признак на проекции: ось i отбрасывается */
    for(const [name,drop] of [['плане',2],['фасаде',1]]){ const pr=p=>p.filter((_,i)=>i!==drop), u=sub2(pr(N),pr(M)), w=sub2(pr(K),pr(A));
      run('mn-skew',C,0,'MN на '+name+' наклонная получилась',Math.abs(u[1])>0.5?'ok':'err');
      run('ak-perp',C,1,'на '+name+' угол между AK и MN не прямой получился',Math.abs(u[0]*w[0]+u[1]*w[1])/(Math.hypot(...u)*Math.hypot(...w))>0.01?'ok':'err'); }
    run('k-out',C,1,'K вышла за отрезок MN',between(K,M,N)?'err':'ok');
    const h=d(A,K), eq=/равносторон/.test(C.q.cond), u=unit(sub(N,M)), V=eq?{B:add(K,mul(u,h/Math.sqrt(3))), C:add(K,mul(u,-h/Math.sqrt(3)))}:{B:a.B, C:a.C, D:a.D};
    const on=p=>Math.min(d(p,M),d(p,N))<1.5?'край':between(p,M,N);
    for(const l of ['B','C','D']){ const p=eq?null:V[l]; if(eq){ if(l==='D') continue; const two=[V.B,V.C]; const w=two.map(on); if(w.includes('край')) run(l+'-out',C,4,'точка '+l+' вышла за отрезок MN','dep'); else if(w[0]===w[1]) run(l+'-out',C,4,'точка '+l+' вышла за отрезок MN',w[0]?'err':'ok'); }
      else if(p&&Math.abs(d(M,foot(p,M,N))-d(M,p))<0.5&&d(p,foot(p,M,N))<0.3) run(l+'-out',C,4,'точка '+l+' вышла за отрезок MN',on(p)==='край'?'dep':on(p)?'dep':'ok') /* внутри отрезка: решение можно отразить, и у студента вершина законно окажется снаружи */; } }
  for(let n=1;n<=30;n++){ const {C,q,a}=site('ng2',n), l=n<=10?'S':n<=20?'A':'B', k=n<=10?5:n<=20?4:2, X=a[l];
    run('on-ef',C,k,'вершина '+l+' получилась за пределами EF',between(X,q.E,q.F)?'dep':'ok') /* второе решение задачи лежит по другую сторону плоскости — на продолжении EF */;
    if(n<=10){ const V=[q.A,q.B,q.C,a.S], top=allSeen(V,[0,0,1]), front=allSeen(V,[0,1,0]);
      run('vis-top',C,6,'на плане все рёбра получились видимые',top?'ok':'err'); run('vis-front',C,6,'на фасаде все рёбра получились видимые',front?'ok':'err');
      run('vis-any',C,6,'все рёбра получились видимые, так бывает?',top&&front?'ok':!top&&!front?'err':'dep'); }
    else run('vis-solid',C,9,'все рёбра получились видимые','err'); }
  for(let n=1;n<=30;n++){ const {C,q,a}=site('ng3',n), {A,B,C:Cc,S}=q; let nn=unit(cross(sub(B,A),sub(Cc,A))); if(nn[2]<0) nn=mul(nn,-1);
    const H=sub(S,mul(nn,dot(sub(S,A),nn))), g=unit(sub([0,0,1],mul(nn,nn[2]))), r=[A,B,Cc].map(p=>dot(p,g)), t=dot(H,g);
    run('ht-foot',C,4,'перпендикуляр из S4 не попадает на отрезок основания',t>Math.min(...r)-0.1&&t<Math.max(...r)+0.1?'err':'ok');
    const e=/сделать ребро ([A-C])([A-C])/.exec(C.q.steps.map(x=>x.title).join(' ')), third=['A','B','C'].find(x=>x!==e[1]&&x!==e[2]);
    const out_=(x,y,z,o)=>{ let m=unit(cross(sub(y,x),sub(z,x))); return dot(m,sub(o,x))>0?mul(m,-1):m; }, X=q[e[1]], Y=q[e[2]], Z=q[third];
    const ang=180-Math.acos(dot(out_(X,Y,S,Z),out_(X,Y,Z,S)))*180/Math.PI;
    run('ang-obtuse',C,9,'угол между гранями получился тупой',ang>90?'ok':'err'); }
  for(let n=1;n<=20;n++){ const {C,q}=site('ng5',n), z=+/z = (\d+)/.exec(C.q.cond)[1], At=add(q.A,mul(sub(q.B,q.A),(z-q.A[2])/(q.B[2]-q.A[2])));
    run('at-out',C,1,'At получилась за отрезком AB',between(At,q.A,q.B)?'err':'ok'); }
  for(let n=1;n<=30;n++){ const {C}=site('ng4',n); C.q.steps.forEach((st,k)=>{ if(!/соединяем/.test(st.title)) return; const m=/ветвей: (\d+)/.exec(plain(P.stepAt('ng4',n,k+1,'full').more));
    run('branches',C,k,'кривая получилась из двух отдельных кусков',m&&+m[1]>1?'ok':'dep'); }); }
  for(let seed=1;seed<=200;seed++){ const C=RK.taskOf({id:'ttor',seed}); run('ttor-side',C,1,'центр дуги S оказался по другую сторону от оси',C.q.kind==='lem'?'ok':'err'); }
  return out; }
const sub2=(a,b)=>[a[0]-b[0],a[1]-b[1]];
module.exports={sweep};
if(require.main===module){ const o=sweep(), bad=o.filter(x=>x.got!==x.want); console.log('проверок',o.length,'расхождений',bad.length); const by={}; for(const x of bad){ (by[x.id]=by[x.id]||[]).push(x); }
  for(const k in by) console.log(k,by[k].length,JSON.stringify(by[k].slice(0,3))); const n={}; for(const x of o) n[x.id]=(n[x.id]||0)+1; console.log(JSON.stringify(n)); }
