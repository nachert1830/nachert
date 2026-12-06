/* ═══════════ Защита точек — ДЗ 5 и ДЗ 6 по инже (копия /new/) ═══════════
   Преподаватель ставит точку на одном изображении листа — студент находит две другие проекции, отмечает видимость
   (○ видна, × не видна) и объясняет, на чём точка и как найдена. Всё считается из 3D-модели варианта (IG3), без ИИ и без сети.
   Спецификация — docs/IG-POINTS-SPEC-DZ5-6.md, исследование — docs/IG-POINTS-DEFENSE-RESEARCH-2026-12-06.md.
   Изображения — как на листе студента (IGS.ctx: те же места и масштаб, k = 3 единицы на мм): главный вид — половина вида и
   половина разреза, вид слева — то же, вид сверху — половина вида и половина разреза А–А.
   Направления взгляда (как в IG3.drawing): главный вид — вдоль +y (перёд — y < 0), вид сверху — вдоль −z, вид слева — вдоль +x.
   Режимы: Защита (как у преподавателя) · Разбор (пример на каждый тип точек варианта) · Тренировка (по шагам с вопросами,
   подсказки убираются) · Поставь сам (любую точку ставит студент или друг — сайт решает).
   API: IGPT.ctx(dz, n[, md]) · IGPT.catalog(C) · IGPT.task(C, want, seed) · IGPT.solve(C, task) · IGPT.check(plan, marks, tol, how)
        IGPT.vis(C, p, nr, v) · IGPT.cross(C, v, a, b) · IGPT.surfAt(C, p) · IGPT.mount(host, {dz, n, md}) */
(function(){
'use strict';
const k=3, W=900, NS='http://www.w3.org/2000/svg';
const DIR={F:[0,1,0],T:[0,0,-1],L:[1,0,0]}, EYE={F:[0,-1,0],T:[0,0,1],L:[-1,0,0]};
const MK={F:'″',T:'′',L:'‴'}, VN={F:'главный вид',T:'вид сверху',L:'вид слева'}, VI={F:'на главном виде',T:'на виде сверху',L:'на виде слева'};
const VR={F:'главном виде',T:'виде сверху',L:'виде слева'}, VS=['F','T','L'];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], add=(a,b,s)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s], d3=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], nrm=a=>{ const l=Math.hypot(a[0],a[1],a[2])||1; return [a[0]/l,a[1]/l,a[2]/l]; };
const zero=v=>Math.abs(v)<1e-6, f1=v=>Math.round(v*10)/10;
const fm=v=>{ let r=Math.round(v*10)/10; if(Object.is(r,-0)||Math.abs(r)<0.05) r=0; return String(r).replace('.',','); };
const fh=v=>{ let r=Math.round(v*2)/2; if(Object.is(r,-0)||Math.abs(r)<0.25) r=0; return String(r).replace('.',','); };   /* до 0,5 мм: на листе меряют циркулем */
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function rng(seed){ let a=(seed>>>0)||1; return ()=>{ a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }; }
const NAMES=['M','N','P','R','S','D','E','C'];   /* не A, Б, K: «А–А» и вырез K уже на листе */

/* ═════════ контекст варианта ═════════ */
const CTX=new Map();
function ctx(dz,n,md){ const key=dz+'-'+n; if(CTX.has(key)&&(!md||CTX.get(key).md===md)) return CTX.get(key);
  md=md||DZR.get(dz).part(n); const RQ={md,nv:n,key,dims:md.dims||[]}, S=IGS.ctx(RQ), sp=S.sp, V=IG3.VIEW, b=md.box;
  const cF=(V[sp.fk]||{}).cut||0, cL=(V[sp.lk]||{}).cut||0, hz=md.hz, tb=sp.tb||0;
  const mF=cF===1||cF===2?IG3.conv(md,'y'):md, mL=cF===3||cL===3||cL===5?IG3.conv(md,'x'):md;   /* та же условность, что у IG3.drawing */
  const kT=!hz?null:sp.H==='full'?p=>hz.z-p[2]:sp.H==='half'?p=>p[0]>=tb?hz.z-p[2]:1:p=>p[1]<0?hz.z-p[2]:1;
  const C={dz,n,md,RQ,sp,S,box:b,hz,cF,cL,tb,FR:S.FR,TP:S.TP,LF:S.LF,TY:S.TY,GX:S.GX,
    J:{F:IG3.jc(mF.tree),T:IG3.jc(md.tree),L:IG3.jc(mL.tree)},
    keep:{F:IG3.cutKeep(cF,0,sp.xb||0,md),T:kT,L:IG3.cutKeep(cL,0,sp.yb||0,md)}};
  C.prj={F:p=>C.FR(p[0],p[2]),T:p=>C.TP(p[0],p[1]),L:p=>C.LF(p[1],p[2])};
  C.leaves=leaves(C); C.outer=C.leaves.filter(l=>!l.sub&&!l.neg);
  const R=(v,a0,a1,b0,b1)=>{ const P=[[a0,b0],[a1,b1]].map(([a,c])=>C.prj[v](lift(v,a,c,0))); return [Math.min(P[0][0],P[1][0]),Math.min(P[0][1],P[1][1]),Math.max(P[0][0],P[1][0]),Math.max(P[0][1],P[1][1])]; };
  C.rect={F:R('F',b[0][0],b[1][0],b[0][2],b[1][2]),T:R('T',b[0][0],b[1][0],b[0][1],b[1][1]),L:R('L',b[0][1],b[1][1],b[0][2],b[1][2])};
  CTX.set(key,C); return C; }
/* точка изображения (a, b) и глубина t → 3D: главный вид (x, z) t = y; вид сверху (x, y) t = z; вид слева (y, z) t = x */
const lift=(v,a,b,t)=>v==='F'?[a,t,b]:v==='T'?[a,b,t]:[t,a,b];
const img=(v,p)=>v==='F'?[p[0],p[2]]:v==='T'?[p[0],p[1]]:[p[1],p[2]];
const kept=(C,v,p)=>{ const f=C.keep[v]; return !f||f(p)>-1e-6; };
const Jimg=(C,v,p)=>{ const j=C.J[v](p[0],p[1],p[2]), f=C.keep[v]; return f?Math.max(j,-f(p)):j; };
function region(C,X,Y,pad){ pad=pad==null?6*k:pad; for(const v of VS){ const r=C.rect[v]; if(X>=r[0]-pad&&X<=r[2]+pad&&Y>=r[1]-pad&&Y<=r[3]+pad) return v; } return null; }
function inv(C,v,X,Y){ return v==='F'?[X/k,-Y/k]:v==='T'?[X/k,C.TY-Y/k]:[C.GX-X/k,-Y/k]; }

/* ═════════ листья модели: роль поверхности (тело, отверстие, полость, вырез K) ═════════ */
function leaves(C){ const out=[], md=C.md, cut=md.cut||[];
  (function w(nd,neg,sub,isK){ if(!nd) return;
    if(nd.t==='u'||nd.t==='i'){ nd.k.forEach(c=>w(c,neg,sub,isK)); return; }
    if(nd.t==='s'){ w(nd.a,neg,sub,isK); nd.k.forEach(c=>w(c,!neg,true,isK||cut.includes(c))); return; }
    const role=C.dz==='ig6'?(!sub?'outer':nd.t==='sph'?'cav':'holeK'):(isK?'cutK':sub?'hole':'body');
    out.push({nd,neg,sub,role,J:IG3.jc(nd),S:IG3.surfsOf(nd)}); })(md.tree,false,false,false);
  return out; }
const skey=s=>s.t+':'+(s.t==='pl'?[...s.n,s.c]:s.t==='zc'?[s.cx,s.cy,s.r0,s.k,s.z0]:s.t==='hc'?[s.ax,s.cv,s.cz,s.r]:[...s.c,s.r]).map(v=>typeof v==='number'?f1(v*10)/10:v).join(',');
/* поверхности в точке: [] — в толще материала (секущая плоскость), 1 — грань/поверхность, 2+ — ребро */
function surfAt(C,p){ const H=[], seen=new Set(); if(Math.abs(C.J.T(p[0],p[1],p[2]))>0.05) return H;   /* в толще материала: грань выреза в секущей плоскости — уже не поверхность */
  C.leaves.forEach(l=>{ if(Math.abs(l.J(p[0],p[1],p[2]))>0.03) return; l.S.forEach(s=>{ if(Math.abs(IG3.SF(s,p[0],p[1],p[2]))<0.03){ const q=skey(s); if(!seen.has(q)){ seen.add(q); H.push({s,l}); } } }); });
  return H; }
function sCls(s){ if(s.t==='pl'){ const z=s.n.filter(zero).length; return z===2?'lvl':z===1?'prj':'gen'; } if(s.t==='zc') return Math.abs(s.k)<1e-9?'cyl':'con'; if(s.t==='hc') return 'cyl'; return 'sph'; }
/* луч вида v лежит в поверхности — по этому виду точку не задать; на этом виде поверхность — линия или окружность */
function degen(s,v){ const d=DIR[v]; if(s.t==='pl') return Math.abs(dot(s.n,d))<1e-6; if(s.t==='zc') return Math.abs(s.k)<1e-9&&v==='T'; if(s.t==='hc') return s.ax==='x'?v==='L':v==='F'; return false; }
function ori(s){ if(s.t==='pl'){ const n=s.n, z=n.filter(zero).length; if(z===2) return !zero(n[2])?'∥ π₁':!zero(n[1])?'∥ π₂':'∥ π₃'; if(z===1) return zero(n[2])?'⟂ π₁':zero(n[1])?'⟂ π₂':'⟂ π₃'; return 'общего положения'; }
  if(s.t==='zc') return 'ось ⟂ π₁'; if(s.t==='hc') return s.ax==='y'?'ось ⟂ π₂':'ось ⟂ π₃'; return ''; }
