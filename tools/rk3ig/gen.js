/* ═════════ Генератор базы заданий «РК3 по инже» (kernel/rk3ig/*.json) ═════════
   Запуск: node tools/rk3ig/gen.js [--n=110] [--seed=1]   (≈20–30 мин: каждый чертёж считает движок ИГ hands/models.js)
   1. Деталь РК3 по параметрам: тело (цилиндр, шар со срезами, усечённый конус, призма, усечённая пирамида) − вертикальное
      сквозное отверстие (призма, пирамида вершиной вниз, конус, цилиндр) − окно спереди назад (прямоугольник/трапеция),
      иногда пазы и внутренняя полость. Размеры — целые мм, стенки не тоньше 5 мм, окно не разрезает деталь.
   2. Неправильные варианты — та же деталь с ОДНОЙ типичной ошибкой (каталог MUT): ошибка в модели (повёрнутое отверстие,
      призма вместо пирамиды, другая форма окна…) или в оформлении (невидимое сплошным, вид справа вместо вида слева…).
      Каждую ошибку движок честно перестраивает — нарисованных вручную картинок нет.
   3. Отбор (без этого задание в базу не попадает):
      • видно: вариант отличается от верного не меньше чем на MIN_SEEN единиц длины линий (≈3 % ширины чертежа);
      • однозначно: ошибочная МОДЕЛЬ расходится с верной хотя бы на одном ДАННОМ виде — иначе по данным видам её не отличить
        и задание было бы нечестным (две детали с одинаковыми данными видами);
      • все 4 варианта попарно различимы.
   4. Сложность — по признакам детали и по близости неправильных вариантов к верному (похожие обманки — труднее).
   Формат: index.json — список заданий без чертежей (тип, навыки, сложность, ошибки вариантов, чанк);
           c<k>.json — чертежи и тексты. Чертёж: {v: видимые, h: невидимые, s: штриховка (контур, evenodd)} — пути SVG. */
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..','..'), OUT=path.join(ROOT,'kernel','rk3ig');
const ARG=Object.fromEntries(process.argv.slice(2).map(a=>a.replace(/^--/,'').split('=')));
const NBASE=+(ARG.n||110), SEED=+(ARG.seed||1), CHUNK=24;

global.window=global; global.document={createElement:()=>({getContext:()=>null})};
const SRC=fs.readFileSync(path.join(ROOT,'hands','models.js'),'utf8');
eval(SRC.slice(0,SRC.indexOf('window.IG_VARS')).replace('const VIEW={','const VIEW=global.IGVIEW={'));
const VIEW=global.IGVIEW, IG3=global.IG3;
VIEW.right0={yaw:-Math.PI/2,pit:1e-4,cut:0,hid:3,full:1};
VIEW.bottom={yaw:0,pit:-Math.PI/2+1e-4,cut:0,hid:1,full:1};
VIEW.iso={yaw:-Math.PI/4,pit:Math.atan(1/Math.SQRT2),cut:0};

