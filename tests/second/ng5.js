'use strict';
const { V, types } = require('../../dz/ng/5/variants.js');
const sub = (a,b) => a.map((x,i) => x-b[i]);
const dot = (a,b) => a.reduce((s,x,i) => s+x*b[i],0);
const unit = a => a.map(x => x/Math.hypot(...a));

// F < 0 внутри тела. Нормаль к F = 0 берём из градиента.
function surface(p,q) {
  const { t,R } = q;
  if (t === 'cone') {
    const [x,y,z] = sub(p,q.S), k = R/q.H;
    return [Math.hypot(x,y)+k*z, [x,y,-k*k*z]];
  }
  if (t === 'cyl') {
    const [a,b,h] = sub(q.O2,q.O1);
    const [u,v,z] = sub(p,q.O1);
    const x = u-a*z/h, y = v-b*z/h;
    return [Math.hypot(x,y)-R, [x,y,-(a*x+b*y)/h]];
  }
  const [x,y,z] = sub(p,q.O), r = Math.hypot(x,y);
  return [Math.hypot(r+q.a,z)-R, [x,y,z*r/(r+q.a)]];
}

function solve(v) {
  const {A,B} = V[v], d = sub(B,A);
  const q = types.find(t => t.from<=v && v<=t.to).params;
  const point = t => A.map((x,i) => x+t*d[i]);
  const f = t => surface(point(t),q)[0];
  // Все три тела выпуклы. Две смены знака в пределах высоты
  // дают обе точки всей прямой, в том числе за концами отрезка.
  const lo = q.O?.[2] ?? q.O1[2];
  const hi = q.S?.[2] ?? q.O2?.[2] ?? Math.sqrt(q.R*q.R-q.a*q.a);
  const ends = [lo,hi].map(z => (z-A[2])/d[2]).sort((a,b) => a-b);
  let [l,r] = ends;
  for (let i=0; i<90; i++) {
    const a = (2*l+r)/3, b = (l+2*r)/3;
    if (f(a)<f(b)) r=b;
    else l=a;
  }
  if (!(f(l)<0 && ends.every(t => f(t)>0))) throw Error('Нет двух смен знака: '+v);
  return ends.map(out => {
    let inside=l;
    for (let i=0; i<60; i++) {
      const t=(out+inside)/2;
      if (f(t)>0) out=t;
      else inside=t;
    }
    const p=point(inside), n=unit(surface(p,q)[1]);
    return {p,n,t:inside, plane:[...n,-dot(n,p)], top:n[2]>0, front:n[1]>0};
  });
}
const expected = Object.fromEntries(Object.keys(V).map(v => [v,solve(v)]));

const site = require('./site-answers.json').ng5;
const errors = [];
for (const [v,roots] of Object.entries(expected)) {
  const {answers,calc,text} = site[v] ?? {};
  function check(name,ok) {
    if (!ok) errors.push(v+':'+name);
  }
  function vector(name,actual,ref,tol=0.00005) {
    check(name,Array.isArray(actual) && actual.length===ref.length &&
      ref.every((x,i) => Number.isFinite(actual[i]) && Math.abs(actual[i]-x)<=tol+1e-10));
  }
  function coords(label,line) {
    const raw = line?.split(label+'(')[1]?.split(')')[0];
    return raw?.split(';').map(s => Number(s.replace(',','.')));
  }
  check('K',answers?.K?.length===2);
  roots.forEach(({p},i) => {
    vector('K'+i,answers?.K?.[i],p);
    const label = i===0 ? 'K₁' : 'K₂';
    vector('текст '+label,coords(label,text?.[0]),p,0.05);
  });
  const selected = v<=10 ? calc?.kSel : ['K₁','K₂'].findIndex(k => text?.[1]?.includes(k));
  if (![0,1].includes(selected)) {
    check('точка касания',false);
    continue;
  }
  const {p,n,plane}=roots[selected];
  // Нормали противоположных направлений задают одну плоскость.
  function normal(label,a) {
    vector(label,a,a?.length===3 && dot(a,n)<0 ? n.map(x => -x) : n);
  }
  if (v<=10) {
    normal('нормаль',calc.nrm);
    normal('плоскость',calc.tangentPlaneN);
    for (const key of ['S0','T','Uq']) {
      check(key,Math.abs(dot(plane,[...(calc[key] ?? []),1]))<=0.0001);
    }
    vector('параметры',calc.ts,roots.map(k => k.t));
    // Если обе точки на ближней стороне, опорные плоскости
    // исключают затенение продолжений за входом и выходом.
    for (const view of ['F','H']) {
      const field = view==='F' ? 'front' : 'top';
      const cuts=[0,...roots.map(k => k.t),1];
      const parts=calc.pieces?.[view];
      check(view,roots.every(k => k[field] && k.t>0 && k.t<1) && parts?.length===3);
      for (let i=0; i<3; i++) {
        const part=parts?.[i];
        vector(view+i,[part?.t0,part?.t1],cuts.slice(i,i+2));
        check(view+' видимость '+i,part?.vis===(i!==1));
      }
    }
  } else {
    normal('нормаль',answers?.nrm);
    if (v<=20) vector('точка касания',answers?.Kt,p);
    else {
      const q=types.find(t => t.from<=v && v<=t.to).params;
      vector('центр дуги',coords('C',text?.[1]),sub(p,n.map(x => x*q.R)),0.05);
    }
  }
}
console.log('ДЗ 5: вариантов '+Object.keys(expected).length+', расхождений '+errors.length+(errors.length ? ' — '+errors.join(', ') : ''));
if (errors.length) process.exitCode=1;
