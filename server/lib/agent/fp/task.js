/* Короткая задача на пробел: один чертёж, ответ одним касанием. Чистый модуль: без сети, без зависимостей, одинаков в Node и в браузере.
   make(topic, seed)        → {topic, seed, text, svg, options:[{id,label}], tap:'line'|'point'|'text'}   — верного ответа здесь нет
   check(topic, seed, pick) → {ok, why, miss}   why — смысл правила, miss — что именно перепутано в выбранном варианте
   Неизвестная тема — null. Вид задачи внутри темы идёт по кругу: соседние числа seed дают разные виды (строка — по её хешу).

   Как устроено. Данные — координаты точек в пространстве (мм): x влево от O, y на нас, z вверх. Проекции, оси новых плоскостей, расстояния
   и повороты считаются из этих координат. Чертёж собирает compose(): масштаб, подписи и проверка читаемости. Слиплись точки, налезли
   подписи, варианты почти совпали — данные берутся заново (счётчик попыток входит в зерно, поэтому результат повторяется).
   Верный вариант и неверные рисуются одинаково, номера раздаются случайно. Вид чертежа — как на листе (EPX в new/index.html). */
(function(root){
'use strict';

/* ── счёт ── */
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]], add=(a,b)=>[a[0]+b[0],a[1]+b[1]], mul=(a,k)=>[a[0]*k,a[1]*k], dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const len=a=>Math.hypot(a[0],a[1]), uni=a=>mul(a,1/(len(a)||1)), perp=a=>[-a[1],a[0]], dist=(a,b)=>len(sub(a,b)), mid=(a,b,t)=>add(a,mul(sub(b,a),t==null?.5:t));
const foot=(p,a,d)=>{ d=uni(d); return add(a,mul(d,dot(sub(p,a),d))); };
const cross=(p,d,q,e)=>{ const k=d[0]*e[1]-d[1]*e[0]; if(Math.abs(k)<1e-9) return null; return add(p,mul(d,((q[0]-p[0])*e[1]-(q[1]-p[1])*e[0])/k)); };
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t), rad=g=>g*Math.PI/180, polar=g=>[Math.cos(rad(g)),-Math.sin(rad(g))];
/* угол между прямыми, 0…90° */
const lineAng=(a,b)=>{ const c=Math.abs(dot(uni(a),uni(b))); return Math.acos(Math.min(1,c))*180/Math.PI; };
const rayAng=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(uni(a),uni(b)))))*180/Math.PI;
const F=P=>[-P[0],-P[2]], H=P=>[-P[0],P[1]];                 /* фронтальная и горизонтальная проекции на эпюре (ось Y рисунка вниз) */
const segDist=(p,a,b)=>{ const d=sub(b,a), t=Math.max(0,Math.min(1,dot(sub(p,a),d)/(dot(d,d)||1))); return dist(p,add(a,mul(d,t))); };
const side=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const segSeg=(a,b,c,d)=>{ if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0) return 0; return Math.min(segDist(a,c,d),segDist(b,c,d),segDist(c,a,b),segDist(d,a,b)); };

