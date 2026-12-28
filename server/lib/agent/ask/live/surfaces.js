/* Поверхности ДЗ №4 и №5 — для точки, которую студент взял сам. Уравнения те же, по которым считает сайт: тела ДЗ 4 — из решателя
   (dz/ng/4/solver.js), поверхности ДЗ 5 — из таблицы вариантов (dz/ng/5/variants.js). Оба файла кладутся в пакет сервера (tools/deploy.js).
   Тело, на котором хоть одна точка своего расчёта не легла, не проверенное: по нему вердикта нет. */
'use strict';
const fs=require('fs'), path=require('path'), PK=require('../../../tutor/pack');
const DZ=path.join(__dirname,'../../../../../dz/ng'), TOL=2;
let kit=null;
function ng4Kit(){ if(kit!==null) return kit; kit=false; try{ const src=f=>fs.readFileSync(path.join(DZ,'4',f),'utf8'), self={}, lib={};
    new Function('self',src('surf.js'))(self);
    new Function('NGLIB','NG4S','DZR',src('solver.js'))({},self.NG4S,{def:(id,o)=>{ lib.bodies=o._bodies; }});
    kit={bodies:lib.bodies, V:require(path.join(DZ,'4/variants.js'))}; }catch(e){ kit=false; }
  return kit; }
const DIRS=[]; for(const x of [-1,0,1]) for(const y of [-1,0,1]) for(const z of [-1,0,1]) if(x||y||z){ const l=Math.hypot(x,y,z); DIRS.push([x/l,y/l,z/l]); }
/* до границы тела не дальше tol: вокруг точки есть и «внутри», и «снаружи» */
function probe(B,p,tol){ let inn=!!B.inside(p), out=!inn; for(const r of [tol/2,tol]) for(const d of DIRS){ const q=[p[0]+d[0]*r,p[1]+d[1]*r,p[2]+d[2]*r]; if(B.inside(q)) inn=true; else out=true; if(inn&&out) return 'on'; } return inn?'in':'out'; }
/* поверхности в этом месте и правда пересекаются: рядом есть и «в первом, но не во втором», и «во втором, но не в первом».
   Общая плоскость основания или касание этого не дают — там «лежит на обеих» ещё не значит «на линии» */
const FINE=[]; for(let i=0;i<60;i++){ const z=1-2*(i+0.5)/60, r=Math.sqrt(1-z*z), a=i*2.399963; FINE.push([r*Math.cos(a),r*Math.sin(a),z]); }
function crossed(A,B,p){ let ab=false, ba=false; for(const r of [TOL*0.6,TOL*1.3]) for(const d of FINE){ const q=[p[0]+d[0]*r,p[1]+d[1]*r,p[2]+d[2]*r], a=!!A.inside(q), b=!!B.inside(q); if(a&&!b) ab=true; if(b&&!a) ba=true; if(ab&&ba) return true; } return false; }
const memo=new Map();
/* ДЗ 4, вариант n → {bodies:{название:тело+ok}, pairs:[{a, b, k — первый шаг пары}], center} */
function ng4(n){ if(memo.has(n)) return memo.get(n); let out=null; const K=ng4Kit(), v=PK.pack('ng4').variants[n];
  try{ const t=K.V.types.find(t=>n>=t.from&&n<=t.to), D=K.V.V[n], sz=K.bodies(t.code,D,0).size, xs=sz.u[1]+18, G=K.bodies(t.code,D,xs), B={};
    G.bodies.forEach(b=>{ B[b.nom]=Object.assign({ok:true},b); });
    const pairs=[], seen=[];
    v.steps.forEach((s,i)=>{ const m=/«(.+?) ∩ (.+?)»/.exec(s.title); if(!m||!B[m[1]]||!B[m[2]]) return; if(!pairs.some(p=>p.a===m[1]&&p.b===m[2])) pairs.push({a:m[1],b:m[2],k:i});
      if(/опорные/.test(s.title)) (s.points||[]).forEach(p=>{ if(p.x!=null) seen.push([m[1],[p.x,p.y,p.z]],[m[2],[p.x,p.y,p.z]]); }); });
    for(const [nom,p] of seen) if(probe(B[nom],p,TOL)!=='on') B[nom].ok=false;
    out={bodies:B, pairs, center:[xs,100,null]}; }catch(e){ out=null; }
  if(memo.size>60) memo.clear(); memo.set(n,out); return out; }