/* ── случайность с зерном ── */
function rnd(seed){ let a=seed>>>0||1; return ()=>{ a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
let R=rnd(SEED);
const pick=a=>a[Math.floor(R()*a.length)], rint=(a,b,s)=>{ s=s||1; return a+s*Math.floor(R()*(Math.floor((b-a)/s)+1)); }, ev=x=>2*Math.round(x/2);
const clone=o=>JSON.parse(JSON.stringify(o));
const R2s=(n,D)=>D*Math.cos(Math.PI/n);   /* «под ключ» по описанному диаметру */

/* ── модель по описанию (как в прежнем kernel/rk3.js) ── */
function build(o){ const {P}=IG3, S=P.S, I=P.I, U=P.U, b=o.body, w=o.win; let body, box, z0, z1;
  if(b.t==='cyl'){ z0=0; z1=b.H; body=P.cyl(b.D/2,0,b.H); box=[[-b.D/2,-b.D/2,0],[b.D/2,b.D/2,b.H]]; }
  else if(b.t==='sph'){ z0=-b.c; z1=b.c; body=I({t:'sph',r:b.D/2},P.box(b.D+20,b.D+20,-b.c,b.c)); box=[[-b.D/2,-b.D/2,-b.c],[b.D/2,b.D/2,b.c]]; }
  else if(b.t==='cone'){ z0=0; z1=b.H; body=P.cone(b.D0/2,b.D1/2,0,b.H); box=[[-b.D0/2,-b.D0/2,0],[b.D0/2,b.D0/2,b.H]]; }
  else if(b.t==='pri'){ z0=0; z1=b.H; body=P.ngon(b.n,R2s(b.n,b.D),0,b.H,{a:b.a||0}); const r=b.D/2; box=[[-r,-r,0],[r,r,b.H]]; }
  else { z0=0; z1=b.H; body=P.npyr(b.n,R2s(b.n,b.D0),R2s(b.n,b.D1),0,b.H,{a:b.a||0}); const r=b.D0/2; box=[[-r,-r,0],[r,r,b.H]]; }
  const cut=[];
  (o.holes||[]).forEach(h=>{ const a0=z0-1, a1=z1+1;
    if(h.t==='prism') cut.push(P.ngon(h.n,R2s(h.n,h.D),a0,a1,{a:h.a||0}));
    else if(h.t==='cyl') cut.push(P.cyl(h.D/2,a0,a1));
    else if(h.t==='pyr') cut.push(P.npyr(h.n,0.4,R2s(h.n,h.D),z0+0.01,z1+0.02,{a:h.a||0}));
    else cut.push(P.cone(0.3,h.D/2,z0+0.01,z1+0.02)); });
  (o.cav||[]).forEach(c=>{ if(c.t==='hemi') cut.push({t:'sph',r:c.D/2,z:z0}); else cut.push(U(P.cyl(c.D/2,c.zc,z1+1),{t:'sph',r:c.D/2,z:c.zc})); });
  if(w){ if(w.wb==null||w.wb===w.w) cut.push(P.box(w.w,400,w.z0,w.z1));
    else { const W=Math.max(w.w,w.wb)/2+1, t=w.w/2, bb=w.wb/2, dz=w.z1-w.z0;
      cut.push(I(P.box(2*W,400,w.z0,w.z1),P.hp([dz,0,-(t-bb)],[bb,0,w.z0]),P.hp([-dz,0,-(t-bb)],[-bb,0,w.z0]))); } }
  (o.winx||[]).forEach(q=>cut.push(P.box(400,q.w,q.z0,q.z1)));
  return {title:'',H:z1-z0,box,tree:S(body,...cut),spec:{F:'full',L:'full'},hzRight:false,hzForce:'full',hz:{L:'А',z:w?(w.z0+w.z1)/2:(z0+z1)/2}}; }

/* ── деталь РК3 по параметрам ── */
const AN={3:[-90],4:[0,45],5:[90],6:[0,30]};
function zr(b){ return b.t==='sph'?[-b.c,b.c]:[0,b.H]; }
/* радиус вписанной окружности тела на высоте z (сколько материала вокруг оси) */
function rin(b,z){ if(b.t==='cyl') return b.D/2; if(b.t==='sph') return Math.sqrt(Math.max(0,(b.D/2)**2-z*z));
  if(b.t==='cone') return b.D0/2+(b.D1-b.D0)/2*z/b.H; if(b.t==='pri') return R2s(b.n,b.D)/2;
  return (R2s(b.n,b.D0)+(R2s(b.n,b.D1)-R2s(b.n,b.D0))*z/b.H)/2; }
/* полуширина отверстия на высоте z (по описанной окружности) */
function rh(h,b,z){ const [z0,z1]=zr(b); if(h.t==='prism'||h.t==='cyl') return h.D/2; return h.D/2*(z-z0)/(z1-z0); }
function sample(){
  const fam=pick(['cyl','sph','cone','pri','pri','pyr','pyr']); let b;
  if(fam==='cyl') b={t:'cyl',D:pick([70,80,90,100]),H:pick([60,70,80,90])};
  else if(fam==='sph'){ const D=pick([90,96,100,110]); b={t:'sph',D,c:ev(D*(0.28+0.06*R()))}; }
  else if(fam==='cone') b={t:'cone',D0:pick([90,100,110]),D1:pick([44,50,56,60]),H:pick([60,70,80])};
  else if(fam==='pri'){ const n=pick([3,4,5,6]); b={t:'pri',n,D:pick(n===3?[120,130]:[100,110,120]),H:pick([50,60,70]),a:pick(AN[n])}; }
  else { const n=pick([4,5,6]); b={t:'pyr',n,D0:pick([120,130]),D1:pick([64,70,76]),H:pick([60,70]),a:pick(AN[n])}; }
  const [z0,z1]=zr(b), o={body:b,holes:[]};
  /* отверстие: влезает в тело наверху (у шара — на срезе) со стенкой ≥ 5 мм */
  const cav=b.t==='pri'&&R()<0.22?'u':b.t==='pyr'&&R()<0.3?'hemi':null;
  const room=Math.min(rin(b,z1),rin(b,z0))-5;
  if(cav!=='u'){
    const ht=pick(cav==='hemi'?['prism','cyl']:['prism','prism','pyr','pyr','cone','cyl']);
    const h={t:ht};
    if(ht==='prism'||ht==='pyr'){ h.n=pick(ht==='pyr'?[3,4,6]:[3,4,5,6]); h.a=pick(AN[h.n]); }
    const top=ht==='pyr'||ht==='cone'?rin(b,z1)-5:room;      /* пирамида и конус — вершиной вниз: важен только верх */
    const lim=2*top; h.D=ev(lim*(0.55+0.3*R())); if(h.D<18) return null; o.holes.push(h); }
  if(cav==='hemi'){ const D=ev(Math.min(2*(rin(b,0)-10),2*(b.H-24))*(0.75+0.2*R())); if(D<30) return null; o.cav=[{t:'hemi',D}]; }
  if(cav==='u'){ const D=ev(Math.min(2*room,56)*(0.75+0.2*R())); o.cav=[{t:'u',D,zc:ev(b.H*0.42)}]; }
  /* окно спереди назад: высота 14–24, в средней части; по бокам остаётся материал ≥ 6 мм */
  const H=z1-z0, hh=rint(14,24,2), zc=z0+H*(0.35+0.3*R()), wz0=ev(zc-hh/2), wz1=wz0+hh;
  const rmin=Math.min(rin(b,wz0),rin(b,wz1));
  let w=ev(Math.min(2*(rmin-6),14+16*R())); if(w<12) return null;
  const win={w,z0:wz0,z1:wz1}; if(R()<0.3&&b.t!=='sph'){ const wb=w+pick([-10,-8,8,10]); if(wb>=10&&wb/2<rmin-6) win.wb=wb; }
  o.win=win;
  if(b.t==='sph'&&R()<0.35){ const g=rint(20,26,2), d=rint(7,10,1); o.winx=[{w:g,z0:z1-d,z1:z1+1},{w:g,z0:z0-1,z1:z0+d}]; }
  /* окно должно задевать отверстие или полость — иначе нечего читать */
  const hz=o.holes[0], mid=(wz0+wz1)/2; if(hz&&rh(hz,b,mid)<4) return null;
  return o; }

/* ── чертёж из SVG движка: пути по видам линий, упрощение Дугласа — Пекера, округление до 0,1 ── */
const DP_TOL=0.25;
function polys(d){ const out=[]; let cur=null; const re=/([ML])\s*(-?[\d.]+)[ ,](-?[\d.]+)/g; let m;
  while((m=re.exec(d))){ const p=[+m[2],+m[3]]; if(m[1]==='M'){ cur=[p]; out.push(cur); } else if(cur) cur.push(p); } return out; }
function dp(L,e){ if(L.length<3) return L; const keep=new Uint8Array(L.length); keep[0]=keep[L.length-1]=1; const st=[[0,L.length-1]];
  while(st.length){ const [a,b]=st.pop(); let mx=0, mi=-1; const [x1,y1]=L[a], [x2,y2]=L[b], dx=x2-x1, dy=y2-y1, ln=Math.hypot(dx,dy);
    /* замкнутый контур (окружность, контур штриховки): концы совпадают — меряем расстояние до точки, а не до прямой */
    for(let i=a+1;i<b;i++){ const d=ln<1e-6?Math.hypot(L[i][0]-x1,L[i][1]-y1):Math.abs(dy*(L[i][0]-x1)-dx*(L[i][1]-y1))/ln; if(d>mx){ mx=d; mi=i; } }
    if(mx>e){ keep[mi]=1; st.push([a,mi],[mi,b]); } } return L.filter((_,i)=>keep[i]); }
const f1=v=>(Math.round(v*10)/10).toString();
const pathOf=P=>P.map(L=>dp(L,DP_TOL)).filter(L=>L.length>1).map(L=>L.map((p,i)=>(i?'L':'M')+f1(p[0])+' '+f1(p[1])).join('')).join('');
function parse(svg){ const r={v:[],h:[],s:[]}; const re=/<path d="([^"]*)"([^>]*)\/>/g; let m;
  while((m=re.exec(svg))){ const k=/url\(#h\)/.test(m[2])?'s':/dasharray/.test(m[2])?'h':'v'; r[k].push(...polys(m[1])); }
  return r; }
const MEMO=new Map();
function view(o,vk){ const key=JSON.stringify(o)+'|'+vk; if(MEMO.has(key)) return MEMO.get(key);
  let m=MEMO.get(JSON.stringify(o)); if(!m){ m=build(o); MEMO.set(JSON.stringify(o),m); }
  const off=vk==='topcut'?m.hz.z:0; const r=parse(IG3.drawing(m,vk,400,off).svg); MEMO.set(key,r); return r; }
const enc=r=>{ const o={}; ['v','h','s'].forEach(k=>{ if(r[k].length){ const p=pathOf(r[k]); if(p) o[k]=p; } }); return o; };

/* ── насколько чертежи различаются: длина линий без пары на другом чертеже (тот же вид линии).
   Контур штриховки не сравниваем: он идёт по сплошным линиям, а его сетка шумит. «Видно глазом» — допуск 4 ед. (сдвиг на 2–3 ед.
   на экране не заметен); «деталь другая» на данном виде — точный допуск 2,2 ед. ── */
const TOL_SEEN=4, TOL_EXACT=2.2, MIN_SEEN=12, MIN_SEEN_ISO=32, MIN_GIVEN=6;
function pts(r){ const P=[]; ['v','h'].forEach(k=>r[k].forEach(L=>{ for(let i=1;i<L.length;i++){ const [x1,y1]=L[i-1], [x2,y2]=L[i], n=Math.max(1,Math.ceil(Math.hypot(x2-x1,y2-y1)));
  for(let j=0;j<n;j++){ const t=j/n; P.push([x1+(x2-x1)*t,y1+(y2-y1)*t,k]); } } })); return P; }
function grid(P){ const G=new Map(); P.forEach(p=>{ const k=Math.floor(p[0]/3)+','+Math.floor(p[1]/3); if(!G.has(k)) G.set(k,[]); G.get(k).push(p); }); return G; }
function miss(A,GB,TOL){ let u=0; for(const p of A){ const cx=Math.floor(p[0]/3), cy=Math.floor(p[1]/3); let ok=false;
  for(let i=-1;i<=1&&!ok;i++) for(let j=-1;j<=1&&!ok;j++){ const c=GB.get((cx+i)+','+(cy+j)); if(c) for(const q of c){ if(q[2]===p[2]&&Math.abs(q[0]-p[0])<=TOL&&Math.abs(q[1]-p[1])<=TOL){ ok=true; break; } } }
  if(!ok) u++; } return u; }
function diff(a,b,tol){ tol=tol||TOL_SEEN; const A=pts(a), B=pts(b); return Math.max(miss(A,grid(B),tol),miss(B,grid(A),tol)); }

/* ── каталог ошибок: каждая — типичное заблуждение студента; sk — какой навык она проверяет ── */
const HN=h=>h.t==='prism'?h.n+'-гранная призма':h.t==='pyr'?h.n+'-гранная пирамида':h.t==='cone'?'конус':'цилиндр';
const MUT={
 rot:{sk:'hole',ok:o=>o.holes[0]&&o.holes[0].n,go:o=>{ const h=o.holes[0], d=180/h.n; h.a=(h.a||0)+d; return {deg:Math.round(d)}; },
   cap:(x)=>'Отверстие повёрнуто на '+x.deg+'°.'},
 taper:{sk:'hole',ok:o=>o.holes[0],go:o=>{ const h=o.holes[0], was=h.t; h.t={prism:'pyr',pyr:'prism',cone:'cyl',cyl:'cone'}[h.t]; return {was,now:h.t}; },
   cap:x=>/pyr|cone/.test(x.was)?'Стенки отверстия вертикальные, а у детали отверстие сужается книзу.':'Отверстие сужается книзу, а у детали стенки вертикальные.'},
 nsides:{sk:'hole',ok:o=>o.holes[0]&&o.holes[0].n,go:o=>{ const h=o.holes[0], was=h.n; h.n={3:4,4:pick([3,6]),5:4,6:4}[h.n]; h.a=pick(AN[h.n]); return {was,now:h.n}; },
   cap:x=>'У отверстия '+x.now+' граней, а у детали '+x.was+'.'},
 shape:{sk:'hole',ok:o=>o.holes[0],go:o=>{ const h=o.holes[0], was=HN(h);
     if(h.t==='cone'){ h.t='pyr'; h.n=4; h.a=45; } else if(h.t==='cyl'){ h.t='prism'; h.n=6; h.a=0; } else if(h.t==='pyr'){ h.t='cone'; delete h.n; delete h.a; } else { h.t='cyl'; delete h.n; delete h.a; }
     return {was,now:HN(h)}; },
   cap:x=>'Отверстие — '+x.now+', а у детали — '+x.was+'.'},
 flats:{sk:'hole',ok:o=>o.holes[0]&&(o.holes[0].n===4||o.holes[0].n===6),go:o=>{ const h=o.holes[0]; h.D=ev(h.D*Math.cos(Math.PI/h.n)); return {}; },
   cap:()=>'Отверстие меньше: размер взят «под ключ», а не по вершинам.'},
 cav:{sk:'hole',ok:o=>o.cav&&o.cav.length,go:o=>{ delete o.cav; return {}; }, cap:()=>'Не показана внутренняя полость.'},
 winflip:{sk:'win',ok:o=>o.win&&o.win.wb!=null,go:o=>{ const w=o.win; [w.w,w.wb]=[w.wb,w.w]; return {}; }, cap:()=>'Трапеция окна перевёрнута.'},
 winrect:{sk:'win',ok:o=>o.win&&o.win.wb!=null,go:o=>{ const w=o.win; w.w=ev((w.w+w.wb)/2); delete w.wb; return {}; }, cap:()=>'Окно прямоугольное, а у детали — трапеция.'},
 wintrap:{sk:'win',ok:o=>o.win&&o.win.wb==null&&o.body.t!=='sph',go:o=>{ const w=o.win; w.wb=w.w+10; return {}; }, cap:()=>'Окно — трапеция, а у детали оно прямоугольное.'},
 winh:{sk:'read',ok:o=>o.win,go:o=>{ const w=o.win, [z0,z1]=zr(o.body), s=w.z1+8<=z1-6?8:-8; if(w.z0+s<z0+6) return null; w.z0+=s; w.z1+=s; return {up:s>0}; },
   cap:x=>'Окно '+(x.up?'выше':'ниже')+', чем на данных видах: высоты переносят по линиям связи.'},
 winw:{sk:'win',ok:o=>o.win,go:o=>{ const w=o.win; w.w+=8; if(w.wb!=null) w.wb+=8; return {}; }, cap:()=>'Окно шире, чем у детали.'},
 grooves:{sk:'win',ok:o=>o.winx&&o.winx.length,go:o=>{ delete o.winx; return {}; }, cap:()=>'Не показаны пазы на срезах шара.'},
 /* ошибки оформления: модель та же, неверен сам чертёж */
 vis:{sk:'read',draw:'vis',cap:()=>'Невидимые линии начерчены сплошными.'},
 hid0:{sk:'read',draw:'hid0',cap:()=>'Не хватает невидимых линий.'},
 mirror:{sk:'read',draw:'mirror',cap:x=>x.ty==='T'?'Это вид снизу, а не сверху.':'Это вид справа — он зеркален виду слева.'},
 asview:{sk:'cut',draw:'asview',cap:()=>'Это вид, а не разрез: нет штриховки, внутреннее — штриховыми.'}
};
const MKEYS=Object.keys(MUT);

/* ── типы заданий ── */
const TY={
 L:{ask:'left0',given:['front0','top'],sk:'read',q:'Найди вид слева',sub:'Даны главный вид и вид сверху.',draw:['vis','hid0','mirror']},
 T:{ask:'top',given:['front0','left0'],sk:'read',q:'Найди вид сверху',sub:'Даны главный вид и вид слева.',draw:['vis','hid0','mirror']},
 F:{ask:'front0',given:['top','left0'],sk:'read',q:'Найди главный вид',sub:'Даны вид слева и вид сверху.',draw:['vis','hid0']},
 S:{ask:'leftF',given:['front0','top'],sk:'cut',q:'Найди профильный разрез',sub:'Секущая плоскость проходит через ось детали. Даны главный вид и вид сверху.',draw:['asview']},
 P:{ask:'iso',given:['front0','left0','top'],sk:'part',q:'Найди эту деталь',sub:'Даны три вида.',draw:[]}
};
const MIRROR={left0:'right0',top:'bottom'};
function drawMut(o,ty,k){ const t=TY[ty], c=view(o,t.ask);
  if(k==='vis'){ if(!c.h.length) return null; return {v:c.v.concat(c.h),h:[],s:c.s}; }
  if(k==='hid0'){ if(!c.h.length) return null; return {v:c.v,h:[],s:c.s}; }
  if(k==='mirror'){ const mv=MIRROR[t.ask]; return mv?view(o,mv):null; }
  if(k==='asview') return view(o,'left0');
  return null; }

/* ── признаки детали → навыки задания и сложность ── */
const curved=o=>o.body.t==='sph'||o.body.t==='cone'||(o.holes[0]&&(o.holes[0].t==='cone'||o.holes[0].t==='cyl')&&o.win)||(o.cav&&o.cav.length);
function featSk(o){ const s=[]; if(o.holes[0]&&o.holes[0].t!=='cyl'||o.cav) s.push('hole'); if(o.win||o.winx) s.push('win'); if(curved(o)) s.push('curve'); return s; }
function prior(o,ty,near){ let d={L:0.1,T:0.2,F:0,S:0.45,P:-0.35}[ty]; const b=o.body, h=o.holes[0];
  d+={cyl:0,pri:0.15,pyr:0.35,cone:0.4,sph:0.5}[b.t]; if(b.n===3||b.n===5) d+=0.25;
  if(h){ d+={prism:0,cyl:-0.1,pyr:0.3,cone:0.35}[h.t]; if(h.n===3||h.n===5) d+=0.15; }
  if(o.cav) d+=0.35; if(o.win&&o.win.wb!=null) d+=0.3; if(o.winx) d+=0.2;
  d+=0.8*near;                                  /* near ∈ [0,1]: насколько обманки похожи на верный */
  return Math.round((d-0.6)*100)/100; }
const BODY=b=>b.t==='cyl'?'Цилиндр Ø'+b.D+', высота '+b.H:b.t==='sph'?'Шар Ø'+b.D+' со срезами на высоте ±'+b.c:b.t==='cone'?'Усечённый конус Ø'+b.D0+'→Ø'+b.D1+', высота '+b.H
  :b.t==='pri'?b.n+'-гранная призма, высота '+b.H:'Усечённая '+b.n+'-гранная пирамида, высота '+b.H;
function describe(o){ const h=o.holes[0], L=[BODY(o.body)+'.'];
  if(h) L.push('Сквозное отверстие — '+HN(h)+(h.t==='pyr'||h.t==='cone'?' вершиной вниз':'')+'.');
  (o.cav||[]).forEach(c=>L.push(c.t==='hemi'?'Снизу полусфера Ø'+c.D+'.':'Отверстие — цилиндр Ø'+c.D+' со сферическим дном.'));
  if(o.win) L.push('Окно спереди назад'+(o.win.wb!=null?' — трапеция':'')+', высота '+(o.win.z1-o.win.z0)+' мм.');
  if(o.winx) L.push('Сверху и снизу — пазы.'); return L.join(' '); }
const HOW={L:'Высоты — с главного вида, глубины — с вида сверху.',T:'Ширина — с главного вида, глубина — с вида слева.',F:'Высоты — с вида слева, ширина — с вида сверху.',
  S:'В разрезе внутреннее видно сплошными линиями, материал в плоскости — заштрихован.',P:'Форму отверстия читай по виду сверху, сужение — по главному виду.'};

/* ── одно задание: верный вид + 3 ошибки, прошедшие отбор ── */
function task(o,ty){ const t=TY[ty], ok=view(o,t.ask), given=t.given.map(g=>view(o,g)), C=[];
  for(const k of MKEYS){ const M=MUT[k]; let d, info={ty}, isModel=!M.draw;
    if(M.draw){ if(!t.draw.includes(M.draw)) continue; d=drawMut(o,ty,M.draw); if(!d) continue; }
    else { if(!M.ok(o)) continue; const o2=clone(o), x=M.go(o2); if(x===null) continue; Object.assign(info,x);
      try{ d=view(o2,t.ask);
        /* однозначность: ошибочная деталь должна расходиться с верной хотя бы на одном данном виде */
        if(!t.given.some((g,i)=>diff(view(o2,g),given[i],TOL_EXACT)>=MIN_GIVEN)) continue; }catch(e){ continue; } }
    const dd=diff(d,ok); if(dd<(ty==='P'?MIN_SEEN_ISO:MIN_SEEN)) continue;   /* в изометрии мелкая разница не читается — порог выше */
    C.push({k,d,dd,cap:M.cap(info),sk:M.sk,model:isModel}); }
  /* три разные ошибки: разные навыки по возможности, ближние — чаще (они и есть «настоящие» ловушки) */
  C.sort((a,b)=>a.dd-b.dd); const sel=[];
  for(const c of C){ if(sel.length===3) break; if(sel.some(s=>diff(s.d,c.d)<MIN_SEEN)) continue;
    if(sel.length<2&&sel.some(s=>s.sk===c.sk)&&C.some(x=>!sel.includes(x)&&x!==c&&!sel.some(s=>s.sk===x.sk))&&R()<0.6) continue; sel.push(c); }
  if(sel.length<3){ for(const c of C){ if(sel.length===3) break; if(!sel.includes(c)&&!sel.some(s=>diff(s.d,c.d)<MIN_SEEN)) sel.push(c); } }
  if(sel.length<3) return null;
  const maxD=Math.max(...pts(ok).length?[pts(ok).length]:[1]), near=sel.reduce((a,c)=>a+Math.max(0,1-c.dd/(0.35*maxD)),0)/3;
  const opts=[{k:null,d:ok,cap:'Всё сходится с данными видами.',sk:null}].concat(sel), ord=[0,1,2,3];
  for(let i=3;i>0;i--){ const j=Math.floor(R()*(i+1)); [ord[i],ord[j]]=[ord[j],ord[i]]; }   /* Фишер — Йетс: верный — на любом месте поровну */
  const O=ord.map(i=>opts[i]), ans=ord.indexOf(0);
  const sk=[t.sk].concat(featSk(o)).concat(sel.map(c=>c.sk)).filter((x,i,a)=>x&&a.indexOf(x)===i);
  return {ty,sk,d:prior(o,ty,near),ans,mis:O.map(x=>x.k),fam:o.body.t,
    draw:{g:given.map(enc),o:O.map(x=>enc(x.d)),cap:O.map(x=>x.cap),desc:describe(o),how:HOW[ty]}}; }

/* ── прогон ── */
fs.mkdirSync(OUT,{recursive:true});
const seen=new Set(), bank=[]; let tries=0; const T0=Date.now();
const plan=['L','L','T','F','S','P'];                 /* на каждую деталь — 3 типа из плана, вид слева чаще всего */
while(seen.size<NBASE&&tries<NBASE*30){ tries++; const o=sample(); if(!o) continue; const key=JSON.stringify(o); if(seen.has(key)) continue;
  try{ view(o,'front0'); }catch(e){ continue; }
  seen.add(key); const base='b'+seen.size;
  const tys=[...new Set(plan.slice().sort(()=>R()-0.5))].slice(0,3);
  for(const ty of tys){ let t=null; try{ t=task(o,ty); }catch(e){ t=null; } if(t){ t.id=ty+'-'+String(bank.length+1).padStart(3,'0'); t.m=base; bank.push(t); } }
  if(seen.size%10===0) console.log(seen.size+' деталей, '+bank.length+' заданий, '+Math.round((Date.now()-T0)/1000)+' с');
  MEMO.clear(); }                                     /* чертежи одной детали дальше не нужны — память не копится */
/* виды одной детали в задании — общим масштабом: рамка по всем чертежам задания */
function bbox(list){ let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; list.forEach(d=>['v','h','s'].forEach(k=>{ if(!d[k]) return; const re=/[ML](-?[\d.]+) (-?[\d.]+)/g; let m;
  while((m=re.exec(d[k]))){ const x=+m[1], y=+m[2]; if(x<x0) x0=x; if(x>x1) x1=x; if(y<y0) y0=y; if(y>y1) y1=y; } }));
  const s=Math.max(x1-x0,y1-y0)+16, cx=(x0+x1)/2, cy=(y0+y1)/2; return [cx-s/2,cy-s/2,s,s].map(v=>Math.round(v)).join(' '); }
bank.forEach(t=>{ const D=t.draw; if(t.ty==='P'){ D.vb=bbox(D.g); D.vbo=bbox(D.o); } else D.vb=bbox(D.g.concat(D.o)); });
const index=bank.map((t,i)=>({id:t.id,ty:t.ty,sk:t.sk,d:t.d,ans:t.ans,mis:t.mis,fam:t.fam,m:t.m,c:Math.floor(i/CHUNK)}));
fs.readdirSync(OUT).filter(f=>/^c\d+\.json$/.test(f)).forEach(f=>fs.unlinkSync(path.join(OUT,f)));
for(let c=0;c*CHUNK<bank.length;c++){ const part={}; bank.slice(c*CHUNK,(c+1)*CHUNK).forEach(t=>part[t.id]=t.draw); fs.writeFileSync(path.join(OUT,'c'+c+'.json'),JSON.stringify(part)); }
fs.writeFileSync(path.join(OUT,'index.json'),JSON.stringify({v:1,seed:SEED,made:new Date().toISOString().slice(0,10),n:index.length,tasks:index}));
const by=k=>index.reduce((a,t)=>(a[t[k]]=(a[t[k]]||0)+1,a),{});
console.log('готово:',index.length,'заданий из',seen.size,'деталей за',Math.round((Date.now()-T0)/1000),'с; типы',JSON.stringify(by('ty')),'тела',JSON.stringify(by('fam')));
