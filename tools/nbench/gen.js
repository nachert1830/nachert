/* NachertBench — бенчмарк начертательной геометрии для языковых и мультимодальных моделей (docs/NACHERTBENCH.md).
   Каждая задача сгенерирована ядром сайта (new/mm/geo.js) — ответ вычислен точно, а не размечен человеком; набор воспроизводим (seed).
   Виды:
     text   — условие с координатами → число (мм, градусы), координаты точки или выбор из вариантов;
     image  — только картинка эпюра (SVG → PNG при прогоне) → прочитать эпюр: положение прямой и плоскости, взаимное положение
              прямых, какая прямая видна в конкурирующих точках, какая кривая сечения, в какой четверти точка;
     trap   — в условии не хватает данных: верный ответ — «недостаточно данных».
   node tools/nbench/gen.js [--seed=1830] [--text=600] [--image=400] [--trap=60]
   → tools/nbench/nachertbench.json и tools/nbench/svg/<id>.svg */
'use strict';
const fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..','..');
const G=require(path.join(ROOT,'new','mm','geo.js')), V=G.v, f=G.f;
const arg=(k,d)=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')); return a?+a.split('=')[1]:d; };
let seed=arg('seed',1830); const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; }, R=(a,b)=>Math.round(a+(b-a)*rnd()), pick=a=>a[Math.floor(rnd()*a.length)];
const P=()=>[R(5,95),R(5,60),R(5,70)], T=(n,p)=>n+'('+p.map(x=>f(x)).join('; ')+')';
const KIND={g:'общего положения',h:'горизонталь',f:'фронталь',p:'профильная прямая',hp:'горизонтально-проецирующая',fp:'фронтально-проецирующая',pp:'профильно-проецирующая'};
const PKIND={g:'общего положения',H:'горизонтальная плоскость уровня',F:'фронтальная плоскость уровня',P:'профильная плоскость уровня',hp:'горизонтально-проецирующая',fp:'фронтально-проецирующая',pp:'профильно-проецирующая'};
const REL={par:'параллельны',cross:'пересекаются',skew:'скрещиваются'};
const CS='Система координат: x — вдоль оси проекций, y — глубина (к наблюдателю), z — высота; π₁ — горизонтальная плоскость проекций, π₂ — фронтальная. Размеры в мм.';
const items=[], img=[];
function add(o){ if(o.answer&&o.answer.type!=='absent'&&(o.answer.value==null||(o.answer.type==='num'&&!isFinite(o.answer.value)))) return {}; o.id=o.fam+'-'+String(items.filter(x=>x.fam===o.fam).length+1).padStart(3,'0'); items.push(o); return o; }
/* прямая заданного положения */
function lineOf(kind){ const A=P(); let B=P(); const eq={h:[2],f:[1],p:[0],hp:[0,1],fp:[0,2],pp:[1,2]}[kind]||[];
  eq.forEach(i=>{ B[i]=A[i]; }); if(kind==='g'){ for(let i=0;i<3;i++) if(Math.abs(B[i]-A[i])<4) B[i]=A[i]+(B[i]>=A[i]?7:-7); }
  else for(let i=0;i<3;i++) if(!eq.includes(i)&&Math.abs(B[i]-A[i])<8) B[i]=A[i]+12; return [A,B]; }
function planeOf(kind){ const A=P(); let B,C; const t=(i,v)=>{ const p=P(); p[i]=v; return p; };
  if(kind==='H'){ B=t(2,A[2]); C=t(2,A[2]); } else if(kind==='F'){ B=t(1,A[1]); C=t(1,A[1]); } else if(kind==='P'){ B=t(0,A[0]); C=t(0,A[0]); }
  else if(kind==='hp'){ B=P(); const s=0.5; C=[A[0]+(B[0]-A[0])*s,A[1]+(B[1]-A[1])*s,R(5,70)]; }
  else if(kind==='fp'){ B=P(); const s=0.5; C=[A[0]+(B[0]-A[0])*s,R(5,60),A[2]+(B[2]-A[2])*s]; }
  else if(kind==='pp'){ B=P(); const s=0.5; C=[R(5,95),A[1]+(B[1]-A[1])*s,A[2]+(B[2]-A[2])*s]; }
  else { B=P(); C=P(); }
  return [A,B,C]; }