/* где точка относительно пары: {a, b: лежит ли на поверхности, deep: утонула в третьем теле} или null — уравнения не проверены */
function onPair(G,pair,p){ const A=G.bodies[pair.a], B=G.bodies[pair.b]; if(!A.ok||!B.ok) return null;
  const a=probe(A,p,TOL)==='on', b=probe(B,p,TOL)==='on';
  return {a, b, A, B, cross:a&&b&&crossed(A,B,p), deep:a&&b&&Object.values(G.bodies).some(C=>C!==A&&C!==B&&probe(C,p,TOL)==='in')}; }
/* ДЗ 5: прямая AB из условия и поверхность типа варианта (вместе с основаниями) */
let v5=null;
const seg=(a,b,p)=>{ const u=[0,1,2].map(i=>b[i]-a[i]), w=[0,1,2].map(i=>p[i]-a[i]), L=u.reduce((s,x)=>s+x*x,0), t=w.reduce((s,x,i)=>s+x*u[i],0)/L; return Math.hypot(...w.map((x,i)=>x-t*u[i])); };
/* расстояние до отрезка меридиана (ρ, z) */
function ng5(n){ try{ v5=v5||require(path.join(DZ,'5/variants.js')); }catch(e){ return null; }
  const t=v5.types.find(t=>n>=t.from&&n<=t.to), D=v5.V[n]; if(!t||!D) return null; const P=t.params, hy=Math.hypot;
  let dist=null;
  const disc=(c,r,p)=>hy(Math.max(0,hy(p[0]-c[0],p[1]-c[1])-r),p[2]-c[2]);
  if(P.t==='cone'){ const [cx,cy,z0]=P.O, H=P.H, R=P.R;
    /* боковая поверхность — отрезок (R, 0)–(0, H) меридиана */
    dist=p=>{ const r=hy(p[0]-cx,p[1]-cy), h=p[2]-z0, L=R*R+H*H, s=Math.max(0,Math.min(1,((r-R)*-R+h*H)/L)); return Math.min(hy(r-R*(1-s),h-H*s),disc(P.O,R,p)); }; }
  else if(P.t==='cyl'){ const a=P.O1, b=P.O2, R=P.R;
    dist=p=>{ const s=(p[2]-a[2])/(b[2]-a[2]), k=[(b[0]-a[0])/(b[2]-a[2]),(b[1]-a[1])/(b[2]-a[2])], c=[a[0]+(b[0]-a[0])*s,a[1]+(b[1]-a[1])*s], dx=p[0]-c[0], dy=p[1]-c[1], r=hy(dx,dy), cos=r?(dx*k[0]+dy*k[1])/r:0;
      const side=s>=-0.02&&s<=1.02?Math.abs(r-R)/hy(1,cos):Infinity; return Math.min(side,disc(a,R,p),disc(b,R,p)); }; }
  else { const [cx,cy,z0]=P.O, R=P.R, a=P.a, top=Math.sqrt(R*R-a*a);
    dist=p=>{ const r=hy(p[0]-cx,p[1]-cy), h=p[2]-z0, side=h>=-TOL&&h<=top+TOL?Math.abs(hy(r+a,h)-R):Infinity; return Math.min(side,disc(P.O,a,p)); }; }
  return {onLine:p=>seg(D.A,D.B,p)<=TOL, onSurf:p=>dist(p)<=TOL, name:P.t==='cone'?'конуса':P.t==='cyl'?'цилиндра':'поверхности вращения'}; }
module.exports={ng4, ng5, onPair, probe, TOL};
