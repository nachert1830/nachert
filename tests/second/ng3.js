'use strict';
const {V} = require('../../dz/ng/3/variants.js');
const sub = (a,b) => a.map((x,i) => x-b[i]);
const dot = (a,b) => a.reduce((s,x,i) => s+x*b[i],0);
const len = a => Math.hypot(...a);
const unit = a => a.map(x => x/len(a));
const cross = ([x,y,z],[u,v,w]) => [y*w-z*v,z*u-x*w,x*v-y*u];
const deg = x => x*180/Math.PI;

function solve({A,B,C,S}) {
  const b=sub(B,A), c=sub(C,A), s=sub(S,A);
  // Проекция AS на нормаль даёт высоту.
  const n=unit(cross(b,c)), h=dot(n,s);
  // В сечении поперёк AB берём лучи в сторону C и S.
  const angle=deg(Math.acos(dot(unit(cross(b,c)),unit(cross(b,s)))));
  return {height:Math.abs(h), angle,
    AB:len(b), BC:len(sub(c,b)), CA:len(c), SA:len(s),
    phi:deg(Math.asin(Math.abs(h)/len(s)))};
}
const expected = Object.fromEntries(Object.entries(V).map(([v,data]) => [v,solve(data)]));

const site = require('./site-answers.json').ng3;
const errors = [];
for (const [v,r] of Object.entries(expected)) {
  const {answers,calc,text} = site[v] ?? {};
  const drawn = calc?.drawn;
  function check(key,x,y,tol=0.00005) {
    if (!Number.isFinite(x) || !(Math.abs(x-y)<=tol+1e-10)) errors.push(v+':'+key);
  }
  check('answers.H',answers?.H,r.height);
  const values = {H:r.height, dih:r.angle, AB:r.AB, BC:r.BC, CA:r.CA, phi:r.phi};
  for (const [k,y] of Object.entries(values)) {
    check('calc.'+k,calc?.[k],y);
    const obj = ['AB','BC','CA'].includes(k) ? drawn?.rot : drawn;
    check('drawn.'+k,obj?.[k],y);
  }
  check('SA',calc?.SA,r.SA);
  check('ψ',calc?.psi,90-r.phi);
  check('смежный угол',calc?.dihAlt,180-r.angle);
  const lines = [[r.height],[r.angle],[r.AB,r.BC,r.CA],[r.phi,90-r.phi,90]];
  lines.forEach((ref,i) => {
    const nums = text?.[i]?.match(/[-−]?\d+(?:[,.]\d+)?/g) ?? [];
    check('чисел в строке '+i,nums.length,ref.length,0);
    ref.forEach((y,j) => check('текст '+i+'.'+j,Number(nums[j]?.replace(',','.')),y,0.05));
  });
}
console.log('ДЗ 3: вариантов '+Object.keys(expected).length+', расхождений '+errors.length+(errors.length ? ' — '+errors.join(', ') : ''));
if (errors.length) process.exitCode=1;