const isRev=s=>s.t==='zc'||s.t==='hc'||s.t==='sp';
/* название поверхности словами */
function nameOf(h){ const s=h.s, l=h.l, nd=l.nd, r=l.role, o=ori(s), O=o?' ('+o+')':'';
  const lvlEq=()=>{ const n=s.n, i=!zero(n[0])?0:!zero(n[1])?1:2; return 'xyz'[i]+' = '+fm(s.c/n[i]); };
  const cap=()=>s.t==='pl'&&zero(s.n[0])&&zero(s.n[1]);
  const mid=nd.z0!=null&&nd.z1!=null?(nd.z0+nd.z1)/2:0, top=()=>s.c/s.n[2]>mid;
  const D=v=>'Ø'+fm(2*v);
  if(r==='outer') return s.t==='sp'?'наружная сфера R '+fm(s.r):cap()?(top()?'верхний срез шара':'нижний срез шара'):'наружная поверхность'+O;
  if(r==='cav') return s.t==='sp'?'сфера полости R '+fm(s.r):'полость';
  if(r==='holeK'){ if(s.t==='pl') return 'грань отверстия K ('+lvlEq()+')'; if(s.t==='zc') return Math.abs(s.k)<1e-9?'цилиндрическое отверстие '+D(s.r0)+O:'коническое отверстие'+O;
    if(s.t==='hc') return 'цилиндрическое отверстие '+D(s.r)+O; return 'сферическая поверхность отверстия'; }
  if(r==='cutK') return cap()?(top()?'верх выреза K':'низ выреза K')+O:'грань выреза K'+O;
  if(r==='hole'){ if(cap()) return 'торец отверстия'+O; const t=nd.t;
    return t==='npyr'?'грань пирамидального отверстия'+O:t==='ngon'||t==='box'?'грань призматического отверстия'+O:t==='cone'?'поверхность конического отверстия':t==='cyl'?'цилиндрическое отверстие '+D(nd.r)+O:t==='hcyl'?'цилиндрическое отверстие '+D(nd.r)+O:'поверхность отверстия'+O; }
  /* тело ДЗ 5 */
  const t=nd.t;
  if(cap()&&t!=='hp') return (top()?'верхнее основание':'нижнее основание')+O;
  if(t==='ngon') return 'боковая грань призмы'+O; if(t==='npyr') return 'боковая грань пирамиды'+O; if(t==='cone') return 'коническая поверхность';
  if(t==='cyl') return 'цилиндр '+D(nd.r)+O; if(t==='hcyl') return 'цилиндр '+D(nd.r)+O; if(t==='box') return 'грань призмы'+O; if(t==='hp') return 'срез плоскостью'+O;
  return 'поверхность тела'+O; }
const shortName=h=>nameOf(h).replace(/ \(.*\)$/,'');
function cutName(C,v){ return v==='F'?'в штриховке фронтального разреза — в секущей плоскости y = 0':v==='L'?'в штриховке профильного разреза — в секущей плоскости x = 0':'в штриховке разреза А–А — в секущей плоскости z = '+fm(C.hz?C.hz.z:0); }

/* ═════════ лучи и видимость ═════════ */
/* все пересечения луча вида v через (a, b) с границей материала на изображении; into — вход в материал (видимая сторона) */
function cross(C,v,a,b){ const B=C.box, lim=v==='F'?[B[0][1]-2,B[1][1]+2]:v==='T'?[B[1][2]+2,B[0][2]-2]:[B[0][0]-2,B[1][0]+2], dir=Math.sign(lim[1]-lim[0]), L=Math.abs(lim[1]-lim[0]);
  const at=t=>lift(v,a,b,lim[0]+dir*t), out=[]; let t=0, j0=Jimg(C,v,at(0));
  while(t<L){ const t1=Math.min(L,t+Math.min(0.5,Math.max(0.04,Math.abs(j0)*0.7))), j1=Jimg(C,v,at(t1));
    if((j0<0)!==(j1<0)){ let lo=t, hi=t1; for(let i=0;i<34;i++){ const m=(lo+hi)/2; if((Jimg(C,v,at(m))<0)===(j0<0)) lo=m; else hi=m; } out.push({p:at((lo+hi)/2),into:!(j0<0)}); }
    t=t1; j0=j1; }
  return out; }
const firstIn=(C,v,a,b)=>cross(C,v,a,b).find(c=>c.into)||null;
function normal(C,p){ const J=C.J.T, h=1e-3, g=[0,1,2].map(i=>{ const a=p.slice(), b=p.slice(); a[i]+=h; b[i]-=h; return J(a[0],a[1],a[2])-J(b[0],b[1],b[2]); }); return nrm(g); }
/* видимость проекции на изображении v: 'v' — видна, 'h' — закрыта материалом, 'r' — в части, убранной разрезом */
function vis(C,p,nr,v){ if(!kept(C,v,p)) return 'r'; const d=EYE[v], q=add(p,nr,0.06);
  for(let s=0.02;s<400;){ const x=add(q,d,s); if(!inBox(C,x,3)) return 'v'; const j=Jimg(C,v,x); if(j<-0.002) return 'h'; s+=Math.min(1,Math.max(0.02,j*0.5)); } return 'v'; }
const inBox=(C,p,e)=>{ const b=C.box; return p[0]>=b[0][0]-e&&p[0]<=b[1][0]+e&&p[1]>=b[0][1]-e&&p[1]<=b[1][1]+e&&p[2]>=b[0][2]-e&&p[2]<=b[1][2]+e; };
/* что закрывает точку на изображении w: первая поверхность по ходу взгляда */
function blocker(C,p,w){ const ab=img(w,p), c=firstIn(C,w,ab[0],ab[1]); if(!c||d3(c.p,p)<0.3) return 'материал'; const H=surfAt(C,c.p); return H.length?shortName(H[0]):'материал в штриховке'; }
/* почему видна именно эта поверхность (данная проекция) */
function reason(C,p,v){ const d=EYE[v]; let cut=false, hole=false; const oj=q=>C.outer.reduce((m,l)=>Math.min(m,l.J(q[0],q[1],q[2])),1e9);
  for(let s=0.4;s<400;s+=0.4){ const q=add(p,d,s); if(!inBox(C,q,1)) break; const j=C.J[v](q[0],q[1],q[2]); if(j<-0.01&&!kept(C,v,q)) cut=true; else if(j>0.01&&oj(q)<-0.01) hole=true; }
  return cut?'перед ней по ходу взгляда материал убран разрезом':hole?'она видна сквозь отверстие':'это первая поверхность на луче взгляда'; }

/* ═════════ генератор задач ═════════ */
const keyOf=t=>(t.cls==='edge'||t.cls==='cutp'||t.cls==='out'?t.cls:t.sc+(t.inner?'-in':''))+':'+t.v;
const CLSN={lvl:'плоскость уровня',prj:'проецирующая плоскость',gen:'грань общего положения',cyl:'цилиндр',con:'конус',sph:'сфера',edge:'на ребре',out:'на очерке',cutp:'в штриховке'};
function cellName(key){ const [c,v]=key.split(':'), [b,i]=c.split('-'); return (CLSN[b]||b)+(i?' (внутри)':'')+', дана '+VI[v].replace('на ',''); }
const LEVEL=key=>{ const [c,v]=key.split(':'), b=c.split('-')[0], i=/-in/.test(c); if(!i&&['lvl','prj','cyl'].includes(b)&&v==='F') return 1; if(!i&&['con','sph','gen','lvl','prj','cyl'].includes(b)&&v!=='L') return 2; return 3; };
function mkTask(C,v,p,R,o){ const H=surfAt(C,p); o=o||{}; const t={v,p,H,nm:NAMES[Math.floor(R()*NAMES.length)]};
  if(!H.length){ t.cls='cutp'; }
  else if(H.length>1) t.cls='edge';
  else { const s=H[0].s; t.sc=sCls(s); t.inner=H[0].l.role!=='body'&&H[0].l.role!=='outer';
    t.cls=o.out||isRev(s)&&!degen(s,v)&&Math.abs(dot(normal(C,p),DIR[v]))<0.05?'out':t.sc; }
  t.key=keyOf(t); return t; }
function farFromCut(C,v,p){ const sp=C.sp; if(v==='F'&&C.cF&&Math.abs(p[0]-(sp.xb||0))<2.5) return false; if(v==='L'&&C.cL&&Math.abs(p[1]-(sp.yb||0))<2.5) return false;
  if(v==='T'&&C.hz){ if(C.sp.H==='half'&&Math.abs(p[0]-C.tb)<2.5) return false; if(C.sp.H!=='half'&&C.sp.H!=='full'&&Math.abs(p[1])<2.5) return false; } return true; }
/* точка внутри грани: соседние лучи (±1,5 мм) попадают на ту же поверхность на близкой глубине */
function stable(C,v,ab,key,dp){ for(const [da,db] of [[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]]){ const c=firstIn(C,v,ab[0]+da,ab[1]+db); if(!c) return false;
    const H=surfAt(C,c.p), kk=H.length?H.map(h=>skey(h.s)).sort().join('|'):'cut'; if(kk!==key) return false; const t=v==='F'?c.p[1]:v==='T'?c.p[2]:c.p[0]; if(Math.abs(t-dp)>2.5) return false; } return true; }
function okTask(C,t){ const p=t.p, v=t.v; if(!farFromCut(C,v,p)) return false;
  if(t.cls!=='cutp'&&t.cls!=='out'&&t.cls!=='edge'&&Math.abs(p[1])<2) return false;
  for(const w of VS){ const q=C.prj[w](p), r=C.rect[w]; if(q[0]<r[0]-1||q[0]>r[2]+1||q[1]<r[1]-1||q[1]>r[3]+1) return false; }
  return true; }
function rayTask(C,v,R){ const b=C.box, ra=v==='L'?[b[0][1],b[1][1]]:[b[0][0],b[1][0]], rb=v==='T'?[b[0][1],b[1][1]]:[b[0][2],b[1][2]];
  const a=ra[0]+(ra[1]-ra[0])*R(), c=rb[0]+(rb[1]-rb[0])*R(), h=firstIn(C,v,a,c); if(!h) return null;
  const t=mkTask(C,v,h.p,R); if(t.cls==='edge'||t.cls==='out') return null;
  const key=t.H.length?t.H.map(x=>skey(x.s)).sort().join('|'):'cut', dp=v==='F'?h.p[1]:v==='T'?h.p[2]:h.p[0];
  if(t.cls==='cutp'&&C.J.T(h.p[0],h.p[1],h.p[2])>-0.6) return null;
  if(!okTask(C,t)||!stable(C,v,[a,c],key,dp)) return null;
  t.nr=t.cls==='cutp'?EYE[v]:normal(C,h.p); if(vis(C,h.p,t.nr,v)!=='v') return null; return t; }