/* ── случайность из зерна ── */
function hash(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } h^=h>>>15; h=Math.imul(h,2246822507); return (h^h>>>13)>>>0; }
function rng(s){ let a=hash(s); const r=()=>{ a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
  const R={ n:r, i:(a,b)=>a+Math.floor(r()*(b-a+1)), pick:L=>L[Math.floor(r()*L.length)], sign:()=>r()<.5?-1:1,
    mix:L=>{ L=L.slice(); for(let i=L.length-1;i>0;i--){ const j=Math.floor(r()*(i+1)); [L[i],L[j]]=[L[j],L[i]]; } return L; } };
  return R; }

/* ── чертёж: элементы в мм ── */
function Dw(){ const it=[], op=[], D={it,op,
    seg:(p,q,c,n)=>{ it.push({k:'seg',p,q,c:c||'main',n}); return D; },
    /* прямая через две точки с запасом за концы; n — имя линии, оно же подпись у конца */
    line:(p,q,e0,e1,c,n)=>{ const d=uni(sub(q,p)); const a=add(p,mul(d,-e0)), b=add(q,mul(d,e1)); it.push({k:'seg',p:a,q:b,c:c||'aux',n}); if(n) it.push({k:'lab',ends:[a,b],d,l:n,c:c||'aux'}); return D; },
    pt:(p,l,c)=>{ it.push({k:'pt',p,l,c:c||'main'}); return D; },
    lab:(p,l,c)=>{ it.push({k:'lab',p,l,c:c||'main'}); return D; },
    sq:(v,p,q,c)=>{ it.push({k:'sq',v,p,q,c:c||'thin'}); return D; },
    /* кривая по точкам (очерк, окружность); n — имя */
    poly:(pts,c,n)=>{ const X=pts.map(p=>p[0]), Y=pts.map(p=>p[1]); it.push({k:'poly',p:[Math.min(...X),Math.min(...Y)],q:[Math.max(...X),Math.max(...Y)],pts,c:c||'main',n}); return D; },
    circ:(o,r,c,n)=>D.poly(Array.from({length:73},(_,i)=>add(o,mul(polar(i*5),r))),c,n),
    arc:(v,p,q,r,c,l)=>{ it.push({k:'arc',v,p,q,r,c:c||'mark',l}); return D; },
    /* ось проекций: имя у одного конца, плоскости по сторонам — у другого. a — со стороны поворота +90° от p→q, b — с другой */
    axis:(p,q,l,a,b)=>{ it.push({k:'seg',p,q,c:'ax',n:l}); it.push({k:'ax',p,q,l,a,b}); return D; },
    x12:(pts,e)=>{ const X=pts.map(p=>p[0]); e=e==null?9:e; return D.axis([Math.min(...X)-e,0],[Math.max(...X)+e,0],'x_{12}','π_1','π_2'); },
    link:(p,q)=>{ it.push({k:'seg',p,q,c:'link'}); return D; },
    /* варианты ответа: прямая, отрезок, дуга, точка. miss — что перепутал тот, кто это выбрал; у верного пусто */
    oLine:(p,q,miss,cap)=>{ op.push({g:'line',p,q,cap:!!cap,miss:miss||''}); return D; },
    oArc:(v,p,q,miss)=>{ op.push({g:'arc',v,p,q,miss:miss||''}); return D; },
    oPt:(p,miss)=>{ op.push({g:'point',p,miss:miss||''}); return D; },
    oText:(label,miss)=>{ op.push({g:'text',label,miss:miss||''}); return D; } };
  return D; }

/* ── подписи: «_{14}», «_4» — нижний индекс, «^{IV}» — верхний ── */
function toks(l){ const out=[]; let i=0; while(i<l.length){ const ch=l[i]; if(ch==='_'||ch==='^'){ let t; if(l[i+1]==='{'){ const j=l.indexOf('}',i); t=l.slice(i+2,j); i=j+1; } else { t=l[i+1]; i+=2; } out.push({[ch==='_'?'s':'r']:t}); continue; } out.push({t:ch}); i++; } return out; }
const labW=l=>toks(l).reduce((w,x)=>w+(x.s?x.s.length*.43:x.r?x.r.length*.4:/[′″]/.test(x.t)?.3:x.t===' '?.3:/[≡≠=]/.test(x.t)?.62:/[a-zа-я]/.test(x.t)?.55:.64),0);
function labSVG(l,fs){ let h='', off=0; toks(l).forEach(x=>{ const want=x.s?fs*.26:x.r?-fs*.38:0, dy=want-off; off=want; const a=Math.abs(dy)>1e-9?` dy="${dy.toFixed(1)}"`:'';
    h+=x.s||x.r?`<tspan font-size="${(fs*(x.s?.68:.64)).toFixed(1)}"${a}>${x.s||x.r}</tspan>`:a?`<tspan${a}>${x.t}</tspan>`:x.t; }); return h; }

/* ── вид: ширина 328 — блок на телефоне 360 px, единица чертежа равна пикселю ── */
const W=328, IN=272, HMAX=330, FS=16, BR=10.5;
const CL={main:['#15161a',2.2],aux:['#3567b5',1.2],link:['#9dbbe0',.9],ax:['#15161a',1.3],thin:['#15161a',.9],ctx:['#8b919c',1.2],res:['#15161a',2.4],mark:['#c9302c',2],new:['#c9302c',2]};
const LC={main:'#15161a',aux:'#2a5aa6',link:'#2a5aa6',ax:'#15161a',thin:'#15161a',pl:'#5f6168',mark:'#b02a26',new:'#b02a26',ctx:'#5f6168',res:'#15161a'};
const OPT='#3567b5';
const arcPts=(v,p,q,r)=>{ const a0=Math.atan2(p[1]-v[1],p[0]-v[0]); let da=Math.atan2(q[1]-v[1],q[0]-v[0])-a0; while(da>Math.PI) da-=2*Math.PI; while(da<-Math.PI) da+=2*Math.PI;
  const n=Math.max(6,Math.ceil(Math.abs(da)/.12)), out=[]; for(let i=0;i<=n;i++) out.push([v[0]+r*Math.cos(a0+da*i/n),v[1]+r*Math.sin(a0+da*i/n)]); return out; };
const boxHit=(b,a,c,m)=>{ /* отрезок a–c задевает прямоугольник b (центр, полуразмеры) с запасом m */ let t0=0,t1=1; const d=[c[0]-a[0],c[1]-a[1]], h=[b[2]+m,b[3]+m];
  for(let i=0;i<2;i++){ const lo=b[i]-h[i]-a[i], hi=b[i]+h[i]-a[i]; if(Math.abs(d[i])<1e-9){ if(lo>0||hi<0) return false; continue; } let u=lo/d[i], v=hi/d[i]; if(u>v) [u,v]=[v,u]; t0=Math.max(t0,u); t1=Math.min(t1,v); if(t0>t1) return false; } return true; };
const boxBox=(a,b,m)=>Math.abs(a[0]-b[0])<a[2]+b[2]+m&&Math.abs(a[1]-b[1])<a[3]+b[3]+m;
const boxPt=(b,p)=>Math.hypot(Math.max(0,Math.abs(p[0]-b[0])-b[2]),Math.max(0,Math.abs(p[1]-b[1])-b[3]));
const ptsOf=o=>o.g==='point'?[o.P]:o.pts;
const optDist=(p,o)=>{ const L=ptsOf(o); if(L.length===1) return dist(p,L[0]); let m=1e9; for(let i=1;i<L.length;i++) m=Math.min(m,segDist(p,L[i-1],L[i])); return m; };

/* различимость двух вариантов: точки — 30 px; прямые — 13° или заметно разные места; дуги — разные вершины или радиусы */
function apart(a,b){ if(a.g==='point') return dist(a.P,b.P)>=30;
  const far=(x,y)=>Math.max(...[x.pts[0],x.pts[x.pts.length-1],mid(x.pts[0],x.pts[x.pts.length-1])].map(p=>optDist(p,y)));
  if(a.g==='arc') return Math.max(far(a,b),far(b,a))>=12&&Math.max(...a.pts.map(p=>optDist(p,b)))>=12;
  const an=lineAng(sub(a.q_,a.p_),sub(b.q_,b.p_)); if(an>=13) return true; return Math.max(far(a,b),far(b,a))>=26; }

/* масштаб → пиксели → проверка читаемости → подписи → svg. Не читается — null */
function compose(D,R){
  const {it,op}=D, all=[]; it.forEach(o=>{ if(o.p) all.push(o.p); if(o.q) all.push(o.q); }); op.forEach(o=>{ if(o.g==='text') return; all.push(o.p); if(o.g==='line') all.push(o.q); });
  const X=all.map(p=>p[0]), Y=all.map(p=>p[1]), x0=Math.min(...X), x1=Math.max(...X), y0=Math.min(...Y), y1=Math.max(...Y);
  const k=Math.min(IN/(x1-x0),(HMAX-36)/(y1-y0),4.3), px=p=>[(p[0]-(x0+x1)/2)*k+W/2,(p[1]-y0)*k];
  if(k<1.9) return null;
  const S=[], P=[], O=[];
  it.forEach(o=>{ if(o.k==='seg') S.push({a:px(o.p),b:px(o.q),c:o.c,n:o.n}); else if(o.k==='pt') P.push({p:px(o.p),l:o.l,c:o.c}); });
  /* варианты: номера — в случайном порядке, рисунок у всех одинаковый */
  const order=R.mix(op.map((_,i)=>i)); let bad=false;
  const radii=R.mix([30,46,38]);
  order.forEach((i,j)=>{ const o=op[i], e={id:String(j+1),g:o.g,miss:o.miss,label:o.label};
    if(o.g==='point') e.P=px(o.p); else if(o.g==='line'){ e.pts=[px(o.p),px(o.q)]; e.p_=e.pts[0]; e.q_=e.pts[1]; e.cap=o.cap; if(dist(e.p_,e.q_)<24) bad=true; }
    else if(o.g==='arc'){ e.pts=arcPts(px(o.v),px(o.p),px(o.q),radii[j%3]); e.V=px(o.v); }
    O.push(e); });
  if(bad) return null;
  for(let i=0;i<O.length;i++) for(let j=i+1;j<O.length;j++) if(O[i].g!=='text'&&!apart(O[i],O[j])) return null;
  /* точки не слипаются и не стоят «почти на линии» */
  for(let i=0;i<P.length;i++){ for(let j=i+1;j<P.length;j++) if(dist(P[i].p,P[j].p)<17) return null;
    for(const s of S){ const d=segDist(P[i].p,s.a,s.b); if(d>.6&&d<8) return null; }
    for(const o of O){ if(o.g==='point'){ if(dist(o.P,P[i].p)<20) return null; } else if(o.g==='line'){ const d=optDist(P[i].p,o); if(d>.6&&d<7) return null; } } }
  for(const o of O) if(o.g==='point') for(const s of S){ const d=segDist(o.P,s.a,s.b); if(d>.6&&d<8) return null; }
  /* оси разных видов не пересекаются */
  const AX=S.filter(s=>s.c==='ax'); for(let i=0;i<AX.length;i++) for(let j=i+1;j<AX.length;j++) if(segSeg(AX[i].a,AX[i].b,AX[j].a,AX[j].b)<9) return null;
  /* почти совпавшие линии */
  const L=S.concat(O.filter(o=>o.g==='line').map(o=>({a:o.p_,b:o.q_})));
  for(let i=0;i<L.length;i++) for(let j=i+1;j<L.length;j++){ const a=L[i], b=L[j]; if(lineAng(sub(a.b,a.a),sub(b.b,b.a))>5) continue; const d=segSeg(a.a,a.b,b.a,b.b); if(d>.6&&d<7) return null; if(d<=.6&&Math.min(Math.max(...[b.a,b.b].map(p=>dist(p,foot(p,a.a,sub(a.b,a.a))))),Math.max(...[a.a,a.b].map(p=>dist(p,foot(p,b.a,sub(b.b,b.a))))))>1.5) return null; }
  /* прямой угол и отмеченные дуги */
  const extra=[]; it.forEach(o=>{ if(o.k==='arc') extra.push({pts:arcPts(px(o.v),px(o.p),px(o.q),o.r),c:o.c,V:px(o.v),l:o.l});
    if(o.k==='poly') extra.push({pts:o.pts.map(px),c:o.c,n:o.n});
    if(o.k==='sq'){ const v=px(o.v), a=mul(uni(sub(px(o.p),v)),9), b=mul(uni(sub(px(o.q),v)),9); extra.push({pts:[add(v,a),add(add(v,a),b),add(v,b)],c:o.c}); } });

  /* подписи: кандидаты вокруг точки, первый чистый; нет чистого — чертёж не годится */
  const B=[], T=[], hard=S.filter(s=>s.c!=='link'), soft=S.filter(s=>s.c==='link'), ol=[];
  O.forEach(o=>{ if(o.pts) for(let i=1;i<o.pts.length;i++) ol.push([o.pts[i-1],o.pts[i],o]); }); extra.forEach(o=>{ for(let i=1;i<o.pts.length;i++) ol.push([o.pts[i-1],o.pts[i],null]); });
  const clean=(b,own)=>{ if(b[0]-b[2]<3||b[0]+b[2]>W-3) return -1; for(const x of B) if(boxBox(b,x,2)) return -1; for(const q of P) if(boxPt(b,q.p)<4.5) return -1; for(const o of O) if(o.P&&boxPt(b,o.P)<7.5) return -1;
    for(const s of hard) if(boxHit(b,s.a,s.b,1.5)) return -1; for(const s of ol) if(boxHit(b,s[0],s[1],1.5)) return -1;
    let c=0; for(const s of soft) if(boxHit(b,s.a,s.b,0)) c+=3; return c; };
  const put=(cand,own)=>{ let best=null; cand.forEach((b,i)=>{ const c=clean(b,own); if(c<0) return; const v=c+(b[4]||0)+i*.01; if(!best||v<best.v) best={v,b}; }); if(!best) return null; B.push(best.b); return best.b; };
  const ring=(p,w,h,gaps)=>{ const out=[]; gaps.forEach((g,gi)=>{ for(let a=0;a<16;a++){ const d=[Math.cos(a*Math.PI/8),Math.sin(a*Math.PI/8)], t=Math.min(Math.abs(d[0])>1e-6?w/Math.abs(d[0]):1e9,Math.abs(d[1])>1e-6?h/Math.abs(d[1]):1e9); out.push([p[0]+d[0]*(Math.min(t,Math.hypot(w,h))+g),p[1]+d[1]*(Math.min(t,Math.hypot(w,h))+g),w,h,gi*2+(a%4?.3:0)]); } }); return out; };
  /* 1) номера вариантов */
  for(const o of O){ if(o.g==='text') continue; let c=[];
    if(o.P) c=ring(o.P,BR,BR,[8,13]);
    else if(o.g==='arc'){ const m=o.pts[o.pts.length>>1], n=uni(sub(m,o.V)); [13,-14,19].forEach(g=>c.push([...add(m,mul(n,g)),BR,BR,0])); [.25,.75].forEach(t=>{ const q=o.pts[Math.round((o.pts.length-1)*t)], n2=uni(sub(q,o.V)); [13,19].forEach(g=>c.push([...add(q,mul(n2,g)),BR,BR,1])); }); }
    else { const d=uni(sub(o.q_,o.p_)), n=perp(d), L=dist(o.p_,o.q_); if(!o.cap) [[o.q_,1],[o.p_,-1]].forEach(([e,s])=>c.push([...add(e,mul(d,s*(BR+4))),BR,BR,0]));
      [.5,.35,.65,.2,.8,.1,.9].forEach(t=>[1,-1].forEach(s=>[BR+5,BR+9].forEach((g,gi)=>c.push([...add(mid(o.p_,o.q_,t),mul(n,s*g)),BR,BR,.5+Math.abs(t-.5)+gi])))); }
    c=c.filter(b=>{ const own=optDist(b,o); return O.every(z=>z===o||optDist(b,z)>own+7); });
    const b=put(c); if(!b) return null; o.B=b; }
  /* 2) точки: подпись ближе к своей точке, чем к чужой */
  for(const q of P){ if(!q.l) continue; const w=labW(q.l)*FS/2+1, h=FS*.46; const c=ring(q.p,w,h,[5,9,15]).filter(b=>{ const m=boxPt(b,q.p); return P.every(z=>z===q||boxPt(b,z.p)>m+3)&&O.every(z=>!z.P||boxPt(b,z.P)>m+3); });
    const b=put(c); if(!b) return null; T.push({b,l:q.l,c:q.c}); }
  /* 3) углы, линии, оси */
  for(const o of extra){ if(!o.l) continue; const m=o.pts[o.pts.length>>1], n=uni(sub(m,o.V)), w=labW(o.l)*FS/2+1, h=FS*.46, c=[]; [5,10,16,24].forEach((g,i)=>c.push([...add(m,mul(n,g+Math.abs(n[0])*w+Math.abs(n[1])*h)),w,h,i])); const b=put(c.concat(ring(m,w,h,[6,12]).map(x=>{ x[4]+=6; return x; }))); if(!b) return null; T.push({b,l:o.l,c:o.c}); }
  for(const o of it){ if(o.k!=='lab') continue; const w=labW(o.l)*FS/2+1, h=FS*.46; let c=[];
    if(o.p) c=ring(px(o.p),w,h,[5,9,15]); else { const E=o.ends.map(px), d=uni(sub(E[1],E[0])), n=perp(d); [[E[1],1],[E[0],-1]].forEach(([e,s])=>{ [0,-9,-18].forEach((b,bi)=>[1,-1].forEach(t=>c.push([...add(add(e,mul(d,s*b)),mul(n,t*(4+Math.abs(n[0])*w+Math.abs(n[1])*h))),w,h,bi*.5]))); c.push([...add(e,mul(d,s*(4+Math.abs(d[0])*w+Math.abs(d[1])*h))),w,h,.2]); }); }
    const b=put(c); if(!b) return null; T.push({b,l:o.l,c:o.c}); }
  for(const o of it){ if(o.k!=='ax') continue; const A=px(o.p), Z=px(o.q), d=uni(sub(Z,A)), n=perp(d), L=dist(A,Z), h=FS*.46;
    const at=(t,s,w)=>[...add(add(A,mul(d,t)),mul(n,s*(5+Math.abs(n[0])*w+Math.abs(n[1])*h))),w,h];
    const w=labW(o.l)*FS/2+1, wa=labW(o.a)*FS*.44+1, run=[6,16,28,42,56].filter(t=>t<L/2);
    const c=[]; run.forEach((t,i)=>[1,-1].forEach(s=>{ c.push([...at(L-t,s,w),i]); c.push([...at(t,s,w),i+.5]); }));
    const b=put(c); if(!b) return null; T.push({b,l:o.l,c:'ax'});
    for(const [s,l] of [[1,o.a],[-1,o.b]]){ if(!l) continue; const c2=[]; run.concat([70,84].filter(t=>t<L-6)).forEach((t,i)=>{ c2.push([...at(t,s,wa),i]); c2.push([...at(L-t,s,wa),i+.4]); }); const b2=put(c2); if(!b2) return null; T.push({b:b2,l,c:'pl',sm:1}); } }

  /* рамка по всему, что нарисовано */
  let t=1e9, bt=-1e9; const Yy=(y,r)=>{ t=Math.min(t,y-r); bt=Math.max(bt,y+r); }; S.forEach(s=>{ Yy(s.a[1],1); Yy(s.b[1],1); }); P.forEach(q=>Yy(q.p[1],3)); B.forEach(b=>Yy(b[1],b[3])); O.forEach(o=>{ (o.pts||(o.P?[o.P]:[])).forEach(p=>Yy(p[1],6)); }); extra.forEach(o=>o.pts.forEach(p=>Yy(p[1],1)));
  const top=t-6, hh=bt-t+12; if(hh>HMAX+40) return null;
  const f=v=>{ const r=(Math.round(v*100)/100).toString(); return r==='-0'?'0':r; }, xy=p=>f(p[0])+','+f(p[1]-top), nm=n=>n?` data-n="${n}"`:'';
  let g='', s1='', s2='', s3='', s4='';
  S.forEach(s=>{ const c=CL[s.c]||CL.aux, h=`<path d="M${xy(s.a)}L${xy(s.b)}"${nm(s.n)} stroke="${c[0]}" stroke-width="${c[1]}"/>`; if(s.c==='link') s1+=h; else s2+=h; });
  extra.forEach(o=>{ const c=CL[o.c]||CL.thin; s2+=`<path d="M${o.pts.map(xy).join('L')}" stroke="${c[0]}" stroke-width="${c[1]}"${o.V?' data-n="arc"':nm(o.n)}/>`; });
  P.forEach(q=>{ s3+=`<circle cx="${f(q.p[0])}" cy="${f(q.p[1]-top)}" r="3"${nm(q.l)} fill="${LC[q.c]||LC.main}"/>`; });
  T.forEach(q=>{ const fs=q.sm?FS*.86:FS; s4+=`<text x="${f(q.b[0])}" y="${f(q.b[1]-top+fs*.35)}" font-size="${f(fs)}" fill="${LC[q.c]||LC.main}">${labSVG(q.l,fs)}</text>`; });
  let go=''; O.slice().sort((a,b)=>+a.id-+b.id).forEach(o=>{ if(o.g==='text') return; let h='';
    if(o.P) h=`<circle class="fo-m" cx="${f(o.P[0])}" cy="${f(o.P[1]-top)}" r="5.5" fill="#fff" stroke="${OPT}" stroke-width="2.2"/>`;
    else { h=`<polyline class="fo-m" points="${o.pts.map(xy).join(' ')}" stroke="${OPT}" stroke-width="2.2"/>`; if(o.cap){ const n=mul(perp(uni(sub(o.q_,o.p_))),5); h+=`<path class="fo-c" d="${[o.p_,o.q_].filter(e=>P.every(z=>dist(z.p,e)>1)).map(e=>`M${xy(add(e,n))}L${xy(sub(e,n))}`).join('')}" stroke="${OPT}" stroke-width="1.6"/>`; } }
    go+=`<g class="fo" data-o="${o.id}">${h}<circle class="fo-b" cx="${f(o.B[0])}" cy="${f(o.B[1]-top)}" r="${BR-.5}" fill="#fff" stroke="${OPT}" stroke-width="1.4"/><text class="fo-t" x="${f(o.B[0])}" y="${f(o.B[1]-top+4.6)}" font-size="13" fill="${OPT}" stroke="none">${o.id}</text></g>`; });
  g=`<g fill="none" stroke-linecap="round" stroke-linejoin="round">${s1}${s2}</g>${s3}<g fill="none" stroke-linecap="round" stroke-linejoin="round">${go}</g><g text-anchor="middle" stroke="#fff" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${s4}</g>`;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${f(hh)}" role="img" aria-label="Чертёж к задаче" font-family="'NchGost','NchSerif',serif" font-weight="700">${g.replace('<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g class="fo"','<g fill="none" stroke-linecap="round" stroke-linejoin="round" text-anchor="middle"><g class="fo"')}</svg>`;
  return {svg,ops:O.slice().sort((a,b)=>+a.id-+b.id)}; }

/* ── заготовки данных ── */
/* треугольник годится, если на обеих проекциях он не вырождается в прямую: наименьшая высота от 7 мм */
const fatTri=V=>[F,H].every(pr=>{ const [a,b,c]=[pr(V.A),pr(V.B),pr(V.C)]; return Math.abs(side(a,b,c))/Math.max(dist(a,b),dist(b,c),dist(c,a))>=7; });
function tri(R,az,ay,sc){ let V; do V=tri0(R,az,ay,sc); while(!fatTri(V)); return V; }
function tri2(R){ let V; do V=tri20(R); while(!fatTri(V)); return V; }
/* треугольник ABC; az / ay — A средняя по высоте / по глубине: тогда горизонталь / фронталь через A пересекает BC внутри */
function tri0(R,az,ay,sc){ sc=sc||1; const xs=R.mix([R.i(4,10),R.i(30,42),R.i(62,72)]), lev=mid_=>{ const L=[R.i(6,10),R.i(17,22),R.i(29,34)].map(v=>v*sc); if(!mid_) return R.mix(L); const s=R.mix([L[0],L[2]]); return [L[1],s[0],s[1]]; };
  const z=lev(az), y=lev(ay); return ['A','B','C'].reduce((o,n,i)=>{ o[n]=[xs[i],y[i],z[i]]; return o; },{}); }
/* A средняя и по высоте, и по глубине, но в разных долях BC — обе линии уровня через A заметно наклонены */
function tri20(R){ const xs=R.mix([R.i(4,10),R.i(30,42),R.i(62,72)]), two=R.sign()>0?[30,70]:[70,30], lv=t=>{ const a=R.i(6,9), b=R.i(32,36), up=R.sign()>0, v=a+(b-a)*t/100; return up?[v,a,b]:[v,b,a]; };
  const y=lv(two[0]), z=lv(two[1]); const fix=l=>l.map(v=>Math.round(v)); const Y=fix(y), Z=fix(z); return {A:[xs[0],Y[0],Z[0]],B:[xs[1],Y[1],Z[1]],C:[xs[2],Y[2],Z[2]]}; }
const at=(P,Q,i,v)=>mix(P,Q,(v-P[i])/(Q[i]-P[i]));           /* точка прямой PQ, у которой координата i равна v */
/* новая ось: перпендикулярна u, стоит за точками pts на gap; u смотрит в сторону новой плоскости */
function newAxis(pts,u,gap,ext,span){ u=uni(u); const e=perp(u), T=pts.map(p=>dot(p,u)), E=(span||pts).map(p=>dot(p,e)), t=Math.max(...T)+gap, a=Math.min(...E)-ext, b=Math.max(...E)+ext, pos=(s,h)=>add(mul(u,h),mul(e,s));
  return {u,e,p:pos(a,t),q:pos(b,t),O:pos((a+b)/2,t),foot:p=>pos(dot(p,e),t),img:(p,h)=>pos(dot(p,e),t+h),d:p=>t-dot(p,u)}; }
/* имена осей: axis(p→q): сторона +90° — «a». Поворот perp(e)= −u, значит a — старая плоскость, b — новая */
const drawAxis=(D,A,l,old,neu)=>D.axis(A.p,A.q,l,old,neu);
const views=(D,V,names,edges)=>{ names.forEach(n=>D.link(F(V[n]),H(V[n]))); edges.forEach(e=>{ D.seg(F(V[e[0]]),F(V[e[1]])); D.seg(H(V[e[0]]),H(V[e[1]])); }); names.forEach(n=>{ D.pt(F(V[n]),n+'″'); D.pt(H(V[n]),n+'′'); }); return D; };
const ABC=['AB','BC','CA'];
const ratio=(...v)=>{ for(let i=0;i<v.length;i++) for(let j=i+1;j<v.length;j++) if(Math.max(v[i],v[j])/Math.min(v[i],v[j])<1.4) return false; return true; };   /* длины различимы глазом */
const distinct=(ds,g)=>{ for(let i=0;i<ds.length;i++) for(let j=i+1;j<ds.length;j++) if(lineAng(ds[i],ds[j])<g) return false; return true; };
const fan=(D,O,r,list)=>{ list.forEach(([d,m])=>{ d=uni(d); D.oLine(sub(O,mul(d,r)),add(O,mul(d,r)),m); }); return D; };
const down=d=>d[1]<0?mul(d,-1):d;
const OK='Всё верно';
const state=(D,st,list)=>{ list.forEach(([id,label,miss])=>D.oText(label,id===st?'':miss)); return D; };

/* ═════ темы ═════ */
const T={};

/* 1. Куда направить новую ось */
T['os-zameny']={t:'Куда направить новую ось',k:[
  R=>{ const V=tri(R,true,false), D3=at(V.B,V.C,2,V.A[2]), a=H(V.A), d=H(D3), h=sub(d,a), x=[1,0], sd=R.mix(ABC).find(e=>distinct([h,perp(h),perp(sub(H(V[e[1]]),H(V[e[0]]))),x],16)); if(Math.abs(D3[0]-V.A[0])<14||!sd) return null; const ab=sub(H(V[sd[1]]),H(V[sd[0]]));
    const D=views(Dw(),V,['A','B','C'],ABC), pts=[...'ABC'].map(n=>H(V[n])); D.x12(pts); D.line(F(V.A),F(D3),0,0,'aux','h″'); D.line(a,d,0,0,'aux','h′'); D.link(F(D3),d); D.pt(F(D3),'D″','aux'); D.pt(d,'D′','aux');
    fan(D,[-R.i(24,54),Math.max(...pts.map(p=>p[1]))+21],15,[[perp(h)],[h,'Это ось ∥ h′. Плоскость останется на π₄ треугольником, а не прямой.'],[perp(ab),`Это ось ⟂ ${sd[0]}′${sd[1]}′. ${sd} — не горизонталь, и плоскость прямой не станет: смотри на h′.`],[x,'Это ось ∥ x₁₂. Её направление с плоскостью не связано — плоскость прямой не станет.']]);
    return {D,tap:'line',text:'Плоскость ABC нужно увидеть на π₄ прямой линией. Коснись прямой, вдоль которой пойдёт ось x₁₄.',
      why:'Ось x₁₄ ⟂ h′. Тогда π₄ ⟂ горизонтали плоскости, а значит, и самой плоскости: ABC проецируется на π₄ в прямую.'}; },
  R=>{ const A=[R.i(4,14),R.i(6,30),R.i(6,30)], B=[R.i(50,68),R.i(6,30),R.i(6,30)], V={A,B}, a=sub(H(B),H(A)), f=sub(F(B),F(A)); if(!distinct([a,perp(a),[1,0],f],14)) return null;
    const D=views(Dw(),V,['A','B'],['AB']); D.x12([H(A),H(B)]);
    fan(D,[-R.i(24,50),Math.max(A[1],B[1])+20],16,[[a],[perp(a),'Это ось ⟂ A′B′. Такой её ставят, когда отрезок уже ∥ π₁ и его хотят увидеть точкой.'],[[1,0],'Это ось ∥ x₁₂. π₄ не будет параллельна AB — длина исказится.'],[f,'Это направление A″B″. Ось x₁₄ чертят на π₁, её ставят по A′B′.']]);
    return {D,tap:'line',text:'Отрезок AB нужно увидеть на π₄ в натуральную величину. Коснись прямой, вдоль которой пойдёт ось x₁₄.',
      why:'Ось x₁₄ ∥ A′B′. Тогда π₄ ∥ отрезку AB, и на π₄ он виден в натуральную величину.'}; },
  R=>{ const V=tri(R,true,false), D3=at(V.B,V.C,2,V.A[2]), a=H(V.A), d=H(D3), h=sub(d,a); if(Math.abs(D3[0]-V.A[0])<14||lineAng(h,[1,0])<14) return null;
    const st=R.st(['perp','par']), pts=[...'ABC'].map(n=>H(V[n])), u=st==='par'?down(perp(h)):R.sign()>0?h:mul(h,-1), A4=newAxis(pts,u,8,4);
    if([A4.p,A4.q].some(p=>p[1]<5)) return null;
    const e1=V.B.map((v,i)=>v-V.A[i]), e2=V.C.map((v,i)=>v-V.A[i]), nz=Math.abs(e1[0]*e2[1]-e1[1]*e2[0]), nn=Math.hypot(nz,e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2]); if(nz/nn<.45) return null;   /* слишком крутая плоскость: искажение на глаз не видно */
    const D=views(Dw(),V,['A','B','C'],ABC); D.x12(pts); D.line(F(V.A),F(D3),0,0,'aux','h″'); D.line(a,d,0,0,'aux','h′'); D.link(F(D3),d); D.pt(F(D3),'D″','aux'); D.pt(d,'D′','aux'); drawAxis(D,A4,'x_{14}','π_1','π_4');
    const t='Нет. Так было бы при оси '; state(D,st,[['perp','ABC станет прямой линией',t+'⟂ h′, а здесь ось ∥ h′.'],['par','ABC будет искажённым треугольником',t+'∥ h′, а здесь ось ⟂ h′.'],['tv','ABC будет треугольником в натуральную величину','Для этого π₄ должна быть ∥ плоскости ABC. Одной заменой у плоскости общего положения так не сделать.']]);
    return {D,tap:'text',text:'h — горизонталь плоскости ABC. Ось x₁₄ провели, как на чертеже. Что получится на π₄?',
      why:st==='perp'?'Ось ⟂ h′ — значит, π₄ ⟂ плоскости ABC, и плоскость видна прямой линией.':'Ось ∥ h′ — в натуральную величину на π₄ будет только горизонталь h. Чтобы плоскость стала прямой, ось ставят ⟂ h′.'}; }
]};

