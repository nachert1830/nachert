/* Короткие задачи на пробел по инженерной графике: «найди ошибку на чертеже». Формат ответа — как у task.js:
   make(topic, seed)        → {topic, seed, text, svg, options:[{id,label}], tap:'line'|'point'|'text'}   — верного ответа здесь нет
   check(topic, seed, pick) → {ok, why, miss}
   has(topic), TOPICS       — темы из book-ig.js. task.js сам отдаёт сюда эти темы, отдельно звать не нужно.
   _build                   — для тестов: чертёж с именами линий (data-n) — в make их убираем, чтобы не подсказывали.
   kit                      — простые чертежи кодом (линии по ЕСКД, штриховка, размеры); ими же рисует мини-чертежи ig.js.

   Размеры чертежа — в пикселях блока на телефоне (ширина 328). Данные берутся из зерна; тесно или варианты слиплись — берём заново.
   Правила — те же, что в методике ДЗ и разборах сайта: dz/ig/<n>/method.js, server/lib/agent/ask/live/dzig.js. */
(function(root){
'use strict';

/* ── случайность из зерна (как в task.js) ── */
function hash(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } h^=h>>>15; h=Math.imul(h,2246822507); return (h^h>>>13)>>>0; }
function rng(s){ let a=hash(s); const r=()=>{ a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
  return { n:r, i:(a,b)=>a+Math.floor(r()*(b-a+1)), pick:L=>L[Math.floor(r()*L.length)], sign:()=>r()<.5?-1:1,
    mix:L=>{ L=L.slice(); for(let i=L.length-1;i>0;i--){ const j=Math.floor(r()*(i+1)); [L[i],L[j]]=[L[j],L[i]]; } return L; } }; }

/* ── чертёж ── */
const f=v=>{ const r=(Math.round(v*100)/100).toString(); return r==='-0'?'0':r; };
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
/* линии: основная, тонкая, штриховая, штрихпунктирная, штриховка, волнистая, штрих секущей плоскости, выделение */
const C={main:['#15161a',2.2],thin:['#15161a',1],hid:['#15161a',1.4,'7 4'],ax:['#15161a',1,'14 3 2.5 3'],hat:['#5b616c',.8],wav:['#15161a',1.1],cut:['#15161a',3.6],red:['#c9302c',2.4],link:['#9dbbe0',1],gr:['#8b919c',1.1]};
const OPT='#3567b5', BR=10;
const arcP=(x,y,r,a0,a1)=>{ const n=Math.max(4,Math.ceil(Math.abs(a1-a0)/6)), o=[]; for(let i=0;i<=n;i++){ const a=(a0+(a1-a0)*i/n)*Math.PI/180; o.push([x+r*Math.cos(a),y-r*Math.sin(a)]); } return o; };
const ellP=(x,y,a,b)=>arcP(0,0,1,0,360).map(p=>[x+p[0]*a,y+p[1]*b]);
const ngon=(x,y,r,n,a)=>Array.from({length:n},(_,i)=>{ const t=(a+360*i/n)*Math.PI/180; return [x+r*Math.cos(t),y-r*Math.sin(t)]; });

function pic(w,h){ const s=[], ops=[], P={w,h,ops};
  const st=(c,extra)=>{ const k=C[c]||C.main; return ' stroke="'+k[0]+'" stroke-width="'+k[1]+'"'+(k[2]?' stroke-dasharray="'+k[2]+'"':'')+(extra||''); }, nm=n=>n?' data-n="'+n+'"':'';
  const put=x=>{ s.push(x); return P; };
  P.pl=(pts,c,n,close)=>put('<path d="M'+pts.map(p=>f(p[0])+','+f(p[1])).join('L')+(close?'Z':'')+'"'+nm(n)+st(c)+'/>');
  P.ln=(x1,y1,x2,y2,c,n)=>P.pl([[x1,y1],[x2,y2]],c,n);
  P.box=(x1,y1,x2,y2,c,n)=>P.pl([[x1,y1],[x2,y1],[x2,y2],[x1,y2]],c,n,true);
  P.ci=(x,y,r,c,n)=>put('<circle cx="'+f(x)+'" cy="'+f(y)+'" r="'+f(r)+'"'+nm(n)+st(c)+'/>');
  P.el=(x,y,a,b,c,n)=>put('<ellipse cx="'+f(x)+'" cy="'+f(y)+'" rx="'+f(a)+'" ry="'+f(b)+'"'+nm(n)+st(c)+'/>');
  /* окружность отверстия с центровыми линиями */
  P.hole=(x,y,r,n,noax)=>{ P.ci(x,y,r,'main',n); return noax?P:P.ln(x-r-6,y,x+r+6,y,'thin').ln(x,y-r-6,x,y+r+6,'thin'); };
  /* штриховка: прямые под 45° внутри многоугольников (чёт-нечет), dir −1 — наклон в другую сторону */
  P.ha=(polys,o)=>{ o=o||{}; const d=o.dir||1, k=(o.step||7)*Math.SQRT2; polys=polys[0].length&&typeof polys[0][0]==='number'?[polys]:polys; const u=p=>p[1]+d*p[0]; let a=1e9,b=-1e9; polys.forEach(g=>g.forEach(p=>{ a=Math.min(a,u(p)); b=Math.max(b,u(p)); }));
    const L=[]; for(let c=(Math.floor(a/k)+.5)*k;c<b;c+=k){ const X=[]; polys.forEach(g=>g.forEach((p,i)=>{ const q=g[(i+1)%g.length], up=u(p)-c, uq=u(q)-c; if((up<0)!==(uq<0)) X.push(p[0]+(q[0]-p[0])*up/(up-uq)); })); X.sort((m,n)=>m-n); for(let i=0;i+1<X.length;i+=2) if(X[i+1]-X[i]>1.2) L.push('M'+f(X[i])+','+f(c-d*X[i])+'L'+f(X[i+1])+','+f(c-d*X[i+1])); }
    return L.length?put('<path d="'+L.join('')+'" data-h="'+d+'"'+nm(o.n)+st('hat')+'/>'):P; };
  /* волнистая линия сверху вниз */
  P.wv=(x,y1,y2,n)=>{ const o=[]; for(let y=y1;y<=y2+.01;y+=Math.min(3,y2-y1)) o.push([x+2.2*Math.sin((y-y1)/(y2-y1)*Math.PI*2*Math.max(2,Math.round((y2-y1)/22))),y]); return P.pl(o,'wav',n||'wave'); };
  P.tx=(x,y,t,o)=>{ o=o||{}; const fs=o.fs||15; return put('<text x="'+f(x)+'" y="'+f(y+fs*.35)+'" font-size="'+fs+'"'+(o.a?' text-anchor="'+o.a+'"':'')+(o.up?' transform="rotate(-90 '+f(x)+' '+f(y)+')"':'')+' fill="'+(o.c||'#15161a')+'" stroke="#fff" stroke-width="3" paint-order="stroke">'+esc(t)+'</text>'); };
  const arrow=(x,y,dx,dy,c)=>put('<path d="M'+f(x)+','+f(y)+'L'+f(x-dx*9-dy*2.6)+','+f(y-dy*9+dx*2.6)+'L'+f(x-dx*9+dy*2.6)+','+f(y-dy*9-dx*2.6)+'Z" fill="'+(c||'#15161a')+'" stroke="none"/>'); P.arrow=arrow;
  /* размеры: линия на y (x), выносные — от yf (xf) */
  P.dH=(x1,x2,y,yf,t,n,fs)=>{ const e=y>yf?4:-4; P.ln(x1,yf,x1,y+e,'thin').ln(x2,yf,x2,y+e,'thin').ln(x1,y,x2,y,'thin',n); arrow(x1,y,-1,0); arrow(x2,y,1,0); return P.tx((x1+x2)/2,y-(fs||14)*.65,t,{fs:fs||14}); };
  P.dV=(y1,y2,x,xf,t,n)=>{ const e=x>xf?4:-4; P.ln(xf,y1,x+e,y1,'thin').ln(xf,y2,x+e,y2,'thin').ln(x,y1,x,y2,'thin',n); arrow(x,y1,0,-1); arrow(x,y2,0,1); return P.tx(x-9,(y1+y2)/2,t,{fs:14,up:1}); };
  /* положение секущей плоскости: штрих, стрелка взгляда (dir: 1 вниз, −1 вверх, 0 — нет), буква; s — сторона: −1 слева, 1 справа */
  P.mark=(x,y,s,o)=>{ o=Object.assign({dir:1,l:'А'},o); const L=o.len||20, xo=x+s*L, xa=x+s*(L-5); P.ln(x,y,xo,y,'cut','cutm'); if(o.dir){ P.ln(xa,y-o.dir*21,xa,y-o.dir*7,'thin'); arrow(xa,y-o.dir*2,0,o.dir); } return o.l?P.tx(xa+s*12,y-(o.dir||1)*13,o.l,{fs:16}):P; };
  /* варианты ответа. b — место номера */
  const pt=p=>f(p[0])+','+f(p[1]);
  P.oL=(pts,b,miss,c)=>{ ops.push({g:'line',b,miss:miss||'',m:'<polyline class="fo-m" points="'+pts.map(pt).join(' ')+'" stroke="'+OPT+'" stroke-width="'+(c==='thin'||c==='ax'||c==='hid'?2:2.6)+'"'+(C[c]&&C[c][2]?' stroke-dasharray="'+C[c][2]+'"':'')+'/>'}); return P; };
  P.oP=(p,b,miss)=>{ ops.push({g:'point',b,miss:miss||'',m:'<circle class="fo-m" cx="'+f(p[0])+'" cy="'+f(p[1])+'" r="5.5" fill="#fff" stroke="'+OPT+'" stroke-width="2.2"/>'}); return P; };
  P.oT=(label,miss)=>{ ops.push({g:'text',label,miss:miss||''}); return P; };
  /* варианты-чертежи клетками 2×2: L=[{d:P2=>…, miss}], given — чертёж условия в первой клетке. Касание — в любом месте клетки */
  P.cells=(L,ch,given)=>{ const cw=(w-12)/2; const all=(given?[{d:given,g:1}]:[]).concat(P.R.mix(L)); let no=0; all.forEach((o,i)=>{ const x=4+(i%2)*(cw+4), y=4+Math.floor(i/2)*(ch+4), q=pic(cw,ch); o.d(q); s.push('<g transform="translate('+f(x)+' '+f(y)+')"'+(o.g?' data-p="given"':' data-p="'+(++no)+'"')+'>'+q.raw()+'</g>');
      if(o.g){ s.push('<rect x="'+f(x)+'" y="'+f(y)+'" width="'+f(cw)+'" height="'+f(ch)+'" rx="8" stroke="none" fill="none"/>'); return; }
      const Z=[]; for(let yy=16,k=0;yy<ch;yy+=28,k++) Z.push(...(k%2?[[x+cw-12,y+yy],[x+12,y+yy]]:[[x+12,y+yy],[x+cw-12,y+yy]]));
      ops.push({g:'cell',id:String(no),b:[x+14,y+14],miss:o.miss||'',m:'<polyline class="fo-m" points="'+Z.map(pt).join(' ')+'" stroke="'+OPT+'" stroke-opacity="0"/><rect class="fo-m" x="'+f(x)+'" y="'+f(y)+'" width="'+f(cw)+'" height="'+f(ch)+'" rx="8" stroke="'+OPT+'" stroke-width="1.4"/>'}); });
    P.h=8+Math.ceil(all.length/2)*(ch+4)-4; return P; };
  P.raw=()=>s.join('');
  P.svg=(aria)=>{ const go=ops.slice().sort((a,b)=>+a.id-+b.id).filter(o=>o.g!=='text').map(o=>'<g class="fo" data-o="'+o.id+'">'+o.m+'<circle class="fo-b" cx="'+f(o.b[0])+'" cy="'+f(o.b[1])+'" r="'+BR+'" fill="#fff" stroke="'+OPT+'" stroke-width="1.4"/><text class="fo-t" x="'+f(o.b[0])+'" y="'+f(o.b[1]+4.6)+'" font-size="13" fill="'+OPT+'" stroke="none">'+o.id+'</text></g>').join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+f(P.w)+' '+f(P.h)+'" role="img" aria-label="'+esc(aria||'Чертёж к задаче')+'" font-family="\'NchGost\',\'NchSerif\',serif" font-weight="700"><g fill="none" stroke-linecap="butt" stroke-linejoin="round" text-anchor="middle">'+s.join('')+go+'</g></svg>'; };
  return P; }

/* ── заготовки: симметричная деталь с отверстием. Ось — x = cx, верх — y0. Контур правой половины и отверстие — по уровням [y, полуширина] ── */
/* prof = {out:[[y,полуширина],…], hole:[[y,полуширина],…] — сверху вниз; ступени — повтором y; blind — дно отверстия не выходит вниз} */
function part(R,o){ const k=(o&&o.kind)||R.pick(['flange','box','step']), H=o.H, W=o.W; const y=(t)=>Math.round(H*t), r1=Math.round(W*(R.i(24,32)/100)), r2=Math.round(W*(R.i(46,54)/100)), ys=y(R.i(38,58)/100);
  const out=k==='flange'?[[0,Math.round(W*.68)],[y(.66),Math.round(W*.68)],[y(.66),W],[H,W]]:[[0,W],[H,W]];
  let hole=k==='step'?[[0,r2],[ys,r2],[ys,r1],[H,r1]]:[[0,r1],[H,r1]], blind=false; if(o&&o.step){ const big=Math.min(r2,Math.round(W*.68)-9); hole=[[0,big],[ys,big],[ys,Math.min(r1,big-11)],[H,Math.min(r1,big-11)]]; } if(o&&o.blind){ hole=[[0,r1],[y(.72),r1]]; blind=true; }
  return {k,H,W,out,hole,blind,ys}; }
const R_=(cx,y0,L,s)=>L.map(([y,w])=>[cx+s*w,y0+y]);
/* материал справа (s=1) или слева (s=−1) от оси: между отверстием и контуром */
function mat(G,cx,y0,s,from){ const e=from||0; const out=R_(cx,y0,G.out,s), hole=R_(cx,y0,G.hole,s).reverse(); return G.blind?out.concat([[cx+s*e,y0+G.H]],[[cx+s*e,y0+G.hole[G.hole.length-1][0]]],hole):out.concat(hole); }
/* видимые линии отверстия за секущей плоскостью на полосе от a до стенки: края, уступы, дно */
function rims(P,G,cx,y0,s,a,c,skip){ const L=G.hole, at=[[L[0][0],L[0][1],'top']]; for(let i=1;i<L.length-1;i++) if(L[i][0]===L[i+1][0]) at.push([L[i][0],Math.max(L[i][1],L[i+1][1]),'step']); at.push([L[L.length-1][0],L[L.length-1][1],'bot']);
  at.forEach(([y,w,n])=>{ if(skip&&skip.includes(n)) return; P.ln(cx+s*a,y0+y,cx+s*w,y0+y,c&&c[n]||'main',n); }); return P; }
/* половина разреза (s — сторона), половина вида, весь разрез */
function halfCut(P,G,cx,y0,s,o){ o=o||{}; const e=o.from||0; if(o.hat!==0) P.ha(mat(G,cx,y0,s),{dir:o.dir,step:o.step,n:'mat'}); P.pl([[cx+s*e,y0]].concat(R_(cx,y0,G.out,s),[[cx+s*e,y0+G.H]]),'main','cut'); P.pl(R_(cx,y0,G.hole,s),'main','wall'); rims(P,G,cx,y0,s,e); return P; }
function halfView(P,G,cx,y0,s,o){ o=o||{}; const e=o.from||0; P.pl([[cx+s*e,y0]].concat(R_(cx,y0,G.out,s),[[cx+s*e,y0+G.H]]),'main','view'); const O=G.out; for(let i=1;i<O.length-1;i++) if(O[i][0]===O[i+1][0]) P.ln(cx+s*e,y0+O[i][0],cx+s*Math.max(O[i][1],O[i+1][1]),y0+O[i][0],'main');
  if(o.dash){ P.pl(R_(cx,y0,G.hole,s),'hid','dash'); for(let i=1;i<G.hole.length-1;i++) if(G.hole[i][0]===G.hole[i+1][0]) P.ln(cx,y0+G.hole[i][0],cx+s*Math.max(G.hole[i][1],G.hole[i+1][1]),y0+G.hole[i][0],'hid'); if(G.blind) P.ln(cx,y0+G.hole[G.hole.length-1][0],cx+s*G.hole[0][1],y0+G.hole[G.hole.length-1][0],'hid'); } return P; }
const axisV=(P,cx,y1,y2,c,n)=>P.ln(cx,y1-9,cx,y2+9,c||'ax',n||'axis');
/* половина вида и половина разреза: верно или с ошибкой st: side | dash | solid */
function combo(P,G,cx,y0,st){ const s=st==='side'?-1:1; halfView(P,G,cx,y0,-s,{dash:st==='dash'}); halfCut(P,G,cx,y0,s); if(st==='solid') P.ln(cx,y0,cx,y0+G.H,'main','solid'); return axisV(P,cx,y0,y0+G.H); }
/* полный разрез: o.skip — какие линии за плоскостью забыты, o.c — чем они проведены, o.fill — штриховка поверх отверстия */
function full(P,G,cx,y0,o){ o=o||{}; const m=[mat(G,cx,y0,1),mat(G,cx,y0,-1)]; if(o.fill) P.ha([R_(cx,y0,G.out,1).concat(R_(cx,y0,G.out,-1).reverse())],{n:'mat'}); else m.forEach(g=>P.ha(g,{dir:o.dir,step:o.step,n:'mat'}));
  const gap=o.skip&&o.skip.includes('top'); [1,-1].forEach(s=>{ const E=R_(cx,y0,G.out,s), h=R_(cx,y0,G.hole,s); P.pl([h[0]].concat(E,G.blind?[[cx,y0+G.H]]:[h[h.length-1]]),'main'); P.pl(h,'main','wall'); if(!gap||1) rims(P,G,cx,y0,s,0,o.c,o.skip); }); return axisV(P,cx,y0,y0+G.H); }

/* ── темы ── */
const T={};
const st=(P,S,list)=>{ list.forEach(([k,label,miss])=>P.oT(label,k===S?'':miss)); };
const DEPTH='Глубину берут с вида сверху: сколько там от горизонтальной оси, столько же на виде слева от вертикальной. Ближняя сторона на виде слева — справа.';

/* 1. Глубина на виде слева. Деталь — брус с уступом: верх впереди срезан до глубины c (от оси, назад — плюс) */
function three(R){ const X=R.i(84,106), Z=R.i(66,80), Y=R.i(66,84), h=Math.round(Z*R.i(38,58)/100), c=R.sign()*R.i(14,Math.round(Y/2)-13); return {X,Z,Y,h,c,x0:16,y0:28,cl:16+X+48+Y/2,yt:28+Z+32+Y/2}; }
function views2(P,V){ P.box(V.x0,V.y0,V.x0+V.X,V.y0+V.Z,'main','F').ln(V.x0,V.y0+V.h,V.x0+V.X,V.y0+V.h,'main','Fh'); P.box(V.x0,V.yt-V.Y/2,V.x0+V.X,V.yt+V.Y/2,'main','T').ln(V.x0,V.yt-V.c,V.x0+V.X,V.yt-V.c,'main','Th').ln(V.x0-8,V.yt,V.x0+V.X+8,V.yt,'ax','Ta'); P.h=Math.round(V.yt+V.Y/2+12); return P; }
T['ig-glubina']=[
  R=>{ const V=three(R), P=pic(328,0), y1=V.y0, y2=V.y0+V.h, x=V.cl-V.c, L=V.cl-V.Y/2, Q=V.cl+V.Y/2; views2(P,V); P.pl([[L,y1],[L,V.y0+V.Z],[Q,V.y0+V.Z],[Q,y2],[L,y2]],'main','L').ln(L,y1,Q,y1,'thin').ln(Q,y1,Q,y2,'thin').ln(V.cl,y1-9,V.cl,V.y0+V.Z+9,'ax','La');
    const mir=V.cl+V.c; let eye=null; for(const t of R.mix([L+12,Q-12,V.cl+R.sign()*6,x+17,x-17,mir+17,mir-17])) if(t>L+9&&t<Q-9&&Math.abs(t-x)>=15&&Math.abs(t-mir)>=15){ eye=t; break; } if(eye==null||Math.abs(x-mir)<26) return null;
    const all=[[x,''],[mir,'Размер верный, но отложен не в ту сторону. На виде слева передняя сторона детали — справа.'],[eye,'Такого расстояния от оси на виде сверху нет. Глубину переносят циркулем, а не на глаз.']].sort((a,b)=>a[0]-b[0]); all.forEach(([t,m],i)=>P.oL([[t,y1],[t,y2]],[t,y2+14],m)); if(all[1][0]-all[0][0]<15||all[2][0]-all[1][0]<15) return null;
    /* номера под линиями: если тесно — над линией */ P.ops.forEach((o,i)=>{ const near=P.ops.some((q,j)=>j<i&&Math.abs(q.b[0]-o.b[0])<23&&Math.abs(q.b[1]-o.b[1])<5); if(near) o.b[1]=y1-15; });
    return {P,tap:'line',text:'Верх детали спереди срезан. Где линия уступа на виде слева?',why:DEPTH}; },
  (R,S)=>{ const V=three(R), P=pic(328,0), k=S(['ok','height','width','mirror']); if(Math.abs(V.c)<15) return null; views2(P,V); const Z=k==='height'?V.Z+R.sign()*R.i(13,18):V.Z, kY=k==='width'?R.pick([.74,1.2]):1, Y=V.Y*kY, h=k==='height'?V.h*Z/V.Z:V.h, c=(k==='mirror'?-V.c:V.c)*kY, yb=V.y0+V.Z, y1=yb-Z; if(y1<6) return null; const L=V.cl-Y/2, Q=V.cl+Y/2, x=V.cl-c;
    P.pl([[L,y1],[L,yb],[Q,yb],[Q,y1+h],[L,y1+h]],'main','L').pl([[L,y1],[x,y1],[x,y1+h]],'main','Lh').ln(V.cl,y1-9,V.cl,yb+9,'ax','La');
    st(P,k,[['ok','Всё верно','Вид слева построен с ошибкой. Сравни высоту — с главным видом, глубины — с видом сверху.'],['height','Высота не как на главном виде','Высота совпадает: верх и низ на одном уровне с главным видом.'],['width','Ширина не равна глубине вида сверху','Ширина вида слева равна глубине вида сверху. Ищи другое.'],['mirror','Перед и зад перепутаны','Передняя сторона справа — так и должно быть.']]);
    return {P,tap:'text',text:'Верно ли построен вид слева?',why:DEPTH+({ok:' Здесь всё совпало.',height:' Высота общая с главным видом, а здесь она другая.',width:' Здесь ширина не равна глубине.',mirror:' Здесь стороны поменяли местами.'})[k]}; }];

/* 2. Половина вида и половина разреза */
const HALF='Вид — слева от оси, разрез — справа. Граница — штрихпунктирная ось. Штриховых на половине вида нет: внутреннюю форму уже показал разрез.';
const HM={side:'Половины поменяли местами: разрез ставят справа от вертикальной оси.',dash:'На половине вида остались штриховые линии. Отверстие уже показал разрез, их стирают.',solid:'По оси проведена сплошная основная линия. Граница половин — штрихпунктирная ось.'};
T['ig-polovina']=[
  R=>{ const P=pic(328,0); P.R=R; const G=part(R,{H:R.i(76,86),W:R.i(50,58)}), d=s=>q=>combo(q,G,84,22,s); P.cells([{d:d('ok')},{d:d('side'),miss:HM.side},{d:d('dash'),miss:HM.dash},{d:d('solid'),miss:HM.solid}],122); return {P,tap:'line',text:'Деталь симметрична. На каком чертеже половина вида и половина разреза соединены верно?',why:HALF}; },
  R=>{ const P=pic(328,0), b=R.n()<.4, G=part(R,Object.assign({H:R.i(150,170),W:R.i(92,104)},b?{blind:1}:{})), cx=164, y0=24, ym=y0+G.H, w=Math.min(...G.hole.map(h=>h[1])); halfView(P,G,cx,y0,-1); halfCut(P,G,cx,y0,1); axisV(P,cx,y0,ym); P.h=ym+20; const yh=y0+G.H*.5;
    if(w<26) return null; const W=R_(cx,y0,G.hole,-1); P.oL(b?W.concat([[cx,W[1][1]]]):W,[W[0][0]-15,y0+R.i(20,34)],'','hid');
    P.oL([[cx,y0-9],[cx,ym+9]],[cx+13,ym-20],'Это ось симметрии. Она и есть граница вида и разреза — её оставляют.','ax'); P.oL(R_(cx,y0,G.hole,1),[cx+G.hole[0][1]+16,y0+R.i(40,56)],'Это стенка отверстия в разрезе. Разрез для того и делают, чтобы она стала видимой.'); const E=G.out; P.oL([[cx-E[0][1],y0],[cx-E[1][1],y0+E[1][0]]],[cx-E[0][1]-15,yh-20],'Это видимый контур детали. Без него нет половины вида.');
    return {P,tap:'line',text:'Половина вида и половина разреза. Какую линию надо стереть?',why:'Отверстие показано в разрезе сплошной линией. Повторять его штриховой на половине вида не нужно.'}; },
  (R,S)=>{ const P=pic(328,0), k=S(['ok','side','dash','solid']), G=part(R,{H:R.i(128,146),W:R.i(84,98)}); combo(P,G,164,20,k); P.h=G.H+40; st(P,k,[['ok','Всё верно','Здесь есть ошибка. Проверь сторону разреза, границу и штриховые линии.'],['side','Разрез не с той стороны','Разрез справа от оси — это верно.'],['dash','Лишние штриховые на половине вида','Штриховых линий на половине вида здесь нет.'],['solid','Граница проведена сплошной','Граница здесь — штрихпунктирная ось, как и нужно.']]);
    return {P,tap:'text',text:'Что не так в соединении вида и разреза?',why:HALF+(k==='ok'?' Здесь всё так.':'')}; }];

/* 3. Ребро на оси: волнистая линия */
const WAVE='Если на ось попало ребро, границу ведут волнистой линией. Внутреннее ребро оставляют в разрезе — волна левее оси. Наружное оставляют на виде — волна правее.';
const SHP=[['c','c',0],['c','h',1],['c','hf',0],['c','d',1],['c','s',0],['h','c',-1],['hf','c',0],['d','c',-1],['s','c',0],['c','t',1],['s','h',1],['hf','c',0]];
const poly=(k,x,y,r)=>k==='h'?ngon(x,y,r,6,90):k==='hf'?ngon(x,y,r,6,0):k==='d'?ngon(x,y,r,4,90):k==='s'?ngon(x,y,r,4,45):k==='t'?ngon(x,y,r,3,90):null;
const shape=(P,k,x,y,r,n)=>{ const p=poly(k,x,y,r); return p?P.pl(p,'main',n,true):P.ci(x,y,r,'main',n); };
T['ig-volna']=[
  (R,S)=>{ const P=pic(328,0), e=S([0,1,-1]), [o,i]=R.pick(SHP.filter(s=>s[2]===e)), r=R.i(66,78), q=Math.round(r*R.i(42,54)/100), cy=r+18; shape(P,o,164,cy,r,'out'); shape(P,i,164,cy,q,'in'); P.ln(164-r-9,cy,164+r+9,cy,'ax').ln(164,cy-r-9,164,cy+r+9,'ax'); P.h=cy+r+18;
    st(P,e,[[0,'По оси, штрихпунктирной','На ось главного вида здесь попадает ребро. Осевая его закроет — нужна волнистая линия.'],[1,'Волнистой, левее оси',e?'Ребро на оси — наружное. Его оставляют на виде, поэтому волну сдвигают вправо.':'Ребра на оси здесь нет. Волнистая линия не нужна.'],[-1,'Волнистой, правее оси',e?'Ребро на оси — внутреннее. Его оставляют в разрезе, поэтому волну сдвигают влево.':'Ребра на оси здесь нет. Волнистая линия не нужна.']]);
    return {P,tap:'text',text:'Дан вид сверху: призма или цилиндр со сквозным отверстием. Какой линией разделить вид и разрез на главном виде?',why:e?WAVE:'На вертикальной оси вида сверху нет вершин — значит, на оси главного вида нет рёбер. Граница — обычная ось.'}; },
  (R,S)=>{ const P=pic(328,0); P.R=R; const inn=S([1,-1]), [o,i]=R.pick(SHP.filter(s=>s[2]===inn)), r=R.i(44,48), q=Math.round(r*R.i(46,54)/100), H=78, X=k=>{ const p=poly(k,0,0,1); return p?Math.max(...p.map(z=>z[0])):1; }, edges=(k)=>{ const p=poly(k,0,0,1); return p?[...new Set(p.filter(z=>z[1]>-1e-6).map(z=>Math.round(z[0]*1e4)/1e4))].filter(z=>Math.abs(z)<X(k)-.01):[]; };
    const back=(k)=>{ const p=poly(k,0,0,1); return p?[...new Set(p.filter(z=>z[1]<1e-6).map(z=>Math.round(z[0]*1e4)/1e4))].filter(z=>Math.abs(z)<X(k)-.01):[]; }, secX=k=>{ const p=poly(k,0,0,1); if(!p) return 1; let m=0; p.forEach((a,j)=>{ const b=p[(j+1)%p.length]; if((a[1]<=1e-9)!==(b[1]<=1e-9)) m=Math.max(m,a[0]+(b[0]-a[0])*(-a[1])/(b[1]-a[1])); else if(Math.abs(a[1])<1e-9) m=Math.max(m,a[0]); }); return m; };
    const d=(b)=>P2=>{ const cx=86, y0=22, ro=r*X(o), sx=q*secX(i), so=r*secX(o), at=b===1?cx-9:b===-1?cx+9:cx; P2.ha([[cx+sx,y0],[cx+so,y0],[cx+so,y0+H],[cx+sx,y0+H]]); P2.box(cx-ro,y0,cx+so,y0+H,'main'); P2.ln(cx+sx,y0,cx+sx,y0+H,'main'); edges(o).forEach(e=>{ const x=cx+e*r; if(x<at-1) P2.ln(x,y0,x,y0+H,'main'); }); back(i).forEach(e=>{ const x=cx+e*q; if(x>at+1&&x<cx+sx-1) P2.ln(x,y0,x,y0+H,'main',Math.abs(e)<1e-3?'edge':null); }); edges(o).forEach(e=>{ if(Math.abs(e)<1e-3&&b===-1) P2.ln(cx,y0,cx,y0+H,'main','edge'); }); if(b) P2.wv(at,y0,y0+H); axisV(P2,cx,y0,y0+H); };
    const given=P2=>{ const cy=61; shape(P2,o,79,cy,r,'out'); shape(P2,i,79,cy,q,'in'); P2.ln(79-r-8,cy,79+r+8,cy,'ax').ln(79,cy-r-8,79,cy+r+8,'ax'); };
    P.cells([{d:d(inn)},{d:d(0),miss:'Граница по оси — и ребро, которое на ней стоит, пропало. Нужна волнистая линия рядом с осью.'},{d:d(-inn),miss:inn===1?'Волну сдвинули вправо, и внутреннее ребро пропало из разреза.':'Волну сдвинули влево, и наружное ребро пропало с вида.'}],122,given);
    return {P,tap:'line',text:'Слева вверху — вид сверху. На каком главном виде граница вида и разреза верная?',why:WAVE}; }];

/* 4. Штриховка */
const HATCH='Штрихуют только материал, по которому прошла плоскость. Отверстие — пустота, его не штрихуют.';
const ribPic=(P,G,x,y,m,k)=>{ const X=v=>m>0?x+v:x+G.w-v, pt=(a,b)=>[X(a),y+b], B=[pt(0,0),pt(G.t,0),pt(G.t,G.h-G.b),pt(G.w,G.h-G.b),pt(G.w,G.h),pt(0,G.h)], Q=[pt(G.t,G.r),pt(G.t+G.l,G.h-G.b),pt(G.t,G.h-G.b)], A=[pt(0,0),pt(G.t,0),pt(G.t,G.r),pt(G.t+G.l,G.h-G.b),pt(G.w,G.h-G.b),pt(G.w,G.h),pt(0,G.h)];
  if(k==='all') P.ha(A); else { if(k!=='only') P.ha(B,{n:'body'}); if(k==='rib'||k==='only') P.ha(Q,{n:'rib',dir:1}); } P.pl(A,'main',null,true); if(k!=='all') P.pl([pt(G.t,G.r),pt(G.t,G.h-G.b),pt(G.t+G.l,G.h-G.b)],'main','ribl'); return P; };
T['ig-shtrih']=[
  R=>{ const P=pic(328,0), W=R.i(132,142), cx=164, y0=18, H=R.i(70,84), r=R.i(20,26), r2=R.i(11,14), d=Math.round((W+r)/2), yt=y0+H+28+46, D=46; const hs=[[-d,r2],[0,r],[d,r2]], hit=R.pick([0,1,2]);
    const ed=[-W]; hs.forEach(([x,q])=>ed.push(x-q,x+q)); ed.push(W); const M=[]; for(let i=0;i<ed.length;i+=2) M.push([[cx+ed[i],y0],[cx+ed[i+1],y0],[cx+ed[i+1],y0+H],[cx+ed[i],y0+H]]); const z=hs[hit]; M.push([[cx+z[0]-z[1],y0],[cx+z[0]+z[1],y0],[cx+z[0]+z[1],y0+H],[cx+z[0]-z[1],y0+H]]); M.forEach(g=>P.ha(g));
    P.box(cx-W,y0,cx+W,y0+H,'main'); hs.forEach(([x,q])=>{ P.ln(cx+x-q,y0,cx+x-q,y0+H,'main').ln(cx+x+q,y0,cx+x+q,y0+H,'main'); axisV(P,cx+x,y0,y0+H); }); P.box(cx-W,yt-D,cx+W,yt+D,'main','T').ln(cx-W-8,yt,cx+W+8,yt,'ax'); hs.forEach(([x,q],i)=>P.hole(cx+x,yt,q,'h'+i)); P.h=yt+D+12;
    const c=[z[0],...R.mix([(ed[0]+ed[1])/2,(ed[2]+ed[3])/2,(ed[4]+ed[5])/2,(ed[6]+ed[7])/2]).slice(0,3)]; c.forEach((x,i)=>{ const y=y0+H*.5; P.oP([cx+x,y+10],[cx+x,y-12],i?'Здесь материал: на виде сверху в этом месте нет отверстия. Штриховка нужна.':''); });
    return {P,tap:'point',text:'Под разрезом — вид сверху. В каком месте штриховку надо стереть?',why:HATCH+' Отверстия видно на виде сверху.'}; },
  (R,S)=>{ const k=S(['ok','dir','step','hole']), P=pic(328,0), H=R.i(104,122), G=part(R,{kind:R.pick(['flange','box']),H,W:R.i(58,64)}), G2=Object.assign({},G,{out:G.out.map(([y,w])=>[y,Math.round(w*.92)])}), y0=18, a=82, b=246; full(P,G,a,y0,{fill:k==='hole'}); full(P,G2,b,y0,{dir:k==='dir'?-1:1,step:k==='step'?12:7}); P.h=y0+H+18;
    st(P,k,[['ok','Всё верно','Здесь есть ошибка. Сравни наклон и шаг линий, посмотри на отверстия.'],['dir','Наклон линий разный','Наклон на обоих разрезах одинаковый.'],['step','Расстояние между линиями разное','Шаг линий на обоих разрезах одинаковый.'],['hole','Заштриховано отверстие','Отверстия пустые, как и должно быть.']]);
    return {P,tap:'text',text:'Два разреза одной детали. Что не так со штриховкой?',why:'На всех разрезах одной детали наклон и шаг одинаковые, а отверстия не штрихуют.'+({ok:' Здесь всё так.',dir:' Здесь наклон разный.',step:' Здесь шаг разный.',hole:' Здесь отверстие заштриховали.'})[k]}; },
  R=>{ const P=pic(328,0); P.R=R; const G={w:R.i(108,118),h:R.i(82,90),t:R.i(20,26),b:R.i(18,24),r:R.i(8,18)}; G.l=Math.min(G.w-G.t-12,R.i(54,70)); const m=R.sign(), d=k=>q=>ribPic(q,G,(158-G.w)/2+8,20,m,k);
    P.cells([{d:d('ok')},{d:d('all'),miss:'Здесь ребро слилось с деталью: его заштриховали и не отделили линией. Ребро, разрезанное вдоль, не штрихуют.'},{d:d('rib'),miss:'Ребро заштриховано. Разрезанное вдоль, оно остаётся без штриховки.'},{d:d('only'),miss:'Всё наоборот: штрихуют стенку и основание, а не ребро.'}],122);
    return {P,tap:'line',text:'Секущая плоскость прошла вдоль тонкого ребра жёсткости. Какой разрез верный?',why:'Тонкое ребро жёсткости, разрезанное вдоль, не штрихуют (ГОСТ 2.305). Его отделяют от детали сплошной основной линией.'}; }];

/* 5. Ступенчатый разрез */
const STEP='Ступенчатый разрез ведут через оси всех отверстий, а ступеньку под прямым углом. На самом разрезе места перехода не показывают.';
/* след: концы, углы; o.corner — штрихи на перегибах */
function trace(P,pts,o){ o=o||{}; const a=pts[0], b=pts[pts.length-1]; if(o.line) P.pl(pts,o.line,'trace'); if(o.corner) for(let i=1;i<pts.length-1;i++){ const u=(p,q)=>{ const l=Math.hypot(q[0]-p[0],q[1]-p[1]); return [p[0]+(q[0]-p[0])/l*8,p[1]+(q[1]-p[1])/l*8]; }; P.pl([u(pts[i],pts[i-1]),pts[i],u(pts[i],pts[i+1])],'cut','bend'); }
  if(o.ends!==0){ P.mark(a[0],a[1],-1,{dir:-1,len:o.len}); P.mark(b[0],b[1],1,{dir:-1,len:o.len}); } return P; }
T['ig-stupen']=[
  R=>{ const P=pic(328,0), x0=52, x1=276, y0=26, D=R.i(124,140), ym=y0+D/2, e=Math.round(D/2-R.i(25,29)), X=[x0+30,x0+84,x0+140,x0+194].map(x=>x+R.i(-5,5)), s=R.sign(), ya=ym+s*e, yb=ym-s*(e-R.i(0,6)), cut=R.i(1,2), rr=()=>R.i(10,14);
    /* отверстия: первые cut — на ya, остальные на yb; одно сдвинуто с линии */
    const H=X.map((x,i)=>[x,i<cut+1?ya:yb,rr()]), k=R.i(0,3); H[k][1]=ym+(H[k][1]===ya?-s:s)*Math.round(e*R.i(10,40)/100); const xb=Math.round((X[cut]+X[cut+1])/2); if(Math.abs(H[k][1]-(k<cut+1?ya:yb))<32) return null;
    P.box(x0,y0,x1,y0+D,'main','T'); H.forEach((h,i)=>P.hole(h[0],h[1],h[2],'h'+i)); trace(P,[[x0-7,ya],[xb,ya],[xb,yb],[x1+7,yb]],{line:'ax',corner:1}); P.h=y0+D+22;
    H.forEach((h,i)=>{ const u=h[1]>ym?-1:1; P.oP([h[0],h[1]],[h[0],h[1]+u*(h[2]+17)],i===k?'':'Плоскость проходит через центр этого отверстия — на разрезе оно видно целиком.'); });
    return {P,tap:'point',text:'Вид сверху и след разреза А–А. Какое отверстие разрез не покажет?',why:'Секущая плоскость идёт мимо него. '+STEP}; },
  R=>{ const P=pic(328,0), x0=36, x1=291, y0=18, H=R.i(76,88), a=R.i(92,104), b=R.i(222,236), ra=R.i(17,21), rb=R.i(24,28), rc=R.i(11,14), ys=y0+Math.round(H*R.i(40,56)/100), xs=R.i(156,166), yt=y0+H+34, D=R.i(96,106), ya=yt+ra+9, yb=yt+D-rb-9;
    const B=y0+H; [[[x0,y0],[a-ra,y0],[a-ra,B],[x0,B]],[[a+ra,y0],[b-rb,y0],[b-rb,ys],[b-rc,ys],[b-rc,B],[a+ra,B]],[[b+rb,y0],[x1,y0],[x1,B],[b+rc,B],[b+rc,ys],[b+rb,ys]]].forEach(g=>P.ha(g)); P.ln(x0,y0,x1,y0,'main').ln(x0,B,x1,B,'main').ln(x1,y0,x1,B,'main').ln(a+ra,y0,a+ra,B,'main').pl([[b+rb,y0],[b+rb,ys],[b+rc,ys],[b+rc,B]],'main').pl([[b-rb,y0],[b-rb,ys],[b-rc,ys],[b-rc,B]],'main'); axisV(P,a,y0,B); axisV(P,b,y0,B);
    P.box(x0,yt,x1,yt+D,'main','T'); P.hole(a,ya,ra); P.hole(b,yb,rb); P.ci(b,yb,rc,'main'); P.mark(x0-4,ya,-1,{dir:-1,len:14,l:''}); P.mark(x1+4,yb,1,{dir:-1,len:14,l:''}); P.pl([[xs-8,ya],[xs,ya],[xs,ya+8]],'cut','bend').pl([[xs,yb-8],[xs,yb],[xs+8,yb]],'cut','bend').tx(x0-26,ya+17,'А',{fs:16}).tx(x1+26,yb+17,'А',{fs:16}); P.h=yt+D+12;
    P.oL([[xs,y0],[xs,B]],[xs,y0+H*.5+R.i(-12,12)],''); P.oL([[a-ra,y0],[a-ra,B]],[a-ra-15,y0+H*.5],'Это стенка отверстия. Она в разрезе видна.'); P.oL([[x0,y0],[x0,B]],[x0-16,y0+H*.5],'Это край детали, он нужен.'); P.oL([[b-rc,ys],[b+rc,ys]],[b,ys+16],'Это уступ отверстия за секущей плоскостью. Он виден, его проводят.');
    return {P,tap:'line',text:'Ступенчатый разрез А–А и вид сверху. Какая линия на разрезе лишняя?',why:'Там плоскость делает ступеньку. Это не край детали, поэтому на разрезе линии нет. Переход показывают только штрихами на виде сверху.'}; },
  R=>{ const P=pic(328,0); P.R=R; const s=R.sign(), x0=40, x1=118, y0=26, D=78, ya=y0+(s>0?22:56), yb=y0+(s>0?56:22), a=x0+R.i(18,22), b=x1-R.i(18,22), xs=(a+b)/2, r=R.i(7,9);
    const d=k=>q=>{ q.box(x0,y0,x1,y0+D,'main'); q.hole(a,ya,r); q.hole(b,yb,r); const L=k==='slant'?[[x0-4,ya],[a+r+4,ya],[b-r-4,yb],[x1+4,yb]]:[[x0-4,ya],[xs,ya],[xs,yb],[x1+4,yb]]; trace(q,L,{line:k==='main'?'main':null,corner:k!=='nob',len:15}); };
    P.cells([{d:d('ok')},{d:d('nob'),miss:'Не видно, где плоскость делает ступеньку. На перегибах ставят короткие утолщённые штрихи.'},{d:d('slant'),miss:'Ступенька наклонная. В ступенчатом разрезе переход — под прямым углом.'},{d:d('main'),miss:'След проведён сплошной линией через всю деталь. Нужна разомкнутая: штрихи на концах и на перегибах.'}],126);
    return {P,tap:'line',text:'Вид сверху. Где ступенчатый разрез А–А обозначен верно?',why:'Разомкнутая линия: утолщённые штрихи на концах и на перегибах, стрелки и буквы. Переход — под прямым углом.'}; }];

/* 6. Обозначение разреза */
const MARK='Горизонтальный разрез отмечают на главном виде: штрихи снаружи контура, стрелки по взгляду, буквы. Над разрезом — та же надпись «А–А».';
/* главный вид с прямоугольным вырезом и след разреза */
function winFront(P,cx,y0,W,H,w,h1,h2){ return P.box(cx-W,y0,cx+W,y0+H,'main').box(cx-w,y0+h1,cx+w,y0+h2,'main').ln(cx,y0-8,cx,y0+H+8,'ax'); }
T['ig-oboznach']=[
  (R,S)=>{ const k=S(['ok','title','arr','let']), P=pic(328,0), cx=164, W=R.i(56,66), H=R.i(86,98), y0=14, h1=Math.round(H*.28), h2=Math.round(H*.74), w=R.i(20,28), yc=y0+(h1+h2)/2, yt=y0+H+38, D=R.i(76,88); winFront(P,cx,y0,W,H,w,h1,h2); [-1,1].forEach(s=>P.mark(cx+s*(W+12),yc,s,{dir:k==='arr'?0:1,l:k==='let'?'':'А'}));
    [[cx-W,cx-w],[cx+w,cx+W]].forEach(([a,b])=>{ P.ha([[a,yt],[b,yt],[b,yt+D],[a,yt+D]]); P.ln(a,yt,a,yt+D,'main').ln(b,yt,b,yt+D,'main'); }); P.ln(cx-W,yt,cx+W,yt,'main').ln(cx-W,yt+D,cx+W,yt+D,'main').ln(cx,yt-6,cx,yt+D+8,'ax').ln(cx-W-8,yt+D/2,cx+W+8,yt+D/2,'ax'); if(k!=='title') P.tx(cx,yt-17,'А–А',{fs:17}); P.h=yt+D+12;
    st(P,k,[['ok','Ничего, всё на месте','Посмотри ещё раз: штрихи, стрелки, буквы, надпись над разрезом. Чего-то нет.'],['title','Надписи «А–А» над разрезом','Надпись над разрезом есть.'],['arr','Стрелок взгляда','Стрелки у штрихов есть.'],['let','Букв у штрихов','Буквы у штрихов есть.']]);
    return {P,tap:'text',text:'Сверху главный вид, под ним горизонтальный разрез. Чего не хватает в обозначении?',why:MARK+(k==='ok'?' Здесь есть всё.':'')}; },
  (R,S)=>{ const k=S(['sym','off','asym']), P=pic(328,0), x0=54, x1=274, y0=14, H=R.i(58,70), yt=y0+H+40, D=R.i(100,112), ym=yt+D/2, r=R.i(15,19), cx=164, off=R.sign()*R.i(22,27), yp=k==='off'?ym+off:ym, hy=yp;
    [[x0,cx-r],[cx+r,x1]].forEach(([a,b])=>P.ha([[a,y0],[b,y0],[b,y0+H],[a,y0+H]])); P.box(x0,y0,x1,y0+H,'main').ln(cx-r,y0,cx-r,y0+H,'main').ln(cx+r,y0,cx+r,y0+H,'main'); axisV(P,cx,y0,y0+H);
    if(k==='asym'){ const c=R.i(26,34); P.pl([[x0,yt],[x1,yt],[x1,yt+D-c],[x1-c*1.5,yt+D],[x0,yt+D]],'main','T',true); } else P.box(x0,yt,x1,yt+D,'main','T'); P.ln(x0-10,ym,x1+10,ym,'ax','sym'); P.hole(cx,hy,r,'h'); if(k==='off') P.hole(cx-64,ym,9).hole(cx+64,ym,9); P.ln(x0-26,yp,x1+26,yp,'red','plane'); P.h=yt+D+14;
    st(P,k,[['sym','Можно: плоскость разреза — плоскость симметрии',k==='off'?'Плоскость сдвинута с оси симметрии. Без обозначения непонятно, где резали.':'Посмотри на вид сверху: передняя и задняя половины разные. Плоскости симметрии здесь нет.'],['off','Нельзя: плоскость прошла не по оси',k==='sym'?'Красная линия идёт точно по оси симметрии.':'Плоскость идёт посередине. Но сама деталь спереди и сзади разная.'],['asym','Нельзя: деталь не симметрична',k==='sym'?'Передняя и задняя половины детали одинаковые.':'Деталь симметрична. Дело в том, где прошла плоскость.']]);
    return {P,tap:'text',text:'Красным показано, где прошла плоскость разреза. Можно ли этот разрез не обозначать?',why:'Разрез не обозначают, только если плоскость совпала с плоскостью симметрии детали, а сам он стоит на месте вида. Иначе нужны штрихи, стрелки и буквы.'}; },
  R=>{ const P=pic(328,0); P.R=R; const W=R.i(28,34), H=R.i(74,82), w=R.i(10,14), h1=Math.round(H*.28), h2=Math.round(H*.74), cx=80, y0=24, yc=y0+(h1+h2)/2; const d=k=>q=>{ winFront(q,cx,y0,W,H,w,h1,h2); if(k==='thin'){ q.ln(cx-W-20,yc,cx+W+20,yc,'thin','trace'); q.tx(cx-W-28,yc-10,'А',{fs:16}).tx(cx+W+28,yc-10,'А',{fs:16}); return; } [-1,1].forEach(s=>q.mark(cx+s*(W+7),yc,s,{dir:k==='up'?-1:k==='no'?0:1,len:17})); };
    P.cells([{d:d('ok')},{d:d('up'),miss:'Стрелки смотрят вверх. Горизонтальный разрез стоит на месте вида сверху — значит, смотрим сверху вниз.'},{d:d('thin'),miss:'Плоскость показана тонкой линией через весь вид. Нужны два утолщённых штриха снаружи контура.'},{d:d('no'),miss:'Нет стрелок: непонятно, в какую сторону смотрим.'}],122);
    return {P,tap:'line',text:'Главный вид. Где верно отмечен горизонтальный разрез А–А, который стоит на месте вида сверху?',why:MARK}; }];

/* 7. Что видно за секущей плоскостью */
const BEH='На разрезе есть и то, что попало в плоскость, и то, что видно за ней. Края и уступы отверстия за плоскостью видны — их проводят сплошной основной.';
T['ig-za-plosk']=[
  R=>{ const P=pic(328,0); P.R=R; const G=part(R,{kind:R.pick(['box','flange']),H:R.i(78,86),W:R.i(52,60),step:1}), d=o=>q=>full(q,G,84,20,o); P.cells([{d:d({})},{d:d({skip:['step']}),miss:'Нет линии уступа. Там, где отверстие меняет диаметр, за плоскостью видно кромку.'},{d:d({skip:['top','bot']}),miss:'Отверстие сверху и снизу «открыто»: нет линий его краёв за плоскостью.'},{d:d({c:{step:'hid'}}),miss:'Уступ проведён штриховой. В разрезе он открыт и виден — нужна сплошная основная.'}],122);
    return {P,tap:'line',text:'Ступенчатое отверстие в разрезе. Какой чертёж верный?',why:BEH}; },
  (R,S)=>{ const k=S(['sec','cut','view']), P=pic(328,0), W=R.i(88,100), cx=164, t=R.i(34,42), u=R.i(44,56), m=R.sign(), y0=18+u, B=y0+t, g=R.i(13,18), gd=Math.round(t*.5), gx=cx-m*R.i(44,56), b1=cx+m*R.i(4,12), b2=cx+m*(W-R.i(12,20)), yt=B+30, D=R.i(78,88), ym=yt+D*R.i(44,50)/100, yp=yt+D*R.i(70,76)/100;
    const top=[[cx-W,y0],[gx-g,y0],[gx-g,y0+gd],[gx+g,y0+gd],[gx+g,y0],[cx+W,y0]], A=top.concat([[cx+W,B],[cx-W,B]]); if(k!=='view') P.ha(A); P.pl(A,'main','body',true); if(k!=='sec') P.pl([[b1,y0],[b1,y0-u],[b2,y0-u],[b2,y0]],'main','behind');
    P.box(cx-W,yt,cx+W,yt+D,'main','T').ln(gx-g,yt,gx-g,yt+D,'main').ln(gx+g,yt,gx+g,yt+D,'main').pl([[b1,yt],[b1,ym],[b2,ym],[b2,yt]],'main').ln(cx-W-20,yp,cx+W+20,yp,'red','plane'); P.h=yt+D+12;
    st(P,k,[['cut','Разрез',k==='sec'?'За плоскостью стоит выступ, он есть на виде сверху. На разрезе его бы показали, а здесь его нет. Это сечение.':'Здесь нет штриховки. Деталь не разрезана.'],['sec','Сечение',k==='cut'?'Кроме заштрихованного виден выступ за плоскостью. У сечения его нет.':'Здесь нет штриховки. Деталь не разрезана.'],['view','Вид','На чертеже есть штриховка — значит, деталь мысленно разрезали.']]);
    return {P,tap:'text',text:'На виде сверху красным показана секущая плоскость. Что за изображение над ним?',why:'Сечение — только то, что попало в плоскость. Разрез — ещё и то, что видно за ней. На виде деталь целая, штриховки нет.'}; },
  R=>{ const P=pic(328,0), G=part(R,{kind:'box',H:R.i(132,148),W:R.i(92,104),step:1}), cx=164, y0=18, a=G.hole[0][1], b=G.hole[3][1], yb=y0+G.H; if(b<22||G.H-G.ys<58||G.ys<50) return null; full(P,G,cx,y0,{skip:['step']}); const ys=y0+G.ys, yl=Math.round((ys+yb)/2)+R.i(-5,8), yu=Math.round((y0+ys)/2)+R.i(-8,5); P.h=yb+18;
    P.oL([[cx-a,ys],[cx+a,ys]],[cx+a/2,ys-14],''); P.oL([[cx-b,yl],[cx+b,yl]],[cx+b/2+1,yl+15],'Здесь отверстие не меняется. Линии взяться неоткуда.'); P.oL([[cx-a,yu],[cx+a,yu]],[cx-a/2,yu+(yu-y0>34?-14:15)],'Здесь диаметр отверстия тот же, кромки нет.'); P.oL([[cx+a,ys],[cx+G.W,ys]],[cx+(a+G.W)/2,ys+15],'Это сплошной материал: его разрезали и заштриховали, линий внутри нет.');
    return {P,tap:'line',text:'Полный разрез детали со ступенчатым отверстием. Какой линии не хватает?',why:BEH+' Здесь забыли кромку уступа.'}; }];

/* 8. Размеры */
T['ig-razmery']=[
  R=>{ const P=pic(328,0), W=R.i(66,76), H=R.i(70,82), cx=158, y0=52, r=R.i(18,24), yt=y0+H+56, D=R.i(68,78), B=y0+H; P.box(cx-W,y0,cx+W,B,'main').ln(cx-r,y0,cx-r,B,'hid','dash').ln(cx+r,y0,cx+r,B,'hid','dash'); axisV(P,cx,y0,B); P.box(cx-W,yt,cx+W,yt+D,'main').hole(cx,yt+D/2,r,'h'); P.h=yt+D+14;
    const u=R.pick([1,1.25]), n=v=>String(Math.round(v*u)); P.dH(cx-r,cx+r,y0-20,y0,'Ø'+n(r),'dhid').dH(cx-W,cx+W,B+26,B,n(W*2/2),'dw').dV(y0,B,cx+W+32,cx+W,n(H/2*1),'dh').dV(yt,yt+D,cx+W+32,cx+W,n(D/2),'dd');
    P.oL([[cx-r,y0-20],[cx+r,y0-20]],[cx+r+20,y0-20],'','thin'); P.oL([[cx-W,B+26],[cx+W,B+26]],[cx-W-18,B+26],'Длина детали: её выносные линии идут от видимого контура. Всё верно.','thin'); P.oL([[cx+W+32,y0],[cx+W+32,B]],[cx+W+50,y0+H/2],'Высота детали: размер от видимого контура. Всё верно.','thin'); P.oL([[cx+W+32,yt],[cx+W+32,yt+D]],[cx+W+50,yt+D/2],'Глубина детали: её и ставят на виде сверху. Всё верно.','thin');
    return {P,tap:'line',text:'Главный вид и вид сверху. Какой размер стоит не на месте?',why:'Размер проведён к штриховым линиям. На невидимый контур размеры не ставят. Диаметр отверстия показывают там, где оно окружность, или в разрезе.'}; },
  R=>{ const P=pic(328,0), r=R.i(44,50), H=R.i(104,118), a=86, b=238, y0=44, w=Math.round(r*R.i(50,62)/100), c=Math.sqrt(r*r-w*w), h=R.i(40,50), B=y0+H, yh=y0+h; P.pl([[a-r,y0],[a-w,y0],[a-w,yh],[a+w,yh],[a+w,y0],[a+r,y0],[a+r,B],[a-r,B]],'main','F',true); axisV(P,a,y0,B);
    P.pl([[b-c,y0],[b+c,y0],[b+c,yh],[b+r,yh],[b+r,B],[b-r,B],[b-r,yh],[b-c,yh]],'main','L',true).ln(b-c,yh,b+c,yh,'hid'); axisV(P,b,y0,B); const n=v=>String(Math.round(v)); P.h=B+44;
    P.dH(a-w,a+w,y0-22,y0,n(w),'dw').dH(a-r,a+r,B+26,B,'Ø'+n(r),'dd').dV(y0,yh,a+r+28,a+r,n(h/2),'dhh').dH(b-c,b+c,y0-22,y0,n(c),'dc').dV(y0,B,b+r+26,b+c,n(H/2),'dH'); if(b-r-(a+r+28)<12) return null;
    P.oL([[b-c,y0-22],[b+c,y0-22]],[b-c-16,y0-22],'','thin'); P.oL([[a-w,y0-22],[a+w,y0-22]],[a-w-18,y0-22],'Ширина паза нужна: по ней его режут.','thin'); P.oL([[a-r,B+26],[a+r,B+26]],[a-r-15<12?12:a-r-15,B+26],'Диаметр цилиндра нужен: с него начинают деталь.','thin'); P.oL([[a+r+28,y0],[a+r+28,yh]],[a+r+28,yh+17],'Глубина паза нужна: без неё не знать, докуда резать.','thin');
    return {P,tap:'line',text:'Цилиндр с пазом: главный вид и вид слева. Какой размер лишний?',why:'Эту ширину никто не отмеряет: она получается сама, когда в цилиндре прорезали паз. Ставят размеры плоскостей выреза, а не линий, которые вышли.'}; },
  R=>{ const P=pic(328,0); P.R=R; const G=part(R,{kind:'box',H:R.i(56,62),W:R.i(50,56)}), cx=84, y0=24, r=R.i(18,21), v=R.i(8,15)*4, d=t=>q=>{ full(q,Object.assign({},G,{hole:[[0,r],[G.H,r]]}),cx,y0); q.dH(cx-r,cx+r,y0+G.H+24,y0+G.H,t,'dim'); };
    P.cells([{d:d('Ø'+v)},{d:d(String(v)),miss:'Без знака Ø непонятно, что отверстие круглое: так подписывают ширину паза.'},{d:d('R'+v/2),miss:'R — радиус дуги. Полное отверстие задают диаметром.'},{d:d('□'+v),miss:'□ — знак квадрата. Отверстие круглое.'}],120);
    return {P,tap:'line',text:'Круглое сквозное отверстие в разрезе. Где размер подписан верно?',why:'Круглое отверстие задают диаметром, перед числом ставят знак Ø. Тогда форма понятна даже без вида сверху.'}; }];

/* 9. Типы линий */
const LINE='Видимое — сплошная основная, невидимое — штриховая, оси — тонкая штрихпунктирная, граница вида и разреза у ребра — тонкая волнистая.';
T['ig-linii']=[
  (R,S)=>{ const k=S(['hid','axis','edge','ledge']), P=pic(328,0), W=R.i(70,82), W1=W-R.i(20,26), H=R.i(96,110), h1=Math.round(H*R.i(44,54)/100), r=R.i(16,20), cx=164, y0=20, B=y0+H, yt=B+26+W*.62, D=W*.62; if(W1-r<20) return null;
    P.pl([[cx-W1,y0],[cx+W1,y0],[cx+W1,y0+h1]],'main').pl([[cx+W,y0+h1],[cx+W,B],[cx-W,B],[cx-W,y0+h1]],'main').ln(cx+r,y0,cx+r,B,'hid'); P.box(cx-W,yt-D,cx+W,yt+D,'main').ln(cx-W1,yt-D,cx-W1,yt+D,'main').ln(cx+W1,yt-D,cx+W1,yt+D,'main').hole(cx,yt,r,'h'); P.h=yt+D+12;
    const m='Эта линия проведена верно: ', bad=(c,right,wrong)=>k===c?wrong:right; P.oL([[cx-r,y0],[cx-r,B]],[cx-r-15,B-20],k==='hid'?'':m+'отверстие внутри, с главного вида не видно — штриховая.',bad('hid','hid','main')); P.oL([[cx,y0-9],[cx,B+9]],[cx+(r>18?0:0),y0+h1*.5],k==='axis'?'':m+'это ось — штрихпунктирная.',bad('axis','ax',R.pick(['main','hid']))); P.oL([[cx-W1,y0],[cx-W1,y0+h1]],[cx-W1-15,y0+h1*.5],k==='edge'?'':m+'это видимый край — сплошная основная.',bad('edge','main','hid')); P.oL([[cx-W,y0+h1],[cx+W,y0+h1]],[cx+W1-2,y0+h1+15],k==='ledge'?'':m+'уступ виден спереди — сплошная основная.',bad('ledge','main','hid'));
    return {P,tap:'line',text:'Главный вид без разреза, под ним вид сверху. Какая линия проведена не тем типом?',why:LINE}; },
  (R,S)=>{ const k=S(['main','hid','ax','wav']), P=pic(328,0), cx=164, y0=18; let w='';
    if(k==='wav'){ const H=R.i(120,136), r=R.i(50,58), q=Math.round(r*.56), x=cx-10; P.ha([[cx+q*.87,y0],[cx+r,y0],[cx+r,y0+H],[cx+q*.87,y0+H]]); P.box(cx-r,y0,cx+r,y0+H,'main').ln(cx+q*.87,y0,cx+q*.87,y0+H,'main').ln(cx,y0,cx,y0+H,'main','edge').ln(x,y0,x,y0+H,'red','q'); axisV(P,cx,y0,y0+H); P.h=y0+H+20; w='Это граница вида и разреза, а на ось попало ребро.'; }
    else { const H=R.i(92,106), W=R.i(72,84), r=R.i(18,24), h1=Math.round(H*.45), B=y0+H, D=36, yt=B+24+D; const hit=R.pick(k==='main'?['side','ledge']:['x']); P.box(cx-W,y0,cx+W,B,'main').ln(cx-W,y0+h1,cx+W,y0+h1,'main'); if(k!=='hid') P.ln(cx-r,y0,cx-r,B,'hid'); P.ln(cx+r,y0,cx+r,B,'hid'); if(k!=='ax') axisV(P,cx,y0,B);
      P.box(cx-W,yt-D,cx+W,yt+D,'main').ln(cx-W,yt+D*.45,cx+W,yt+D*.45,'main').hole(cx,yt-D*.28,r*.9>D*.6?D*.6:r*.9,'h'); P.h=yt+D+12; if(k==='hid') P.ln(cx-r,y0,cx-r,B,'red','q'); else if(k==='ax') P.ln(cx,y0-9,cx,B+9,'red','q'); else if(hit==='side') P.ln(cx-W,y0,cx-W,B,'red','q'); else P.ln(cx-W,y0+h1,cx+W,y0+h1,'red','q'); w=k==='hid'?'Это стенка отверстия внутри детали: спереди её не видно.':k==='ax'?'Это ось отверстия.':'Это видимый край детали.'; }
    const N={main:'Сплошной основной',hid:'Штриховой',ax:'Штрихпунктирной тонкой',wav:'Волнистой тонкой'}, M={main:'Сплошной основной обводят то, что видно снаружи или открыл разрез.',hid:'Штриховой проводят невидимый контур.',ax:'Штрихпунктирной проводят оси.',wav:'Волнистой отделяют вид от разреза, когда на ось попало ребро.'}; ['main','hid','ax','wav'].forEach(x=>P.oT(N[x],x===k?'':M[x]+' Здесь не тот случай.'));
    return {P,tap:'text',text:k==='wav'?'Половина вида и половина разреза. Какой линией провести красную?':'Главный вид без разреза и вид сверху. Какой линией провести красную?',why:w+' '+LINE}; }];

/* 10. Линия выреза на поверхности */
const KON={line:['Две прямые','Прямые получаются, только если плоскость прошла через вершину.'],circ:['Окружность','Окружность получается, только если плоскость перпендикулярна оси.'],ell:['Эллипс','Эллипс получается, если плоскость наклонна и пересекает обе крайние образующие.'],par:['Парабола','Парабола получается, если плоскость параллельна одной образующей.'],hyp:['Гипербола','Гипербола получается, если плоскость параллельна оси и не проходит через вершину.']};
T['ig-vyrez']=[
  (R,S)=>{ const k=S(['line','circ','ell','par','hyp']), P=pic(328,0), B=R.i(66,80), H=R.i(138,156), cx=164, y0=18, yb=y0+H, s=R.sign(), gen=y=>B*(y-y0)/H; P.pl([[cx,y0],[cx+B,yb],[cx-B,yb]],'main','cone',true); axisV(P,cx,y0,yb); let a,b; const ext=(p,q,e)=>{ const l=Math.hypot(q[0]-p[0],q[1]-p[1]); return [[p[0]-(q[0]-p[0])/l*e,p[1]-(q[1]-p[1])/l*e],[q[0]+(q[0]-p[0])/l*e,q[1]+(q[1]-p[1])/l*e]]; };
    if(k==='line'){ a=[cx,y0]; b=[cx+s*B*R.i(25,60)/100,yb]; } else if(k==='circ'){ const y=y0+H*R.i(40,70)/100; a=[cx-gen(y),y]; b=[cx+gen(y),y]; } else if(k==='ell'){ const y1=y0+H*R.i(32,42)/100, y2=y0+H*R.i(70,88)/100; a=[cx-s*gen(y1),y1]; b=[cx+s*gen(y2),y2]; if(Math.abs((y2-y1)/(b[0]-a[0]))>H/B*.55) return null; } else if(k==='par'){ const y=y0+H*R.i(30,46)/100; a=[cx-s*gen(y),y]; b=[a[0]+s*(yb-y)*B/H,yb]; } else { const x=s*B*R.i(24,46)/100; a=[cx+x,y0+Math.abs(x)*H/B]; b=[cx+x,yb]; }
    const [p,q]=ext(a,b,14); P.ln(p[0],p[1],q[0],q[1],'red','plane'); P.h=yb+20; const o=R.mix(Object.keys(KON).filter(x=>x!==k)).slice(0,3).concat(k); ['line','circ','ell','par','hyp'].filter(x=>o.includes(x)).forEach(x=>P.oT(KON[x][0],x===k?'':KON[x][1]));
    return {P,tap:'text',text:'Плоскость выреза (красная) режет конус. По какой линии?',why:KON[k][1]+' Сначала смотрят, как плоскость стоит к оси и к вершине, потом строят линию по точкам.'}; },
  R=>{ const P=pic(328,0), B=R.i(66,74), H=R.i(100,114), cx=164, y0=16, yb=y0+H, yt=yb+22+B, t=R.i(56,68)/100, r=B*t, dx=R.sign()*r*R.i(20,44)/100, y=y0+H*t, x=cx+dx, good=Math.sqrt(r*r-dx*dx), base=Math.sqrt(B*B-dx*dx); P.pl([[cx,y0],[cx+B,yb],[cx-B,yb]],'main','cone',true).ln(x,y,x,yt+B+5,'link'); axisV(P,cx,y0,yb); P.ci(cx,yt,B,'main','base').ln(cx-B-9,yt,cx+B+9,yt,'ax').ln(cx,yt-B-7,cx,yt+B+7,'ax');
    P.ln(x-4,y-4,x+4,y+4,'red').ln(x-4,y+4,x+4,y-4,'red','K').tx(x+(dx>0?-1:1)*14,y-11,'K″',{fs:16,c:'#b02a26'}); P.h=yt+B+16; const sd=dx>0?1:-1, mid=good*.5; if(base-good<20||good-mid<20) return null;
    P.oP([x,yt+good],[x+sd*19,yt+good-2],''); P.oP([x,yt+base],[x-sd*19,yt+base+3],'Это точка основания конуса. А K выше: на её уровне окружность меньше.'); P.oP([x,yt],[x+sd*19,yt-13],'Эта точка — на крайней образующей, по контуру конуса. K″ внутри контура, значит, K ближе к нам.'); P.oP([x,yt+mid],[x-sd*19,yt+mid+1],'Линия связи верная, но радиус не тот. Радиус параллели — от оси до контура на уровне K″.');
    return {P,tap:'point',text:'Точка K — на передней стороне конуса. Дана K″. Где она на виде сверху?',why:'Через K проводят параллель — окружность на её уровне. Радиус — на главном виде от оси до контура. K′ — на этой окружности и на линии связи.'}; },
  R=>{ const P=pic(328,0), r=R.i(62,66), d=Math.round(r*R.i(57,62)/100), c=Math.sqrt(r*r-d*d), H=R.i(84,94), h=Math.round(H*R.i(56,66)/100), a=18+r, b=328-34-r, y0=24, yh=y0+h, B=y0+H, yt=B+18+r; P.pl([[a-d,y0],[a+r,y0],[a+r,B],[a-r,B],[a-r,yh],[a-d,yh]],'main','F',true); axisV(P,a,y0,B); P.ci(a,yt,r,'main','T').ln(a-d,yt-c,a-d,yt+c,'main','chord').ln(a-r-8,yt,a+r+8,yt,'ax').ln(a,yt-r-7,a,yt+r+7,'ax');
    P.box(b-r,y0,b+r,B,'main','L'); axisV(P,b,y0,B,'ax','La'); P.h=yt+r+14;
    P.oL([[b+c,y0],[b+c,yh]],[b+c,yh+14],''); P.oL([[b+d,y0],[b+d,yh]],[b+d-15,y0+h*.45],'Это расстояние от оси до плоскости среза на главном виде. А здесь нужна глубина — её видно на виде сверху.'); P.oL([[b+r,y0],[b+r,yh]],[b+r+16,y0+h*.4],'Это контур самого цилиндра: за срезом он остался целым. Срез прошёл в стороне от оси, он уже.'); if(c-d<12||r-c<12) return null;
    return {P,tap:'line',text:'Слева у цилиндра срезали верх. Вид слева не достроен: где правый край плоского среза?',why:'Ширину среза берут с вида сверху: там он виден отрезком. Половину этого отрезка откладывают от оси вида слева.'}; }];

/* 11. Срез шара */
const BALL='Плоскость режет шар по окружности. Её радиус — на главном виде от оси до контура шара на уровне плоскости: √(R² − d²).';
T['ig-shar']=[
  R=>{ const P=pic(328,0), r=R.i(66,72), k=R.i(57,63)/100, d=Math.round(r*k), q=Math.sqrt(r*r-d*d), s=R.sign(), a=80, b=246, cy=r+20, n=(x)=>P.ln(x-r-8,cy,x+r+8,cy,'ax').ln(x,cy-r-8,x,cy+r+8,'ax'); P.ci(a,cy,r,'main','F').ln(a-r-5,cy-s*d,a+r+5,cy-s*d,'red','plane'); n(a); n(b); P.ci(b,cy,r,'gr','T'); P.h=2*r+40+20; P.tx(a,P.h-12,'главный вид',{fs:14}).tx(b,P.h-12,'вид сверху',{fs:14});
    if(r-q<11||q-(r-d)<24) return null; const A=R.mix([35,145,215,325]), at=(x,g,e)=>[b+(x+e)*Math.cos(g*Math.PI/180),cy-(x+e)*Math.sin(g*Math.PI/180)]; P.oL(arcP(b,cy,q,0,360),at(q,A[0],-15),''); P.oL(arcP(b,cy,r-d,0,360),at(r-d,A[1],-13),'Это расстояние от плоскости до верха шара, а не радиус среза.'); P.oL(arcP(b,cy,r,0,360),at(r,A[2],14),'Это радиус самого шара. Такой срез даёт только плоскость через центр.');
    return {P,tap:'line',text:'Красная горизонтальная плоскость режет шар. Какая окружность на виде сверху — линия среза?',why:BALL}; },
  (R,S)=>{ const k=S(['two','one']), P=pic(328,0), r=R.i(78,88), c=Math.round(r*R.i(66,74)/100), s=R.sign(), d=k==='two'?Math.round(c*R.i(25,78)/100):R.i(c+5,r-9), cx=164, cy=r+18; if(k==='one'&&c+5>r-9) return null; P.ha([ellP(cx,cy,r,r),ellP(cx,cy,c,c)]); P.ci(cx,cy,r,'main','F').ci(cx,cy,c,'main','C').ln(cx-r-9,cy,cx+r+9,cy,'ax').ln(cx,cy-r-9,cx,cy+r+9,'ax').ln(cx-r-12,cy-s*d,cx+r+12,cy-s*d,'red','plane'); P.h=2*r+36;
    st(P,k,[['two','Кольцо: две окружности','Плоскость прошла выше или ниже полости — только по стенке. Внутренней окружности нет.'],['one','Круг: одна окружность','Плоскость ближе к центру, чем радиус полости. Полость она тоже режет.'],['ell','Эллипс','Шар в любой плоскости даёт окружность. Эллипсом она видна, только если смотреть наискосок.']]);
    return {P,tap:'text',text:'Полый шар в разрезе. Что получится в красной горизонтальной плоскости?',why:BALL+' Полость — тоже шар: её плоскость режет, только если прошла ближе к центру, чем радиус полости.'}; },
  R=>{ const P=pic(328,0); P.R=R; const r=R.i(44,48), d=Math.round(r*R.i(52,66)/100), q=Math.sqrt(r*r-d*d), cx=79, cy=62, t=Math.asin(d/r)*180/Math.PI, ax=p=>p.ln(cx-r-8,cy,cx+r+8,cy,'ax').ln(cx,cy-r-8,cx,cy+r+8,'ax'); const given=p=>{ p.pl(arcP(cx,cy,r,t,-180-t),'main','F',true); p.ln(cx-r-8,cy,cx+r+8,cy,'ax').ln(cx,cy-d-8,cx,cy+r+8,'ax'); };
    const el=p=>{ p.ci(cx,cy,r,'main'); p.el(cx,cy,q,q*.45,'main'); ax(p); }; P.cells([{d:p=>{ p.ci(cx,cy,r,'main','T').ci(cx,cy,q,'main','cut'); ax(p); }},{d:el,miss:'Срез нарисован эллипсом. Он параллелен виду сверху — значит, виден настоящей окружностью.'},{d:p=>{ p.ci(cx,cy,r,'main').ci(cx,cy,q,'hid'); ax(p); },miss:'Срез сверху виден, он ближе всего к нам. Штриховая — для невидимого.'}],124,given);
    return {P,tap:'line',text:'Слева вверху — главный вид: у шара срезали верх. Какой вид сверху верный?',why:BALL+' Сверху срез виден — линия сплошная основная.'}; }];

/* 12. Наклонное сечение */
const INC='Сечение наклонной плоскостью строят в натуральную величину. Длину берут вдоль следа на главном виде, ширину в каждой точке — с вида сверху.';
T['ig-naklon']=[
  R=>{ const P=pic(328,0); P.R=R; const D=R.i(50,56), g=R.i(38,50), a=g*Math.PI/180, L=D/Math.cos(a), s=R.sign(), cx=79, y0=16, H=100, ym=y0+H/2, dy=D/2*Math.tan(a); const given=p=>{ p.box(cx-D/2,y0,cx+D/2,y0+H,'main','F'); axisV(p,cx,y0,y0+H); const e=16; p.ln(cx-D/2-e*Math.cos(a),ym+s*(dy+e*Math.sin(a)),cx+D/2+e*Math.cos(a),ym-s*(dy+e*Math.sin(a)),'red','plane'); };
    const d=(x,y)=>p=>{ p.ha([ellP(cx,62,x/2,y/2)],{step:6}); p.el(cx,62,x/2,y/2,'main','sec').ln(cx-x/2-8,62,cx+x/2+8,62,'ax').ln(cx,62-y/2-8,cx,62+y/2+8,'ax'); }; P.cells([{d:d(L,D)},{d:d(D,D),miss:'Это сечение поперёк оси. Плоскость наклонная, фигура вытянута вдоль следа.'},{d:d(D,D*Math.cos(a)),miss:'Длина взята равной диаметру, а ширина уменьшена. Ширина — полный диаметр, а вдоль следа фигура длиннее него.'}],124,given);
    return {P,tap:'line',text:'Слева вверху — цилиндр и наклонная плоскость (красная). Какое сечение верное? Масштаб один.',why:INC}; },
  R=>{ const P=pic(328,0), r=R.i(64,72), H=R.i(108,124), cx=164, y0=16, yb=y0+H, yt=yb+20+r, g=R.i(28,38)*Math.PI/180, s=R.sign(), xk=R.sign()*Math.round(r*R.i(38,62)/100), ym=y0+H/2, Y=x=>ym-s*x*Math.tan(g); P.box(cx-r,y0,cx+r,yb,'main','F'); axisV(P,cx,y0,yb); P.ln(cx-r-14,Y(-r-14),cx+r+14,Y(r+14),'red','plane'); const y=Y(xk); P.ln(cx+xk,y,cx+xk,yt-Math.sqrt(r*r-xk*xk),'link'); P.ci(cx+xk,y,3,'red','K').tx(cx+xk-s*14,y-14,'K″',{fs:16,c:'#b02a26'}); P.ci(cx,yt,r,'main','T').ln(cx-r-8,yt,cx+r+8,yt,'ax'); P.h=yt+r+24;
    const x2=-Math.sign(xk)*Math.round(Math.abs(xk)*(Math.abs(xk)>r*.5?.55:1.6)), ch=x=>Math.sqrt(r*r-x*x); if(Math.abs(x2)<20||Math.abs(Math.abs(x2)-Math.abs(xk))<12||Math.abs(x2)>r-10) return null; [[xk,''],[0,'Это диаметр. Такой ширины сечение только на оси цилиндра, а K в стороне.'],[x2,'Эта хорда не на линии связи с K″.']].forEach(([x,m])=>P.oL([[cx+x,yt-ch(x)],[cx+x,yt+ch(x)]],[cx+x+(x<0?-14:14),yt+(x===0?-18:20)],m));
    return {P,tap:'line',text:'Цилиндр режет наклонная плоскость. Какой отрезок даст ширину сечения в точке K?',why:INC}; }];

/* ── сборка ── */
const BOOK=typeof module!=='undefined'&&module.exports?require('./book-ig'):root.FPBOOK_IG||{};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k), has=t=>own(T,t);
const TOPICS=Object.keys(T).map(id=>({id,title:BOOK[id]?BOOK[id].title:id,kinds:T[id].length}));
function kindOf(topic,seed){ const n=T[topic].length, v=Number(seed); return Number.isSafeInteger(v)&&String(seed).trim()!==''?((v%n)+n)%n:hash(String(seed))%n; }
const MEM=new Map();
function build(topic,seed){ if(!has(topic)) return null; const key=topic+'|'+String(seed); if(MEM.has(key)) return MEM.get(key); const gen=T[topic][kindOf(topic,seed)], h=hash(key+'|что на чертеже'); let out=null;
  for(let i=0;i<4000&&!out;i++){ const R=rng(key+'|'+i), q=gen(R,L=>L[h%L.length]); if(!q) continue; const ops=q.P.ops; if(ops.filter(o=>!o.miss).length!==1) throw new Error('fp/task-ig: верный вариант не один — '+key);
    /* номера вариантов-чертежей уже розданы по местам; у линий, точек и слов — в случайном порядке */
    if(!ops[0].id) R.mix(ops.map((_,j)=>j)).forEach((j,k)=>{ ops[j].id=String(k+1); }); ops.sort((a,b)=>+a.id-+b.id); out={text:q.text,tap:q.tap,why:q.why,svg:q.P.svg(),ops,n:i+1}; }
  if(!out) throw new Error('fp/task-ig: чертёж не собрался — '+key); if(MEM.size>200) MEM.clear(); MEM.set(key,out); return out; }
const NAME={line:'Линия ',point:'Место ',cell:'Чертёж '};
function make(topic,seed){ const b=build(topic,seed); return b?{topic,seed,text:b.text,svg:b.svg.replace(/ data-[nhp]="[^"]*"/g,''),options:b.ops.map(o=>({id:o.id,label:o.g==='text'?o.label:NAME[o.g]+o.id})),tap:b.tap}:null; }
function check(topic,seed,pick){ const b=build(topic,seed); if(!b) return null; const o=b.ops.find(o=>o.id===String(pick)); return o?{ok:!o.miss,why:b.why,miss:o.miss}:{ok:false,why:b.why,miss:'Выбери один из вариантов.'}; }

const API={has,make,check,TOPICS,kit:{pic,part,combo,full,halfView,halfCut,mat,axisV,ribPic,arcP,ellP,ngon,winFront,trace},_build:build};
if(typeof module!=='undefined'&&module.exports) module.exports=API; else root.FPTASK_IG=API;
})(typeof self!=='undefined'?self:this);
