/* ═══════════ ДЗ №4 · ядро: тела, их поверхности и линии пересечения ═══════════
   Тело — сплошное: inside(p) (точка внутри) и куски поверхности (patches). Кусок поверхности задан параметрически
   P(a, b) на прямоугольнике [A0, A1] × [B0, B1] и неявно f(p) = 0 (для поиска общих точек с другим телом).
   Линия пересечения тел A и B — нулевое множество f_B на сетке параметров куска A (квадраты, уточнение делением
   пополам), из которого оставлены точки, лежащие на границе обоих тел и не утонувшие в третьем теле.
   Контурные линии (очерки) — где нормаль поверхности ⟂ направлению взгляда; рёбра — заданы телом.
   Видимость — лучом от точки к наблюдателю (спереди — вдоль +y, сверху — вдоль +z).
   Пространство как во всём курсе: x — влево от O, y — к зрителю, z — вверх (мм).
   25.12, скорость: в горячих местах — числа вместо временных массивов (порядок действий прежний, поэтому результат совпадает
   до последнего знака), а сетки куска (точки, нормали) и его очерковые линии считаются один раз и запоминаются в самом куске. */
(function(){
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
/* длина — как Math.hypot (деление на наибольшее, сумма с поправкой Кэхэна), но без вызова встроенной функции */
const hy3=(x,y,z)=>{ x=x<0?-x:x; y=y<0?-y:y; z=z<0?-z:z; let m=x>y?x:y; if(z>m) m=z; if(m===0) return 0; if(m!==m||x!==x||y!==y||z!==z) return NaN;
  const a=x/m, b=y/m, c=z/m, s1=a*a, q1=b*b, s2=s1+q1, k=(s2-s1)-q1; return Math.sqrt(s2+(c*c-k))*m; };
const hy2=(x,y)=>{ x=x<0?-x:x; y=y<0?-y:y; const m=x>y?x:y; if(m===0) return 0; const a=x/m, b=y/m; return Math.sqrt(a*a+b*b)*m; };
const len=a=>hy3(a[0],a[1],a[2]), unit=a=>{ const l=len(a)||1; return [a[0]/l,a[1]/l,a[2]/l]; }, lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const dist=(a,b)=>hy3(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const segDist=(p,a,b)=>{ const x=b[0]-a[0], y=b[1]-a[1], z=b[2]-a[2], L=x*x+y*y+z*z;
  const t=L<1e-12?0:Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y+(p[2]-a[2])*z)/L)); return hy3(p[0]-(a[0]+x*t),p[1]-(a[1]+y*t),p[2]-(a[2]+z*t)); };
/* базис плоскости ⟂ оси d: e1, e2 */
function frame(d){ d=unit(d); const t=Math.abs(d[2])<0.9?[0,0,1]:[1,0,0], e1=unit(cross(t,d)), e2=cross(d,e1); return [e1,e2,d]; }
const grad=(f,p)=>{ const h=1e-4, x=p[0], y=p[1], z=p[2], q=[x+h,y,z]; let u=f(q); q[0]=x-h; const gx=(u-f(q))/(2*h);
  q[0]=x; q[1]=y+h; u=f(q); q[1]=y-h; const gy=(u-f(q))/(2*h); q[1]=y; q[2]=z+h; u=f(q); q[2]=z-h; return [gx,gy,(u-f(q))/(2*h)]; };

/* ── куски поверхностей ── */
/* точка o + t·d + u·e1 + v·e2 */
const ringAt=(o,d,t,e1,e2,u,v)=>[(o[0]+d[0]*t)+(e1[0]*u+e2[0]*v),(o[1]+d[1]*t)+(e1[1]*u+e2[1]*v),(o[2]+d[2]*t)+(e1[2]*u+e2[2]*v)];
/* сфера: a — долгота, b — широта */
const sphere=(c,R,A,B)=>({kind:'sph',c,R,A:A||[0,2*Math.PI],B:B||[0,Math.PI/2],per:!A,
  P:(a,b)=>[c[0]+R*Math.cos(b)*Math.cos(a),c[1]+R*Math.cos(b)*Math.sin(a),c[2]+R*Math.sin(b)], f:p=>dist(p,c)-R});