/* 2. Какое расстояние и с какого вида переносить на новый вид */
const distAxis=(R,a,g)=>newAxis([a],polar(-g),0,0);
function rz(R,lv){ const [z,y,d]=R.mix(lv), A=[0,y,z], a=H(A), g=R.i(25,65)*1, s=R.sign(), u=polar(-(s>0?g:180-g)), e=perp(u), O=add(a,mul(u,d)); return {A,a,z,y,d,u,e,O,N:add(O,mul(u,1))}; }
T['rasst-zameny']={t:'Какое расстояние переносить на новый вид',k:[
  R=>{ const q=rz(R,[R.i(12,15),R.i(21,25),R.i(31,36)]), D=Dw(), a2=F(q.A), L=28; D.axis([-24,0],[24,0],'x_{12}','π_1','π_2'); D.axis(add(q.O,mul(q.e,-20)),add(q.O,mul(q.e,20)),'x_{14}','π_1','π_4');
    D.link(q.O,add(q.O,mul(q.u,L))); D.pt(a2,'A″'); D.pt(q.a,'A′');
    D.oLine(a2,[0,0],'',true); D.oLine([0,0],q.a,'Это координата y — расстояние до π₂. На π₄ переносят высоту, она видна на π₂.',true); D.oLine(q.a,q.O,'Это расстояние от A′ до новой оси. На π₄ откладывают z — его берут с π₂.',true);
    return {D,tap:'line',text:'Строим точку A на π₄: от x₁₄ по линии связи нужно отложить расстояние. Коснись отрезка, который переносят.',
      why:'π₄ ⟂ π₁, поэтому высота точки над π₁ сохраняется. Это z — расстояние от оси x₁₂ до A″.'}; },
  R=>{ const q=rz(R,[R.i(10,12),R.i(21,24),R.i(33,36)]), D=Dw(); D.axis([-24,0],[24,0],'x_{12}','π_1','π_2'); D.axis(add(q.O,mul(q.e,-20)),add(q.O,mul(q.e,20)),'x_{14}','π_1','π_4');
    D.link(F(q.A),q.a); D.link(q.a,add(q.O,mul(q.u,41))); D.pt(F(q.A),'A″'); D.pt(q.a,'A′'); D.sq(q.O,q.a,add(q.O,q.e));
    const P=v=>add(q.O,mul(q.u,v)); D.oPt(P(q.z)); D.oPt(P(q.y),'Здесь от x₁₄ отложили y — расстояние от x₁₂ до A′. Нужна высота z, она на π₂.'); D.oPt(P(q.d),'Здесь повторили расстояние от A′ до x₁₄. Нужна высота z, она на π₂.');
    return {D,tap:'point',text:'Какая точка — проекция A на π₄?',why:'По линии связи от x₁₄ откладывают z — расстояние от x₁₂ до A″: высота над π₁ при замене π₂ на π₄ не меняется.'}; },
  R=>{ const q=rz(R,[R.i(11,13),R.i(20,23),R.i(32,35)]), D=Dw(), st=R.st(['ok','y','d','skew']), sk=R.sign()*R.i(12,16), X=st==='skew'?add(q.O,mul(q.e,sk)):q.O, dir=uni(sub(X,q.a));
    const v=st==='y'?q.y:st==='d'?q.d:q.z, A4=st==='skew'?add(X,mul(dir,v/dot(dir,q.u))):add(q.O,mul(q.u,v)); const E=[-20,20,dot(sub(A4,q.O),q.e)-7,dot(sub(A4,q.O),q.e)+7];
    D.axis([-24,0],[24,0],'x_{12}','π_1','π_2'); D.axis(add(q.O,mul(q.e,Math.min(...E))),add(q.O,mul(q.e,Math.max(...E))),'x_{14}','π_1','π_4'); D.link(F(q.A),q.a); D.link(q.a,A4); D.pt(F(q.A),'A″'); D.pt(q.a,'A′'); D.pt(A4,'A^{IV}','new');
    state(D,st,[['ok',OK,'Нет, ошибка есть. Сравни расстояние от x₁₄ с высотой A″ и проверь угол линии связи с осью.'],['y','От x₁₄ отложили y вместо z','Сравни: расстояние от x₁₄ здесь не равно расстоянию от x₁₂ до A′.'],['d','От x₁₄ отложили расстояние от A′ до x₁₄','Сравни отрезки по обе стороны от x₁₄: они не равны.'],['skew','Линия связи не ⟂ x₁₄','Посмотри на угол: линия связи здесь ⟂ x₁₄.']]);
    return {D,tap:'text',text:'Точку A построили на π₄. Что скажешь?',why:'Линия связи идёт из A′ ⟂ x₁₄, и на ней от x₁₄ откладывают z — расстояние от x₁₂ до A″.'+({ok:' Здесь так и сделано.',y:' Здесь отложили y.',d:' Здесь повторили расстояние от A′ до оси.',skew:' Здесь линия связи идёт наискось.'})[st]}; }
]};

/* 3. Вторая замена: расстояние — от x₁₄ на π₁ */
function two(R,lv){ const [z,d1,d4]=R.mix(lv), y=R.i(10,16), s=R.sign(), g=R.i(8,42), A=[0,y,z], a=H(A), u=s>0?polar(-g):polar(180+g), e=perp(u), O=add(a,mul(u,d1)), a4=add(O,mul(u,z));
  const g2=R.i(38,80), u2=s>0?polar(g2):polar(180-g2), e2=perp(u2), O2=add(a4,mul(u2,d4)); return {A,a,y,z,d1,d4,u,e,O,a4,u2,e2,O2,s}; }
function twoDraw(D,q,L){ D.axis([-13,0],[13,0],'x_{12}','π_1','π_2'); D.axis(add(q.O,mul(q.e,-17)),add(q.O,mul(q.e,17)),'x_{14}','π_1','π_4'); D.axis(add(q.O2,mul(q.e2,-16)),add(q.O2,mul(q.e2,16)),'x_{45}','π_4','π_5'); D.pt(F(q.A),'A″'); D.pt(q.a,'A′'); D.pt(q.a4,'A^{IV}'); return D; }
T['vtoraya-zamena']={t:'Расстояние при второй замене',k:[
  R=>{ const q=two(R,[R.i(11,13),R.i(18,21),R.i(26,30)]), D=twoDraw(Dw(),q); D.link([0,0],q.a); D.link(q.O2,add(q.O2,mul(q.u2,18)));
    D.oLine(q.a,q.O,'',true); D.oLine(q.O,q.a4,'Это z: его откладывали в первой замене. Теперь заменяют π₁, и расстояние берут с π₁.',true); D.oLine(q.a4,q.O2,'Это расстояние на π₄ до новой оси. Оно задаёт только место оси x₄₅, на π₅ его не переносят.',true); D.oLine(F(q.A),[0,0],'Это z на π₂. Во второй замене π₂ уже не участвует: остались π₁, π₄ и π₅.',true);
    return {D,tap:'line',text:'Вторая замена: строим A на π₅. Какое расстояние отложить от x₄₅? Коснись отрезка.',why:'Во второй замене π₁ меняют на π₅, а π₄ остаётся. От x₄₅ откладывают расстояние с заменяемой плоскости π₁ — от оси x₁₄ до A′.'}; },
  R=>{ const q=two(R,[R.i(9,11),R.i(19,21),R.i(29,32)]), D=twoDraw(Dw(),q); D.link(F(q.A),q.a); D.link(q.a,q.a4); D.link(q.a4,add(q.O2,mul(q.u2,36)));
    const P=v=>add(q.O2,mul(q.u2,v)); D.oPt(P(q.d1)); D.oPt(P(q.z),'Здесь от x₄₅ отложили z. Во второй замене z не нужен: бери расстояние от x₁₄ до A′.'); D.oPt(P(q.d4),'Здесь повторили расстояние от A на π₄ до x₄₅. Нужно расстояние от x₁₄ до A′.');
    return {D,tap:'point',text:'Вторая замена. Какая точка — проекция A на π₅?',why:'От x₄₅ откладывают расстояние от x₁₄ до A′: оно показывает, как далеко точка от π₄, а π₄ при второй замене остаётся.'}; },
  R=>{ const q=two(R,[R.i(10,12),R.i(18,21),R.i(28,31)]), st=R.st(['ok','z','d4']), D=twoDraw(Dw(),q), P5=add(q.O2,mul(q.u2,{ok:q.d1,z:q.z,d4:q.d4}[st])); D.link(F(q.A),q.a); D.link(q.a,q.a4); D.link(q.a4,P5); D.pt(P5,'A^V','new');
    state(D,st,[['ok',OK,'Нет. Сравни расстояние точки от x₄₅ с расстоянием от x₁₄ до A′ — они разные.'],['z','Отложили z, как в первой замене','Сравни: точка стоит от x₄₅ не на расстоянии z.'],['d4','Взяли с π₄ расстояние до x₄₅','Сравни отрезки по обе стороны от x₄₅: они не равны.']]);
    return {D,tap:'text',text:'Вторая замена: точку A построили на π₅. Что скажешь?',why:'На π₅ от x₄₅ откладывают расстояние от x₁₄ до A′, его берут на π₁.'+({ok:' Здесь так и сделано.',z:' Здесь взяли z — это расстояние для первой замены.',d4:' Здесь взяли расстояние с π₄.'})[st]}; }
]};