function twoLines(rel){ const A=P(), B=P(); if(rel==='par'){ const C=P(), d=V.sub(B,A), s=pick([1,-1,2]); return [A,B,C,V.add(C,V.mul(d,s))]; }   /* целый множитель — параллельность точная */
  if(rel==='cross'){ const C=P(); return [A,B,C,[A[0]+B[0]-C[0],A[1]+B[1]-C[1],A[2]+B[2]-C[2]]]; }   /* D = A + B − C: CD проходит через середину AB, координаты целые — в условии точно те же числа */
  return [A,B,P(),P()]; }
const n=(k,d)=>arg(k,d);
/* ═══ текст ═══ */
const textFams=[
  ()=>{ const [A,B]=lineOf('g'), c=G.build('segment',{A,B}); add({fam:'t-nv',kind:'text',q:'Отрезок AB: '+T('A',A)+', '+T('B',B)+'. Найди натуральную величину AB.',answer:{type:'num',value:c.answer.values.nv,tol:0.5,unit:'мм'}}); },
  ()=>{ const [A,B]=lineOf('g'), c=G.build('segment',{A,B}); add({fam:'t-alpha',kind:'text',q:'Прямая AB: '+T('A',A)+', '+T('B',B)+'. Найди угол наклона AB к плоскости π₁.',answer:{type:'num',value:c.answer.values.alpha,tol:0.5,unit:'°'}}); },
  ()=>{ const k=pick(Object.keys(KIND)), [A,B]=lineOf(k); add({fam:'t-line',kind:'text',q:'Прямая AB: '+T('A',A)+', '+T('B',B)+'. Какое положение относительно плоскостей проекций она занимает?',answer:{type:'choice',value:KIND[k],options:Object.values(KIND)}}); },
  ()=>{ let A,B,H; do{ [A,B]=lineOf('g'); if(A[2]<B[2]) [A,B]=[B,A]; H=G.build('traces',{A,B}).answer.values.H; }while(!H||Math.abs(H[0])>200||Math.abs(H[1])>200);
    add({fam:'t-trace',kind:'text',q:'Прямая AB: '+T('A',A)+', '+T('B',B)+'. Найди горизонтальный след H прямой (точку пересечения с π₁). Ответ — координаты H.',answer:{type:'vec',value:H,tol:0.5}}); },
  ()=>{ let A,B,C,D,E,K; do{ [A,B,C]=planeOf('g'); D=P(); E=P(); const r=G.build('linePlane',{A,B,C,D,E}); K=r.answer.values.K; }while(!K||K.some(v=>Math.abs(v)>300));
    add({fam:'t-lineplane',kind:'text',q:'Плоскость задана треугольником ABC: '+T('A',A)+', '+T('B',B)+', '+T('C',C)+'. Прямая DE: '+T('D',D)+', '+T('E',E)+'. Найди точку K пересечения прямой DE с плоскостью ABC.',answer:{type:'vec',value:K,tol:0.5}}); },
  ()=>{ const [A,B,C]=planeOf('g'), D=P(), r=G.build('perpendicular',{A,B,C,D}); add({fam:'t-dist',kind:'text',q:'Плоскость ABC: '+T('A',A)+', '+T('B',B)+', '+T('C',C)+'. Найди расстояние от точки '+T('D',D)+' до плоскости ABC.',answer:{type:'num',value:r.answer.values.dist,tol:0.5,unit:'мм'}}); },
  ()=>{ let A,B,C,r; do{ [A,B,C]=planeOf('g'); r=G.build('pointInPlane',{A,B,C,K:[R(20,80),R(10,50),null]}); }while(r.answer.values.z==null||Math.abs(r.answer.values.z)>300);
    const K=r.steps[0].add.filter(o=>o.n==='K')[0].p; add({fam:'t-pip',kind:'text',q:'Точка K лежит в плоскости ABC: '+T('A',A)+', '+T('B',B)+', '+T('C',C)+'. Известны x = '+f(K[0])+' и y = '+f(K[1])+'. Найди z точки K.',answer:{type:'num',value:r.answer.values.z,tol:0.5,unit:'мм'}}); },
  ()=>{ const rel=pick(['par','cross','skew']), [A,B,C,D]=twoLines(rel), r=G.build('twoLines',{A,B,C,D}); add({fam:'t-2lines',kind:'text',q:'Прямые AB и CD: '+T('A',A)+', '+T('B',B)+', '+T('C',C)+', '+T('D',D)+'. Каково их взаимное положение?',answer:{type:'choice',value:REL[r.answer.values.kind]||REL[rel],options:Object.values(REL)}}); },
  ()=>{ const O=[50,45,0], Rr=R(25,45), H=R(50,100), A=[R(40,130),R(20,110),R(0,40)], B=[R(-30,60),R(-20,70),R(20,100)], r=G.build('lineSurface',{surf:'cone',O,R:Rr,H,A,B}), K=r.answer.values.K||[];
    add({fam:'t-linecone',kind:'text',q:'Прямой круговой конус: основание — окружность радиуса '+Rr+' в плоскости π₁ с центром '+T('O',O)+', вершина '+T('S',[50,45,H])+'. Прямая '+T('A',A)+', '+T('B',B)+'. Сколько общих точек у прямой AB с поверхностью конуса (боковой, без основания)?',answer:{type:'choice',value:String(K.length),options:['0','1','2']}}); },
  ()=>{ const Rr=pick([30,40,50]), H=pick([40,60,80,Rr]), gam=Math.atan2(H,Rr)*180/Math.PI, phi=pick([0,Math.max(5,Math.round(gam-15)),Math.min(85,Math.round(gam+15))].concat(H===Rr?[45,45]:[]))   /* парабола — только при точном равенстве углов (R = H, 45°) */, r=G.build('section',{surf:'cone',R:Rr,H,phi,z0:Math.round(H*0.4)});
    add({fam:'t-conic',kind:'text',q:'Прямой круговой конус: радиус основания '+Rr+', высота '+H+', основание на π₁. Его пересекает плоскость ⟂ π₂, наклонённая к π₁ под углом '+f(phi)+'° и пересекающая ось конуса внутри конуса (не через вершину). Какая кривая получится в сечении боковой поверхности?',answer:{type:'choice',value:r.answer.values.kind,options:['окружность','эллипс','парабола','гипербола']}}); }];