function edgeTask(C,v,R){ let FL=[]; try{ FL=IG3.featLines(C.md); }catch(e){ return null; } if(FL.length<2) return null;
  const i=Math.floor(R()*FL.length/2)*2, a=FL[i], b=FL[i+1]; if(!a||!b||d3(a,b)<0.3) return null; const u=0.2+R()*0.6, p=[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u];
  if(Math.abs(dot(nrm([b[0]-a[0],b[1]-a[1],b[2]-a[2]]),DIR[v]))>0.9) return null;
  const ab=img(v,p), h=firstIn(C,v,ab[0],ab[1]); if(!h||d3(h.p,p)>0.3) return null;
  const t=mkTask(C,v,p,R); if(t.cls!=='edge'||!okTask(C,t)) return null; t.nr=normal(C,p); if(vis(C,p,t.nr,v)!=='v') return null; return t; }
function outTask(C,v,R){ const L=C.leaves.filter(l=>!l.sub&&!l.neg), S=[]; L.forEach(l=>l.S.forEach(s=>{ if(isRev(s)&&!degen(s,v)&&s.t!=='hc') S.push(s); })); if(!S.length) return null;
  const s=S[Math.floor(R()*S.length)], sg=R()<0.5?-1:1; let p;
  if(s.t==='sp'){ const th=(R()*1.3-0.65)*Math.PI/2, c=s.c, Rr=s.r;
    p=v==='F'?[c[0]+sg*Rr*Math.cos(th),c[1],c[2]+Rr*Math.sin(th)]:v==='L'?[c[0],c[1]+sg*Rr*Math.cos(th),c[2]+Rr*Math.sin(th)]:[c[0]+Rr*Math.cos(th*2+(sg<0?Math.PI:0)),c[1]+Rr*Math.sin(th*2+(sg<0?Math.PI:0)),c[2]]; }
  else { if(v==='T') return null; const z=s.t0+(s.t1-s.t0)*(0.15+R()*0.7), r=s.r0+s.k*(z-s.z0); if(r<3) return null; p=v==='F'?[s.cx+sg*r,s.cy,z]:[s.cx,s.cy+sg*r,z]; }
  if(Math.abs(C.J.T(p[0],p[1],p[2]))>0.05) return null; const t=mkTask(C,v,p,R,{out:1}); if(t.H.length!==1||!okTask(C,t)) return null;
  t.nr=normal(C,p); if(vis(C,p,t.nr,v)!=='v') return null; t.out=1; return t; }
/* задача: want = {key?, v?, level?}; seed — для проверок */
function task(C,want,seed){ want=want||{}; const R=rng(seed==null?Math.floor(Math.random()*1e9):seed);
  const [wc,wv]=(want.key||'').split(':');
  for(let i=0;i<500;i++){ const v=wv||want.v||(want.level===1?'F':want.level===2?(R()<0.6?'F':'T'):VS[Math.floor(R()*3)]);
    const t=wc==='edge'?edgeTask(C,v,R):wc==='out'?outTask(C,v,R):rayTask(C,v,R); if(!t) continue;
    if(want.key&&t.key!==want.key) continue; if(!want.key&&want.level&&LEVEL(t.key)>want.level) continue; return t; }
  return null; }
/* какие типы точек есть в варианте: клетки «класс : вид, где дана» */
function catalog(C){ if(C._cat) return C._cat; const R=rng(12345), cnt={};
  VS.forEach(v=>{ for(let i=0;i<260;i++){ const t=rayTask(C,v,R); if(t) cnt[t.key]=(cnt[t.key]||0)+1; } });
  VS.forEach(v=>{ for(const kind of ['edge','out']){ for(let i=0;i<120;i++){ const t=kind==='edge'?edgeTask(C,v,R):outTask(C,v,R); if(t){ cnt[t.key]=(cnt[t.key]||0)+1; break; } } } });
  const order=Object.keys(cnt).filter(k=>cnt[k]>=2||/^(edge|out)/.test(k)).sort((a,b)=>LEVEL(a)-LEVEL(b)||a.localeCompare(b));
  return C._cat=order; }

/* ═════════ решение: на чём точка, способ, построение, видимость, тексты ═════════ */
function surfImage(C,h,w,p){ const s=h.s;
  if(s.t==='zc') return {t:'circ',w,c:[s.cx,s.cy,0],r:s.r0};
  if(s.t==='hc') return {t:'circ',w,c:s.ax==='y'?[s.cv,0,s.cz]:[0,s.cv,s.cz],r:s.r};
  /* плоскость, видимая ребром: отрезок вдоль её следа, там, где она — поверхность детали */
  const dl=nrm(cr(s.n,DIR[w])), J=C.J.T, lj=h.l.J; let lo=0, hi=0; const on=q=>{ for(let u=-130;u<=130;u+=1.2){ const x=add(q,DIR[w],u); if(Math.abs(lj(x[0],x[1],x[2]))<0.12&&Math.abs(J(x[0],x[1],x[2]))<0.12) return true; } return false; };
  for(let t=1;t<260;t+=1){ if(on(add(p,dl,t))) hi=t; else if(t-hi>3) break; } for(let t=1;t<260;t+=1){ if(on(add(p,dl,-t))) lo=-t; else if(-t<lo-3) break; }
  return {t:'ln',w,a:add(p,dl,lo-1),b:add(p,dl,hi+1),col:'hl'}; }