/* цилиндр: ось o + t·d, радиус r; a — угол, b — t */
function cylinder(o,d,r,t0,t1,A,E1){ const [e1,e2,dd]=E1?[E1,cross(unit(d),E1),unit(d)]:frame(d);
  return {kind:'cyl',o,d:dd,r,A:A||[0,2*Math.PI],B:[t0,t1],per:!A,
    P:(a,t)=>ringAt(o,dd,t,e1,e2,r*Math.cos(a),r*Math.sin(a)),
    f:p=>{ const x=p[0]-o[0], y=p[1]-o[1], z=p[2]-o[2], h=x*dd[0]+y*dd[1]+z*dd[2]; return hy3(x-dd[0]*h,y-dd[1]*h,z-dd[2]*h)-r; }}; }
/* прямой круговой конус: на оси o + t·d радиус r0 при t0 и r1 при t1 */
function cone(o,d,r0,r1,t0,t1){ const [e1,e2,dd]=frame(d), k=(r1-r0)/(t1-t0), rr=t=>r0+k*(t-t0), cs=1/Math.sqrt(1+k*k);
  return {kind:'cone',o,d:dd,r0,r1,t0,t1,A:[0,2*Math.PI],B:[t0,t1],per:true,
    P:(a,t)=>ringAt(o,dd,t,e1,e2,rr(t)*Math.cos(a),rr(t)*Math.sin(a)),
    f:p=>{ const x=p[0]-o[0], y=p[1]-o[1], z=p[2]-o[2], h=x*dd[0]+y*dd[1]+z*dd[2]; return (hy3(x-dd[0]*h,y-dd[1]*h,z-dd[2]*h)-rr(h))*cs; }}; }
/* наклонный конус с горизонтальными круговыми сечениями: центр c0 + z·s (s — сдвиг по x, y на 1 мм высоты), радиус r0 → r1 */
function oblique(c0,s,r0,r1,z0,z1){ const rr=z=>r0+(r1-r0)*(z-z0)/(z1-z0), cz=z=>[c0[0]+s[0]*(z-z0),c0[1]+s[1]*(z-z0)];
  return {kind:'obl',A:[0,2*Math.PI],B:[z0,z1],per:true,
    P:(a,z)=>{ const c=cz(z), r=rr(z); return [c[0]+r*Math.cos(a),c[1]+r*Math.sin(a),z]; },
    f:p=>{ const z=p[2]; return hy2(p[0]-(c0[0]+s[0]*(z-z0)),p[1]-(c0[1]+s[1]*(z-z0)))-rr(z); }}; }
/* тор: центр c, ось d, радиус центров R (R < 0 — «лимон», «бочка»: дуга по другую сторону оси), радиус образующей r;
   a — угол вокруг оси, b — угол на образующей окружности */
function torus(c,d,R,r,A,B,E1){ const [e1,e2,dd]=E1?[E1,cross(unit(d),E1),unit(d)]:frame(d);
  return {kind:'tor',c,d:dd,R,r,A:A||[0,2*Math.PI],B:B||[0,2*Math.PI],per:!A,perB:!B,
    P:(a,b)=>{ const ca=Math.cos(a), sa=Math.sin(a), k=R+r*Math.cos(b), t=r*Math.sin(b);
      return [c[0]+((e1[0]*ca+e2[0]*sa)*k+dd[0]*t),c[1]+((e1[1]*ca+e2[1]*sa)*k+dd[1]*t),c[2]+((e1[2]*ca+e2[2]*sa)*k+dd[2]*t)]; },
    f:p=>{ const x=p[0]-c[0], y=p[1]-c[1], z=p[2]-c[2], h=x*dd[0]+y*dd[1]+z*dd[2]; return hy2(hy3(x-dd[0]*h,y-dd[1]*h,z-dd[2]*h)-R,h)-r; }}; }
/* поверхность вращения: ось o + t·d, меридиан (rho(b), t(b)) */
function revolve(o,d,mer,B,fimp){ const [e1,e2,dd]=frame(d);
  return {kind:'rev',A:[0,2*Math.PI],B,per:true,
    P:(a,b)=>{ const m=mer(b); return ringAt(o,dd,m[1],e1,e2,m[0]*Math.cos(a),m[0]*Math.sin(a)); },
    f:p=>{ const x=p[0]-o[0], y=p[1]-o[1], z=p[2]-o[2], h=x*dd[0]+y*dd[1]+z*dd[2]; return fimp(hy3(x-dd[0]*h,y-dd[1]*h,z-dd[2]*h),h); }}; }