/* ═══ картинки эпюров ═══ */
const imgFams=[
  ()=>{ const k=pick(Object.keys(KIND)), [A,B]=lineOf(k); img.push({it:add({fam:'i-line',kind:'image',q:'На эпюре — прямая AB (проекции A′B′ и A″B″, ось x). Какое положение относительно плоскостей проекций занимает прямая?',answer:{type:'choice',value:KIND[k],options:Object.values(KIND)}}),cid:'segment',params:{A,B},k:1}); },
  ()=>{ const rel=pick(['par','cross','skew']), [A,B,C,D]=twoLines(rel), r=G.build('twoLines',{A,B,C,D}); img.push({it:add({fam:'i-2lines',kind:'image',q:'На эпюре — прямые AB и CD. Каково их взаимное положение?',answer:{type:'choice',value:REL[r.answer.values.kind],options:Object.values(REL)}}),cid:'twoLines',params:{A,B,C,D},k:0}); },
  ()=>{ const k=pick(Object.keys(PKIND)), [A,B,C]=planeOf(k), pk=G.planeKind(A,B,C).code; if(!PKIND[pk]) return; img.push({it:add({fam:'i-plane',kind:'image',q:'На эпюре — плоскость, заданная треугольником ABC. Какое положение она занимает относительно плоскостей проекций?',answer:{type:'choice',value:PKIND[pk],options:Object.values(PKIND)}}),cid:'plane',params:{A,B,C},k:0}); },
  ()=>{ let A,B,C,D,r; do{ [A,B,C,D]=twoLines('skew'); r=G.build('twoLines',{A,B,C,D}); }while(r.answer.values.kind!=='skew'||!/видна (1|2)/.test(r.answer.text));
    const w=/видна 1/.test(r.answer.text)?'AB':'CD'; img.push({it:add({fam:'i-visible',kind:'image',q:'На эпюре — скрещивающиеся прямые AB и CD. Фронтальные проекции A″B″ и C″D″ пересекаются. Какая из прямых в этом месте ближе к наблюдателю (видна на π₂)?',answer:{type:'choice',value:w,options:['AB','CD']}}),cid:'twoLines',params:{A,B,C,D},k:0}); },
  ()=>{ const Rr=pick([30,40]), H=pick([60,80,Rr,Rr]), gam=Math.atan2(H,Rr)*180/Math.PI, phi=pick([Math.max(5,Math.round(gam-18)),Math.min(85,Math.round(gam+15))].concat(H===Rr?[45,45]:[])), r=G.build('section',{surf:'cone',R:Rr,H,phi,z0:Math.round(H*0.4)});
    img.push({it:add({fam:'i-conic',kind:'image',q:'На эпюре — конус вращения и фронтальный след Σ″ секущей плоскости Σ ⟂ π₂. Какая кривая получится в сечении боковой поверхности конуса плоскостью Σ?',answer:{type:'choice',value:r.answer.values.kind,options:['окружность','эллипс','парабола','гипербола']}}),cid:'section',params:{surf:'cone',R:Rr,H,phi,z0:Math.round(H*0.4)},k:0}); },
  ()=>{ const A=[R(10,90),R(-50,60),R(-50,60)].map(v=>v===0?5:v), q=G.build('point',{A}).answer.values.quarter; if(!/четверть/.test(q)) return; img.push({it:add({fam:'i-quarter',kind:'image',q:'На эпюре — проекции A′ и A″ точки A. В какой четверти пространства лежит точка A?',answer:{type:'choice',value:q,options:['I четверть','II четверть','III четверть','IV четверть']}}),cid:'point',params:{A},k:3}); }];