function secSegs(C,z){ const b=C.box; try{ return IG3.section(C.md.tree,[0,0,z],[1,0,0],[0,1,0],[b[0][0]-2,b[1][0]+2,b[0][1]-2,b[1][1]+2],0.5).segs; }catch(e){ return []; } }
function solve(C,t){ const p=t.p, v=t.v, H=t.H, nm=t.nm, others=VS.filter(w=>w!==v), side=p[1]<-0.05?'перёд':p[1]>0.05?'зад':'ось';
  let base=H[0]||null; if(H.length>1) base=H.find(h=>others.some(w=>degen(h.s,w)))||H[0];
  const cls=t.cls, sc=base?sCls(base.s):null;
  const name=cls==='cutp'?cutName(C,v):cls==='edge'?'ребре: '+shortName(H[0])+' × '+shortName(H[1]):nameOf(base);
  const nr=t.nr||(cls==='cutp'?EYE[v]:normal(C,p)), where=cls==='cutp'?name:cls==='edge'?'на '+name:'на поверхности: '+name;
  /* способ и порядок */
  let meth, first;
  if(cls==='cutp'||cls==='out'){ meth='axis'; first=others[0]; }
  else { const fl=others.filter(w=>degen(base.s,w)); if(fl.length){ meth='flat'; first=v==='F'?(fl.includes('T')?'T':'L'):(fl.includes('F')?'F':fl[0]); }
    else { meth=sc==='con'||sc==='sph'?'par':'sec'; first=v==='T'?'F':'T'; } }
  const third=others.find(w=>w!==first);
  const vs={}; VS.forEach(w=>{ vs[w]=w===v?'v':cls==='cutp'?(kept(C,w,p)?'h':'r'):vis(C,p,nr,w); });
  const why={}; VS.forEach(w=>{ if(w===v) return; why[w]=vs[w]==='v'?'видна — ничто не закрывает: ○':vs[w]==='r'?'в части, которую разрез мысленно убрал: ×':cls==='cutp'?'внутри материала (точка в толще стенки): ×':'закрыта — '+blocker(C,p,w)+': ×'; });
  const N=w=>`<b>${nm}${MK[w]}</b>`, dy=fh(Math.abs(p[1])), Y0=Math.abs(p[1])<0.05;
  const els=[], steps=[], st=(title,im,html)=>steps.push({title,im,html,n:els.length});
  const PT=(w,s,giv)=>els.push({t:'pt',w,p,s:s||'n',lab:nm+MK[w],giv:!!giv});
  const LK=(a,b)=>{ if((a==='T'&&b==='L')||(a==='L'&&b==='T')) els.push({t:'dp',p}); else els.push({t:'lk',a,b,p}); };
  const depthTxt=w=>Y0?'глубина 0 — точка на оси':`глубину ${dy} мм — циркулем от оси; ${w==='L'?(p[1]<0?'на виде слева перёд — вправо от оси':'на виде слева зад — влево от оси'):(p[1]<0?'на виде сверху перёд — ниже оси':'на виде сверху зад — выше оси')}`;
  /* 1. на чём точка */
  PT(v,'v',1);
  const rs=cls==='cutp'?'Точка в штриховке — значит, в самой секущей плоскости, внутри материала.':cls==='out'?'Точка на очерке: здесь луч взгляда касается поверхности.':`${N(v)} видна — ${reason(C,p,v)}.`;
  st('На чём точка',v,`<p>${rs} ${nm} лежит ${where}.</p>`);
  /* 2. способ */
  let methTxt='', r=0, zz=p[2];
  if(meth==='flat'){ const im=surfImage(C,base,first,p); im.col='hl'; els.push(im); LK(v,first); PT(first);
    const shape=im.t==='circ'?'окружность':'прямая';
    methTxt=`на ${VR[first]} ${shortName(base)} — ${shape} (${ori(base.s)}): ${nm}${MK[first]} сразу на ней`;
    st(`${VN[first][0].toUpperCase()+VN[first].slice(1)}: поверхность — ${shape}`,first,`<p>${shortName(base)[0].toUpperCase()+shortName(base).slice(1)} ${ori(base.s)}: на ${VR[first]} она проецируется в ${shape==='прямая'?'прямую':'окружность'}, и всё, что на ней лежит, — на этой ${shape==='прямая'?'прямой':'окружности'}.</p><p>${(first==='T'&&v==='L')||(first==='L'&&v==='T')?'Переносим '+depthTxt(first)+'.':'Линия связи из '+N(v)+' до неё — '+N(first)+'.'}${im.t==='circ'&&!Y0?' Из двух пересечений берём '+(side==='перёд'?'переднее':'заднее')+': точка '+(side==='перёд'?'спереди':'сзади')+'.':''}</p>`); }
  else if(meth==='par'||meth==='sec'){ const s=base.s, rev=meth==='par';
    const ctr=s.t==='sp'?s.c:s.t==='zc'?[s.cx,s.cy,0]:[0,0,0];
    if(rev) r=s.t==='sp'?Math.sqrt(Math.max(0,s.r*s.r-(zz-s.c[2])**2)):s.r0+s.k*(zz-s.z0);
    const segs=rev?null:secSegs(C,zz), xs=segs&&segs.length?segs.flat():null;
    const chord=w=>{ if(rev) return w==='F'?{t:'ln',w,a:[ctr[0]-r,0,zz],b:[ctr[0]+r,0,zz],col:'aux'}:{t:'ln',w,a:[0,ctr[1]-r,zz],b:[0,ctr[1]+r,zz],col:'aux'};
      if(!xs) return null; const i=w==='F'?0:1, lo=Math.min(...xs.map(q=>q[i])), hi=Math.max(...xs.map(q=>q[i])); return w==='F'?{t:'ln',w,a:[lo,0,zz],b:[hi,0,zz],col:'aux'}:{t:'ln',w,a:[0,lo,zz],b:[0,hi,zz],col:'aux'}; };
    const onT=rev?{t:'circ',w:'T',c:ctr,r,col:'aux'}:{t:'segs',w:'T',segs:segs||[]};
    const what=rev?`окружность радиуса ${fh(r)} мм`:'многоугольник, подобный основанию';
    if(v!=='T'){ const ch=chord(v); if(ch) els.push(ch); els.push(onT);
      st('Посредник — плоскость уровня через '+nm,'T',`<p>${shortName(base)[0].toUpperCase()+shortName(base).slice(1)} ни на одном виде не линия — нужен посредник. Через ${N(v)} проводим горизонталь: это плоскость уровня z = ${fh(zz)}. Она режет ${s.t==='sp'?'сферу':s.t==='zc'?'конус':'пирамиду'} по ${rev?'окружности (параллели)':'многоугольнику'}${rev?'; её радиус — от оси до очерка: r = '+(s.t==='sp'?`√(${fm(s.r)}² − ${fm(Math.abs(zz-s.c[2]))}²) = ${fm(r)}`:fm(r))+' мм':''}.</p><p>На виде сверху это ${what} — в натуральную величину.</p>`);
      LK(v,'T'); PT('T');
      st('Вид сверху: '+nm+'′','T',`<p>${v==='F'?'Вертикаль из '+N('F'):'Глубину '+N('L')+' переносим на вид сверху: '+depthTxt('T')+'. Горизонталь на этой глубине'} — до ${rev?'окружности':'многоугольника'}. Из двух пересечений берём ${side==='зад'?'заднее (выше оси)':'переднее (ниже оси)'}: ${base.l.role==='body'||base.l.role==='outer'?(side==='зад'?'точка сзади':'точка спереди — её и видно'):'это внутренняя поверхность, '+(side==='зад'?'видна её задняя часть':'видна передняя часть')} — ${N('T')}.</p>`); }
    else { els.push(onT);
      const hTxt=s.t==='sp'?`На главном виде очерк сферы имеет радиус ${fh(r)} на двух высотах: z = ${fm(s.c[2])} ± √(${fm(s.r)}² − ${fm(r)}²). ${N('T')} видна сверху → ${base.l.role==='cav'?'это полость: сверху видно её дно — нижняя высота':'верхняя половина'}: z = ${fh(zz)}.`
        :s.t==='zc'?`Циркулем раствором r = ${fh(r)} — от оси до очерка конуса на главном виде: там высота z = ${fh(zz)}.`:`Многоугольник этого размера на главном виде — на высоте z = ${fh(zz)}: там, где боковое ребро удалено от оси на столько же.`;
      st((rev?'Окружность':'Сечение')+' через '+nm+'′','T',`<p>${rev?`Через ${N('T')} — окружность с центром на оси: r = ${fh(r)} мм. Это параллель, на которой лежит точка.`:`Через ${N('T')} — многоугольник, подобный основанию: сечение плоскостью уровня, в которой лежит точка.`}</p>`);
      const ch=chord('F'); if(ch) els.push(ch); st('Высота посредника','F',`<p>${hTxt}</p>`);
      LK('T','F'); PT('F'); st('Главный вид: '+nm+'″','F',`<p>Вертикаль из ${N('T')} до этой горизонтали — ${N('F')}.</p>`); }
    methTxt=rev?`через параллель: плоскость уровня z = ${fh(zz)} режет ${s.t==='sp'?'сферу':'конус'} по окружности r = ${fh(r)}`:`через сечение плоскостью уровня z = ${fh(zz)}: на виде сверху — многоугольник, подобный основанию`; }
  else { /* очерк или секущая плоскость: на других видах — на оси / следе */
    const s=base&&base.s, B=C.box, ax=[];
    if(cls==='cutp'){ if(v==='F'){ ax.push({t:'ln',w:'T',a:[B[0][0]-3,0,0],b:[B[1][0]+3,0,0],col:'hl'},{t:'ln',w:'L',a:[0,0,B[0][2]-3],b:[0,0,B[1][2]+3],col:'hl'}); }
      else if(v==='L'){ ax.push({t:'ln',w:'F',a:[0,0,B[0][2]-3],b:[0,0,B[1][2]+3],col:'hl'},{t:'ln',w:'T',a:[0,B[0][1]-3,0],b:[0,B[1][1]+3,0],col:'hl'}); }
      else { const z=C.hz?C.hz.z:0; ax.push({t:'ln',w:'F',a:[B[0][0]-3,0,z],b:[B[1][0]+3,0,z],col:'hl'},{t:'ln',w:'L',a:[0,B[0][1]-3,z],b:[0,B[1][1]+3,z],col:'hl'}); } }
    else { const c=s.t==='sp'?s.c:s.t==='zc'?[s.cx,s.cy,p[2]]:[0,0,0];
      if(v==='F') ax.push({t:'ln',w:'T',a:[B[0][0]-3,c[1],0],b:[B[1][0]+3,c[1],0],col:'hl'},{t:'ln',w:'L',a:[0,c[1],B[0][2]-3],b:[0,c[1],B[1][2]+3],col:'hl'});
      else if(v==='L') ax.push({t:'ln',w:'F',a:[c[0],0,B[0][2]-3],b:[c[0],0,B[1][2]+3],col:'hl'},{t:'ln',w:'T',a:[c[0],B[0][1]-3,0],b:[c[0],B[1][1]+3,0],col:'hl'});
      else ax.push({t:'ln',w:'F',a:[B[0][0]-3,0,c[2]],b:[B[1][0]+3,0,c[2]],col:'hl'},{t:'ln',w:'L',a:[0,B[0][1]-3,c[2]],b:[0,B[1][1]+3,c[2]],col:'hl'}); }
    els.push(...ax);
    const plane=cls==='cutp'?(v==='F'?'фронтальной плоскости y = 0':v==='L'?'профильной плоскости x = 0':'плоскости А–А, z = '+fm(C.hz?C.hz.z:0))
      :(v==='F'?'фронтальной плоскости через ось (главный меридиан)':v==='L'?'профильной плоскости через ось (профильный меридиан)':'горизонтальной плоскости через центр (экватор)');
    methTxt=`на ${cls==='cutp'&&v==='T'?'следе этой плоскости':'осевой линии'}: ${nm} в ${plane}, а она на двух других видах видна ребром`;
    st(cls==='cutp'?'Секущая плоскость — на других видах линия':'Очерк — меридиан',others[0],`<p>${cls==='cutp'?'Точка лежит':'Очерк — это линия касания луча взгляда; она лежит'} в ${plane}. На ${VR[others[0]]} и ${VR[others[1]]} эта плоскость видна ребром — ${cls==='cutp'&&v==='T'?'это след А–А':'это осевая линия'}. Значит, проекции точки — на ней.</p>`);
    LK(v,first); PT(first); }
  /* 3. третья проекция */
  const known=[v,first].sort().join('');
  if(known==='FT'){ els.push({t:'lk',a:'F',b:'L',p},{t:'dp',p}); }
  else if(known==='FL'){ els.push({t:'lk',a:'F',b:'T',p},{t:'dp',p}); }
  else { els.push({t:'lk',a:'T',b:'F',p},{t:'lk',a:'L',b:'F',p}); }
  PT(third);
  const thirdTxt=third==='L'?`${N('L')} — на горизонтали из ${N('F')} (та же высота); ${depthTxt('L')}.`:third==='T'?`${N('T')} — на вертикали из ${N('F')}; ${depthTxt('T')}.`:`${N('F')} — на вертикали из ${N('T')} и на горизонтали из ${N('L')}.`;
  st(VN[third][0].toUpperCase()+VN[third].slice(1)+': '+nm+MK[third],third,`<p>${thirdTxt}</p>`);
  /* 4. видимость */
  const VM={v:'v',h:'h',r:'h'}; els.forEach(e=>{ if(e.t==='pt'&&!e.giv) e.s=VM[vs[e.w]]; });
  steps.push({title:'Видимость',im:'all',n:els.length,html:`<p>${others.map(w=>`${N(w)} ${why[w]}`).join('<br>')}</p>`});
  steps.forEach((s,i)=>{ s.upto=i+1<steps.length?steps[i+1].n:els.length; });
  /* проекции, кандидаты ошибок */
  const proj={}; VS.forEach(w=>proj[w]=C.prj[w](p));
  const ray=(()=>{ const ab=img(v,p); return cross(C,v,ab[0],ab[1]).filter(c=>d3(c.p,p)>1); })();
  const cands={}; others.forEach(w=>{ const L=[]; const put=(q,err,txt)=>{ const P=C.prj[w](q); if(Math.hypot(P[0]-proj[w][0],P[1]-proj[w][1])<2*3*k) return; if(L.some(o=>Math.hypot(o.q[0]-P[0],o.q[1]-P[1])<2*k)) return; L.push({q:P,err,txt}); };
    if(w!=='F'&&Math.abs(p[1])>=1) put([p[0],-p[1],p[2]],'mirror',w==='T'?'Перёд и зад перепутаны: точка '+(p[1]<0?'спереди — на виде сверху ниже оси':'сзади — на виде сверху выше оси')+'.':'Перёд и зад перепутаны: точка '+(p[1]<0?'спереди — на виде слева правее оси':'сзади — на виде слева левее оси')+'.');
    ray.forEach(c=>{ const H2=surfAt(C,c.p); put(c.p,'other',`Это точка на ${H2.length?shortName(H2[0]):'другой стенке'}. Но ${nm}${MK[v]} видна — значит, ${nm} на первой поверхности по ходу взгляда: ${cls==='cutp'?'в секущей плоскости':shortName(base)}.`); });
    if(sc==='sph'&&v==='T'&&base) put([p[0],p[1],2*base.s.c[2]-p[2]],'hemi',base.l.role==='cav'?'Не та половина: сверху сквозь отверстие видно дно полости — нижняя половина сферы.':'Не та половина шара: точка видна сверху — значит, на верхней половине.');
    if((sc==='con'||sc==='sph'||sc==='gen')&&cls!=='out'&&Math.abs(p[1])>=3) put([p[0],0,p[2]],'axis','Точка на оси — так бывает, если радиус параллели взять до самой точки. Радиус — от оси до очерка.');
    cands[w]=L; });
  const MO={flat:[`Сразу: на ${VR[first]} эта поверхность — ${meth==='flat'&&els.find(e=>e.t==='circ'&&e.col==='hl')?'окружность':'прямая'}, ${nm}${MK[first]} на ней по линии связи`],
    par:['Через параллель: горизонтальная окружность на поверхности через точку, радиус — от оси до очерка'],
    sec:['Через сечение плоскостью уровня: на виде сверху — многоугольник, подобный основанию'],
    gnr:['Через образующую — прямую через вершину'],
    axis:['Точка в плоскости, которая на других видах — ось: проекции на оси (или на следе)'],
    edge:['По ребру: проекции точки — на проекциях ребра']};
  const ok=meth==='flat'?['flat'].concat(cls==='edge'?['edge']:[]):meth==='par'?['par'].concat(sc==='con'?['gnr']:[]):meth==='sec'?['sec','gnr']:['axis'];
  const say=`Точка ${nm} лежит ${where}. ${cls==='cutp'||cls==='out'?'':`Почему на ней: ${nm}${MK[v]} видна, ${reason(C,p,v)}. `}${nm}${MK[first]} — ${methTxt}. ${thirdTxt.replace(/<[^>]+>/g,'')} ${others.map(w=>nm+MK[w]+' '+why[w].replace(/: [○×]$/,'').replace(/^видна — ничто не закрывает/,'видна')).join('; ')}.`;
  return {t,p,v,nm,cls,sc,inner:!!t.inner,name,base,H,meth,methTxt,first,third,order:[first,third],steps,els,proj,vis:vs,why,cands,ok,MO,say:say.replace(/<[^>]+>/g,'')}; }

