/* Паспорт деталей ДЗ по инженерной графике (ig3–ig6, 120 вариантов) — из тех же 3D-моделей и того же чертёжного кода, что рисует решение на сайте.
   Пишет server/lib/agent/ask/live/part-data.json: по варианту — вид разрезов (половинный / полный / ступенчатый), высота горизонтальной секущей плоскости,
   вырез K (ДЗ 4) и по элементу — примитивы модели (цилиндр с осью, шар, брусок, призма…) и какими линиями и насколько видимо элемент даёт на трёх видах.
   Шаг пакета «feat-N» / «topk-N» — это элемент N. Нужен браузер (Playwright); внешние запросы режутся.
   node tools/parts/make.js          — записать;   node tools/parts/make.js --check — сравнить с файлом (код 1, если модели поменялись, а паспорт нет) */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path');
let chromium; try{ ({chromium}=require('playwright')); }catch(e){ ({chromium}=require('/opt/node-tools/node_modules/playwright')); }
const ROOT=path.join(__dirname,'..','..'), OUT=path.join(ROOT,'server','lib','agent','ask','live','part-data.json');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};

/* выполняется в странице сайта */
function passport([ID,N]){
  const m=DZR.get(ID).part(N); if(!m) return null;
  const sp=IGUI.igSpec(m), FT=IG3.features(m), r1=v=>Math.round(v*10)/10, box=m.box;
  const JF=FT.map(f=>{ const J=f.nds.map(n=>IG3.jc(n)); return p=>Math.min(...J.map(j=>Math.abs(j(...p)))); });
  const leaves=(nd,acc)=>{ if(!nd) return acc; if(nd.k){ if(nd.a) leaves(nd.a,acc); nd.k.forEach(k=>leaves(k,acc)); return acc; }
    if(nd.t==='i'&&nd.pts){ acc.push({t:'prism', pts:nd.pts.map(p=>p.map(r1))}); return acc; }
    if(nd.t==='hp') { acc.push({t:'hp'}); return acc; }
    const o={t:nd.t}; ['ax','r','r0','r1','sx','sy','z0','z1','x','y','z','cx','cz','u0','u1','n','s','x0','y0'].forEach(k=>{ if(typeof nd[k]==='number') o[k]=r1(nd[k]); else if(typeof nd[k]==='string') o[k]=nd[k]; });
    acc.push(o); return acc; };
  /* вид линии по точкам на виде (2D): отрезок / окружность / дуга / эллипс / кривая */
  const fit=P=>{ const a=P[0], b=P[P.length-1]; let L=0; for(let i=1;i<P.length;i++) L+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);
    if(L<8) return null;
    const ch=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(ch>1&&P.every(q=>Math.abs((b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0]))/ch<1.3)) return 'seg';
    const n=P.length, mx=P.reduce((s,p)=>s+p[0],0)/n, my=P.reduce((s,p)=>s+p[1],0)/n, U=P.map(p=>[p[0]-mx,p[1]-my]);
    const S=(f)=>U.reduce((s,p)=>s+f(p[0],p[1]),0);
    const suu=S((u)=>u*u), svv=S((u,v)=>v*v), suv=S((u,v)=>u*v), su3=S(u=>u*u*u), sv3=S((u,v)=>v*v*v), suvv=S((u,v)=>u*v*v), svuu=S((u,v)=>v*u*u);
    const det=suu*svv-suv*suv;
    if(Math.abs(det)>1e-6){ const c1=(su3+suvv)/2, c2=(sv3+svuu)/2, cx=(c1*svv-c2*suv)/det, cy=(c2*suu-c1*suv)/det, R=Math.sqrt(cx*cx+cy*cy+(suu+svv)/n);
      if(R<4000&&U.every(p=>Math.abs(Math.hypot(p[0]-cx,p[1]-cy)-R)<1.6)){ const ang=U.map(p=>Math.atan2(p[1]-cy,p[0]-cx)).sort((x,y)=>x-y); let gap=ang[0]+2*Math.PI-ang[ang.length-1]; for(let i=1;i<ang.length;i++) gap=Math.max(gap,ang[i]-ang[i-1]);
        return gap<0.5?'circ':'arc'; } }
    /* эллипс с осями вдоль осей вида: u²·A + v²·B + u·C + v·D = 1 */
    const M=[[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0]]; U.forEach(([u,v])=>{ const k=1/100, x=u*k, y=v*k, row=[x*x,y*y,x,y]; for(let i=0;i<4;i++){ for(let j=0;j<4;j++) M[i][j]+=row[i]*row[j]; M[i][4]+=row[i]; } });
    let ok=true; for(let i=0;i<4&&ok;i++){ let p=i; for(let j=i+1;j<4;j++) if(Math.abs(M[j][i])>Math.abs(M[p][i])) p=j; if(Math.abs(M[p][i])<1e-9){ ok=false; break; } const t=M[i]; M[i]=M[p]; M[p]=t;
      for(let j=0;j<4;j++) if(j!==i){ const q=M[j][i]/M[i][i]; for(let l=i;l<5;l++) M[j][l]-=q*M[i][l]; } }
    if(ok){ const [A,B,C,D]=[0,1,2,3].map(i=>M[i][4]/M[i][i]);
      if(A>0&&B>0){ const err=U.every(([u,v])=>{ const x=u/100, y=v/100, f=A*x*x+B*y*y+C*x+D*y-1, g=Math.hypot(2*A*x+C,2*B*y+D)/100; return Math.abs(f)/g<1.6; }); if(err) return 'ell'; } }
    return 'curve'; };
  const W=900, views={}, edgeAxis={F:false, L:false};
  const feats=FT.map(f=>({name:f.name, kind:f.kind==='add'?'add':'sub', prims:f.nds.reduce((a,n)=>leaves(n,a),[]), rib:f.nds.some(n=>n.rib)?1:undefined, v:{F:{},T:{},L:{}}, cut:{}}));
  [['F','front0'],['T','top'],['L','left0']].forEach(([V,key])=>{ const D=IG3.drawing(m,key,W);
    IG4S.elements(D.lines).forEach(e=>{ const K=e.key; if(K.length<2) return; const type=fit(e.path); if(!type) return;
      const KQ=e.curve?K:K.concat([[0,1,2].map(j=>(K[0][j]+K[K.length-1][j])/2)]);
      let fe=0; for(let i=FT.length-1;i>=0;i--) if(KQ.every(q=>JF[i](q)<0.35)){ fe=i; break; }
      const o=feats[fe].v[V]; o[type]=(o[type]||0)+1; if(e.h) o.hid=(o.hid||0)+1; else o.vis=(o.vis||0)+1;
      /* видимое ребро на самой оси симметрии: половину вида и разреза тогда разделяет волнистая линия */
      if(!e.h&&type==='seg'&&(V==='F'||V==='L')){ const ax=V==='F'?0:1; if(K.every(q=>Math.abs(q[ax])<0.3)&&Math.abs(K[0][2]-K[K.length-1][2])>5) edgeAxis[V]=true; } }); });
  /* режет ли секущая плоскость элемент: фронтальная y = 0, профильная x = 0, горизонтальная z = hz */
  const span=(p,ax)=>{ if(p.t==='box') return ax==='x'?[p.x-p.sx/2,p.x+p.sx/2]:ax==='y'?[p.y-p.sy/2,p.y+p.sy/2]:[p.z0,p.z1];
    if(p.t==='sph') return [-p.r+(p[ax]||0),p.r+(p[ax]||0)];
    if(p.t==='cyl') return ax==='z'?[p.z0,p.z1]:[(p[ax]||0)-p.r,(p[ax]||0)+p.r];
    if(p.t==='hcyl') return ax===p.ax?[p.u0,p.u1]:ax==='z'?[p.cz-p.r,p.cz+p.r]:[(ax==='x'?p.cx:p.cx)-p.r,p.cx+p.r];
    if(p.t==='cone') return ax==='z'?[p.z0,p.z1]:[(p[ax]||0)-Math.max(p.r0,p.r1),(p[ax]||0)+Math.max(p.r0,p.r1)];
    return null; };
  const crosses=(f,ax,c)=>{ const S=f.prims.filter(p=>p.t!=='hp').map(p=>span(p,ax)); if(!S.length) return null; if(S.some(s=>!s)) return null; return S.some(s=>s[0]+0.3<c&&s[1]-0.3>c); };
  feats.forEach(f=>{ if(sp.F==='half'||sp.F==='full') f.cut.F=crosses(f,'y',0); if(sp.L!=='view') f.cut.L=crosses(f,'x',0); if(m.hz) f.cut.H=crosses(f,'z',m.hz.z); });
  return {sec:{F:sp.F, L:sp.L, H:sp.H}, hz:m.hz?r1(m.hz.z):null, step:m.step?1:0, box:box.map(a=>a.map(r1)), edgeAxis, feats}; }

