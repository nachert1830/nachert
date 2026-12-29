/* Независимый расчёт для вердиктов live/wrong.js, зависящих от варианта: другими способами, чем в слое (по нарисованным точкам касания, по точкам линии пересечения,
   по внешним нормалям граней, по окружности основания). sweep() → [{at, what, got, want}] по всем 30 вариантам ДЗ и зёрнам РК3. */
'use strict';
const P=require('../lib/tutor/pack'), Si=require('../lib/agent/sites'), RK=require('../lib/rk3/tutor'), SY=require('../lib/agent/ask/live/symptom');
const sub=(a,b)=>a.map((x,i)=>x-b[i]), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), len=a=>Math.hypot(...a);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const data=t=>{ const o={}; for(const m of String(t||'').replace(/<[^>]+>/g,' ').replace(/−/g,'-').matchAll(/([A-Z][₁₂]?)\(([^();]+); ([^();]+); ([^();]+)\)/g)) if(!o[m[1]]) o[m[1]]=m.slice(2,5).map(x=>Number(x.trim().replace(',','.'))); return o; };
/* где линия пересечения идёт с углом круче 40° (на сетке это соседние отрезки) */
const corners=tr=>tr.reduce((n,b)=>n+b.filter((p,i)=>{ if(i<2) return false; const u=sub(b[i-1],b[i-2]), w=sub(p,b[i-1]), c=dot(u,w)/len(u)/len(w); return len(u)>0.05&&len(w)>0.05&&c<Math.cos(40*Math.PI/180)&&c>-0.9; }   /* разворот назад — не угол: разомкнутую ветвь обходят туда и обратно */).length,0);
/* где цилиндр изнутри касается сферы, ветви гладко пересекают друг друга, а обход сетки перескакивает с одной на другую — это не угол кривой */
const away=C=>{ const c=(C.q.surfs||[]).find(f=>f.k==='cyl'&&Math.abs(f.d[2])>0.99), s=(C.q.surfs||[]).find(f=>f.k==='sph'); if(!c||!s) return C.q.tr; const dx=c.Q[0]-s.O[0], dy=c.Q[1]-s.O[1], e=Math.hypot(dx,dy); if(Math.abs(e+c.r-s.R)>0.5) return C.q.tr;
  const T=[c.Q[0]+dx/e*c.r, c.Q[1]+dy/e*c.r, s.O[2]]; return C.q.tr.map(b=>b.filter(p=>len(sub(p,T))>4)); };