/* 4. Натуральная величина отрезка: прямоугольный треугольник */
function ab(R){ const A=[R.i(6,14),R.i(8,34),R.i(8,16)], B=[R.i(38,52),R.i(8,34),0]; B[2]=A[2]+R.i(11,24); const s=R.sign(); if(s<0){ const x=A[0]; A[0]=B[0]; B[0]=x; } return {A,B,dz:B[2]-A[2],dy:Math.abs(B[1]-A[1]),dx:Math.abs(A[0]-B[0])}; }
T['nat-vel']={t:'Натуральная величина отрезка',k:[
  R=>{ const q=ab(R), {A,B}=q, a=H(A), b=H(B); if(q.dy<10||Math.abs(A[2]-q.dz)<5||Math.abs(q.dy-q.dz)<5) return null; const p=down(perp(uni(sub(b,a)))), D=Dw(), L=[B[0],A[1],0]; D.x12([a,b]);
    D.seg(F(A),F(B)); D.seg(a,b); D.link([-A[0],0],a); D.link([-B[0],0],F([B[0],0,A[2]])); D.link([-B[0],0],b); D.link(F(A),F([B[0],0,A[2]])); D.link(a,H(L)); D.seg(b,add(b,mul(p,26)),'aux'); D.sq(b,a,add(b,p),'aux');
    D.pt(F(A),'A″').pt(F(B),'B″').pt(a,'A′').pt(b,'B′');
    D.oLine(F(B),F([B[0],0,A[2]]),'',true); D.oLine(F(A),[-A[0],0],'Это z одной точки A. Нужна разность высот концов, а не вся высота.',true); D.oLine(H(L),b,'Это Δy. Он уже вошёл в длину A′B′ — второй катет берут с π₂.',true);
    return {D,tap:'line',text:'Ищем натуральную величину AB. К A′B′ в точке B′ провели перпендикуляр. Коснись отрезка, который на нём откладывают.',why:'Катеты треугольника — проекция A′B′ и разность высот концов Δz с π₂. Тогда гипотенуза — натуральная величина AB.'}; },
  R=>{ const q=ab(R), {A,B}=q, a=H(A), b=H(B), p=mul(down(perp(uni(sub(b,a)))),1), t=add(b,mul(p,q.dz)), D=Dw(); if(q.dy<11) return null; D.x12([a,b]); D.link(F(A),a); D.link(F(B),b); D.sq(b,a,t,'aux'); D.pt(F(A),'A″').pt(F(B),'B″').pt(a,'A′').pt(b,'B′').pt(t,'','aux');
    D.oLine(a,t); D.oLine(a,b,'Это проекция A′B′. Отрезок наклонён к π₁, поэтому его проекция короче.'); D.oLine(b,t,'Это катет Δz — разность высот концов, а не длина отрезка.'); D.oLine(F(A),F(B),'Это проекция A″B″. Отрезок наклонён и к π₂, поэтому она тоже короче.');
    return {D,tap:'line',text:'На A′B′ построили прямоугольный треугольник, второй катет — Δz. Коснись натуральной величины AB.',why:'Натуральная величина — гипотенуза: катеты — проекция A′B′ и разность высот Δz.'}; },
  R=>{ const q=ab(R), {A,B}=q, a=H(A), b=H(B), zb=B[2], st=R.st(['ok','zb','dy']); if(q.dy<7||!ratio(q.dz,zb,q.dy)) return null; const v={ok:q.dz,zb,dy:q.dy}[st], p=down(perp(uni(sub(b,a)))), t=add(b,mul(p,v)), D=Dw(); D.x12([a,b]);
    D.link(F(A),a); D.link(F(B),b); D.link(F(A),F([B[0],0,A[2]])); D.link(a,H([B[0],A[1],0])); D.seg(F(A),F(B)); D.seg(a,b); D.sq(b,a,t,'aux'); D.seg(b,t,'aux'); D.seg(a,t,'new'); D.pt(F(A),'A″').pt(F(B),'B″').pt(a,'A′').pt(b,'B′').pt(t,'B_0','new');
    state(D,st,[['ok',OK,'Нет. Сравни катет B′B₀ с разностью высот A″ и B″.'],['zb','Катет — вся высота точки B, а не Δz','Сравни: катет B′B₀ не равен расстоянию от x₁₂ до B″.'],['dy','Катет — Δy, а не Δz','Сравни: катет B′B₀ не равен разности y концов на π₁.']]);
    return {D,tap:'text',text:'Натуральную величину AB нашли как A′B₀. Что скажешь?',why:'Катет ⟂ A′B′ равен Δz — насколько B″ выше A″.'+({ok:' Здесь так и есть: A′B₀ — натуральная величина.',zb:' Здесь отложили всю высоту от x₁₂, гипотенуза вышла длиннее.',dy:' Здесь отложили Δy, а он уже есть в A′B′.'})[st]}; }
]};

/* 5. Горизонталь и фронталь плоскости. v=0 — горизонталь (сначала на π₂), v=1 — фронталь (сначала на π₁) */
const LV=[{i:2,f:F,g:H,p:'″',q:'′',n:'h',N:'горизонталь',G:'Горизонталь',pf:'π₂',pg:'π₁',P:'D'},{i:1,f:H,g:F,p:'′',q:'″',n:'f',N:'фронталь',G:'Фронталь',pf:'π₁',pg:'π₂',P:'E'}];
T['gorizontal']={t:'Горизонталь и фронталь плоскости',k:[
  R=>{ const v=R.pick(LV), V=tri(R,v.i===2,v.i===1,1.1), X=at(V.B,V.C,v.i,V.A[v.i]); if(Math.abs(X[0]-V.A[0])<12) return null; const g=n=>v.g(V[n]), ga=g('A'), gx=v.g(X), D=views(Dw(),V,['A','B','C'],ABC); D.x12([...'ABC'].map(n=>H(V[n])));
    D.line(v.f(V.A),v.f(X),0,0,'aux',v.n+v.p); D.pt(v.f(X),v.P+v.p,'aux'); D.oPt(gx); const miss=[], far=p=>D.op.every(o=>dist(o.p,p)>8.5);
    const on=(a,b,p)=>p&&dist(a,p)+dist(p,b)-dist(a,b)<1e-6;
    const add1=(p,m)=>{ if(p&&far(p)) D.oPt(p,m); };
    const w=cross(ga,[1,0],g('B'),sub(g('C'),g('B'))); if(on(g('B'),g('C'),w)) add1(w,`Здесь ${v.n}${v.q} провели ∥ x₁₂. У ${v.n==='h'?'горизонтали':'фронтали'} ∥ x₁₂ только проекция на ${v.pf}.`);
    ['B','C'].forEach(n=>{ const s=cross(gx,[0,1],ga,sub(g(n),ga)); if(on(ga,g(n),s)) add1(s,`Эта точка на стороне A${v.q}${n}${v.q}. А ${v.P} лежит на BC.`); });
    add1(mid(g('B'),g('C')),`Это середина B${v.q}C${v.q}. Точку берут не на глаз, а по линии связи из ${v.P}${v.p}.`); if(D.op.length<3) return null; D.op.length=Math.min(D.op.length,4);
    return {D,tap:'point',text:`${v.G} ${v.n} проходит через A и пересекает BC в точке ${v.P}. Где проекция ${v.P}${v.q}?`,why:`${v.P} лежит на BC, поэтому ${v.P}${v.q} — на B${v.q}C${v.q} и на одной линии связи с ${v.P}${v.p}. Через A${v.q} и ${v.P}${v.q} проходит ${v.n}${v.q}.`}; },
  R=>{ const v=R.pick(LV), V=tri2(R), h=at(V.B,V.C,2,V.A[2]), f=at(V.B,V.C,1,V.A[1]), h1=sub(H(h),H(V.A)), f2=sub(F(f),F(V.A)); if(Math.abs(h[0]-V.A[0])<14||Math.abs(f[0]-V.A[0])<14||!distinct([h1,[1,0]],15)||!distinct([f2,[1,0]],15)) return null;
    const D=Dw(); D.x12([...'ABC'].map(n=>H(V[n]))); views(D,V,['A','B','C'],ABC); const ln=(a,d,m)=>{ d=uni(d); const L=17; D.oLine(add(a,mul(d,-L)),add(a,mul(d,L)),m); }, hz=v.n==='h';
    ln(F(V.A),[1,0],hz?'':'Это h″ — с неё начинают горизонталь. У фронтали ∥ x₁₂ проекция на π₁.'); ln(H(V.A),[1,0],hz?'Это f′ — с неё начинают фронталь. У горизонтали ∥ x₁₂ проекция на π₂.':'');
    ln(H(V.A),h1,hz?'Это h′. Её направление пока неизвестно: сначала h″, потом точка на BC по линии связи.':'Это h′ — проекция горизонтали, а нужна фронталь.'); ln(F(V.A),f2,hz?'Это f″ — проекция фронтали, а нужна горизонталь.':'Это f″. Её направление пока неизвестно: сначала f′, потом точка на BC по линии связи.');
    return {D,tap:'line',text:`Нужна ${v.N} плоскости ABC через точку A. Коснись прямой, которую проводят первой.`,why:hz?'Все точки горизонтали на одной высоте, поэтому h″ ∥ x₁₂ — с неё и начинают. Потом h′ — через точку на BC по линии связи.':'Все точки фронтали на одном расстоянии от π₂, поэтому f′ ∥ x₁₂ — с неё и начинают. Потом f″ — через точку на BC по линии связи.'}; },
  R=>{ const v=R.pick(LV), V=tri(R,v.i===2,v.i===1,1.1), X=at(V.B,V.C,v.i,V.A[v.i]), st=R.st(['ok','par','off']); if(Math.abs(X[0]-V.A[0])<14) return null; const g=n=>v.g(V[n]), ga=g('A'), gx=v.g(X); if(lineAng(sub(gx,ga),[1,0])<15) return null; let y=gx;
    if(st==='par') y=[gx[0],ga[1]]; if(st==='off'){ const t=(X[0]-V.B[0])/(V.C[0]-V.B[0]), k=t>.5?t-R.i(20,30)/100:t+R.i(20,30)/100; y=mid(g('B'),g('C'),k); if(Math.abs(y[0]-gx[0])<8||Math.abs(y[0]-ga[0])<7||lineAng(sub(y,ga),[1,0])<14) return null; }
    if(st==='par'&&segDist(y,g('B'),g('C'))<5) return null;
    const D=views(Dw(),V,['A','B','C'],ABC), q=v.q; D.x12([...'ABC'].map(n=>H(V[n]))); D.line(v.f(V.A),v.f(X),0,0,'aux',v.n+v.p); D.pt(v.f(X),v.P+v.p,'aux'); D.line(ga,y,0,0,'new',v.n+q); D.pt(y,v.P+q,'new');
    state(D,st,[['ok',OK,`Нет. Проверь ${v.P}${q}: она должна быть и на B${q}C${q}, и на одной линии связи с ${v.P}${v.p}.`],['par',`${v.n}${q} провели ∥ x₁₂, ${v.P}${q} не на B${q}C${q}`,`Посмотри на ${v.n}${q}: она не параллельна x₁₂.`],['off',`${v.P}${q} не на линии связи с ${v.P}${v.p}`,`Проверь по вертикали: ${v.P}${v.p} и ${v.P}${q} на одной линии связи.`]]);
    return {D,tap:'text',text:`Построили ${v.N} ${v.n} плоскости ABC через точку A. Что скажешь?`,why:`${v.n}${v.p} ∥ x₁₂ и пересекает B${v.p}C${v.p} в ${v.P}${v.p}; ${v.P}${q} — по линии связи на B${q}C${q}; ${v.n}${q} — через A${q} и ${v.P}${q}.`+({ok:' Здесь так и сделано.',par:` Здесь ${v.P}${q} оказалась вне BC.`,off:` Здесь ${v.P}${q} сдвинута с линии связи.`})[st]}; }
]};