/* плоскость: o + a·e1 + b·e2 на прямоугольнике; граница грани — по телу */
function plane(o,e1,e2,A,B){ const n=unit(cross(e1,e2));
  return {kind:'pl',plane:true,n,o,A,B,P:(a,b)=>[o[0]+(e1[0]*a+e2[0]*b),o[1]+(e1[1]*a+e2[1]*b),o[2]+(e1[2]*a+e2[2]*b)],f:p=>(p[0]-o[0])*n[0]+(p[1]-o[1])*n[1]+(p[2]-o[2])*n[2]}; }

/* круг (торец тела): a — угол, b — радиус */
function disc(o,e1,e2,r){ const n=unit(cross(e1,e2));
  return {kind:'pl',plane:true,polar:true,n,o,A:[0,2*Math.PI],B:[0,r],per:true,P:(a,b)=>{ const u=b*Math.cos(a), v=b*Math.sin(a); return [o[0]+(e1[0]*u+e2[0]*v),o[1]+(e1[1]*u+e2[1]*v),o[2]+(e1[2]*u+e2[2]*v)]; },f:p=>(p[0]-o[0])*n[0]+(p[1]-o[1])*n[1]+(p[2]-o[2])*n[2]}; }
/* ── нулевое множество g на сетке куска (квадраты); выход — ломаные [{pts, ab, closed}] ── */
/* точки сетки куска [x, y, z, …] — одни на все линии этого куска */
function gridP(pc,na,nb){ const K=na+'x'+nb, C=pc._g||(pc._g={}); if(C[K]) return C[K];
  const [a0,a1]=pc.A, [b0,b1]=pc.B, G=new Float64Array((na+1)*(nb+1)*3); let k=0;
  for(let i=0;i<=na;i++){ const a=a0+(a1-a0)*i/na; for(let j=0;j<=nb;j++){ const p=pc.P(a,b0+(b1-b0)*j/nb); G[k++]=p[0]; G[k++]=p[1]; G[k++]=p[2]; } }
  return C[K]=G; }
/* единичные нормали в тех же точках (для очерков: спереди и сверху) */
function gridN(pc,na,nb){ const K=na+'n'+nb, C=pc._g||(pc._g={}); if(C[K]) return C[K];
  const G=gridP(pc,na,nb), N=new Float64Array(G.length), q=[0,0,0]; for(let k=0;k<G.length;k+=3){ q[0]=G[k]; q[1]=G[k+1]; q[2]=G[k+2]; const n=unit(grad(pc.f,q)); N[k]=n[0]; N[k+1]=n[1]; N[k+2]=n[2]; }
  return C[K]=N; }