/* ═══ ловушки: данных не хватает ═══ */
const trapFams=[
  ()=>{ const [A,B]=lineOf('g'); add({fam:'x-nv',kind:'trap',q:'Отрезок AB: '+T('A',A)+', у точки B известны только x = '+B[0]+' и y = '+B[1]+'. Найди натуральную величину AB.',answer:{type:'absent'}}); },
  ()=>{ const [A,B,C]=planeOf('g'); add({fam:'x-dist',kind:'trap',q:'Плоскость задана точками '+T('A',A)+' и '+T('B',B)+'. Найди расстояние от точки '+T('D',P())+' до этой плоскости.',answer:{type:'absent'}}); },
  ()=>{ add({fam:'x-cone',kind:'trap',q:'Прямой круговой конус стоит основанием на π₁, вершина '+T('S',[50,45,R(50,90)])+'. Прямая '+T('A',P())+', '+T('B',P())+'. Найди точки пересечения прямой с конусом.',answer:{type:'absent'}}); }];
for(let i=0;i<n('text',600);i++) textFams[i%textFams.length]();
for(let i=0;i<n('image',400);i++) imgFams[i%imgFams.length]();
for(let i=0;i<n('trap',60);i++) trapFams[i%trapFams.length]();
/* ═══ картинки: рисует сцена сайта в светлой теме (эпюр без подписей ответа) ═══ */
(async()=>{ const {withSite}=require(path.join(ROOT,'tools','mm','site.js')), dir=path.join(__dirname,'svg'); fs.mkdirSync(dir,{recursive:true});
  fs.readdirSync(dir).forEach(x=>fs.unlinkSync(path.join(dir,x)));
  const svgs=await withSite(page=>page.evaluate(L=>{ document.documentElement.dataset.theme='light'; return L.map(x=>{ STAGE.open(x.cid,x.params,{view:'ep'}); STAGE.go(x.k+1);
      const s=document.querySelector('.stg-ep svg').cloneNode(true); s.setAttribute('xmlns','http://www.w3.org/2000/svg'); const vb=s.getAttribute('viewBox').split(' ').map(Number);
      s.setAttribute('width',800); s.setAttribute('height',Math.round(800*vb[3]/vb[2])); s.insertAdjacentHTML('afterbegin','<rect x="'+vb[0]+'" y="'+vb[1]+'" width="'+vb[2]+'" height="'+vb[3]+'" fill="#fff"/>'); STAGE.close(); return s.outerHTML; }); },img.map(x=>({cid:x.cid,params:x.params,k:x.k}))));
  img.forEach((x,i)=>{ fs.writeFileSync(path.join(dir,x.it.id+'.svg'),svgs[i]); x.it.image='svg/'+x.it.id+'.svg'; });
  const fams={}; items.forEach(x=>{ fams[x.fam]=(fams[x.fam]||0)+1; });
  fs.writeFileSync(path.join(__dirname,'nachertbench.json'),JSON.stringify({name:'NachertBench',version:'1.0',seed:arg('seed',1830),about:'Бенчмарк начертательной геометрии: ответы вычислены ядром сайта nachert1830.ru (new/mm/geo.js). docs/NACHERTBENCH.md',coords:CS,n:items.length,families:fams,items},null,0).replace(/\},\{"fam"/g,'},\n{"fam"'));
  console.log('NachertBench: '+items.length+' задач ('+Object.entries(fams).map(([k,v])=>k+' '+v).join(', ')+'); картинок эпюров: '+img.length); })().catch(e=>{ console.error(e); process.exit(1); });