/* 6. Перпендикуляр к плоскости. Плоскость задана горизонталью h и фронталью f, они пересекаются в A */
function hf(R){ const A=[R.i(30,36),R.i(17,22),R.i(17,22)], sh=R.sign(), sf=R.sign(), ah=R.i(20,62), af=R.i(20,62); return {A,h:[Math.cos(rad(ah)),sh*Math.sin(rad(ah)),0],f:[Math.cos(rad(af)),0,sf*Math.sin(rad(af))]}; }
function hfDraw(D,q,L){ const e=(d,k)=>q.A.map((v,i)=>v+d[i]*k); [['h',q.h],['f',q.f]].forEach(([n,d])=>{ const l=d===q.h||d[2]===0?L:L, k=Math.min(L,13/Math.max(.3,Math.abs(d[1]),Math.abs(d[2]))); D.line(F(e(d,-k)),F(e(d,k)),0,0,'aux',n+'″'); D.line(H(e(d,-k)),H(e(d,k)),0,0,'aux',n+'′'); }); D.link(F(q.A),H(q.A)); D.pt(F(q.A),'A″').pt(H(q.A),'A′'); return D; }
const hD=q=>H(q.h), fD=q=>F(q.f);
T['perp-plosk']={t:'Перпендикуляр к плоскости',k:[
  R=>{ const q=hf(R), S=[q.A[0]+R.sign()*R.i(34,40),R.i(18,26),R.i(18,26)], v1=R.sign()>0, h=hD(q), f=fD(q), own=v1?h:f, oth=v1?f:h, ds=[perp(own),[0,1],own,perp(oth)]; if(!distinct(ds,14)) return null;
    const D=hfDraw(Dw(),q,20), O=v1?H(S):F(S), a=v1?'′':'″', n=v1?'h′':'f″', o=v1?'f′':'h″', far=v1?'f″':'h′'; D.x12([H(S),[-q.A[0]-17,0],[-q.A[0]+17,0]],4); D.link(F(S),H(S)); D.pt(F(S),'S″').pt(H(S),'S′');
    fan(D,O,15,[[ds[0]],[ds[1],`Это прямая ⟂ ${o}. Она просто ⟂ x₁₂ и про наклон плоскости ничего не говорит.`],[ds[2],`Это прямая ∥ ${n}. А перпендикуляр к плоскости ⟂ ${v1?'горизонтали':'фронтали'}.`],[ds[3],`Здесь прямой угол взяли с ${far} — это линия с другого вида. На ${v1?'π₁':'π₂'} работает ${n}.`]]);
    return {D,tap:'line',text:`Плоскость задана горизонталью h и фронталью f. Из точки S проводят перпендикуляр n. Коснись проекции n${a}.`,why:v1?'n ⟂ h, а горизонталь ∥ π₁, поэтому прямой угол виден на π₁: n′ ⟂ h′.':'n ⟂ f, а фронталь ∥ π₂, поэтому прямой угол виден на π₂: n″ ⟂ f″.'}; },
  R=>{ const q=hf(R), S=[q.A[0]+R.sign()*R.i(32,38),R.i(18,26),R.i(18,26)], st=R.st(['ok','n1','n2']), h=hD(q), f=fD(q); let a=perp(h), b=perp(f); const bad=d=>{ const c=[[0,1],d,[Math.cos(rad(45)),Math.sin(rad(45))],[Math.cos(rad(45)),-Math.sin(rad(45))]].filter(x=>lineAng(x,perp(d))>=22); return R.pick(c); };
    if(st==='n1') a=bad(h); if(st==='n2') b=bad(f); const D=hfDraw(Dw(),q,20); D.x12([H(S),[-q.A[0]-17,0],[-q.A[0]+17,0]],4); D.link(F(S),H(S)); const ln=(O,d,l)=>{ d=uni(d); D.line(add(O,mul(d,-14)),add(O,mul(d,14)),0,0,'new',l); }; ln(F(S),b,'n″'); ln(H(S),a,'n′'); D.pt(F(S),'S″').pt(H(S),'S′');
    state(D,st,[['ok',OK,'Нет. Проверь два прямых угла: n′ с h′ и n″ с f″.'],['n1','n′ должна быть ⟂ h′, а она не ⟂','Проверь на π₁: n′ и h′ здесь под прямым углом.'],['n2','n″ должна быть ⟂ f″, а она не ⟂','Проверь на π₂: n″ и f″ здесь под прямым углом.'],['x','n″ должна быть ⟂ h″, а она не ⟂','h″ всегда ∥ x₁₂: прямой угол с h виден только на π₁. На π₂ проверяют f″.']]);
    return {D,tap:'text',text:'Из S провели перпендикуляр n к плоскости (h, f). Что скажешь?',why:'У перпендикуляра к плоскости n′ ⟂ h′ и n″ ⟂ f″.'+({ok:' Здесь оба угла прямые.',n1:' Здесь нарушено n′ ⟂ h′.',n2:' Здесь нарушено n″ ⟂ f″.'})[st]}; },
  R=>{ const q=hf(R), v1=R.sign()>0, e=(d,k)=>q.A.map((v,i)=>v+d[i]*k), D=Dw(); if(lineAng(hD(q),[1,0])<20) return null; D.x12([[-q.A[0]-17,0],[-q.A[0]+17,0]],8); D.link(F(q.A),H(q.A)); D.pt(F(q.A),'A″').pt(H(q.A),'A′');
    const L=(d,pr,m)=>{ const k=Math.min(19,14/Math.max(.3,Math.abs(d[1]),Math.abs(d[2]))); D.oLine(pr(e(d,-k)),pr(e(d,k)),m); };
    L(q.h,H,v1?'':'Это h′ — к ней ⟂ проекция n′. Для n″ смотри на π₂.'); L(q.f,F,v1?'Это f″ — к ней ⟂ проекция n″. Для n′ смотри на π₁.':''); L(q.h,F,v1?'Это h″. Прямой угол с h на π₂ искажён, а n′ строят на π₁.':'Это h″. Горизонталь не ∥ π₂, прямой угол с ней на π₂ искажён.'); L(q.f,H,v1?'Это f′. Фронталь не ∥ π₁, прямой угол с ней на π₁ искажён.':'Это f′. Прямой угол с f на π₁ искажён, а n″ строят на π₂.');
    return {D,tap:'line',text:`Плоскость задана горизонталью и фронталью через точку A. Коснись линии, перпендикулярно которой проводят n${v1?'′':'″'} — проекцию перпендикуляра к плоскости.`,why:v1?'n′ ⟂ h′: горизонталь ∥ π₁, поэтому прямой угол с ней на π₁ не искажается. h′ — наклонная линия на π₁, у f′ направление ∥ x₁₂.':'n″ ⟂ f″: фронталь ∥ π₂, поэтому прямой угол с ней на π₂ не искажается. f″ — наклонная линия на π₂, у h″ направление ∥ x₁₂.'}; }
]};

/* 7. Вращение вокруг горизонтали h: радиус */
function rot(R,p,dz){ const a=R.i(18,62)*R.sign(), hd=[Math.cos(rad(a)),Math.sin(rad(a)),0], zh=R.i(7,10), C=[40,R.i(20,26),zh], n=[-hd[1],hd[0],0], s=n[1]>0?1:-1, B=[0,1,2].map(i=>C[i]+n[i]*s*p); B[2]+=dz; return {hd,h:H(hd),O:C,B,o:H(C),b:H(B),u:uni(sub(H(B),H(C))),p,dz,r:Math.hypot(p,dz),zh}; }
function rotDraw(D,q,l){ const e=k=>q.O.map((v,i)=>v+q.hd[i]*k); D.line(H(e(-l)),H(e(l)),0,0,'aux','h′'); return e; }
T['radius-vrash']={t:'Радиус вращения',k:[
  R=>{ const q=rot(R,R.i(15,24),R.i(13,22)); if(!ratio(q.p,q.r)||dist(F(q.O),F(q.B))>.88*q.r) return null; const D=Dw(), s=R.sign(), t=add(q.b,mul(uni(q.h),s*q.dz)), e=rotDraw(D,q,20), P=[H(e(-20)),H(e(20)),q.b,q.o,t]; D.x12(P,3); D.line(F(e(-20)),F(e(20)),0,0,'aux','h″'); D.link(F(q.B),q.b); D.link(F(q.O),q.o); D.sq(q.b,q.o,t); D.pt(F(q.B),'B″').pt(F(q.O),'O″').pt(q.b,'B′').pt(q.o,'O′').pt(t,'','aux');
    D.oLine(q.o,t); D.oLine(q.o,q.b,'Это проекция радиуса. OB наклонён к π₁, поэтому O′B′ короче самого радиуса.'); D.oLine(q.b,t,'Это Δz — только катет треугольника.'); D.oLine(F(q.O),F(q.B),'Это проекция O″B″. OB наклонён и к π₂ — она тоже короче радиуса.');
    return {D,tap:'line',text:'Точку B вращают вокруг горизонтали h, центр — O. На O′B′ построен прямоугольный треугольник с катетом Δz. Коснись радиуса вращения.',why:'Радиус — натуральная величина OB. Это гипотенуза: катеты — O′B′ и разность высот Δz точек O и B.'}; },
  R=>{ const q=rot(R,R.i(14,22),R.i(18,26)); if(q.r-q.p<9.5||q.p+q.dz-q.r<9.5) return null; const D=Dw(), s=R.sign(), t=add(q.b,mul(uni(q.h),s*q.dz)), e=rotDraw(D,q,18), Z=v=>add(q.o,mul(q.u,v)); D.link(Z(-q.p-6),Z(q.p+q.dz+6)); D.seg(q.o,q.b); D.seg(q.b,t,'aux'); D.seg(q.o,t,'aux'); D.sq(q.b,q.o,t,'aux'); D.pt(q.b,'B′').pt(q.o,'O′').pt(t,'','aux');
    D.oPt(Z(q.r)); D.oPt(Z(-q.p),'Здесь отложили O′B′ — проекцию радиуса. Нужна гипотенуза треугольника.'); D.oPt(Z(q.p+q.dz),'Здесь сложили катеты O′B′ и Δz. Радиус — гипотенуза, она короче их суммы.');
    return {D,tap:'point',text:'Точку B повернули вокруг горизонтали h до высоты оси. Катеты треугольника — O′B′ и Δz. Где окажется B?',why:'От O′ откладывают радиус — гипотенузу треугольника. Она равна натуральной величине OB.'}; },
  R=>{ const q=rot(R,R.i(15,21),R.i(15,21)), st=R.st(['ok','p','sum']), sm=q.p+q.dz; if(!ratio(q.r,q.p)&&q.r/q.p<1.36||sm/q.r<1.36) return null; const D=Dw(), s=R.sign(), t=add(q.b,mul(uni(q.h),s*q.dz)); rotDraw(D,q,18); const Z=v=>add(q.o,mul(q.u,v)), B0=Z(-{ok:q.r,p:q.p,sum:sm}[st]);
    D.seg(q.o,B0,'link'); D.seg(q.o,q.b); D.seg(q.b,t,'aux'); D.seg(q.o,t,'aux'); D.sq(q.b,q.o,t,'aux'); D.pt(q.b,'B′').pt(q.o,'O′').pt(t,'','aux').pt(B0,'B_0','new'); D.lab(mid(q.b,t),'Δz','aux');
    state(D,st,[['ok',OK,'Нет. Сравни O′B₀ с гипотенузой треугольника.'],['p','Отложили O′B′ вместо радиуса','Сравни: O′B₀ не равен O′B′.'],['sum','Сложили O′B′ и Δz','Сравни: O′B₀ короче суммы катетов.']]);
    return {D,tap:'text',text:'Точку B повернули вокруг горизонтали h до высоты оси и получили B₀. Что скажешь?',why:'O′B₀ должен быть равен гипотенузе — натуральной величине OB.'+({ok:' Здесь так и есть.',p:' Здесь взяли O′B′ — она короче радиуса.',sum:' Здесь сложили катеты — вышло больше радиуса.'})[st]}; }
]};

/* 8. Точка вращается по следу плоскости, перпендикулярной оси */
T['sled-vrash']={t:'По какой линии движется точка',k:[
  R=>{ const fr=R.sign()<0, a=R.i(20,62)*R.sign(), c=[36,R.i(16,20),R.i(16,20)], d=fr?[Math.cos(rad(a)),0,Math.sin(rad(a))]:[Math.cos(rad(a)),Math.sin(rad(a)),0], e=k=>c.map((v,i)=>v+d[i]*k), B=[c[0]+R.sign()*R.i(20,26),R.i(20,34),R.i(20,34)], k0=Math.min(18,14/Math.abs(Math.sin(rad(a)))), E=e(R.sign()*k0*.7);
    const pr=fr?F:H, p2=fr?H:F, n=fr?'f':'h', q=fr?'″':'′', w=fr?'′':'″', ax=pr(d), b=pr(B), toE=sub(pr(E),b); if(segDist(b,pr(e(-k0)),pr(e(k0)))<12||!distinct([perp(ax),[0,1],ax,toE],14)) return null;
    const D=Dw(); D.x12([pr(e(-k0)),pr(e(k0)),b],8); D.line(pr(e(-k0)),pr(e(k0)),0,0,'aux',n+q); D.line(p2(e(-k0)),p2(e(k0)),0,0,'aux',n+w); D.link(F(B),H(B)); D.link(F(E),H(E)); D.pt(F(B),'B″').pt(H(B),'B′').pt(F(E),'A″','aux').pt(H(E),'A′','aux');
    fan(D,b,15,[[perp(ax)],[[0,1],`Это линия ⟂ x₁₂. Она верна, только когда ${n}${q} ∥ x₁₂.`],[ax,`Это линия ∥ ${n}${q}. Точка движется не вдоль оси, а по окружности вокруг неё.`],[toE,`Это сторона A${q}B${q}. Точка A на оси неподвижна, но B движется не к ней.`]]);
    return {D,tap:'line',text:`B вращают вокруг ${fr?'фронтали f':'горизонтали h'}. По какой линии на ${fr?'π₂':'π₁'} движется её проекция? Коснись.`,why:`B движется по окружности в плоскости ⟂ оси. Ось ∥ ${fr?'π₂':'π₁'}, поэтому эта плоскость видна прямой: она проходит через B${q} и ⟂ ${n}${q}.`}; },
  R=>{ const q=rot(R,R.i(16,22),R.i(12,18)), st=R.st(['ok','v','sd']), D=Dw(), e=rotDraw(D,q,19), A=H(e(R.sign()*R.i(9,14))), v=down([0,1]), sd=uni(sub(q.b,A)); if(!distinct([q.u,[0,1],sd],17)) return null;
    const far=q.r-q.p+R.i(8,12), s=v; let B0=add(q.o,mul(q.u,q.r+4)); const go=st==='ok'?q.u:st==='v'?(dot(q.u,s)>0?s:mul(s,-1)):sd; B0=add(q.b,mul(go,far)); D.seg(A,q.b); if(st!=='sd') D.seg(A,B0,'aux'); D.link(q.b,B0); D.pt(A,'A′').pt(q.b,'B′').pt(B0,'B_0','new'); D.axis([Math.min(A[0],q.b[0],q.o[0],B0[0])-16,0],[Math.max(A[0],q.b[0],q.o[0],B0[0])+16,0],'x_{12}','π_1','');
    state(D,st,[['ok',OK,'Нет. Проверь угол между B′B₀ и h′.'],['v','B₀ сдвинули ⟂ x₁₂, а нужно ⟂ h′','Проверь: B′B₀ не перпендикулярна x₁₂.'],['sd','B₀ на продолжении A′B′','Проверь: A′, B′ и B₀ не на одной прямой.']]);
    return {D,tap:'text',text:'Точку B повернули вокруг горизонтали h: была B′, стала B₀. A лежит на оси. На той ли прямой стоит B₀?',why:'B₀ стоит на прямой через B′ ⟂ h′ — это след плоскости, в которой вращается точка.'+({ok:' Здесь так и есть.',v:' Здесь её сдвинули по линии связи.',sd:' Здесь её сдвинули вдоль стороны.'})[st]}; },
  R=>{ const a=R.i(8,40)*R.sign(), h=polar(a), n=down(perp(h)), pb=R.i(10,14), zb=R.i(14,18), rb=Math.hypot(pb,zb), k=R.i(135,165)/100, xb=R.sign()*R.i(8,15), O=[0,40], B=add(add(O,mul(h,xb)),mul(n,pb)), C=add(add(O,mul(h,-xb*k)),mul(n,-pb*k)), B0=add(add(O,mul(h,xb)),mul(n,rb));
    const c0=cross(C,n,B0,sub(O,B0)), w1=cross(C,[0,1],B0,sub(O,B0)), dr=uni(sub(O,B0)), w2=add(O,mul(dr,dist(O,C))), oc=foot(C,O,h), w3=add(oc,mul(n,-rb)); const D=Dw(); D.line(add(O,mul(h,-27)),add(O,mul(h,27)),0,0,'aux','h′'); D.seg(B,C); D.link(B,B0); D.pt(B,'B′').pt(C,'C′').pt(O,'D′').pt(B0,'B_0','aux'); D.line(B0,O,0,dist(O,c0)+14,'aux');
    D.oPt(c0); [[w1,'Эта точка на линии связи через C′. А C движется по прямой ⟂ h′.'],[w3,'Здесь для C взяли радиус точки B. У каждой точки радиус свой.'],[w2,'Здесь от D′ отложили D′C′ — длину проекции, а DC в натуральную величину длиннее.']].forEach(([p,m])=>{ if(p&&D.op.length<4&&D.op.every(o=>dist(o.p,p)>8)&&dist(p,C)>6) D.oPt(p,m); }); if(D.op.length<3) return null;
    return {D,tap:'point',text:'B, C и D — на одной прямой, D лежит на оси h. B повернули вокруг h и получили B₀. Где окажется точка C?',why:'D на оси неподвижна, поэтому C₀ — на прямой B₀D′. И C движется по прямой через C′ ⟂ h′. Их пересечение — C₀.'}; }
]};

