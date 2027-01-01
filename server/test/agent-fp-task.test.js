/* Короткие задачи на пробел (server/lib/agent/fp/task.js). node --test server/test/agent-fp-task.test.js
   Верный ответ ищем независимо: читаем готовый чертёж (точки, линии, варианты), восстанавливаем координаты в пространстве и проверяем
   смысл — вид плоскости на новой плоскости проекций, настоящую длину, настоящую нормаль, поворот точки. Формулы генератора не используются. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const T=require('../lib/agent/fp/task.js'); const N=300;
const KEYS=['os-zameny','rasst-zameny','vtoraya-zamena','nat-vel','gorizontal','perp-plosk','radius-vrash','sled-vrash','ugol-plosk','dvugr-ugol','rasst-plosk','prinadl','posrednik','opornye','vid-linii'];

/* ── чтение чертежа ── */
const at=(s,n)=>{ const m=new RegExp('\\s'+n+'="([^"]*)"').exec(s); return m?m[1]:null; };
const nums=s=>s.match(/-?\d+(?:\.\d+)?/g).map(Number), pairs=a=>{ const o=[]; for(let i=0;i<a.length;i+=2) o.push([a[i],a[i+1]]); return o; };
function read(svg){ const r={P:{},L:{},O:{},arc:null,bare:[],txt:[],box:nums(at(svg,'viewBox')).slice(2),seg:[]}; const body=svg.replace(/<g class="fo" data-o="([^"]+)">(.*?)<\/g>/g,(_,id,h)=>{ const m=/<(circle|polyline) class="fo-m"[^>]*>/.exec(h), b=/<circle class="fo-b"[^>]*>/.exec(h)[0];
    r.O[id]={pts:m[1]==='circle'?[[+at(m[0],'cx'),+at(m[0],'cy')]]:pairs(nums(at(m[0],'points'))),b:[+at(b,'cx'),+at(b,'cy'),+at(b,'r')],raw:h}; return ''; });
  for(const m of body.matchAll(/<circle[^>]*>/g)){ const n=at(m[0],'data-n'), p=[+at(m[0],'cx'),+at(m[0],'cy')]; if(n) r.P[n]=p; else r.bare.push(p); }
  for(const m of body.matchAll(/<path[^>]*>/g)){ const n=at(m[0],'data-n'), p=pairs(nums(at(m[0],'d'))); if(n==='arc') r.arc=p; else { if(n) r.L[n]=p; r.seg.push(p); } }
  for(const m of body.matchAll(/<text[^>]*>(.*?)<\/text>/g)){ const fs=+at(m[0],'font-size'); let w=0; m[1].replace(/<tspan font-size="([^"]+)"[^>]*>(.*?)<\/tspan>/g,(_,f,t)=>{ w+=t.length*f*.58; return ''; }).replace(/<[^>]+>/g,'').split('').forEach(c=>{ w+=fs*(/[′″]/.test(c)?.24:.6); }); r.txt.push({x:+at(m[0],'x'),y:+at(m[0],'y')-fs*.35,w,h:fs*.78,t:m[1].replace(/<[^>]+>/g,'')}); }
  return r; }

/* ── геометрия проверки ── */
const S=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), L=a=>Math.hypot(...a), D=(a,b)=>L(S(a,b)), X3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dir=s=>{ const d=S(s[s.length-1],s[0]), l=L(d); return d.map(v=>v/l); };
const ang=(a,b)=>Math.acos(Math.min(1,Math.abs(dot(a,b))/L(a)/L(b)))*180/Math.PI;
const off=(p,s)=>{ const d=dir(s), v=S(p,s[0]); return Math.abs(v[0]*d[1]-v[1]*d[0]); };                 /* от точки до прямой */
const near=(a,b,e)=>D(a,b)<(e||.5), eq=(a,b,e)=>Math.abs(a-b)<(e||.5), par=(a,b)=>ang(a,b)<.4, prp=(a,b)=>ang(a,b)>89.6;
const P3=(r,n)=>{ const y=r.L['x_{12}'][0][1], h=r.P[n+'′'], f=r.P[n+'″']; assert.ok(eq(h[0],f[0],.05),'линия связи '+n); assert.ok(h[1]>y&&f[1]<y); return [h[0],h[1]-y,y-f[1]]; };
const onPlane=(A,B,C)=>{ const n=X3(S(B,A),S(C,A)); return p=>dot(n,S(p,A))/L(n); };
const view=(P,d)=>[P[0]*d[0]+P[1]*d[1],P[2]];                                                            /* вид на π₄, ось вдоль d */
const area2=(a,b,c)=>Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;
const arcC=a=>{ const p=a[0],q=a[a.length>>1],s=a[a.length-1], A=S(q,p), B=S(s,p), k=2*(A[0]*B[1]-A[1]*B[0]), u=dot(A,A), v=dot(B,B); return [p[0]+(B[1]*u-A[1]*v)/k,p[1]+(A[0]*v-B[0]*u)/k]; };
const spin=(P,O,ax,t)=>{ const k=ax.map(v=>v/L(ax)), v=S(P,O), c=Math.cos(t), s=Math.sin(t), x=X3(k,v), d=dot(k,v); return v.map((w,i)=>O[i]+w*c+x[i]*s+k[i]*d*(1-c)); };
const arcIs=(a,V,p,q)=>{ const c=arcC(a); if(!near(c,V,1.5)) return false; const t=(e,z)=>{ const u=S(e,V), w=S(z,V); return dot(u,w)/L(u)/L(w)>.9995; }; return (t(a[0],p)&&t(a[a.length-1],q))||(t(a[0],q)&&t(a[a.length-1],p)); };