/* сколько прямых на фасаде проходят через проекцию O: направления точек линии возле неё */
const through=C=>{ const Q=C.q.Q, L=[]; for(const b of C.q.tr) for(let i=1;i<b.length;i++){ const a=b[i-1], c=b[i]; if(Math.hypot(c[0]-Q[0],c[2]-Q[2])>0.8) continue; const u=[c[0]-a[0],c[2]-a[2]], l=Math.hypot(...u); if(l<0.02) continue; if(!L.some(v=>Math.abs(u[0]*v[1]-u[1]*v[0])/l<0.15)) L.push([u[0]/l,u[1]/l]); } return L.length; };
function sweep(){ const out=[];
  const run=(C,k,what,want)=>{ const m=SY.match(what,C,k); out.push({at:C.q.type+' '+(C.q.kind||'')+' '+C.q.seed, what, got:m?m.v:null, want}); };
  for(let seed=1;seed<=20;seed++){
    const c=RK.taskOf({id:'csph',seed}), it=c.q.steps.slice(0,3).flatMap(s=>s.it||[]), at=l=>(it.find(o=>o.t==='pt'&&o.l===l)||{}).at, O=at('O″'), T1=at('T₁″'), T2=at('T₂″');
    if(O&&T1&&T2){ const r=[T1,T2].map(t=>len(sub(t,O))), ratio=Math.abs(r[0]-r[1])/Math.max(...r); run(c,2,'у меня оба радиуса одинаковые',ratio<0.09?'dep':'err'); } else run(c,2,'у меня оба радиуса одинаковые','нет точек касания');
    run(c,10,'кривая угловатая получилась',corners(c.q.tr)?'dep':'err');
    const m=RK.taskOf({id:'monge',seed}); run(m,3,'отрезки не проходят через центр',['ok','dep','err'][through(m)]);
    for(const id of ['pl','esph','proj']){ const x=RK.taskOf({id,seed}); run(x,x.q.steps.length-1,'кривая угловатая получилась',corners(away(x))?'dep':'err');
      if(id==='pl') run(x,5,'точки на плане не симметричны',x.q.surfs.every(f=>Math.abs(f.ax[2])>0.99)?'err':'ok');
      if(id==='proj'){ const by=new Map(); for(const p of x.q.tr.flat()){ const key=Math.round(p[0]*2)+'|'+Math.round(p[1]*2); const v=by.get(key)||[p[2],p[2]]; by.set(key,[Math.min(v[0],p[2]),Math.max(v[1],p[2])]); }
        const stacked=x.q.surfs.some(f=>f.k==='cyl'&&Math.abs(f.d[2])>0.99)&&[...by.values()].some(v=>v[1]-v[0]>5); run(x,3,'обе точки вышли на одной высоте',stacked?'err':'dep'); } }
    for(const id of ['fig','apex']){ const x=RK.taskOf({id,seed}), mid=/MB = MC|KB = KC|середина (стороны BC|основания)|половина основания|M₀B₀ = M₀C₀/i.test(x.q.cond+' '+x.q.steps.map(s=>s.t).join(' '));
      if(/^(iso|eq)$/.test(x.q.kind)) run(x,4,'b и c на разном расстоянии от м',mid?'err':'нет середины'); }
    for(const id of ['perp','fig','apex']){ const x=RK.taskOf({id,seed}), q=x.q.coords, a=id==='apex'?[q['b: 3'],q['b: 4']]:[q['a: 1'],q['a: 2']]; if(Math.abs(a[0][0]-a[1][0])>=2) run(x,0,'h и f у меня совпали','err'); }
  }
  for(let n=1;n<=30;n++){ const C=Si.taskOf({id:'dng3v'+n}), v=P.pack('ng3').variants[n], q=data(v.task+' '+(v.note||'')), e=/сделать ребро ([A-C])([A-C])/.exec(C.q.steps.map(x=>x.title).join(' ')), third=['A','B','C'].find(x=>x!==e[1]&&x!==e[2]);
    const X=q[e[1]], Y=q[e[2]], normal=(z,o)=>{ const m=cross(sub(Y,X),sub(z,X)); return dot(m,sub(o,X))>0?m.map(a=>-a):m; }, a=normal(q.S,q[third]), b=normal(q[third],q.S);
    run(C,8,'угол вышел 95 это как',180-Math.acos(dot(a,b)/len(a)/len(b))*180/Math.PI>90?'ok':'err'); }
  for(let n=1;n<=30;n++){ const C=Si.taskOf({id:'dng5v'+n}), v=P.pack('ng5').variants[n], text=(v.task+' '+(v.note||'')).replace(/<[^>]+>/g,''), q=data(v.task);
    let smooth=false; if(/вращения/.test(C.q.cond)){ const R=+/[Ø⌀]\s?(\d+)/.exec(text)[1]/2, ax=/x = (\d+), y = (\d+)/.exec(text), z0=+/z = (\d+)/.exec(text)[1];
      /* γ ⊃ AB и ⟂ π₂: высота плоскости над каждой точкой окружности основания */
      smooth=Array.from({length:72},(_,i)=>+ax[1]+R*Math.cos(i*Math.PI/36)).every(x=>q.A[2]+(x-q.A[0])/(q.B[0]-q.A[0])*(q.B[2]-q.A[2])>z0); }
    run(C,2,'кривая какая то угловатая',smooth?'err':'dep'); }
  return out; }
module.exports={sweep};
if(require.main===module){ const o=sweep(), bad=o.filter(x=>x.got!==x.want); console.log('проверок',o.length,'расхождений',bad.length); for(const x of bad.slice(0,30)) console.log(x.at,'|',x.what,'→',x.got,'а надо',x.want);
  const n={}; for(const x of o){ const k=x.at.split(' ')[0]+' '+x.what.slice(0,14)+' '+x.got; n[k]=(n[k]||0)+1; } console.log(JSON.stringify(n)); }