/* 9. Угол прямой с плоскостью. Вид π₄: плоскость ABC — прямая, SA ∥ π₄, ось x₁₄ — это π₁ */
function edge(R,o){ o=o||{}; const t=R.i(-14,14), s=R.sign(), de=R.i(o.d0||18,o.d1||42), fi=R.i(o.f0||28,o.f1||62), ca=d=>{ const a=rad(d); return [s*Math.cos(a),-Math.sin(a)]; }, rt=p=>{ const c=Math.cos(rad(t)), q=Math.sin(rad(t)); return [p[0]*c-p[1]*q,p[0]*q+p[1]*c]; };
  const A=[0,-R.i(6,10)], pd=ca(de), sd=ca(de+fi), L=R.i(30,40), S=add(A,mul(sd,L)), ln=R.i(42,54), C=add(A,mul(pd,ln)), B=add(A,mul(pd,ln*R.i(35,65)/100)), K=foot(S,A,pd), X=[S[0],0], Q=cross(A,sd,[0,0],[1,0]);
  const all=[A,S,C,K]; const x0=Math.min(...all.map(p=>p[0]),Q[0])-6, x1=Math.max(...all.map(p=>p[0]),Q[0])+6; const q={A,S,C,B,K,X,Q,p:[x0,0],q:[x1,0],N:cross(S,[0,1],A,pd)}; for(const k in q) q[k]=rt(q[k]); q.de=de; q.fi=fi; q.s=s; return q; }
const IVL=n=>n+'^{IV}';
T['ugol-plosk']={t:'Угол прямой с плоскостью',k:[
  R=>{ const q=edge(R), D=Dw(); if(!distinct([sub(q.C,q.A),sub(q.q,q.p),sub(q.K,q.S)],16)||lineAng(sub(q.S,q.A),sub(q.q,q.p))<16||dist(q.K,q.B)<5) return null; D.seg(q.A,q.S); D.pt(q.A,IVL('A')).pt(q.S,IVL('S')).pt(q.B,IVL('B')).pt(q.C,IVL('C')); const ex=uni(sub(q.C,q.A)), e2=uni(sub(q.K,q.S));
    D.oLine(sub(q.A,mul(ex,4)),add(q.C,mul(ex,5))); D.sq(q.K,q.S,q.C); D.it.push({k:'lab',ends:[q.p,q.q],l:'x_{14}',c:'ax'}); D.oLine(q.p,q.q,'Это ось x₁₄ — так на π₄ видна π₁. Вышел бы угол SA с π₁, а не с ABC.'); D.oLine(q.S,add(q.K,mul(e2,5)),'Это перпендикуляр к плоскости. Угол с ним дополняет нужный до 90°.');
    return {D,tap:'line',text:'На π₄ плоскость ABC видна прямой, а отрезок SA — в натуральную величину. Между SA и какой линией измеряют угол SA с плоскостью ABC? Коснись её.',why:'Угол прямой с плоскостью ABC — между SA и прямой, в которую эта плоскость проецируется на π₄.'}; },
  R=>{ /* настоящая величина треугольника SAT: вращение вокруг его горизонтали AT; n — перпендикуляр к ABC */
    const A=[R.i(50,60),R.i(10,18),14], a=rad(R.i(20,70)*R.sign()), g=rad(R.i(25,65)), nn=[Math.cos(a)*Math.sin(g),Math.sin(a)*Math.sin(g),Math.cos(g)], S=[R.i(26,42),R.i(24,44),14+R.i(18,30)]; const k=(S[2]-A[2])/nn[2], T3=S.map((v,i)=>v-nn[i]*k), sa=A.map((v,i)=>v-S[i]), st=T3.map((v,i)=>v-S[i]), l3=v=>Math.hypot(...v), psi=Math.acos((sa[0]*st[0]+sa[1]*st[1]+sa[2]*st[2])/l3(sa)/l3(st))*180/Math.PI;
    if(psi<24||psi>68||Math.abs(psi-45)<8) return null; const s=H(S), A1=H(A), T1=H(T3), o=foot(s,A1,sub(T1,A1)), p=dist(s,o), r=Math.hypot(p,S[2]-A[2]); if(p<6||dist(A1,T1)<16) return null; const sgn=dot(sub(s,o),perp(sub(T1,A1)))>0?1:-1, S0=add(o,mul(uni(perp(sub(T1,A1))),sgn*r)); const v=Math.round(psi), D=Dw(), lim=[A1,T1,S0,s]; if(Math.max(...lim.map(z=>z[0]))-Math.min(...lim.map(z=>z[0]))>80) return null;
    D.line(A1,T1,7,7,'aux','h′'); D.seg(s,A1,'ctx'); D.seg(s,T1,'ctx'); D.link(o,S0); D.seg(S0,A1); D.seg(S0,T1); D.pt(A1,'A′').pt(T1,'T′').pt(s,'S′','ctx').pt(S0,'S_0'); D.arc(S0,A1,T1,26,'mark',v+'°');
    D.oText((90-v)+'°'); D.oText(v+'°','Это угол SA с перпендикуляром ST. Угол с плоскостью дополняет его до 90°.'); D.oText((180-v)+'°','Угол прямой с плоскостью не бывает больше 90°. Дополняй до 90°, а не до 180°.'); D.oText((90+v)+'°','Угол прямой с плоскостью не бывает больше 90°. Из 90° вычитай, а не прибавляй.');
    return {D,tap:'text',text:`ST ⟂ плоскости ABC. Треугольник SAT повернули вокруг горизонтали AT до натуральной величины: угол между SA и ST — ${v}°. Чему равен угол SA с плоскостью ABC?`,why:`Угол прямой с плоскостью и угол этой прямой с перпендикуляром к плоскости вместе дают 90°: φ = 90° − ${v}° = ${90-v}°.`}; },
  R=>{ const q=edge(R,{d0:20,f0:30,f1:55}), D=Dw(), st=R.st(['pl','p1','n']); D.axis(q.s>0?q.p:q.p,q.q,'x_{14}','π_1','π_4'); D.line(q.A,q.C,4,4,'main'); if(st==='p1') D.seg(q.Q,q.A,'thin'); D.seg(q.A,q.S); if(st==='n'){ D.seg(q.S,q.K,'aux'); D.sq(q.K,q.S,q.C,'aux'); } D.pt(q.A,IVL('A')).pt(q.S,IVL('S')).pt(q.C,IVL('C')).pt(q.B,IVL('B'));
    if(st==='pl') D.arc(q.A,q.S,q.C,34); else if(st==='n') D.arc(q.S,q.A,q.K,30); else { const e=dot(sub(q.S,q.Q),sub(q.q,q.p))>0?q.q:q.p; if(dist(e,q.Q)<14) return null; D.arc(q.Q,q.A,e,24); }
    state(D,st,[['pl','Угол SA с плоскостью ABC',st==='p1'?'Дуга идёт от оси x₁₄, а не от прямой ABC.':'Дуга идёт от перпендикуляра, а не от прямой ABC.'],['p1','Угол SA с плоскостью π₁','Угол с π₁ отсчитывают от оси x₁₄. Здесь дуга не у оси.'],['n','Угол SA с перпендикуляром к ABC','Перпендикуляр к ABC был бы ⟂ прямой ABC. Дуга начинается не от него.']]);
    return {D,tap:'text',text:'На π₄ плоскость ABC видна прямой, SA — в натуральную величину. Какой угол отмечен дугой?',why:'Угол с плоскостью ABC — от прямой, в которую она проецируется. Угол с π₁ — от оси x₁₄. '+({pl:'Здесь дуга между SA и ABC.',p1:'Здесь дуга между SA и x₁₄.',n:'Здесь дуга между SA и перпендикуляром к ABC.'})[st]}; }
]};

/* 10. Двугранный угол: ребро AB на π₅ — точка. Точки π₅ считаем двумя заменами из координат */
function dihedral(R){ const r=()=>[R.i(5,75),R.i(5,60),R.i(5,60)], A=r(), B=r(), C=r(), S=r(), d3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], s3=(a,b)=>a.map((v,i)=>v-b[i]), L=v=>Math.hypot(...v), h=Math.hypot(B[0]-A[0],B[1]-A[1]); if(h<25||Math.abs(B[2]-A[2])<8) return null;
  const e1=[(B[0]-A[0])/h,(B[1]-A[1])/h,0], n1=[-e1[1],e1[0],0], im4=P=>[d3(s3(P,A),e1),P[2]], dd=P=>d3(s3(P,A),n1)+70, a4=im4(A), t=uni(sub(im4(B),a4)), nrm=perp(t);   /* x₁₄ ∥ A′B′ на расстоянии 70 от A′; x₄₅ ⟂ AB на π₄ */
  const im5=P=>[dot(sub(im4(P),a4),nrm),-dd(P)], V=im5(A); if(dist(V,im5(B))>1e-6) return null; return {V,C:im5(C),S:im5(S)}; }
T['dvugr-ugol']={t:'Двугранный угол',k:[
  R=>{ const q=dihedral(R); if(!q) return null; return dvArc(R,q,null); },
  R=>{ const g=R.i(22,62)*R.sign(), t=R.i(0,24)*R.sign(), L=R.i(30,38), ax=polar(t), up=polar(t+90), d=polar(t+g), a=add([0,0],mul(up,g>0?9:9+L*Math.sin(rad(-g)))), b=add(a,mul(d,L)), D=Dw(); if(!distinct([d,perp(d),ax,up],14)) return null;
    const x0=Math.min(0,0)-6; D.axis(mul(ax,x0),mul(ax,Math.max(dot(b,ax),20)+34),'x_{14}','π_1','π_4'); D.seg(a,b); [a,b].forEach(p=>D.link(p,foot(p,[0,0],ax))); D.pt(a,IVL('A')).pt(b,IVL('B'));
    const O=add(b,add(mul(ax,20),mul(up,g>0?2:10))); fan(D,O,14,[[perp(d)],[d,'Это ось ∥ AB. На π₅ ребро снова будет отрезком, а не точкой.'],[ax,'Это ось ∥ x₁₄. Ребро AB к ней не перпендикулярно — точкой оно не станет.'],[up,'Это ось ⟂ x₁₄. Ставить её нужно относительно AB, а не старой оси.']]);
    return {D,tap:'line',text:'На π₄ ребро AB видно в натуральную величину. На π₅ оно должно стать точкой. Коснись прямой, вдоль которой пойдёт ось x₄₅.',why:'Ось x₄₅ ⟂ проекции AB на π₄. Тогда ребро ⟂ π₅ и видно точкой, грани — прямыми, и угол между ними не искажён.'}; },
  R=>{ const q=dihedral(R); if(!q) return null; return dvArc(R,q,R.st(['ok','adj','ax'])); }
]};
/* общий чертёж на π₅: st=null — дуги-варианты, иначе отмечена одна дуга */
function dvArc(R,q,st){ const V=q.V, c=sub(q.C,V), s=sub(q.S,V), th=rayAng(c,s); if(th<38||th>142||Math.abs(th-90)<14) return null; const rc=R.i(26,32), rs=R.i(26,32), C=add(V,mul(uni(c),rc)), S=add(V,mul(uni(s),rs)), lens=[len(c),len(s)]; if(lens[0]<12||lens[1]<12) return null;
  const pts=[V,C,S], y=Math.max(...pts.map(p=>p[1]))+9, Q=cross(V,c,[0,y],[1,0]); if(!Q||lineAng(c,[1,0])<22||Math.abs(Q[0]-V[0])>44) return null; const back=mul(uni(c),-16), dn=c[1]>0, E=dn?add(V,back):Q, top=dn?Q:E; if(!dn&&dist(V,Q)<13) return null;
  const xs=[V,C,S,Q].map(p=>p[0]), D=Dw(), ax0=[Math.min(...xs)-10,y], ax1=[Math.max(...xs)+10,y]; D.axis(ax0,ax1,'x_{45}','π_4','π_5'); D.seg(V,C); D.seg(V,S); D.seg(C[1]>V[1]?C:V,Q,'thin'); if(dn) D.seg(V,E,'thin'); D.pt(V,'A^V≡B^V').pt(C,'C^V').pt(S,'S^V');
  const bk=add(V,back), toV=V, e=R.sign()>0?ax1:ax0; const arcs={ok:[V,C,S],adj:[V,S,bk],ax:[Q,V,e]};
  const m={adj:'Это смежный угол: одна сторона — продолжение грани за ребро. Грани идут от ребра к C и к S.',ax:'Это угол грани ABC с осью x₄₅. Он зависит от места оси, а не от пирамиды.'};
  if(!st){ D.oArc(...arcs.ok); D.oArc(...arcs.adj,m.adj); D.oArc(...arcs.ax,m.ax); return {D,tap:'line',text:'На π₅ ребро AB — точка, грани ABC и ABS — прямые. Коснись дуги, которая показывает двугранный угол между гранями.',why:'Двугранный угол — между лучами от ребра к C и к S. Продолжение грани за ребро в пирамиду не входит.'}; }
  D.arc(...arcs[st],32); state(D,st,[['ok','Да, это он',st==='adj'?'Нет. Одна сторона этого угла — продолжение грани за ребро, а не сама грань.':'Нет. Вершина этой дуги на оси, а двугранный угол — у ребра.'],['adj','Нет, это смежный с ним угол',st==='ok'?'У смежного угла одна сторона — продолжение грани за ребро. Здесь обе стороны — сами грани.':'У смежного угла вершина тоже у ребра. Здесь вершина дуги на оси.'],['ax','Нет, это угол грани с осью x₄₅','Угол с осью имеет вершину на x₄₅. Посмотри, где вершина дуги.']]);
  return {D,tap:'text',text:'На π₅ ребро AB — точка, грани ABC и ABS — прямые. Отмечен ли здесь двугранный угол между гранями?',why:'Двугранный угол — между лучами от ребра к C и к S.'+({ok:' Здесь отмечен он.',adj:' Здесь отмечен смежный: в сумме они дают 180°.',ax:' Здесь отмечен угол с осью.'})[st]}; }