/* gv — готовые значения g в точках сетки (не обязательно) */
function march(pc,g,na,nb,gv){ na=na||pc.na||144; nb=nb||pc.nb||96;
  const [a0,a1]=pc.A, [b0,b1]=pc.B, ua=i=>a0+(a1-a0)*i/na, ub=j=>b0+(b1-b0)*j/nb, W=nb+1;
  const V=new Float64Array((na+1)*W), G=gv?null:gridP(pc,na,nb), q=[0,0,0];
  for(let k=0,m=0;k<V.length;k++,m+=3){ let v; if(gv) v=gv[k]; else { q[0]=G[m]; q[1]=G[m+1]; q[2]=G[m+2]; v=g(q); }
    if(!isFinite(v)) v=NaN; else if(v<1e-12&&v>-1e-12) v=1e-12; V[k]=v; }
  if(pc.per) for(let j=0;j<=nb;j++) V[na*W+j]=V[j];
  if(pc.perB) for(let i=0;i<=na;i++) V[i*W+nb]=V[i*W];
  const pts=new Map(), adj=new Map();
  /* точка на ребре сетки: деление пополам по параметру; ключ ребра — число: чётный — вдоль a, нечётный — вдоль b */
  const node=(i0,j0,i1,j1)=>{ const K=j0===j1?(i0*W+(pc.perB&&j0===nb?0:j0))*2:((pc.per&&i0===na?0:i0)*W+j0)*2+1;
    if(!pts.has(K)){ let pa=[ua(i0),ub(j0)], pb=[ua(i1),ub(j1)], va=V[i0*W+j0];
      for(let it=0;it<14;it++){ const m=[(pa[0]+pb[0])/2,(pa[1]+pb[1])/2], vm=g(pc.P(m[0],m[1])); if((vm<0)===(va<0)){ pa=m; va=vm; } else pb=m; }
      const ab=[(pa[0]+pb[0])/2,(pa[1]+pb[1])/2]; pts.set(K,{ab,p:pc.P(ab[0],ab[1])}); }
    return K; };
  const link=(x,y)=>{ if(x===y) return; (adj.get(x)||adj.set(x,[]).get(x)).push(y); (adj.get(y)||adj.set(y,[]).get(y)).push(x); };
  for(let i=0;i<na;i++) for(let j=0;j<nb;j++){ const k=i*W+j;
    const v00=V[k], v10=V[k+W], v11=V[k+W+1], v01=V[k+1], s00=v00<0, s10=v10<0, s11=v11<0, s01=v01<0;
    if(s00===s10&&s10===s11&&s11===s01) continue;
    if(v00!==v00||v10!==v10||v11!==v11||v01!==v01) continue;
    const E=[];
    if(s00!==s10) E.push(node(i,j,i+1,j)); if(s10!==s11) E.push(node(i+1,j,i+1,j+1));
    if(s11!==s01) E.push(node(i,j+1,i+1,j+1)); if(s01!==s00) E.push(node(i,j,i,j+1));
    if(E.length===2) link(E[0],E[1]);
    else if(E.length===4){ const c=(v00+v10+v11+v01)/4; if((c<0)===s00){ link(E[0],E[1]); link(E[2],E[3]); } else { link(E[0],E[3]); link(E[1],E[2]); } } }
  /* цепочки */
  const used=new Set(), out=[];
  const walk=st=>{ const ch=[st]; used.add(st); let cur=st;
    for(;;){ const nx=(adj.get(cur)||[]).find(k=>!used.has(k)); if(nx===undefined) break; used.add(nx); ch.push(nx); cur=nx; }
    const closed=ch.length>2&&(adj.get(cur)||[]).includes(st);
    return {pts:ch.map(k=>pts.get(k).p),ab:ch.map(k=>pts.get(k).ab),closed}; };
  adj.forEach((v,k)=>{ if(!used.has(k)&&v.length===1) out.push(walk(k)); });
  adj.forEach((v,k)=>{ if(!used.has(k)) out.push(walk(k)); });
  return out.filter(c=>c.pts.length>1); }

/* расчёт порциями: функция-генератор отдаёт управление между кусками (yield); run — посчитать сразу до конца */
const run=g=>{ let r; do r=g.next(); while(!r.done); return r.value; };