(async()=>{
  const srv=await new Promise(res=>{ const s=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html';
    const p=path.join(ROOT,f); if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'Content-Type':TYPES[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); }).listen(0,'127.0.0.1',()=>res(s)); });
  const browser=await chromium.launch(), page=await browser.newPage();
  await page.route(u=>!u.hostname.startsWith('127.'),r=>r.abort());
  await page.goto('http://127.0.0.1:'+srv.address().port+'/#/dz'); await page.waitForTimeout(1500);
  const out={};
  for(const ID of ['ig3','ig4','ig5','ig6']) for(let N=1;N<=30;N++){ const d=await page.evaluate(passport,[ID,N]); if(!d) throw new Error('нет модели '+ID+' '+N); out[ID+'.'+N]=d; }
  await browser.close(); srv.close();
  const text='{\n'+Object.keys(out).map(k=>JSON.stringify(k)+':'+JSON.stringify(out[k])).join(',\n')+'\n}\n';
  if(process.argv.includes('--check')){ const same=fs.existsSync(OUT)&&fs.readFileSync(OUT,'utf8')===text; console.log(same?'паспорт деталей свежий':'паспорт деталей устарел: node tools/parts/make.js'); process.exit(same?0:1); }
  fs.writeFileSync(OUT,text); console.log('паспорт деталей:',Object.keys(out).length,'вариантов,',text.length,'байт'); })();