/* ═════════ проверка ═════════ */
/* marks: {T:{q:[X,Y], s:'v'|'h'}, L:{…}}; tol — в единицах листа (мм × k); how — выбранный способ */
function check(pl,marks,tol,how){ const per={}; let all=true; const nm=pl.nm;
  pl.order.forEach(w=>{ const m=marks[w], P=pl.proj[w], o={w}; per[w]=o;
    if(!m){ o.err='none'; o.txt='Не поставлена.'; all=false; return; }
    const d=Math.hypot(m.q[0]-P[0],m.q[1]-P[1]), cs=(pl.cands[w]||[]).map(c=>({c,d:Math.hypot(m.q[0]-c.q[0],m.q[1]-c.q[1])})).sort((a,b)=>a.d-b.d), nc=cs[0];
    const vOk=(m.s==='v')===(pl.vis[w]==='v');
    if(d<=tol&&(!nc||nc.d>d)){ o.at=true; }
    else { o.at=false;
      const sh=[pl.v,w].sort().join(''), lnk=sh==='FT'?Math.abs(m.q[0]-P[0]):sh==='FL'?Math.abs(m.q[1]-P[1]):0;
      if(nc&&nc.d<=Math.max(tol,d)){ o.err=nc.c.err; o.txt=nc.c.txt; o.cq=nc.c.q; }
      else if(lnk>tol){ o.err='link'; o.txt=sh==='FT'?`Нарушена проекционная связь: ${nm}″ и ${nm}′ — на одной вертикали (одинаковый x).`:`Нарушена проекционная связь: ${nm}″ и ${nm}‴ — на одной горизонтали (одна высота).`; }
      else if(sh==='FT'||sh==='FL'){ o.err='depth'; o.txt=`Линия связи верная, но место на ней — нет: мимо на ${fm(d/k)} мм. ${pl.meth==='flat'?'Проекция лежит на линии (окружности), в которую поверхность проецируется на этом виде.':w==='L'||w==='T'?'Проверь глубину — от оси, тем же раствором циркуля.':'Проверь высоту посредника.'}`; }
      else { o.err='far'; o.txt=`Мимо на ${fm(d/k)} мм.`; } }
    o.vOk=vOk; if(!vOk) o.vtxt=`Отметка: ${nm}${MK[w]} ${pl.why[w]}`;
    if(!o.at||!vOk) all=false; });
  const hOk=how==null?null:pl.ok.includes(how);
  return {ok:all&&hOk!==false,pos:all,how:hOk,per}; }

/* ═════════ рисунок ═════════ */
function base(C){ if(C._base) return C._base; const S=C.S, sp=C.sp, md=C.md, DR=S.DR;
  const m=(()=>{ const q=DR('front0'); return (q.px([10,0,0])[0]-q.px([0,0,0])[0])/10; })();
  const im=(d,OX,OY)=>{ const o=d.px([0,0,0]), sc=k/m, tx=OX-o[0]*sc, ty=OY-o[1]*sc; return `<image href="${d.url}" width="${W}" height="${W}" transform="translate(${f1(tx)} ${f1(ty)}) scale(${sc.toFixed(5)})"/>`; };
  let o=im(DR(sp.fk,0,sp.xb),0,0)+im(DR(sp.lk,0,sp.yb),k*C.GX,0), hz=md.hz, id='igpt'+Math.random().toString(36).slice(2,7);
  if(hz&&sp.H==='full') o+=im(IG3.drawing(md,'topcut',W,hz.z),0,k*C.TY);
  else if(hz){ const top=DR('topNH'), cut=IG3.drawing(md,'topcut',W,hz.z), xc=C.TP(sp.tb||0,0)[0], yc=k*C.TY;
    o+=(sp.H==='half'?`<defs><clipPath id="${id}a"><rect x="-2000" y="-2000" width="${f1(xc+2000)}" height="8000"/></clipPath><clipPath id="${id}b"><rect x="${f1(xc)}" y="-2000" width="4000" height="8000"/></clipPath></defs>`
      :`<defs><clipPath id="${id}a"><rect x="-2000" y="-2000" width="4000" height="${f1(yc+2000)}"/></clipPath><clipPath id="${id}b"><rect x="-2000" y="${f1(yc)}" width="4000" height="2000"/></clipPath></defs>`)
      +`<g clip-path="url(#${id}a)">${im(top,0,k*C.TY)}</g><g clip-path="url(#${id}b)">${im(cut,0,k*C.TY)}</g>`; }
  else o+=im(DR('top'),0,k*C.TY);
  try{ [[sp.xb,'F',C.FR],[sp.yb,'L',C.LF],[hz&&sp.H==='half'?sp.tb:0,'T',C.TP]].forEach(([b0,vw,T])=>{ if(b0) o+=IGUI.wavyIn(md,vw,b0,T).svg; }); }catch(e){}
  /* оси: от них — глубина */
  const b=C.box, AXD='14 3 2 3', ln=(a,c)=>`<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(c[0])}" y2="${f1(c[1])}" stroke="#15161a" stroke-width=".8" stroke-dasharray="${AXD}"/>`;
  o+=ln(C.FR(0,b[0][2]-5),C.FR(0,b[1][2]+5))+ln(C.LF(0,b[0][2]-5),C.LF(0,b[1][2]+5))+ln(C.TP(b[0][0]-5,0),C.TP(b[1][0]+5,0))+ln(C.TP(0,b[0][1]-5),C.TP(0,b[1][1]+5));
  const R=VS.map(v=>C.rect[v]), pad=12*k, x0=Math.min(...R.map(r=>r[0]))-pad, y0=Math.min(...R.map(r=>r[1]))-pad, x1=Math.max(...R.map(r=>r[2]))+pad, y1=Math.max(...R.map(r=>r[3]))+pad;
  return C._base={svg:o,vb:[x0,y0,x1-x0,y1-y0],u:(x1-x0)/360}; }
const COL={link:'#4f86c6',aux:'#3567b5',hl:'#c8640a',dp:'#1a5ae0',ink:'#0a1733',me:'#1a5ae0',bad:'#d9222a',cand:'#6b7a96'};
function overlay(C,els,o){ o=o||{}; const u=base(C).u, P=(w,p)=>C.prj[w](p), F=f1; let s='', lab='';
  const L=(a,b,c,w,d)=>`<line x1="${F(a[0])}" y1="${F(a[1])}" x2="${F(b[0])}" y2="${F(b[1])}" stroke="${c}" stroke-width="${F(w*u)}"${d?` stroke-dasharray="${d.split(' ').map(x=>F(+x*u)).join(' ')}"`:''} stroke-linecap="round"/>`;
  const T=(q,t,c,dx,dy)=>{ lab+=`<text x="${F(q[0]+(dx==null?7:dx)*u)}" y="${F(q[1]+(dy==null?-7:dy)*u)}" font-size="${F(14*u)}" font-weight="700" fill="${c}" stroke="#fff" stroke-width="${F(3.5*u)}" paint-order="stroke" font-family="Golos Text,system-ui,sans-serif">${esc(t)}</text>`; };
  const mark=(q,st,c,r)=>{ r=(r||5.2)*u; if(st==='h') return `<path d="M${F(q[0]-r)},${F(q[1]-r)}L${F(q[0]+r)},${F(q[1]+r)}M${F(q[0]-r)},${F(q[1]+r)}L${F(q[0]+r)},${F(q[1]-r)}" stroke="${c}" stroke-width="${F(2.4*u)}" stroke-linecap="round"/>`;
    if(st==='v') return `<circle cx="${F(q[0])}" cy="${F(q[1])}" r="${F(r)}" fill="#fff" stroke="${c}" stroke-width="${F(2.3*u)}"/>`;
    return `<circle cx="${F(q[0])}" cy="${F(q[1])}" r="${F(r*0.75)}" fill="${c}" stroke="#fff" stroke-width="${F(1.4*u)}"/>`; };
  (els||[]).forEach(e=>{
    if(e.t==='ln'){ s+=L(P(e.w,e.a),P(e.w,e.b),e.col==='hl'?COL.hl:COL.aux,e.col==='hl'?2.6:1.8,e.col==='hl'?null:'7 4'); }
    else if(e.t==='circ'){ const c=P(e.w,e.c), R=e.r*k, col=e.col==='hl'?COL.hl:COL.aux; s+=`<circle cx="${F(c[0])}" cy="${F(c[1])}" r="${F(R)}" fill="none" stroke="${col}" stroke-width="${F((e.col==='hl'?2.6:1.8)*u)}"${e.col==='hl'?'':` stroke-dasharray="${F(7*u)} ${F(4*u)}"`}/>`; }
    else if(e.t==='segs'){ s+=`<path d="${e.segs.map(g=>{ const a=P('T',[g[0][0],g[0][1],0]), b=P('T',[g[1][0],g[1][1],0]); return `M${F(a[0])},${F(a[1])}L${F(b[0])},${F(b[1])}`; }).join('')}" fill="none" stroke="${COL.aux}" stroke-width="${F(2*u)}"/>`; }
    else if(e.t==='lk'){ s+=L(P(e.a,e.p),P(e.b,e.p),COL.link,1.4,'5 3'); }
    else if(e.t==='dp'){ const p=e.p, a=P('T',[p[0],0,0]), b=P('T',p), c=P('L',[0,0,p[2]]), d=P('L',p); s+=L(a,b,COL.dp,3)+L(c,d,COL.dp,3);
      if(Math.abs(p[1])>1){ T([(a[0]+b[0])/2,(a[1]+b[1])/2],fh(Math.abs(p[1])),COL.dp,6,4); T([(c[0]+d[0])/2,(c[1]+d[1])/2],fh(Math.abs(p[1])),COL.dp,-10,18); } }
    else if(e.t==='pt'){ const q=P(e.w,e.p); s+=mark(q,e.s,e.giv?COL.ink:o.ansCol||COL.ink,e.giv?6:5.2); T(q,e.lab,COL.ink); } });
  (o.cands||[]).forEach(c=>{ s+=`<circle cx="${F(c.q[0])}" cy="${F(c.q[1])}" r="${F(7*u)}" fill="none" stroke="${COL.cand}" stroke-width="${F(1.6*u)}" stroke-dasharray="${F(3*u)} ${F(3*u)}"/>`; });
  Object.keys(o.marks||{}).forEach(w=>{ const m=o.marks[w]; if(!m) return; const c=m.ok==null?COL.me:m.ok?COL.me:COL.bad; s+=mark(m.q,m.s||'n',c); T(m.q,(o.nm||'')+MK[w],c,7,16); });
  return s+lab; }