/* 11. Расстояние до плоскости. На π₄ плоскость ABC — прямая */
T['rasst-plosk']={t:'Расстояние до плоскости',k:[
  R=>{ const q=edge(R,{d0:18,d1:40,f0:30,f1:70}), D=Dw(), vs=R.mix(['A','B','C']); D.axis(q.p,q.q,'x_{14}','π_1','π_4'); D.line(q.A,q.C,3,3,'main'); D.pt(q.A,IVL('A')).pt(q.B,IVL('B')).pt(q.C,IVL('C')).pt(q.S,IVL('S')); const ds=[sub(q.K,q.S),sub(q.X,q.S)]; if(!distinct(ds,16)||dist(q.K,q.B)<5||dist(q.K,q.C)<5) return null;
    D.oLine(q.S,q.K); D.oLine(q.S,q.X,'Это перпендикуляр к оси x₁₄. Он показывает высоту S над π₁, а не расстояние до ABC.'); let n=0; for(const v of vs){ const d=sub(q[v],q.S); if(n<1&&ds.every(x=>lineAng(x,d)>=16)){ ds.push(d); n++; D.oLine(q.S,q[v],`Это отрезок до вершины ${v}. Он длиннее: кратчайшее расстояние — по перпендикуляру.`); } } if(!n) return null;
    return {D,tap:'line',text:'На π₄ плоскость ABC видна прямой. Коснись отрезка, который равен расстоянию от S до плоскости ABC.',why:'Расстояние от точки до плоскости — длина перпендикуляра. На π₄ это отрезок из S ⟂ прямой ABC, он виден в натуральную величину.'}; },
  R=>{ const q=edge(R,{d0:22,d1:42,f0:35,f1:70}), D=Dw(); D.axis(q.p,q.q,'x_{14}','π_1','π_4'); const d=uni(sub(q.C,q.A)), all=[q.A,q.C,q.K,q.N], t=all.map(p=>dot(sub(p,q.A),d)); D.seg(add(q.A,mul(d,Math.min(...t)-4)),add(q.A,mul(d,Math.max(...t)+4))); D.pt(q.S,IVL('S')); D.oPt(q.K); D.oPt(q.N,'Эта точка под S по перпендикуляру к x₁₄. Нужен перпендикуляр к прямой ABC.'); const v=[q.A,q.C].find(p=>dist(p,q.K)>10&&dist(p,q.N)>10); if(!v) return null; D.lab(v,IVL(v===q.A?'A':'C'),'main'); D.oPt(v,'Это вершина. Высота приходит не в вершину, а в основание перпендикуляра.'); D.lab(add(q.A,mul(d,Math.max(...t)+4)),'ABC','main');
    return {D,tap:'point',text:'На π₄ плоскость ABC видна прямой. Из S опускают на неё высоту. Где её основание?',why:'Высота ⟂ плоскости ABC, поэтому на π₄ её проводят из S ⟂ прямой ABC. Основание — на пересечении.'}; },
  R=>{ const q=edge(R,{d0:20,d1:40,f0:32,f1:64}), D=Dw(), st=R.st(['ok','ax','vt']), v=st==='vt'?R.pick(['A','C']):'', M={ok:q.K,ax:q.X,vt:q[v||'A']}[st]; if(st==='vt'&&(rayAng(sub(q.K,q.S),sub(M,q.S))<20||lineAng(sub(M,q.S),sub(q.X,q.S))<16)) return null; if(st!=='vt'&&[q.A,q.C].some(p=>segDist(p,q.S,M)<7)) return null;
    D.axis(q.p,q.q,'x_{14}','π_1','π_4'); D.line(q.A,q.C,3,3,'main'); D.seg(q.S,M,'new'); D.pt(q.A,IVL('A')).pt(q.C,IVL('C')).pt(q.S,IVL('S')); if(st!=='vt') D.pt(M,'M','new');
    state(D,st,[['ok',OK,'Нет. Расстояние — по перпендикуляру к прямой ABC, а здесь угол не прямой.'],['ax','Отрезок ⟂ x₁₄, а нужно ⟂ прямой ABC','Проверь: красный отрезок здесь не ⟂ оси x₁₄.'],['vt','Измерили до вершины, а не по перпендикуляру','Проверь, где конец отрезка: он не в вершине треугольника.']]);
    return {D,tap:'text',text:'На π₄ плоскость ABC видна прямой. Расстояние от S до ABC измерили по красному отрезку. Что скажешь?',why:'Расстояние до плоскости на π₄ — отрезок из S ⟂ прямой ABC.'+({ok:' Здесь так и есть.',ax:' Здесь отрезок ⟂ оси — это высота S над π₁.',vt:' Здесь отрезок идёт в вершину, он длиннее.'})[st]}; }
]};

/* 12. Принадлежность */
T['prinadl']={t:'Точка на прямой и в плоскости',k:[
  R=>{ const A=[R.i(4,10),R.i(8,34),R.i(8,34)], B=[R.i(54,64),R.i(8,34),R.i(8,34)], t=R.pick([R.i(22,40),R.i(60,78)])/100, K=mix(A,B,t), a=H(A), b=H(B), k=H(K), D=views(Dw(),{A,B},['A','B'],['AB']); if(Math.abs(A[1]-B[1])<12) return null; D.x12([a,b]); D.pt(F(K),'K″','aux'); D.oPt(k);
    const far=p=>D.op.every(o=>dist(o.p,p)>8.5); [[[k[0],K[2]],'Здесь глубину взяли равной высоте. Точка не на A′B′ — значит, и не на прямой AB.'],[mid(a,b,1-t),'Точка на A′B′, но не на одной линии связи с K″. Скорее всего, отмерили от другого конца.'],[mid(a,b),'Это середина A′B′. Место точки задаёт линия связи из K″.'],[[k[0],A[1]],'Точка на линии связи, но не на A′B′ — значит, и не на прямой AB.']].forEach(([p,m])=>{ if(D.op.length<4&&far(p)&&!(m[0]!=='Т'&&m[0]!=='Э'&&segDist(p,a,b)<4)) D.oPt(p,m); }); if(D.op.length<3) return null;
    return {D,tap:'point',text:'Точка K лежит на прямой AB. Дана K″. Где K′?',why:'Точка лежит на прямой, если её проекции — на одноимённых проекциях прямой и на одной линии связи. Поэтому K′ — на A′B′ прямо под K″.'}; },
  R=>{ const V=tri(R,false,false,1.1), M=mix(V.B,V.C,R.i(35,65)/100), K=mix(V.A,M,R.i(42,66)/100), D=views(Dw(),V,['A','B','C'],ABC), a=H(V.A), k=H(K), m=H(M); if(Math.abs(M[0]-V.A[0])<16||Math.abs(K[0]-M[0])<7) return null; D.x12([...'ABC'].map(n=>H(V[n]))); D.seg(F(V.A),F(M),'aux'); D.seg(a,m,'aux'); D.pt(F(M),'1″','aux').pt(m,'1′','aux').pt(F(K),'K″','main'); D.oPt(k); const far=p=>D.op.every(o=>dist(o.p,p)>8.5);
    const on=(x,y,p)=>p&&dist(x,p)+dist(p,y)-dist(x,y)<1e-6, L=[]; ['B','C'].forEach(n=>{ const s=cross(k,[0,1],a,sub(H(V[n]),a)); if(on(a,H(V[n]),s)) L.push([s,`Эта точка на стороне A′${n}′. А K″ лежит на A″1″, не на стороне.`]); }); const s=cross(k,[0,1],H(V.B),sub(H(V.C),H(V.B))); if(on(H(V.B),H(V.C),s)) L.push([s,'Эта точка на стороне B′C′. А K″ лежит на A″1″, не на стороне.']);
    const tk=dist(a,k)/dist(a,m); L.push([mid(a,m,tk>.5?tk-R.i(30,40)/100:tk+R.i(30,40)/100),'Точка на A′1′, но не на одной линии связи с K″.'],[[k[0],K[2]],'Здесь глубину взяли равной высоте. Точка не на A′1′ — значит, не в плоскости ABC.']); L.forEach(([p,t])=>{ if(D.op.length<4&&far(p)&&dist(p,k)>8) D.oPt(p,t); }); if(D.op.length<3) return null;
    return {D,tap:'point',text:'Точка K лежит в плоскости ABC. Через неё провели прямую A1 плоскости. Где K′?',why:'Точка лежит в плоскости, если лежит на прямой этой плоскости. K — на A1, поэтому K′ — на A′1′ и на одной линии связи с K″.'}; },
  R=>{ const A=[R.i(4,10),R.i(8,34),R.i(8,34)], B=[R.i(54,64),R.i(8,34),R.i(8,34)], t=R.i(25,75)/100, K=mix(A,B,t), st=R.st(['ok','h','f','lk']), D=views(Dw(),{A,B},['A','B'],['AB']); let f=F(K), h=H(K); const o=R.sign()*R.i(7,11); if(st==='h') h=[h[0],h[1]+o]; if(st==='f') f=[f[0],f[1]+o]; if(st==='lk') h=H(mix(A,B,t>.5?t-R.i(22,35)/100:t+R.i(22,35)/100)); if(h[1]<5||f[1]>-5) return null; D.x12([H(A),H(B)]); D.pt(f,'K″','new').pt(h,'K′','new');
    state(D,st,[['ok','Да, лежит','Нет. Проверь всё: K″ на A″B″, K′ на A′B′ и обе на одной линии связи.'],['h','Нет: K′ не на A′B′','Посмотри на π₁: K′ лежит на A′B′.'],['f','Нет: K″ не на A″B″','Посмотри на π₂: K″ лежит на A″B″.'],['lk','Нет: K′ и K″ не на одной линии связи','Проверь по вертикали: K′ и K″ на одной линии связи.']]);
    return {D,tap:'text',text:'Лежит ли точка K на прямой AB?',why:'K лежит на AB, только если K′ на A′B′, K″ на A″B″ и обе проекции на одной линии связи.'+({ok:' Здесь выполнено всё.',h:' Здесь K′ мимо A′B′.',f:' Здесь K″ мимо A″B″.',lk:' Здесь проекции на прямых, но на разных линиях связи — это не одна точка прямой.'})[st]}; }
]};

/* ═════ пересечение поверхностей (ДЗ 4) ═════ */
/* на π₂: конус с вертикальной осью i и цилиндр с осью j из точки O на ней; d — направление j. Возвращает точки чертежа */
function coneCyl(R,D){ const a=R.i(17,22), h=R.i(44,54), z=R.i(11,17), s=R.sign(), g=rad(R.i(12,38)), d=[s*Math.cos(g),-Math.sin(g)], n=perp(d), r=R.i(6,8), O=[0,-z], S=[0,-h], A=[-a,0], B=[a,0], E=s>0?B:A, N=add(O,mul(d,R.i(40,48))), on=p=>cross(p,d,S,sub(E,S));
  const K=on(O), q=[1,-1].map(t=>add(O,mul(n,t*r))), w=q.map(on); if(w.some(p=>!p||p[1]>-2||p[1]<-h+6)) return null;
  D.seg(A,S).seg(S,B).seg(A,B); D.line(S,[0,0],6,7,'aux','i″'); D.line(O,N,8,7,'aux','j″'); w.forEach((p,i)=>D.seg(p,add(N,mul(n,(i?-1:1)*r)))); D.seg(add(N,mul(n,r)),add(N,mul(n,-r))); return {O,S,K,N,C:[0,0]}; }
const ringPt=(o,r,g)=>add(o,mul(polar(g),r));