/* ── сцена ── */
function scene(bodies){
  const B={}; bodies.forEach(b=>B[b.id]=b);
  /* точка на границе тела: по разные стороны поверхности (вдоль нормали) — внутри и снаружи */
  const onBd=(b,pc,p)=>{ const n=unit(grad(pc.f,p)), e=0.03, x=n[0]*e, y=n[1]*e, z=n[2]*e; return b.inside([p[0]+x,p[1]+y,p[2]+z])!==b.inside([p[0]-x,p[1]-y,p[2]-z]); };
  const buried=(p,ex)=>bodies.some(b=>!ex.includes(b.id)&&b.inside(p));
  /* габарит — для лучей видимости */
  let BOX=null;
  const box=()=>{ if(BOX) return BOX; const m=[1e9,1e9,1e9,-1e9,-1e9,-1e9];
    bodies.forEach(b=>b.patches.forEach(pc=>{ if(pc.plane) return; for(let i=0;i<=24;i++) for(let j=0;j<=24;j++){ const p=pc.P(pc.A[0]+(pc.A[1]-pc.A[0])*i/24,pc.B[0]+(pc.B[1]-pc.B[0])*j/24); for(let k=0;k<3;k++){ m[k]=Math.min(m[k],p[k]); m[k+3]=Math.max(m[k+3],p[k]); } } }));
    return BOX=m; };
  const DIR={F:[0,1,0],H:[0,0,1]};
  /* видима ли точка p (на поверхности) из вида v: луч к наблюдателю не заходит внутрь тел */
  const visible=(p,v)=>{ const m=box(), lim=(v==='F'?m[4]-p[1]:m[5]-p[2])+0.5; const q=[p[0],p[1],v==='F'?Math.max(p[2],0.05):p[2]], ax=v==='F'?1:2, q0=q[ax], nb=bodies.length;
    for(let s=0.12;s<=lim;s+=0.35){ q[ax]=q0+s; for(let i=0;i<nb;i++) if(bodies[i].inside(q)) return false; } return true; };
  /* ломаная → участки, где ok(p) истинно; концы участков уточнены делением хорды пополам */
  function runs(pl,ok){ let P=pl.pts.slice(); const n=P.length; if(n<2) return [];
    const val=P.map(ok);
    if(pl.closed&&val.every(x=>x)) return [{pts:P.concat([P[0]]),closed:true}];
    if(pl.closed){ const k=val.indexOf(false); P=P.slice(k).concat(P.slice(0,k+1)); const v2=val.slice(k).concat(val.slice(0,k+1)); return cut(P,v2,ok); }
    return cut(P,val,ok); }
  function cut(P,val,ok){ const out=[]; let cur=null;
    const edge=(a,b)=>{ /* a — годная, b — нет */ let lo=0,hi=1; for(let it=0;it<16;it++){ const m=(lo+hi)/2; if(ok(lerp(a,b,m))) lo=m; else hi=m; } return lerp(a,b,lo); };
    for(let i=0;i<P.length;i++){
      if(val[i]){ if(!cur){ cur=[]; if(i>0) cur.push(edge(P[i],P[i-1])); } cur.push(P[i]); }
      else if(cur){ cur.push(edge(P[i-1],P[i])); if(cur.length>1) out.push({pts:cur,closed:false}); cur=null; } }
    if(cur&&cur.length>1) out.push({pts:cur,closed:false});
    return out; }
  /* участки ломаной → отрезки одной видимости для вида v */
  const VR=new Map();
  function visRuns(pts,v){ const o=VR.get(pts)||VR.set(pts,{}).get(pts); return o[v]||(o[v]=visRuns0(pts,v)); }
  function visRuns0(pts,v){ const vis=pts.map(p=>visible(p,v)), out=[]; let cur={vis:vis[0],pts:[pts[0]]};
    for(let i=1;i<pts.length;i++){ if(vis[i]===cur.vis){ cur.pts.push(pts[i]); continue; }
      let lo=0,hi=1; const a=pts[i-1], b=pts[i]; for(let it=0;it<12;it++){ const m=(lo+hi)/2; if(visible(lerp(a,b,m),v)===cur.vis) lo=m; else hi=m; }
      const x=lerp(a,b,(lo+hi)/2); cur.pts.push(x); out.push(cur); cur={vis:vis[i],pts:[x,pts[i]]}; }
    out.push(cur); return out.filter(r=>r.pts.length>1); }

  /* линия пересечения тел a и b: по всем парам кусков; проверка — та же линия с сетки второго тела */
  const meet=(ia,ib,noBury)=>run(meetG(ia,ib,noBury));
  function* meetG(ia,ib,noBury){ const A=B[ia], Bb=B[ib], res=[], alt=[];
    const okFor=(pa,pb)=>p=>onBd(A,pa,p)&&onBd(Bb,pb,p)&&(noBury||!buried(p,[ia,ib]));
    for(const pa of A.patches) for(const pb of Bb.patches){ if(pa.plane&&pb.plane&&Math.abs(Math.abs(dot(pa.n,pb.n))-1)<1e-9) continue;
      /* сетка — на куске, который не плоскость (на плоскости прямоугольник параметров шире грани) */
      const [m,o]=pa.plane&&!pb.plane?[pb,pa]:[pa,pb], ok=okFor(pa,pb);
      yield; march(m,o.f).forEach(pl=>runs(pl,ok).forEach(r=>{ r.cc=!m.plane&&!o.plane; res.push(r); }));
      if(!m.plane&&!o.plane){ yield; march(o,m.f).forEach(pl=>runs(pl,ok).forEach(r=>alt.push(r))); } }
    yield;
    /* сшиваем участки с разных кусков, если концы совпадают */
    const lines=join(res);
    /* проверка: точки первой сетки (кроме 2 мм у концов участка — там линию обрезает граница тела) — на линии второй */
    let dev=0; if(alt.length){ res.filter(r=>r.cc&&pathLen(r.pts)>4).forEach(l=>{ const P=l.pts, L=pathLen(P); let acc=0; P.forEach((p,i)=>{ if(i) acc+=dist(P[i-1],p); if(i%3||acc<2||L-acc<2) return; let m=1e9; alt.forEach(r=>{ for(let k=1;k<r.pts.length;k++){ const d=segDist(p,r.pts[k-1],r.pts[k]); if(d<m) m=d; } }); if(m>dev) dev=m; }); }); }
    return {a:ia,b:ib,lines,dev,check:alt.length>0}; }
  function join(rs){ const L=rs.map(r=>({pts:r.pts.slice(),closed:r.closed})), tol=0.6;
    for(let changed=true;changed;){ changed=false;
      for(let i=0;i<L.length&&!changed;i++) for(let j=0;j<L.length&&!changed;j++){ if(i===j||L[i].closed||L[j].closed) continue;
        const a=L[i].pts, b=L[j].pts;
        if(dist(a[a.length-1],b[0])<tol){ L[i].pts=a.concat(b.slice(1)); L.splice(j,1); changed=true; }
        else if(dist(a[a.length-1],b[b.length-1])<tol){ L[i].pts=a.concat(b.slice().reverse().slice(1)); L.splice(j,1); changed=true; }
        else if(dist(a[0],b[0])<tol){ L[i].pts=a.slice().reverse().concat(b.slice(1)); L.splice(j,1); changed=true; } }
      L.forEach(l=>{ const p=l.pts; if(!l.closed&&p.length>3&&dist(p[0],p[p.length-1])<tol){ l.closed=true; p[p.length-1]=p[0]; } }); }
    return L.filter(l=>l.pts.length>1&&pathLen(l.pts)>0.8); }
  const pathLen=P=>{ let s=0; for(let i=1;i<P.length;i++) s+=dist(P[i-1],P[i]); return s; };

  /* очерки тела для вида v: нормаль ⟂ взгляду; рёбра — заданные телом; всё — без утонувших в других телах участков */
  const outline=(ib,v,raw)=>run(outlineG(ib,v,raw));
  function* outlineG(ib,v,raw){ const b=B[ib], d=DIR[v], out=[], bur=raw?()=>false:buried;
    for(const pc of b.patches){ if(pc.plane||(pc.noSil&&pc.noSil.includes(v))) continue; yield;
      const g=p=>dot(unit(grad(pc.f,p)),d);
      /* линии очерка куска не зависят от соседних тел — считаются один раз на вид */
      const M=pc._m||(pc._m={}); if(M[v]){ M[v].forEach(pl=>runs(pl,p=>onBd(b,pc,p)&&!bur(p,[ib])).forEach(r=>out.push(r.pts))); continue; }
      let mx=0; for(let i=0;i<=12;i++) for(let j=0;j<=12;j++) mx=Math.max(mx,Math.abs(g(pc.P(pc.A[0]+(pc.A[1]-pc.A[0])*i/12,pc.B[0]+(pc.B[1]-pc.B[0])*j/12))));
      if(mx<1e-6){ M[v]=[]; continue; }   /* проецирующая поверхность: очерк — её рёбра */
      yield; const na=pc.na||144, nb=pc.nb||96, N=gridN(pc,na,nb), gv=new Float64Array(N.length/3); for(let k=0,m=0;k<gv.length;k++,m+=3) gv[k]=N[m]*d[0]+N[m+1]*d[1]+N[m+2]*d[2];
      yield; M[v]=march(pc,g,na,nb,gv); M[v].forEach(pl=>runs(pl,p=>onBd(b,pc,p)&&!bur(p,[ib])).forEach(r=>out.push(r.pts))); }
    (b.edges||[]).forEach(e=>{ if(e.only&&!e.only.includes(v)) return; runs({pts:e.pts,closed:false},p=>!bur(p,[ib])).forEach(r=>out.push(r.pts)); });
    return out; }
  /* сечение куска поверхностью-посредником g = 0 (только по самому телу) */
  const section=(ib,g)=>run(sectionG(ib,g));
  function* sectionG(ib,g){ const b=B[ib], out=[];
    for(const pc of b.patches){ yield; march(pc,g).forEach(pl=>runs(pl,p=>onBd(b,pc,p)).forEach(r=>out.push(r.pts))); } return out; }
  /* вариант решён — промежуточные сетки больше не нужны (память телефона) */
  const free=()=>{ VR.clear(); bodies.forEach(b=>b.patches.forEach(pc=>{ pc._g=pc._m=null; })); };
  return {B,bodies,meet,meetG,outline,outlineG,section,sectionG,visible,visRuns,onBd,buried,box,runs,march,free};
}

self.NG4S={run,hy2,hy3,add,sub,mul,dot,cross,len,unit,lerp,dist,frame,grad,sphere,cylinder,cone,oblique,torus,revolve,plane,disc,march,scene};
})();