/* по тексту задачи узнаём вид; возвращаем проверку варианта (id, label, r) → верный ли он */
const pts=f=>o=>f(o.pts), lab=re=>o=>re.test(o.label);
function oracle(t,q,r){ const P=r.P, x=q.text, A3=n=>P3(r,n);
  if(t==='os-zameny'){ if(/Отрезок AB/.test(x)){ const a=A3('A'), b=A3('B'); return pts(p=>{ const d=dir(p); return eq(D(view(a,d),view(b,d)),D(a,b),.15); }); }
    const V=['A','B','C'].map(A3), D3=A3('D'); assert.ok(Math.abs(onPlane(...V)(D3))<.1&&eq(D3[2],V[0][2],.1),'h — горизонталь плоскости');
    const flat=d=>{ const w=V.map(v=>view(v,d)); return area2(...w)/Math.max(D(w[0],w[1]),D(w[1],w[2]),D(w[0],w[2]))<.25; }; if(/Коснись/.test(x)) return pts(p=>flat(dir(p)));
    const d=dir(r.L['x_{14}']), w=V.map(v=>view(v,d)), tr=L(X3(S(V[1],V[0]),S(V[2],V[0])))/2; return lab(flat(d)?/прямой линией/:area2(...w)<tr*.97?/искажённым/:/натуральную/); }
  if(t==='rasst-zameny'){ const a=A3('A'), ax=r.L['x_{14}']; if(q.tap==='line') return pts(p=>eq(D(p[0],p[p.length-1]),a[2])&&p.some(z=>near(z,P['A″']))); if(q.tap==='point') return pts(p=>eq(off(p[0],ax),a[2])&&prp(S(p[0],P['A′']),dir(ax)));
    const A4=P['A^{IV}'], v=off(A4,ax), ok=prp(S(A4,P['A′']),dir(ax)); return lab(!ok?/Линия связи не/:eq(v,a[2])?/Всё верно/:eq(v,a[1])?/y вместо z/:eq(v,off(P['A′'],ax))?/от A′ до x₁₄/:/нет такого/); }
  if(t==='vtoraya-zamena'){ const a=A3('A'), x1=r.L['x_{14}'], x4=r.L['x_{45}'], d=off(P['A′'],x1), A4=P['A^{IV}']; assert.ok(eq(off(A4,x1),a[2])&&prp(S(A4,P['A′']),dir(x1)),'первая замена верна');
    if(q.tap==='line') return pts(p=>eq(D(p[0],p[p.length-1]),d)&&p.some(z=>near(z,P['A′']))&&p.some(z=>off(z,x1)<.3)); if(q.tap==='point') return pts(p=>eq(off(p[0],x4),d)&&prp(S(p[0],A4),dir(x4)));
    const v=off(P['A^V'],x4); return lab(eq(v,d)?/Всё верно/:eq(v,a[2])?/Отложили z/:eq(v,off(A4,x4))?/с π₄/:/нет такого/); }
  if(t==='nat-vel'){ const a=A3('A'), b=A3('B'), n=D(a,b), h=D(P['A′'],P['B′']); if(/Ищем/.test(x)) return pts(p=>eq(Math.hypot(h,D(p[0],p[p.length-1])),n)); if(q.tap==='line') return pts(p=>eq(D(p[0],p[p.length-1]),n));
    const k=D(P['B′'],P['B_0']); assert.ok(prp(S(P['B_0'],P['B′']),S(P['A′'],P['B′']))); return lab(eq(D(P['A′'],P['B_0']),n)?/Всё верно/:eq(k,b[2])?/вся высота/:eq(k,Math.abs(a[1]-b[1]))?/Δy/:/нет такого/); }
  if(t==='gorizontal'){ const a=A3('A'), b=A3('B'), c=A3('C'), fr=/[Фф]ронталь/.test(x), i=fr?1:2, k=(a[i]-b[i])/(c[i]-b[i]), E=b.map((v,j)=>v+(c[j]-v)*k), y=r.L['x_{12}'][0][1], h=[E[0],y+E[1]], f=[E[0],y-E[2]], far=fr?f:h; assert.ok(k>0&&k<1);
    if(q.tap==='point') return pts(p=>near(p[0],far)); if(q.tap==='line') return pts(p=>par(S(p[1],p[0]),[1,0])&&off(P[fr?'A′':'A″'],p)<.3);
    const n=fr?'E″':'D′', M=P[n], m=P[fr?'E′':'D″'], bc=fr?[P['B″'],P['C″']]:[P['B′'],P['C′']]; assert.ok(near(m,fr?h:f)); return lab(near(M,far)?/Всё верно/:off(M,bc)>3?/провели ∥ x₁₂/:/не на линии связи/); }
  if(t==='perp-plosk'){ const e=(n,m)=>{ if(r.L[n]) return dir(r.L[n]); return dir(Object.values(r.O).map(o=>o.pts).find(p=>m(p))); }, mid=p=>(p[0][1]+p[1][1])/2, y=r.L['x_{12}'][0][1], sl=p=>ang(S(p[1],p[0]),[1,0])>5;
    const h=e('h′',p=>mid(p)>y&&sl(p)), f=e('f″',p=>mid(p)<y&&sl(p)), n=X3([h[0],h[1],0],[f[0],0,-f[1]]), n1=[n[0],n[1]], n2=[n[0],-n[2]];   /* ось Y рисунка вниз: z = −y */
    if(/перпендикулярно которой/.test(x)){ const v=/n′ —/.test(x); return pts(p=>(mid(p)>y)===v&&sl(p)&&prp(S(p[1],p[0]),v?n1:n2)); } if(q.tap==='line') return pts(p=>par(S(p[1],p[0]),/n′\./.test(x)?n1:n2));
    const a=par(dir(r.L['n′']),n1), b=par(dir(r.L['n″']),n2); assert.ok(a||b); return lab(a&&b?/Всё верно/:a?/n″ должна быть ⟂ f″/:/n′ должна быть ⟂ h′/); }
  if(t==='radius-vrash'){ if(q.tap==='line'){ const n=D(A3('O'),A3('B')); return pts(p=>eq(D(p[0],p[p.length-1]),n)); } const o=P['O′'], b=P['B′'], tt=r.bare[0], dz=D(tt,b), R=Math.sqrt(D(o,b)**2+dz**2); assert.ok(prp(S(tt,b),S(o,b))&&prp(S(b,o),dir(r.L['h′'])));
    if(q.tap==='point') return pts(p=>eq(D(p[0],o),R)); const v=D(P['B_0'],o); return lab(eq(v,R)?/Всё верно/:eq(v,D(o,b))?/Отложили O′B′/:eq(v,D(o,b)+dz)?/Сложили/:/нет такого/); }
  if(t==='sled-vrash'){ if(q.tap==='line'){ const fr=/фронтали/.test(x), nm=fr?'f':'h', y=r.L['x_{12}'][0][1], l1=r.L[nm+'′'], l2=r.L[nm+'″'], e=i=>{ const a=l1[i], z=l2[0][0]===a[0]?l2[0]:l2[1]; return [a[0],a[1]-y,y-z[1]]; }, O=e(0), ax=S(e(1),O), B=A3('B'); return pts(p=>[.4,1.1,2].every(g=>{ const Q=spin(B,O,ax,g); return off(fr?[Q[0],y-Q[2]]:[Q[0],y+Q[1]],p)<.4; })); }
    const h=r.L['h′'], b=P['B′'], b0=P['B_0']; if(q.tap==='point'){ const d=P['D′'], c=P['C′'], k=off(c,h)/off(b,h), C0=d.map((v,i)=>v-(b0[i]-v)*k); assert.ok(off(d,h)<.3&&off(d,[b,c])<.3); return pts(p=>near(p[0],C0)); }
    const v=S(b0,b); return lab(prp(v,dir(h))?/Всё верно/:ang(v,[0,1])<.4?/сдвинули ⟂ x₁₂/:par(v,S(b,P['A′']))?/на продолжении/:/нет такого/); }
  const IV=n=>P[n+'^{IV}'];
  if(t==='ugol-plosk'){ if(q.tap==='line') return pts(p=>['A','B','C'].every(n=>off(IV(n),p)<.3)); if(/Чему равен/.test(x)){ const s=P['S_0'], a=S(P['A′'],s), c=S(P['T′'],s), psi=Math.acos(dot(a,c)/L(a)/L(c))*180/Math.PI; return o=>Math.abs(parseInt(o.label,10)-(90-psi))<.7; }
    const a=IV('A'), s=IV('S'), c=IV('C'), ctr=arcC(r.arc), ax=r.L['x_{14}']; if(off(ctr,ax)<1.2){ assert.ok(off(ctr,[a,s])<1.2); return lab(/с плоскостью π₁/); } if(arcIs(r.arc,a,s,c)) return lab(/с плоскостью ABC/); assert.ok(near(ctr,s,1.5)); const e=r.arc.find(z=>off(z,[a,s])>3), edge=[r.arc[0],r.arc[r.arc.length-1]].find(z=>off(z,[a,s])>.5); assert.ok(e&&prp(S(edge,s),S(c,a))); return lab(/с перпендикуляром/); }
  if(t==='dvugr-ugol'){ if(/пойдёт ось/.test(x)) return pts(p=>prp(S(p[1],p[0]),S(IV('B'),IV('A')))); const v=P['A^V≡B^V'], c=P['C^V'], s=P['S^V']; if(q.tap==='line') return pts(p=>arcIs(p,v,c,s)); const back=v.map((z,i)=>2*z-c[i]); return lab(arcIs(r.arc,v,c,s)?/Да, это он/:arcIs(r.arc,v,s,back)?/смежный/:off(arcC(r.arc),r.L['x_{45}'])<1.2?/с осью/:/нет такого/); }
  if(t==='rasst-plosk'){ const s=IV('S'); if(q.tap==='point'){ const ps=Object.values(r.O).map(o=>o.pts[0]), l=[ps[0],ps[1]], m=off(s,l); return pts(p=>eq(D(p[0],s),m)); } const l=[IV('A'),IV('C')], m=off(s,l); if(q.tap==='line') return pts(p=>eq(D(p[0],p[1]),m)&&p.some(z=>off(z,l)<.3));
    const e=P.M, ax=r.L['x_{14}']; if(!e) return lab(/до вершины/); return lab(eq(D(s,e),m)&&off(e,l)<.3?/Всё верно/:off(e,ax)<.3&&prp(S(e,s),dir(ax))?/⟂ x₁₄, а нужно/:/нет такого/); }
  if(t==='prinadl'){ if(/плоскости ABC/.test(x)){ const V=['A','B','C'].map(A3), g=onPlane(...V), y=r.L['x_{12}'][0][1], k=P['K″']; return pts(p=>eq(p[0][0],k[0],.1)&&Math.abs(g([k[0],p[0][1]-y,y-k[1]]))<.3); } const a=P['A′'], b=P['B′'], k=P['K″']; if(q.tap==='point') return pts(p=>eq(p[0][0],k[0],.1)&&off(p[0],[a,b])<.3);
    const h=off(P['K′'],[a,b])<.3, f=off(k,[P['A″'],P['B″']])<.3, v=eq(P['K′'][0],k[0],.1); assert.ok(h+f+v>=2); return lab(h&&f&&v?/Да/:!h?/: K′ не на/:!f?/: K″ не на/:/линии связи/); }
  /* пересечение поверхностей: окружность читаем с чертежа как ломаную — центр и радиус по её габаритам */
  const ring=n=>{ const p=r.L[n]; if(!p||p.length<40) return null; const X=p.map(v=>v[0]), Y=p.map(v=>v[1]), c=[(Math.min(...X)+Math.max(...X))/2,(Math.min(...Y)+Math.max(...Y))/2], R=(Math.max(...X)-Math.min(...X))/2; assert.ok(p.every(v=>eq(D(v,c),R,.3)),'окружность '+n); return {c,R}; };
  if(t==='posrednik'){ if(/сферами/.test(x)) return pts(p=>off(p[0],r.L['i″'])<.3&&off(p[0],r.L['j″'])<.3); if(q.tap==='point'){ const k=ring('k′'), c=ring('c′'); return pts(p=>eq(D(p[0],k.c),k.R,.4)&&eq(D(p[0],c.c),c.R,.4)); }
    if(P['i″']&&P['j″']) return lab(/^Фронтальными/); const i=dir(r.L['i″']), j=dir(r.L['j″']); assert.ok(prp(i,[1,0])); return lab(par(i,j)?/^Горизонтальными/:/^Сферами/); }
  if(t==='opornye'){ if(q.tap==='text') return lab(ring('c′')?/^На π₁/:ring('c″')?/^На π₂/:/^Ни на одной/);
    /* обходим цилиндр по кругу и ищем самую высокую точку на сфере в пространстве */
    const s=r.L['s″'], y0=s[0][1], x0=(s[0][0]+s[s.length-1][0])/2, R=Math.abs(s[0][0]-s[s.length-1][0])/2, a=r.L['m″'][0][0], b=r.L['n″'][0][0], c=(a+b)/2-x0, k=Math.abs(a-b)/2; let top=null; for(let i=0;i<720;i++){ const g=i*Math.PI/360, u=c+k*Math.cos(g), v=k*Math.sin(g), z=Math.sqrt(R*R-u*u-v*v); if(!top||z>top[1]) top=[u,z]; } return pts(p=>near(p[0],[x0+top[0],y0-top[1]])); }
  if(t==='vid-linii'){ const c=ring('c′'); if(q.tap==='point'){ const s=ring('s′'); assert.ok(c.c[1]-c.R>s.c[1]&&D(c.c,s.c)+c.R<s.R,'цилиндр целиком в передней половине'); return pts(p=>eq(D(p[0],c.c),c.R,.4)&&Math.abs(p[0][1]-c.c[1])<.4); }   /* нормаль цилиндра ⟂ взгляду */
    const o=['1','2','3','4'].sort((a,b)=>{ const g=n=>{ const v=S(P[n+'′'],c.c); return Math.atan2(v[1],v[0]); }; return g(a)-g(b); }), nb=new Set(o.map((a,i)=>[a,o[(i+1)%4]].sort().join(''))); return z=>{ const L=z.label.split('–'); return L.length===5&&L.slice(1).every((a,i)=>nb.has([a,L[i]].sort().join(''))); }; }
  throw new Error('нет проверки: '+t); }