/* 13. Посредник */
T['posrednik']={t:'Какой посредник выбрать',k:[
  R=>{ const D=Dw(), q=coneCyl(R,D); if(!q) return null; D.oPt(q.O);
    R.mix([['S','Это вершина конуса. Она на оси i, но не на оси j: цилиндр такая сфера по окружности не разрежет.'],['C','Это центр основания конуса. Он на оси i, но не на оси j.'],['K','Здесь ось j проходит через очерк конуса. На оси i этой точки нет.'],['N','Это конец оси j. На оси i его нет: конус такая сфера по окружности не разрежет.']]).slice(0,3).forEach(([k,m])=>D.oPt(q[k],m));
    return {D,tap:'point',text:'Оси i и j конуса и цилиндра пересекаются, обе ∥ π₂. Тела рассекают сферами. Где их общий центр?',why:'Сфера режет тело вращения по окружности, если её центр на оси тела. Значит, центр нужен сразу на обеих осях — в точке, где они пересекаются.'}; },
  R=>{ const D=Dw(), st=R.st(['hor','fr','sph']), M={hor:{fr:'Оси здесь вертикальны. Фронтальная плоскость разрежет конус по гиперболе.',sph:'Оси здесь параллельны, общей точки у них нет.'},fr:{hor:'Оси здесь ⟂ π₂. Окружности дают плоскости ⟂ осям, а это не горизонтальные.',sph:'Оси здесь параллельны, общей точки у них нет.'},sph:{hor:'Ось j наклонена: цилиндр такая плоскость режет по эллипсу.',fr:'Обе оси ∥ π₂. Фронтальная плоскость разрежет конус по гиперболе.'}}[st];
    if(st==='sph'){ if(!coneCyl(R,D)) return null; }
    else if(st==='hor'){ const a=R.i(18,24), h=R.i(42,52), s=R.sign(), c=s*R.i(17,24), r=R.i(8,11), H=R.i(28,40); D.seg([-a,0],[0,-h]).seg([0,-h],[a,0]).seg([-a,0],[a,0]); D.line([0,-h],[0,0],6,7,'aux','i″'); D.seg([c-r,0],[c-r,-H]).seg([c+r,0],[c+r,-H]).seg([c-r,-H],[c+r,-H]).seg([c-r,0],[c+r,0]); D.line([c,-H],[c,0],6,7,'aux','j″'); }
    else { const r=R.i(18,22), p=r-R.i(6,8), q=R.i(12,15), g=R.pick([R.i(-30,30),R.i(150,210)]), J=ringPt([0,0],R.i(22,27),g); if(Math.abs(dist(J,[0,0])-r)<2.5) return null; D.circ([0,0],r,'main').circ([0,0],p,'main').circ(J,q,'main'); D.pt([0,0],'i″','aux').pt(J,'j″','aux'); }
    state(D,st,[['hor','Горизонтальными плоскостями',M.hor],['fr','Фронтальными плоскостями',M.fr],['sph','Сферами с центром на обеих осях',M.sph]]);
    return {D,tap:'text',text:'На π₂ два тела вращения с осями i и j. Чем их рассекать, чтобы на обоих получились окружности?',why:'Тело вращения режут по окружности плоскость ⟂ оси и сфера с центром на оси.'+({hor:' Здесь обе оси вертикальны — годятся горизонтальные плоскости.',fr:' Здесь обе оси ⟂ π₂ и видны точками — годятся фронтальные плоскости.',sph:' Здесь оси пересекаются — годятся сферы с центром в их общей точке.'})[st]}; },
  R=>{ const D=Dw(), a=R.i(17,21), b=R.i(13,16), L=R.i(21,26), g=R.i(0,359), C=ringPt([0,0],L,g), t=(L*L+a*a-b*b)/(2*L*a); if(Math.abs(t)>.92) return null; const f=Math.acos(t)*180/Math.PI, s=R.sign(), X=ringPt([0,0],a,g+s*f), Y=ringPt([0,0],a,g-s*f);
    D.circ([0,0],a,'main','k′').circ(C,b,'aux','c′'); D.lab(ringPt([0,0],a,g+180),'k′','main').lab(ringPt(C,b,g),'c′','aux'); D.oPt(X);
    D.oPt(ringPt([0,0],a,g+180-s*R.i(35,70)),'Эта точка на k, но не на c. Она лежит на конусе, а на цилиндре — нет.'); D.oPt(ringPt(C,b,g-s*R.i(25,55)),'Эта точка на c, но не на k. Она лежит на цилиндре, а на конусе — нет.'); D.oPt(mid(X,Y),'Эта точка внутри обеих окружностей, а не на них. Она внутри тел, не на поверхности.');
    return {D,tap:'point',text:'Плоскость Σ режет конус по окружности k, а цилиндр — по окружности c. Какая точка лежит на линии пересечения тел?',why:'Точка линии пересечения лежит на обоих телах сразу. В плоскости Σ это общая точка двух сечений — окружностей k и c.'}; }
]};

/* 14. Опорные точки и вид линии */
T['opornye']={t:'Опорные точки и вид линии пересечения',k:[
  R=>{ const D=Dw(), q=R.i(34,38), r=R.i(9,12), s=R.sign(), c=R.i(r+9,q-r-3), H=R.i(q+6,q+12), z=x=>-Math.sqrt(q*q-x*x), P=x=>[s*x,z(x)]; if(c+r>q-3) return null;
    D.poly(Array.from({length:61},(_,i)=>mul(polar(i*3),q)),'main','s″').seg([-q,0],[q,0]); D.line([0,-q],[0,0],7,5,'aux'); D.seg([s*(c-r),0],[s*(c-r),-H],'main','m″').seg([s*(c+r),0],[s*(c+r),-H],'main','n″').seg([s*(c-r),-H],[s*(c+r),-H]); D.line([s*c,-H],[s*c,0],5,5,'aux');
    D.oPt(P(c-r)); D.oPt(P(c+r),'Это низшая точка линии. От верха сферы она дальше всех точек цилиндра.'); D.oPt([0,-q],'Это верх сферы. Он не на поверхности цилиндра.'); D.oPt(P(c),'Здесь очерк сферы встречает ось цилиндра. Ось — внутри него, а линия идёт по поверхности.');
    return {D,tap:'point',text:'Цилиндр ⟂ π₁ врезан в полусферу, оси тел — в одной фронтальной плоскости. Где на π₂ высшая точка их линии пересечения?',why:'Фронтальная плоскость через обе оси режет тела по очеркам. Поэтому высшая и низшая точки — там, где очерки пересеклись. Выше та, что ближе к верху сферы.'}; },
  R=>{ const D=Dw(), st=R.st(['p1','p2','no']), a=R.i(17,20), h=R.i(32,38), y=R.i(24,28), s=R.sign(), x=s*R.i(10,18), r=R.i(7,9); D.x12([[-a-4,0],[a+4,0],[x+s*16,0]],6); const rect=(p,q)=>D.seg(p,[q[0],p[1]]).seg([q[0],p[1]],q).seg(q,[p[0],q[1]]).seg([p[0],q[1]],p), z0=-4;
    D.seg([-a,z0],[0,z0-h]).seg([0,z0-h],[a,z0]).seg([-a,z0],[a,z0]); D.circ([0,y],a,'main'); D.pt([0,z0-h],'S″').pt([0,y],'S′');
    if(st==='p1'){ const c=[x,y+R.i(-6,6)]; D.circ(c,r,'main','c′'); rect([x-r,z0],[x+r,z0-R.i(26,40)]); } else if(st==='p2'){ const c=[x,z0-R.i(12,20)]; if(Math.abs(x)-r>a*(1-(z0-c[1])/h)-3) return null; D.circ(c,r,'main','c″'); rect([x-r,y-a-R.i(-4,2)],[x+r,y+a+R.i(3,8)]); }
    else { const g=rad(R.i(25,45)), d=[s*Math.cos(g),-Math.sin(g)], n=mul(perp(d),r), O=[0,z0-12], N=add(O,mul(d,R.i(32,38))), on=p=>cross(p,d,[0,z0-h],[s*a,h]), U=on(add(O,n)), V=on(sub(O,n)), M=[s*a*.6,0]; if([U,V].some(p=>p[1]>z0-2||p[1]<z0-h+4)) return null; D.seg(U,add(N,n)).seg(V,sub(N,n)).seg(add(N,n),sub(N,n)); D.seg([M[0],y-r],[N[0],y-r]).seg([M[0],y+r],[N[0],y+r]).seg([N[0],y-r],[N[0],y+r]); }
    const no='Здесь цилиндр не наклонён. Он ⟂ ';
    state(D,st,[['p1','На π₁: она на окружности цилиндра',st==='p2'?'На π₁ цилиндр виден прямоугольником. Окружность — на π₂.':'Цилиндр здесь наклонён и на π₁ виден полосой, а не окружностью.'],['p2','На π₂: она на окружности цилиндра',st==='p1'?'На π₂ цилиндр виден прямоугольником. Окружность — на π₁.':'Цилиндр здесь наклонён и на π₂ виден полосой, а не окружностью.'],['no','Ни на одной: надо строить обе',no+(st==='p1'?'π₁':'π₂')+' и виден там окружностью.']]);
    return {D,tap:'text',text:'Конус пересекается с цилиндром. На какой проекции их линия пересечения уже есть на чертеже?',why:'Если цилиндр ⟂ плоскости проекций, все его точки там — на одной окружности. Линия пересечения — тоже.'+({p1:' Здесь цилиндр ⟂ π₁.',p2:' Здесь цилиндр ⟂ π₂.',no:' Здесь цилиндр наклонён, готовой проекции нет.'})[st]}; }
]};

/* 15. Видимость и порядок точек */
T['vid-linii']={t:'Видимость и порядок точек линии',k:[
  R=>{ const D=Dw(), q=R.i(34,37), r=R.i(12,14), c=[R.i(-8,8),R.i(r+2,q-r-5)], y=q+6, o=[0,y], C=add(o,c), s=R.sign(); if(len(c)+r>q-2.5) return null; D.x12([[-q,0],[q,0]],0); D.circ(o,q,'main','s′').circ(C,r,'main','c′'); D.seg(add(o,[-q,0]),add(o,[q,0]),'thin');
    D.oPt(ringPt(C,r,s>0?0:180)); D.oPt(ringPt(C,r,270),'Это ближняя к зрителю точка. Она видна, и соседние с ней тоже видны.'); D.oPt(ringPt(C,r,90),'Это дальняя точка. Она скрыта, и соседние с ней тоже скрыты.'); D.oPt(ringPt(C,r,s>0?R.i(218,226):R.i(314,322)),'Здесь линия ещё на ближней к зрителю половине цилиндра — она видна.');
    return {D,tap:'point',text:'Цилиндр ⟂ π₁ врезан в переднюю половину полусферы. Линия их пересечения на π₁ — его окружность. В какой точке на π₂ сплошная сменится штриховой?',why:'На π₂ смотрят спереди: видна ближняя половина цилиндра. Граница — его крайняя левая и крайняя правая точки, они на очерке цилиндра на π₂.'}; },
  R=>{ const D=Dw(), r=R.i(20,24), g0=R.i(0,359), step=[0,1,2,3].map(()=>R.i(62,118)), k=360/step.reduce((a,b)=>a+b,0); let g=g0; const G=step.map(v=>g+=v*k), N=R.mix([1,2,3,4]), cyc=L=>{ let i=L.indexOf(1), M=L.slice(i).concat(L.slice(0,i)); if(M[1]>M[3]) M=[M[0],M[3],M[2],M[1]]; return M.join('–')+'–1'; }, ok=cyc(N); D.circ([0,0],r,'main','c′'); D.lab(ringPt([0,0],r,G[0]+step[1]*k/2),'c′','main'); G.forEach((a,i)=>D.pt(ringPt([0,0],r,a),N[i]+'′','aux'));
    for(const L of [[1,2,3,4],[1,2,4,3],[1,3,2,4]]){ const t=cyc(L), i=L.findIndex((v,j)=>!('–'+ok+'–').includes('–'+v+'–'+L[(j+1)%4]+'–')&&!('–'+ok+'–').includes('–'+L[(j+1)%4]+'–'+v+'–')); D.oText(t,t===ok?'':`Точки ${L[i]} и ${L[(i+1)%4]} на окружности не соседние: между ними ещё одна. Линия пересечёт сама себя.`); }
    return {D,tap:'text',text:'Линия пересечения на π₁ лежит на окружности c цилиндра. В каком порядке соединить её точки на π₂?',why:'Точки соединяют так, как они идут по поверхности. На π₁ виден этот порядок: обойди окружность c по кругу.'}; }
]};

/* ── сборка ── */
const TOPICS=Object.keys(T).map(id=>({id,title:T[id].t,kinds:T[id].k.length}));
function kindOf(topic,seed){ const n=T[topic].k.length, v=Number(seed); return Number.isSafeInteger(v)&&String(seed).trim()!==''?((v%n)+n)%n:hash(String(seed))%n; }
const MEM=new Map();
function build(topic,seed){ if(!Object.prototype.hasOwnProperty.call(T,topic)) return null; const key=topic+'|'+String(seed); if(MEM.has(key)) return MEM.get(key);
  const gen=T[topic].k[kindOf(topic,seed)]; let out=null;
  const h=hash(key+'|что на чертеже');   /* состояние чертежа (верно или какая ошибка) — от попытки не зависит, иначе лёгкие для рисования встречались бы чаще */
  for(let i=0;i<20000&&!out;i++){ const R=rng(key+'|'+i); R.st=L=>L[h%L.length]; const q=gen(R); if(!q) continue; if(q.D.op.filter(o=>!o.miss).length!==1) continue; const c=compose(q.D,R); if(c) out={text:q.text,tap:q.tap,why:q.why,svg:c.svg,ops:c.ops,n:i+1}; }
  if(!out) throw new Error('fp/task: чертёж не собрался — '+key);
  if(MEM.size>200) MEM.clear(); MEM.set(key,out); return out; }
const NAME={line:'Линия ',point:'Точка ',arc:'Дуга '};
/* темы инженерной графики — в task-ig.js */
const IG=typeof module!=='undefined'&&module.exports?require('./task-ig'):root.FPTASK_IG, ig=t=>IG&&IG.has(t);
function make(topic,seed){ if(ig(topic)) return IG.make(topic,seed); const b=build(topic,seed); if(!b) return null; return {topic,seed,text:b.text,svg:b.svg,options:b.ops.map(o=>({id:o.id,label:o.g==='text'?o.label:NAME[o.g]+o.id})),tap:b.tap}; }
function check(topic,seed,pick){ if(ig(topic)) return IG.check(topic,seed,pick); const b=build(topic,seed); if(!b) return null; const o=b.ops.find(o=>o.id===String(pick)); if(!o) return {ok:false,why:b.why,miss:'Выбери один из вариантов.'}; return {ok:!o.miss,why:b.why,miss:o.miss}; }

const API={make,check,TOPICS,_tries:(t,s)=>build(t,s).n};
if(typeof module!=='undefined'&&module.exports) module.exports=API; else root.FPTASK_GEN=API;
})(typeof self!=='undefined'?self:this);