/* ═════════ хранение и готовность ═════════ */
const SK='igpt_v1';
const ld=()=>{ try{ return JSON.parse(localStorage.getItem(SK)||'{}')||{}; }catch(e){ return {}; } };
const sv=o=>{ try{ localStorage.setItem(SK,JSON.stringify(o)); }catch(e){} };
function cellsOf(id){ const S=ld(); return (S[id]=S[id]||{cells:{},lvl:1,row:0}); }
function note(id,key,ok,patch){ const S=ld(), V=S[id]=S[id]||{cells:{},lvl:1,row:0}, c=V.cells[key]=V.cells[key]||{n:0,ok:0,bad:0,tr:0};
  if(ok!=null){ c.n++; if(ok){ c.ok++; V.row=(V.row||0)+1; } else { c.bad++; V.row=0; } c.last=Date.now(); if(ok&&V.row>=3&&V.lvl<3){ V.lvl++; V.row=0; } }
  Object.assign(c,patch||{}); sv(S); return V; }
function readiness(C){ const V=cellsOf(C.dz+'-'+C.n), cat=catalog(C), done=cat.filter(k=>(V.cells[k]||{}).ok>=2).length; return {done,all:cat.length,V}; }
function pickKey(C,R){ const V=cellsOf(C.dz+'-'+C.n), cat=catalog(C).filter(k=>LEVEL(k)<=(V.lvl||1)); const L=cat.length?cat:catalog(C);
  const sc=k=>{ const c=V.cells[k]||{}; return (c.ok||0)-2*(c.bad||0)+(c.last?Math.min(2,(Date.now()-c.last)/864e5):0)*-0.3+R()*0.9; };
  return L.slice().sort((a,b)=>sc(a)-sc(b))[0]; }