/* варианты: расстояние от точки до ломаной, направление */
const sd=(p,a,b)=>{ const d=S(b,a), t=Math.max(0,Math.min(1,dot(S(p,a),d)/(dot(d,d)||1))); return D(p,a.map((v,i)=>v+d[i]*t)); }, pd=(p,L_)=>L_.length===1?D(p,L_[0]):Math.min(...L_.slice(1).map((q,i)=>sd(p,L_[i],q)));
const apart=(a,b)=>a.length===2&&b.length===2&&ang(S(a[1],a[0]),S(b[1],b[0]))>=4?1e3:Math.max(...a.map(p=>pd(p,b)),...b.map(p=>pd(p,a)));

test('темы: все 15 ключей, у каждой не меньше двух видов — касание чертежа и текст', ()=>{
  assert.deepEqual(T.TOPICS.map(t=>t.id),KEYS); for(const t of T.TOPICS){ const taps=new Set(); for(let s=0;s<t.kinds;s++) taps.add(T.make(t.id,s).tap); assert.ok(t.kinds>=2&&taps.has('text')&&(taps.has('line')||taps.has('point')),t.id); } });

for(const t of KEYS) test(`${t}: ${N} зёрен — один верный вариант по независимому расчёту, чертёж читается, ответ не утекает`, ()=>{
  const place={}, skew=[0,0];
  for(let s=0;s<N;s++){ const w=t+'|'+s, q=T.make(t,s), r=read(q.svg);
    assert.deepEqual(Object.keys(q).sort(),['options','seed','svg','tap','text','topic'],w); assert.ok(q.options.length>=3&&q.options.length<=4,w); q.options.forEach((o,i)=>{ assert.deepEqual(Object.keys(o).sort(),['id','label']); assert.equal(o.id,String(i+1)); });
    assert.equal(new Set(q.options.map(o=>o.label)).size,q.options.length,w);
    /* верный — ровно один, и тот же, что у независимого расчёта */
    const is=oracle(t,q,r), mine=q.options.filter(o=>is(Object.assign({pts:r.O[o.id]&&r.O[o.id].pts},o))).map(o=>o.id), got=q.options.map(o=>[o.id,T.check(t,s,o.id)]);
    assert.equal(mine.length,1,`${w}: верных по расчёту ${mine.length} — ${q.text}`); assert.deepEqual(got.filter(x=>x[1].ok).map(x=>x[0]),mine,w+': '+q.text);
    got.forEach(([,a])=>{ assert.deepEqual(Object.keys(a).sort(),['miss','ok','why']); assert.ok(a.why.length>20); assert.equal(!!a.miss,!a.ok,w); });
    /* варианты различимы и нарисованы одинаково */
    const O=Object.keys(r.O); assert.deepEqual(O,q.tap==='text'?[]:q.options.map(o=>o.id),w);
    for(const a of O) for(const b of O) if(a<b) assert.ok(apart(r.O[a].pts,r.O[b].pts)>=6,`${w}: варианты ${a} и ${b} слиплись`);
    const skin=new Set(O.map(a=>r.O[a].raw.replace(/<path class="fo-c"[^>]*>/,'').replace(/ (points|cx|cy|x|y)="[^"]*"/g,'').replace(/>\d<\/text>/,'></text>'))); assert.ok(skin.size<=1,w+': варианты оформлены по-разному');
    /* подписи: не налезают друг на друга и на номера, внутри рамки; точки не слипаются */
    const B=r.txt.map(b=>[b.x,b.y,b.w/2,b.h/2,b.t]).concat(O.map(a=>[r.O[a].b[0],r.O[a].b[1],r.O[a].b[2],r.O[a].b[2],'№'+a]));
    B.forEach((a,i)=>{ assert.ok(a[0]-a[2]>=0&&a[0]+a[2]<=r.box[0]&&a[1]-a[3]>=0&&a[1]+a[3]<=r.box[1],`${w}: «${a[4]}» за рамкой`); B.slice(i+1).forEach(b=>assert.ok(Math.abs(a[0]-b[0])>=a[2]+b[2]||Math.abs(a[1]-b[1])>=a[3]+b[3],`${w}: «${a[4]}» на «${b[4]}»`)); });
    const Z=Object.values(r.P); Z.forEach((a,i)=>Z.slice(i+1).forEach(b=>assert.ok(D(a,b)>=12,w+': точки слиплись')));
    /* утечка: в ответе make нет ни слов проверки, ни пояснений */
    const js=JSON.stringify(q); got.forEach(([,a])=>{ assert.ok(!js.includes(a.why)); if(a.miss) assert.ok(!js.includes(a.miss)); }); assert.ok(!/"(ok|why|miss|right|correct|answer)"|data-(ok|right|correct)/.test(js),w); assert.ok(!/NaN|undefined|Infinity/.test(js),w);
    Object.keys(r.P).concat(Object.keys(r.L)).forEach(n=>assert.match(n,/^(arc|x_\{\d\d\}|[A-ZМ1-4hfncijkmns][′″]?|[A-Z](_0|\^\{IV\}|\^V)|A\^V≡B\^V)$/,w));
    place[mine[0]]=(place[mine[0]]||0)+1; if(q.tap==='text'){ skew[0]++; const Ln=q.options.map(o=>o.label.length); const m=Ln[mine[0]-1]; if(Ln.every((l,i)=>i===mine[0]-1||l<m)) skew[1]++; } }
  for(const i of ['1','2','3']) assert.ok(place[i]>=N*.15&&place[i]<=N*.5,`${t}: верный на месте ${i} — ${place[i]} раз`); assert.ok(skew[1]/skew[0]<.5,`${t}: верный — самый длинный в ${skew[1]} из ${skew[0]}`); });

test('повторяемость и чужие данные', ()=>{ for(const t of KEYS){ assert.deepEqual(T.make(t,'ученик-7'),T.make(t,'ученик-7')); assert.notEqual(T.make(t,1).svg,T.make(t,1+T.TOPICS.find(x=>x.id===t).kinds).svg); assert.notEqual(T.make(t,4).text+T.make(t,4).tap,T.make(t,5).text+T.make(t,5).tap); }
  for(const bad of ['нет','__proto__','constructor',undefined,null]){ assert.equal(T.make(bad,1),null); assert.equal(T.check(bad,1,'1'),null); } const a=T.check('prinadl',1,'9'); assert.equal(a.ok,false); assert.ok(a.miss); for(const s of [-3,1e15,'',null,3.5]) assert.ok(T.make('nat-vel',s).svg); });