/* ═════════ интерфейс ═════════ */
const CSS=`.igpt{display:flex;flex-direction:column;gap:10px}.igpt .igx-modes{flex-wrap:wrap}.igpt-ready{font-size:14px;color:var(--mut,#56688a);display:flex;align-items:center;gap:8px}
.igpt-bar{flex:1;max-width:220px;height:8px;border-radius:5px;background:var(--surf2,#eef2fa);overflow:hidden}.igpt-bar i{display:block;height:100%;background:var(--acc,#1a5ae0)}
.igpt-key{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:13px;color:var(--ink2,#2c3f5f)}.igpt-key b{color:var(--ink,#0a1733)}
.igpt-pic{position:relative;overflow:auto;border-radius:12px;background:#fff;border:1px solid var(--line,#dfe6f2);max-height:78vh;touch-action:pan-x pan-y}
.igpt-pic svg{display:block;width:100%;height:auto}.igpt-zoom{position:sticky;left:6px;top:6px;z-index:2;display:flex;gap:6px;height:0}
.igpt-zoom button{width:36px;height:36px;border-radius:10px;border:1px solid var(--line,#dfe6f2);background:#fff;font:700 18px/1 system-ui;color:#0a1733;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.igpt-p{background:var(--surf,#fff);border:1px solid var(--line,#dfe6f2);border-radius:12px;padding:12px 14px}.igpt-p p{margin:.35em 0}
.igpt-q{font-size:16px}.igpt-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0}.igpt-row>b{min-width:34px}
.igpt-opt{display:flex;flex-direction:column;gap:6px;margin:6px 0}.igpt-opt button{text-align:left;white-space:normal;line-height:1.3}
.igpt-opt button.on,.igpt-row button.on{outline:2px solid var(--acc,#1a5ae0);background:var(--blue-s,#e9f0ff)}
.igpt-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;align-items:center}.igpt-acts small{color:var(--mut,#56688a)}
.igpt-ok{color:var(--acc,#1a5ae0)}.igpt-bad{color:var(--red,#d9222a)}.igpt-res p{margin:.3em 0}
.igpt-nav{display:flex;align-items:center;gap:8px;justify-content:space-between}.igpt-dots{display:flex;gap:5px;flex-wrap:wrap}.igpt-dots i{width:9px;height:9px;border-radius:50%;background:var(--line,#dfe6f2)}.igpt-dots i.on{background:var(--acc,#1a5ae0)}
.igpt-tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px}.igpt-tabs button{white-space:nowrap}.igpt-tabs button.on{background:var(--blue-s,#e9f0ff);outline:2px solid var(--acc,#1a5ae0)}
.igpt-say{border-left:3px solid var(--acc,#1a5ae0);padding:4px 10px;margin:8px 0;background:var(--blue-s,#f2f6ff);border-radius:0 8px 8px 0}
.igpt-cells{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.igpt-cells span{font-size:12px;padding:2px 7px;border-radius:9px;background:var(--surf2,#eef2fa);color:var(--ink2,#2c3f5f)}.igpt-cells span.ok{background:var(--blue-s,#e9f0ff);color:var(--acc,#1a5ae0)}`;
function mount(host,o){
  if(!document.getElementById('igpt-css')){ const st=document.createElement('style'); st.id='igpt-css'; st.textContent=CSS; document.head.appendChild(st); }
  let C; try{ C=ctx(o.dz,o.n,o.md); base(C); catalog(C); }catch(e){ console.error(e); host.innerHTML='<div class="igx-given-l">Защита точек не построилась на этом устройстве.</div>'; return; }
  const ID=C.dz+'-'+C.n, DZN=C.dz==='ig5'?5:6, B=base(C);
  const first=!cellsOf(ID).seen; if(first){ const S=ld(); S[ID]=S[ID]||{cells:{},lvl:1,row:0}; S[ID].seen=1; sv(S); }
  let mode=first?'ex':'def', zoom=1, sess={ok:0,n:0,row:0};
  host.innerHTML=`<div class="igpt">
    <div class="igx-modes" role="tablist" aria-label="Режим">${[['def','Защита'],['ex','Разбор'],['tr','Тренировка'],['own','Поставь сам']].map(m=>`<button role="tab" data-m="${m[0]}">${m[1]}</button>`).join('')}</div>
    <div class="igpt-ready" id="igptReady"></div>
    <div class="igpt-key"><span><b>○</b> видна</span><span><b>×</b> не видна: закрыта или убрана разрезом</span><span><b>x</b> вертикаль ″↔′</span><span><b>z</b> горизонталь ″↔‴</span><span><b>y</b> циркулем от осей ′↔‴</span></div>
    <div class="igpt-pic" id="igptPic"><div class="igpt-zoom"><button type="button" data-z="-1" aria-label="Отдалить">−</button><button type="button" data-z="1" aria-label="Приблизить">+</button></div>
     <svg xmlns="${NS}" viewBox="${B.vb.map(f1).join(' ')}" role="img" aria-label="Три изображения листа">${B.svg}<g class="igpt-ov"></g></svg></div>
    <div class="igpt-p" id="igptP"></div></div>`;
  const $=s=>host.querySelector(s), svg=$('svg'), ovg=$('.igpt-ov'), pan=$('#igptP');
  const draw=(els,opt)=>{ ovg.innerHTML=overlay(C,els,opt); };
  const ready=()=>{ const r=readiness(C); $('#igptReady').innerHTML=`Готовность к защите: <span class="igpt-bar"><i style="width:${r.all?Math.round(100*r.done/r.all):0}%"></i></span> ${r.done} из ${r.all} типов точек${sess.n?` · сейчас ${sess.ok} из ${sess.n}`:''}`; };
  const buzz=()=>{ try{ window.FX&&FX.buzz&&FX.buzz(6); }catch(e){} };
  const tolNow=()=>{ const m=svg.getScreenCTM(); const pxu=m?Math.abs(m.a):1; return Math.max(3*k,12/pxu); };
  $('.igpt-zoom').addEventListener('click',e=>{ const b=e.target.closest('button[data-z]'); if(!b) return; zoom=Math.max(1,Math.min(4,zoom*(+b.dataset.z>0?1.6:1/1.6))); svg.style.width=(zoom*100)+'%'; });
  let onTap=null;
  svg.addEventListener('click',e=>{ if(!onTap||!svg.getScreenCTM) return; const pt=svg.createSVGPoint(); pt.x=e.clientX; pt.y=e.clientY; const q=pt.matrixTransform(svg.getScreenCTM().inverse()); onTap([q.x,q.y],region(C,q.x,q.y)); });
  const setMode=m=>{ mode=m; host.querySelectorAll('.igx-modes button').forEach(b=>{ const on=b.dataset.m===m; b.classList.toggle('on',on); b.setAttribute('aria-selected',on); }); onTap=null; draw([]); ready();
    ({def:defense,ex:examples,tr:training,own:own})[m](); try{ window.TRACK&&TRACK('igpt',{dz:C.dz,n:C.n,mode:m}); }catch(e){} };
  host.querySelectorAll('.igx-modes button').forEach(b=>b.addEventListener('click',()=>{ setMode(b.dataset.m); buzz(); }));

  /* плеер решения по шагам — и для Разбора, и для «Показать решение» */
  function player(box,pl,head){ let i=0; const show=()=>{ const s=pl.steps[i]; draw(pl.els.slice(0,s.upto));
      box.innerHTML=(head||'')+`<div class="igpt-nav"><button class="btn" data-a="-1"${i?'':' disabled'}>← Назад</button><small>Шаг ${i+1} из ${pl.steps.length}</small><button class="btn pri" data-a="1"${i<pl.steps.length-1?'':' disabled'}>Дальше →</button></div>
      <div class="igpt-dots">${pl.steps.map((x,j)=>`<i class="${j<=i?'on':''}"></i>`).join('')}</div><p><b>${esc(s.title)}</b></p>${s.html}
      ${i===pl.steps.length-1?`<div class="igpt-say"><b>Скажи преподавателю:</b> ${esc(pl.say)}</div>`:''}`;
      box.querySelectorAll('[data-a]').forEach(b=>b.addEventListener('click',()=>{ i=Math.max(0,Math.min(pl.steps.length-1,i+ +b.dataset.a)); show(); buzz(); })); };
    show(); }
  const qText=pl=>`<b>${pl.nm}${MK[pl.v]}</b> ${VI[pl.v]}${pl.cls==='cutp'?' — в штриховке':''}. Найди ${pl.order.map(w=>'<b>'+pl.nm+MK[w]+'</b>').join(' и ')} и отметь видимость.`;
  const newPlan=key=>{ for(let i=0;i<4;i++){ const t=task(C,key?{key}:{level:cellsOf(ID).lvl||1}); if(t) return solve(C,t); } const t=task(C,{level:3}); return t?solve(C,t):null; };
  const optsFor=(pl,R)=>{ const pool=['flat','par','sec','gnr','axis','edge'].filter(x=>!pl.ok.includes(x)); for(let i=pool.length-1;i>0;i--){ const j=Math.floor(R()*(i+1)); [pool[i],pool[j]]=[pool[j],pool[i]]; }
    const L=[pl.ok[0]].concat(pool.slice(0,2)); for(let i=L.length-1;i>0;i--){ const j=Math.floor(R()*(i+1)); [L[i],L[j]]=[L[j],L[i]]; } return L; };
  const MOtxt=(pl,id)=>(pl.MO[id]||[id])[0];
  function card(pl,ok){ const id='igpt:'+ID+':'+pl.t.key; try{ if(!window.STUDENT) return; if(ok) STUDENT.grade(id,true);
      else STUDENT.card(id,{q:`ДЗ ${DZN}, вариант ${C.n}: точка — ${cellName(pl.t.key)}. Как найти две другие проекции?`,a:pl.say,src:'Защита точек · ДЗ '+DZN,href:'#/'+C.dz+'/'+C.n+'/pt'},false);
      STUDENT.log('igpt',{dz:C.dz,n:C.n,key:pl.t.key,ok:ok?1:0}); }catch(e){} }

  /* ── Защита ── */
  function defense(preset){ const pl=preset||newPlan(); if(!pl){ pan.innerHTML='<p>Не получилось поставить точку на этом варианте.</p>'; return; }
    const R=rng(Math.floor(Math.random()*1e9)), opts=optsFor(pl,R); let marks={}, how=null, done=false; host.igpt&&(host.igpt.plan=pl);
    const paint=res=>{ const ms={}; Object.keys(marks).forEach(w=>{ ms[w]=Object.assign({},marks[w],{ok:res?res.per[w]&&res.per[w].at&&res.per[w].vOk:null}); });
      const giv=pl.els.filter(e=>e.t==='pt'&&e.giv); draw(res?giv.concat(pl.els.filter(e=>e.t==='pt'&&!e.giv)):giv,{marks:ms,nm:pl.nm,cands:res?Object.values(res.per).filter(x=>x.cq).map(x=>({q:x.cq})):[]}); };
    const ui=()=>{ const left=pl.order.filter(w=>!marks[w]), noS=pl.order.filter(w=>marks[w]&&!marks[w].s);
      pan.innerHTML=`<p class="igpt-q">${qText(pl)}</p>
       ${pl.order.map(w=>`<div class="igpt-row"><b>${pl.nm}${MK[w]}</b><button class="btn${marks[w]&&marks[w].s==='v'?' on':''}" data-vw="${w}" data-s="v"${marks[w]&&!done?'':' disabled'}>○ видна</button><button class="btn${marks[w]&&marks[w].s==='h'?' on':''}" data-vw="${w}" data-s="h"${marks[w]&&!done?'':' disabled'}>× не видна</button></div>`).join('')}
       <p><b>Как ты нашёл ${pl.nm}${MK[pl.order[0]]}?</b></p><div class="igpt-opt">${opts.map(id=>`<button class="btn${how===id?' on':''}" data-how="${id}"${done?' disabled':''}>${esc(MOtxt(pl,id))}</button>`).join('')}</div>
       <div class="igpt-res" id="igptRes" aria-live="polite">${done?'':`<p>${left.length?`Нажми на изображение, где ${left.map(w=>'<b>'+pl.nm+MK[w]+'</b>').join(' и ')}. Неточно — нажми ещё раз, отметка переедет; «+» — приблизить.`:noS.length?'Отметь видимость каждой проекции.':how?'Нажимай «Проверить».':'Выбери, как нашёл.'}</p>`}</div>
       <div class="igpt-acts"><button class="btn pri" data-a="go"${done||left.length||noS.length||!how?' disabled':''}>Проверить</button><button class="btn" data-a="next">Другая точка</button><button class="btn" data-a="sol">Показать решение</button>${sess.n?`<small>Верно ${sess.ok} из ${sess.n}${sess.row>1?' · подряд '+sess.row:''}</small>`:''}</div><div id="igptSol"></div>`;
      pan.querySelectorAll('[data-vw]').forEach(b=>b.addEventListener('click',()=>{ marks[b.dataset.vw].s=b.dataset.s; buzz(); ui(); paint(); }));
      pan.querySelectorAll('[data-how]').forEach(b=>b.addEventListener('click',()=>{ how=b.dataset.how; buzz(); ui(); }));
      pan.querySelector('[data-a="next"]').addEventListener('click',()=>{ buzz(); defense(); });
      pan.querySelector('[data-a="sol"]').addEventListener('click',()=>{ done=true; onTap=null; const box=pan.querySelector('#igptSol'); pan.querySelector('[data-a="go"]').disabled=true; player(box,pl,'<hr>'); box.scrollIntoView({block:'nearest',behavior:'smooth'}); });
      pan.querySelector('[data-a="go"]').addEventListener('click',()=>{ const res=check(pl,marks,tolNow(),how); done=true; onTap=null; sess.n++; if(res.ok){ sess.ok++; sess.row++; } else sess.row=0;
        note(ID,pl.t.key,res.ok); card(pl,res.ok); try{ window.TRACK&&TRACK('igpt',{dz:C.dz,n:C.n,mode:'def',key:pl.t.key,ok:res.ok?1:0,err:Object.values(res.per).map(x=>x.err||(x.vOk?'':'vis')).join(',')}); }catch(e){}
        ui(); paint(res); ready();
        const msg=pl.order.map(w=>{ const x=res.per[w]; return `<p><b>${pl.nm}${MK[w]}</b> ${x.at?'на месте':x.txt}${x.vOk?'':' '+x.vtxt}</p>`; }).join('')
          +(res.how===false?`<p><b>Объяснение:</b> не то. ${esc(pl.methTxt[0].toUpperCase()+pl.methTxt.slice(1))}.</p>`:'');
        pan.querySelector('#igptRes').innerHTML=`<p><b class="${res.ok?'igpt-ok':'igpt-bad'}">${res.ok?'Защищено!':res.pos?'Построено верно, но преподаватель спросит «почему» — объяснение не то.':'Пока нет.'}</b></p>${res.ok?`<div class="igpt-say"><b>Как сказать:</b> ${esc(pl.say)}</div>`:msg}`;
        buzz(); }); };
    onTap=(q,w)=>{ if(done) return; if(!w){ pan.querySelector('#igptRes').innerHTML='<p>Здесь нет изображения.</p>'; return; } if(w===pl.v){ pan.querySelector('#igptRes').innerHTML=`<p><b>${pl.nm}${MK[w]}</b> уже дана.</p>`; return; }
      marks[w]=Object.assign(marks[w]||{},{q}); buzz(); ui(); paint(); };
    ui(); paint(); }

  /* ── Разбор: пример на каждый тип точек варианта ── */
  function examples(){ const cat=catalog(C), seen=new Set(), L=[];
    cat.forEach(key=>{ const b=key.split(':')[0]; if(seen.has(b)||L.length>=8) return; const t=task(C,{key},7+L.length); if(t){ seen.add(b); L.push(solve(C,t)); } });
    if(!L.length){ pan.innerHTML='<p>Примеры не построились.</p>'; return; } let j=0;
    const show=()=>{ const pl=L[j]; pan.innerHTML=`<p class="igpt-q">Разбор: как защищают точку каждого типа на твоём варианте. Потом — режим «Защита».</p>
      <div class="igpt-tabs" role="tablist">${L.map((x,i)=>`<button class="btn${i===j?' on':''}" data-e="${i}">${esc(cellName(x.t.key).replace(/, дана.*$/,''))}</button>`).join('')}</div><div id="igptPl"></div>
      <div class="igpt-acts"><button class="btn pri" data-a="def">Защитить такую же точку →</button></div>`;
      pan.querySelectorAll('[data-e]').forEach(b=>b.addEventListener('click',()=>{ j=+b.dataset.e; show(); buzz(); }));
      pan.querySelector('[data-a="def"]').addEventListener('click',()=>{ const p2=newPlan(L[j].t.key); setMode('def'); if(p2) defense(p2); });
      player(pan.querySelector('#igptPl'),pl,`<p class="igpt-q">${qText(pl)}</p>`); };
    show(); }

  /* ── Тренировка: четыре решения по одному; подсказки убираются, когда класс получается ── */
  function training(){ const pl=newPlan(); if(!pl){ pan.innerHTML='<p>Не получилось поставить точку.</p>'; return; }
    const R=rng(Math.floor(Math.random()*1e9)), c=cellsOf(ID).cells[pl.t.key]||{}, fade=c.tr||0;
    /* варианты «на чём»: верная поверхность + другие на том же луче + соседние */
    const right=pl.cls==='cutp'?'в секущей плоскости (в штриховке)':pl.cls==='edge'?'на ребре: '+pl.name.replace(/^ребре: /,''):shortName(pl.base);
    const alt=new Set(); const ab=img(pl.v,pl.p); cross(C,pl.v,ab[0],ab[1]).forEach(x=>{ if(d3(x.p,pl.p)<1) return; const H=surfAt(C,x.p); if(H.length) alt.add(shortName(H[0])); });
    C.leaves.forEach(l=>l.S.forEach(s=>{ if(alt.size<6) try{ alt.add(shortName({s,l})); }catch(e){} })); alt.delete(right);
    const whatO=[right].concat([...alt].slice(0,3)).sort(()=>R()-0.5), howO=optsFor(pl,R);
    let stage=fade>=2?'how':'what', marks={}, how=null, msg='';
    const stDraw=()=>{ const giv=pl.els.filter(e=>e.t==='pt'&&e.giv), aux=pl.els.filter(e=>e.t!=='pt'&&e.t!=='lk'&&e.t!=='dp');
      const showAux=(stage==='tap'||stage==='vis'||stage==='done')&&fade<4; draw(giv.concat(showAux?aux:[]).concat(stage==='done'?pl.els.filter(e=>e.t==='pt'&&!e.giv):[]),{marks,nm:pl.nm}); };
    const ui=()=>{ let h=`<p class="igpt-q">${qText(pl)}</p>`;
      if(stage==='what') h+=`<p><b>1. На чём лежит ${pl.nm}?</b> Подумай, что первым встречает луч взгляда через ${pl.nm}${MK[pl.v]}.</p><div class="igpt-opt">${whatO.map((x,i)=>`<button class="btn" data-w="${i}">${esc(x)}</button>`).join('')}</div>`;
      else if(stage==='how') h+=`<p><b>${fade>=2?'1':'2'}. Как найти ${pl.nm}${MK[pl.order[0]]}?</b></p><div class="igpt-opt">${howO.map(id=>`<button class="btn" data-h="${id}">${esc(MOtxt(pl,id))}</button>`).join('')}</div>`;
      else if(stage==='tap'){ const left=pl.order.filter(w=>!marks[w]); h+=`<p><b>Построй.</b> ${fade<4?'Посредник и линия, на которой лежит проекция, нарисованы. ':''}Нажми, где ${left.map(w=>'<b>'+pl.nm+MK[w]+'</b>').join(' и ')}.</p>`; }
      else if(stage==='vis') h+=`<p><b>Видимость.</b></p>${pl.order.map(w=>`<div class="igpt-row"><b>${pl.nm}${MK[w]}</b><button class="btn" data-vw="${w}" data-s="v">○ видна</button><button class="btn" data-vw="${w}" data-s="h">× не видна</button></div>`).join('')}`;
      else h+=`<div class="igpt-say"><b>Скажи преподавателю:</b> ${esc(pl.say)}</div><p>Сказал бы так же своими словами?</p><div class="igpt-acts"><button class="btn pri" data-y="1">Да</button><button class="btn" data-y="0">Не смог бы</button></div>`;
      h+=`<div class="igpt-res" aria-live="polite">${msg}</div><div class="igpt-acts"><button class="btn" data-a="next">Другая точка</button><button class="btn" data-a="sol">Показать решение</button></div><div id="igptSol"></div>`;
      pan.innerHTML=h; msg='';
      pan.querySelectorAll('[data-w]').forEach(b=>b.addEventListener('click',()=>{ const x=whatO[+b.dataset.w]; if(x===right){ msg=`<p class="igpt-ok">Верно: ${esc(right)}. ${pl.cls==='cutp'||pl.cls==='out'?'':esc(pl.nm+MK[pl.v]+' видна — '+reason(C,pl.p,pl.v))}.</p>`; stage='how'; } else msg=`<p class="igpt-bad">Нет. ${esc(x)} — не первая на луче взгляда. Где луч через ${pl.nm}${MK[pl.v]} впервые встречает деталь (с учётом разреза)?</p>`; buzz(); ui(); stDraw(); }));
      pan.querySelectorAll('[data-h]').forEach(b=>b.addEventListener('click',()=>{ const id=b.dataset.h; if(pl.ok.includes(id)){ msg=`<p class="igpt-ok">Верно: ${esc(pl.methTxt)}.</p>`; stage='tap'; onTap=tap; } else msg=`<p class="igpt-bad">Не подходит. ${pl.meth==='flat'?'Посмотри, на каком виде эта поверхность — линия или окружность.':pl.meth==='axis'?'Точка в плоскости, которая на других видах видна ребром.':'Поверхность ни на одном виде не линия — нужен посредник.'}</p>`; buzz(); ui(); stDraw(); }));
      pan.querySelectorAll('[data-vw]').forEach(b=>b.addEventListener('click',()=>{ const w=b.dataset.vw; marks[w].s=b.dataset.s; if(pl.order.every(x=>marks[x].s)){ const res=check(pl,marks,tolNow(),null); const bad=pl.order.filter(x=>!res.per[x].vOk);
          if(bad.length){ msg=bad.map(x=>`<p class="igpt-bad">${esc(res.per[x].vtxt)}</p>`).join(''); pl.order.forEach(x=>{ marks[x].s=null; }); } else { stage='done'; msg=''; } } buzz(); ui(); stDraw(); }));
      pan.querySelectorAll('[data-y]').forEach(b=>b.addEventListener('click',()=>{ const ok=b.dataset.y==='1'; note(ID,pl.t.key,null,{tr:ok?fade+1:Math.max(0,fade-1)}); try{ window.STUDENT&&STUDENT.log('igpt_say',{key:pl.t.key,ok:ok?1:0}); }catch(e){}
        msg=ok?'<p class="igpt-ok">Отлично. Подсказок по этому типу станет меньше.</p>':'<p>Перечитай ответ и скажи его вслух ещё раз — так запоминается лучше, чем при чтении.</p>'; buzz(); pan.querySelectorAll('[data-y]').forEach(x=>x.disabled=true); pan.querySelector('.igpt-res').innerHTML=msg; }));
      pan.querySelector('[data-a="next"]').addEventListener('click',()=>{ buzz(); training(); });
      pan.querySelector('[data-a="sol"]').addEventListener('click',()=>{ onTap=null; player(pan.querySelector('#igptSol'),pl,'<hr>'); }); };
    const tap=(q,w)=>{ if(stage!=='tap') return; if(!w||w===pl.v) return; marks[w]={q}; const res=check(pl,{[w]:{q,s:pl.vis[w]==='v'?'v':'h'}},tolNow(),null), x=res.per[w];
      if(x.at){ marks[w].ok=true; msg=`<p class="igpt-ok"><b>${pl.nm}${MK[w]}</b> на месте.</p>`; } else { marks[w].ok=false; msg=`<p class="igpt-bad"><b>${pl.nm}${MK[w]}</b>: ${esc(x.txt)} Нажми ещё раз.</p>`; delete marks[w]; }
      if(pl.order.every(v=>marks[v]&&marks[v].ok)){ stage='vis'; onTap=null; } buzz(); ui(); stDraw(); };
    if(stage==='tap') onTap=tap; ui(); stDraw(); }

  /* ── Поставь сам: точку ставит студент (или друг) — сайт решает ── */
  function own(){ let hit=null;
    const ui=t=>{ pan.innerHTML=`<p class="igpt-q">Поставь точку, как преподаватель: нажми в любое место любого изображения. Можно дать телефон другу — пусть ставит он.</p>${t||''}<div id="igptSol"></div>`; };
    ui(); onTap=(q,w)=>{ if(!w){ ui('<p>Здесь нет изображения.</p>'); return; } const ab=inv(C,w,q[0],q[1]), X=cross(C,w,ab[0],ab[1]).filter(c=>c.into||C.J.T(c.p[0],c.p[1],c.p[2])<1);
      if(!X.length){ draw([]); ui('<p>Здесь нет детали — луч взгляда проходит мимо.</p>'); return; }
      hit={w,X,i:0}; showHit(); };
    const showHit=()=>{ const c=hit.X[hit.i], R=rng(hit.i+1), t=mkTask(C,hit.w,c.p,R); t.nr=t.cls==='cutp'?EYE[hit.w]:normal(C,c.p); const s0=vis(C,c.p,t.nr,hit.w);
      const pl=solve(C,t); if(s0!=='v'){ pl.vis[hit.w]='h'; pl.els[0].s='h'; }
      const H=t.H, nm=H.length===0?'в секущей плоскости (в штриховке)':H.length>1?'на ребре: '+H.map(shortName).slice(0,2).join(' × '):shortName(H[0]);
      const st=stable(C,hit.w,img(hit.w,c.p),H.length?H.map(h=>skey(h.s)).sort().join('|'):'cut',hit.w==='F'?c.p[1]:hit.w==='T'?c.p[2]:c.p[0]);
      draw(pl.els.filter(e=>e.t==='pt'&&e.giv));
      ui(`<p><b>${pl.nm}${MK[hit.w]}</b> — ${s0==='v'?'видна':'невидимая (×)'}: точка ${esc(nm)}.${!st&&t.cls!=='edge'&&t.cls!=='out'?' <span class="igpt-bad">Точка у самой линии — на защите так не ставят: по ней не понять, где точка в пространстве. Поставь чуть в сторону.</span>':''}</p>
        <div class="igpt-acts">${hit.X.length>1?`<button class="btn" data-a="nx">Другая точка на этом луче (${hit.i+1} из ${hit.X.length})</button>`:''}<button class="btn pri" data-a="me">Найду сам</button><button class="btn" data-a="sol">Показать решение</button></div>`);
      const nb=pan.querySelector('[data-a="nx"]'); if(nb) nb.addEventListener('click',()=>{ hit.i=(hit.i+1)%hit.X.length; showHit(); buzz(); });
      pan.querySelector('[data-a="me"]').addEventListener('click',()=>{ setMode('def'); defense(pl); });
      pan.querySelector('[data-a="sol"]').addEventListener('click',()=>{ player(pan.querySelector('#igptSol'),pl,'<hr>'); }); };
  }
  host.igpt={C,mode:()=>mode,plan:null,setMode:m=>setMode(m)};
  setMode(o.mode||mode);
}
window.IGPT={ctx,catalog,task,solve,check,vis,cross,surfAt,mount,overlay,base,keyOf,cellName,LEVEL,_rng:rng,_mk:mkTask,_normal:normal,_stable:stable,_inv:inv};
})();
