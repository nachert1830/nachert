#!/usr/bin/env node
/* Проверка таблиц ответов агента по координатам вариантов: node tools/agent/facts-audit.js [--list]
   Берётся то, что запись на самом деле говорит в данном варианте и на данном шаге (функции таблиц вызываются на банке реплик),
   и каждое проверяемое утверждение сверяется с геометрией задачи: параллельность, перпендикулярность, положение прямой, принадлежность,
   «внутри отрезка», вид параллели, число параллелей, симметрия. Геометрия считается здесь заново, а не берётся из текста таблицы.
   Таблицы: symptom.js, whatif.js, yn-facts.js, dzfacts.js, ways.js. Не проверяется программой то, что от варианта не зависит. Моделей нет. */
'use strict';
const path=require('path');
const ROOT=path.join(__dirname,'../../server/lib');
const L=p=>require(path.join(ROOT,p));
const SY=L('agent/ask/live/symptom'), WI=L('agent/ask/live/whatif'), YN=L('agent/ask/live/yn-facts'), DZF=L('agent/ask/live/dzfacts'), WAYS=L('agent/ask/live/ways'), FACTS=L('agent/ask/live/facts');
const SITES=L('agent/sites'), PK=L('tutor/pack'), GEN=L('rk3/gen');

/* ── допуски: только здесь ── */
const TOL={ mm:0.25,      /* координата: совпала (расчёт пакета округлён до 0,1 мм) */
            sin:0.01,     /* направления: параллельны (sin угла) */
            cos:0.01,     /* направления: перпендикулярны (cos угла) */
            seg:0.005 };  /* параметр точки на отрезке */

/* ── геометрия ── */
const sub=(a,b)=>a.map((x,i)=>x-b[i]), add=(a,b)=>a.map((x,i)=>x+b[i]), mul=(a,k)=>a.map(x=>x*k), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), len=a=>Math.hypot(...a);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const X=[1,0,0];
const prj=(v,p)=>p===1?[v[0],v[1]]:p===2?[v[0],v[2]]:v;          /* 1 — план, 2 — фасад */
const sinA=(a,b)=>{ const s=len(a)*len(b); return s<1e-9?null:Math.sqrt(Math.max(0,1-(dot(a,b)/s)**2)); };
const parallel=(a,b)=>{ const s=sinA(a,b); return s==null?null:s<TOL.sin; };
const perpend=(a,b)=>{ const s=len(a)*len(b); return s<1e-9?null:Math.abs(dot(a,b))/s<TOL.cos; };
const zero=v=>Math.abs(v)<=TOL.mm;
/* положение отрезка: 'hor' | 'front' | 'prof' | 'proj' (проецирующий) | 'gen' */
const stance=(a,b)=>{ const d=sub(b,a), z=d.map(zero); return z.filter(Boolean).length>=2?'proj':z[2]?'hor':z[1]?'front':z[0]?'prof':'gen'; };
const param=(p,a,b)=>{ const d=sub(b,a); return dot(sub(p,a),d)/dot(d,d); };
const foot=(p,a,b)=>add(a,mul(sub(b,a),param(p,a,b)));
const inside=t=>t>=-TOL.seg&&t<=1+TOL.seg;
const onLine=(p,a,b)=>len(sub(p,foot(p,a,b)))<1;

/* ── точки и прямые задачи ── */
const num=s=>parseFloat(String(s).replace('−','-').replace(',','.'));
function textPoints(t,o){ for(const m of String(t||'').replace(/<[^>]+>/g,' ').matchAll(/(?<![A-Za-z])([A-Z])([₁₂]?)\((−?-?\d+(?:,\d+|\.\d+)?); (−?-?\d+(?:,\d+|\.\d+)?); (−?-?\d+(?:,\d+|\.\d+)?)\)/g)){ const k=m[1]+m[2]; if(!o[k]) o[k]=[num(m[3]),num(m[4]),num(m[5])]; } return o; }

const modelMemo=new Map();
function model(C){ const key=C.site?C.site.d+'.'+C.site.n:C.q.type+'.'+C.q.seed; if(modelMemo.has(key)) return modelMemo.get(key);
  const M={C, key, site:!!C.site, type:C.site?C.site.d:C.q.type, kind:C.q.kind||'', view:String(C.q.view||''), cond:String(C.q.cond||''), P:{}, vec:{}, surf:C.q.surf||null, items:[]};
  if(C.site){ const v=PK.variant(C.site.d,C.site.n)||{steps:[]}; M.V=v; M.cond=(v.task||C.q.cond)+' '+(v.note||''); textPoints(M.cond,M.P); textPoints(v.answer,M.P);
    v.steps.forEach((s,i)=>((PK.stepAt(C.site.d,C.site.n,i+1,'full')||{}).points||[]).forEach(p=>{ if(p.x!=null&&p.y!=null&&p.z!=null&&!M.P[p.n]) M.P[p.n]=[+p.x,+p.y,+p.z]; }));
    v.steps.forEach(s=>textPoints([s.short,s.more].join(' '),M.P)); }
  else { const q=C.q, m=q.meta||{}; for(const [k,p] of Object.entries(q.coords||{})) if(/^[A-Z]$/.test(k)&&p.every(x=>x!=null)) M.P[k]=p;
    if(m.A) M.P.A=m.A; if(m.K) M.P.K=m.K; if(q.type==='perp'&&m.D) M.P.D=m.D; Object.assign(M.P,m.V||{});
    M.lines=m.lines||(m.P1?{a:[m.P1,m.P2]}:{}); for(const [k,l] of Object.entries(M.lines)) M.vec[k]=sub(l[1],l[0]);
    /* подписанные отрезки чертежа: F = [−x, −z]·S, H = [−x, y]·S */
    const F={}, H={}; [].concat(q.given||[],...(q.steps||[]).map(s=>s.it||[])).forEach(it=>{ M.items.push(it); const g=it&&it.t==='seg'&&it.l&&/^([a-z]\d?)([′″])$/.exec(it.l); if(g) (g[2]==='″'?F:H)[g[1]]=[-(it.b[0]-it.a[0]),(g[2]==='″'?-1:1)*(it.b[1]-it.a[1])]; });
    for(const k of Object.keys(H)) if(F[k]){ const s=Math.abs(H[k][0])>1e-6?F[k][0]/H[k][0]:1; M.vec[k]=[F[k][0],H[k][1]*s,F[k][1]]; } }
  M.stepItems=C.site?[]:(C.q.steps||[]).map(s=>s.it||[]);
  if(modelMemo.size>2000) modelMemo.clear(); modelMemo.set(key,M); return M; }

const seg=(M,a,b)=>M.P[a]&&M.P[b]?[M.P[a],M.P[b]]:null;
/* плоскость основной фигуры задачи и её нормаль */
function planeN(M){ const P=M.P, three=M.type==='ng1'?['A','M','N']:['A','B','C']; if(!three.every(k=>P[k])) return null; return cross(sub(P[three[1]],P[three[0]]),sub(P[three[2]],P[three[0]])); }
const level=(M,isH)=>{ const n=planeN(M); if(!n) return null; const d=cross(n,isH?[0,0,1]:[0,1,0]); return len(d)<1e-9?null:d; };

/* ── поверхности РК3 ── */
const torusTwo=M=>{ if(M.surf) return M.surf.k==='tor'?true:M.surf.k==='lem'?false:null;
  /* шаг одного уровня — не больше двух окружностей; две из одного центра — внешняя и внутренняя */
  return M.stepItems.some(it=>{ const C=it.filter(x=>x&&x.t==='circ'&&Array.isArray(x.c)); return C.length<=2&& C.some(a=>C.some(b=>a!==b&&Math.abs(a.c[0]-b.c[0])<0.5&&Math.abs(a.c[1]-b.c[1])<0.5&&Math.abs(a.r-b.r)>1)); }); };
const axisOf=M=>M.surf&&M.surf.ax?M.surf.ax:null;
const axisVert=M=>{ const a=axisOf(M); return a?parallel(a,[0,0,1]):null; };
const revolution=M=>{ if(M.surf) return M.surf.k==='ocyl'&&M.kind!=='xcyl'?false:true; if(M.type==='ng5') return !/Наклонный цилиндр/.test(M.cond); return null; };
const symmetricSection=M=>{ if(!M.surf) return null; if(M.surf.k!=='cone'&&M.surf.k!=='konx') return axisVert(M); const S=M.surf.T||M.surf.apex, a=M.C.q.coords; if(!a||!a['a: 1']) return null;
  const top=S||(M.surf.O&&M.surf.Hc?[M.surf.O[0],M.surf.O[1],M.surf.O[2]+M.surf.Hc]:null); if(!top) return null; const n=cross(sub(a['a: 2'],a['a: 1']),sub(top,a['a: 1'])); return len(n)<1e-9?null:Math.abs(n[1])/len(n)<TOL.cos; };
const onTorusAxis=axisVert;
/* посредник текущей пары ДЗ 4 — из данных варианта (список посредников), а не из таблицы ответов */
function med4(M,k){ if(M.type!=='ng4') return null; const V=M.V.steps, meds=(/Посредники: ([^.]*)\./.exec(V[0].short)||[])[1]||''; const pairs=meds.split(';').map(x=>/^\s*(.+?) — (.+?)\s*$/.exec(x)).filter(Boolean);
  const name=j=>(/«([^»]+)»/.exec(V[j]&&V[j].title||'')||[])[1]; let p=name(k); for(let j=0;!p&&j<V.length;j++) p=name(j); const x=pairs.find(y=>y[1]===p); if(!x) return null;
  return /горизонтальн/.test(x[2])?'hor':/фронтальн/.test(x[2])?'front':/сфер/.test(x[2])?'sph':null; }

/* пара вершин x, y по обе стороны от середины на заданной прямой */
function pairOnLine(M,x,y){ const a=M.P[x], b=M.P[y]; if(!a||!b||!M.lines) return null; const l=Object.values(M.lines).find(l=>onLine(a,l[0],l[1])&&onLine(b,l[0],l[1])); return {line:l||null, a, b}; }
function symmetricPair(M,x,y){ const r=pairOnLine(M,x,y); if(!r||!M.P.A) return null; if(!r.line) return false; const mid=mul(add(r.a,r.b),0.5), f=M.type==='apex'&&M.P.K?M.P.K:foot(M.P.A,r.line[0],r.line[1]); return len(sub(mid,f))<1; }

/* отрезок, о котором говорит «общего положения» */
function namedSeg(M,name){ if(M.type==='ng1'){ if(name==='AK'){ const s=seg(M,'M','N'); return s&&M.P.A?[M.P.A,foot(M.P.A,s[0],s[1])]:null; } } return name&&name.length===2?seg(M,name[0],name[1]):null; }
function mainSeg(M){ if(M.type==='perp') return seg(M,'A','D'); if((M.type==='fig'||M.type==='apex')&&M.P.A&&M.lines){ const l=M.lines[M.type==='apex'?'b':'a']||Object.values(M.lines)[0]; if(M.type==='apex'&&M.P.K) return [M.P.A,M.P.K]; const other=onLine(M.P.A,l[0],l[1])?Object.values(M.lines).find(x=>!onLine(M.P.A,x[0],x[1]))||l:l; return [M.P.A,foot(M.P.A,other[0],other[1])]; } return null; }
const general=s=>s?stance(s[0],s[1])==='gen'||stance(s[0],s[1])==='prof':null;   /* обе проекции короче отрезка */

/* ── утверждения: фраза записи → что должно быть верно в геометрии. null — для этой задачи не посчитать ── */
const CLAIMS=[
  ['MN горизонталь или фронталь', /MN — (горизонталь|фронталь)/, (M,m)=>{ const s=seg(M,'M','N'); return s&&stance(s[0],s[1])===(m[1]==='горизонталь'?'hor':'front'); }],
  ['отрезок общего положения (назван)', /(?<![A-Z])(AK|AB|AD|AM) — (?:прямая|отрезок) общего положения/, (M,m)=>{ const s=namedSeg(M,m[1]); return s?stance(s[0],s[1])==='gen':general(mainSeg(M)); }],
  ['отрезок общего положения', /^(?:[^.]*\. )?Отрезок общего положения|Это отрезок общего положения/, M=>general(mainSeg(M))],
  ['обе прямые общего положения', /Обе прямые общего положения/, M=>{ const s=mainSeg(M); return s&&M.lines?general(s)&&Object.values(M.lines).every(l=>general(l)):null; }],
  ['AB уже прямая уровня', /AB уже прямая уровня/, M=>{ const s=seg(M,'A','B'); return s&&/hor|front/.test(stance(s[0],s[1])); }],
  ['AB общего положения: две замены', /нужны две замены/, M=>{ const s=seg(M,'A','B'); return s&&stance(s[0],s[1])==='gen'; }],
  ['на уровне две параллели тора', /две параллели — внешняя и внутренняя|тор по двум параллелям/, M=>torusTwo(M)],
  ['по одной параллели у поверхности', /по одной параллели у каждой поверхности/, M=>{ const t=torusTwo(M); return t==null?null:!t; }],
  ['тор — «лимон»', /Тор здесь — «лимон»/, M=>{ const t=torusTwo(M); return t==null?null:!t; }],
  ['B и X по обе стороны от середины', /B и ([CD]) (?:стоят по обе стороны|симметричны)/, (M,m)=>symmetricPair(M,'B',m[1])],
  ['B и X лежат на прямой', /на которой лежат B и ([CD])/, (M,m)=>{ const r=pairOnLine(M,'B',m[1]); return r&&!!r.line; }],
  ['за крайними — по высоте', /выше и ниже них общих точек нет/, (M,m,k)=>{ const t=med4(M,k); return t==null?null:t==='hor'; }],
  ['за крайними — по глубине', /ближе и дальше них общих точек нет/, (M,m,k)=>{ const t=med4(M,k); return t==null?null:t==='front'; }],
  ['за крайними — по радиусу', /сферы меньше наименьшей и больше наибольшей/, (M,m,k)=>{ const t=med4(M,k); return t==null?null:t==='sph'; }],
  ['сечение на плане симметрично', /Сечение поверхности вращения на плане симметрично/, M=>symmetricSection(M)],
  ['две образующие, симметрия не обязательна', /симметричны они быть не обязаны/, M=>M.surf?M.surf.k==='cone':null],
  ['есть экватор', /в точках с экватора/, M=>M.surf?M.surf.k!=='cone':null],
  ['очерк конуса на плане — основание', /на плане очерк конуса — окружность основания/, M=>M.surf?M.surf.k==='cone'&&axisVert(M):null],
  ['параллель — окружность на фасаде', /окружность на фасаде радиуса|на фасаде проводят окружность/, M=>{ const a=axisOf(M); return a&&parallel(a,[0,1,0]); }],
  ['параллель — окружность на плане', /радиус окружности на плане|A лежит на своей параллели\. радиус окружности на плане/, M=>axisVert(M)],
  ['радиус по очерку фасада: дана A″', /по прямой через проекцию A на фасаде|по горизонтали через A″/, M=>{ const v=axisVert(M); return v==null?null:v&&M.view!=='1'; }],
  ['радиус по A′: дана A′', /от проекции оси до A′|по отрезку ∥ x через A′/, M=>M.view?M.view==='1':null],
  ['касается вдоль образующей', /вдоль всей образующей/, M=>M.surf?/cone|cyl|konx/.test(M.surf.k):M.type==='ng5'?/[Кк]онус|[Цц]илиндр/.test(M.cond):null],
  ['нормаль к оси не идёт', /(цилиндра с круглыми основаниями|наклонного цилиндра) нормаль к оси не идёт/, M=>{ const r=revolution(M); return r==null?null:!r; }],
  ['нормаль пересекает ось', /Нормаль поверхности вращения (?:лежит в меридиане и )?пересекает ось/, M=>revolution(M)],
  ['D лежит на горизонтали', /D лежит на горизонтали|D лежит на оси/, M=>{ const h=hName(M); return h?h.includes('D'):null; }],
  ['точки D нет: h — это AB', /Точки D в твоём варианте нет|точки D нет/, M=>{ const h=hName(M); return h?h==='AB':null; }],
  ['точка на самом EF', /в твоём варианте она на самом EF/, M=>null],
  ['обе точки на самом AB', /обе точки пересечения лежат на самом отрезке AB/, M=>{ const s=seg(M,'A','B'), K=['K₁','K₂'].map(n=>M.P[n]).filter(Boolean); return s&&K.length?K.every(p=>inside(param(p,s[0],s[1]))):null; }],
  ['h′ наклонна', /а h′ наклонна/, M=>{ const h=hName(M), s=h&&seg(M,h[0],h[1]); return s?!zero(s[1][0]-s[0][0])&&!zero(s[1][1]-s[0][1]):null; }],
  ['A₀ дальше проекции A', /A₀ и должна стоять дальше проекции A|не может стоять ближе к MN, чем проекция A/, M=>{ const s=namedSeg(M,'AK'); return s?stance(s[0],s[1])==='gen':null; }],
  ['AK ⟂ MN', /AK перпендикулярна MN/, M=>{ const s=seg(M,'M','N'), a=namedSeg(M,'AK'); return s&&a?perpend(sub(a[1],a[0]),sub(s[1],s[0])):null; }],
  ['ось x не в плоскости фигуры', /Ось x не лежит в плоскости фигуры/, M=>{ const n=planeN(M), s=seg(M,'M','N'); if(!n||!s) return null; return !(Math.abs(n[0])/len(n)<TOL.cos&&Math.abs(dot(n,M.P.A))/len(n)<1); }],
  ['параллельных рёбер нет', /параллельных рёбер нет/, M=>/пирамид/.test(M.cond)],
  ['куб или призма: дальние рёбра закрыты', /У (куба|призмы) общего положения/, (M,m)=>new RegExp(m[1]==='куба'?'куб':'призм').test(M.cond)],
  ['на фасаде вдоль оси x — горизонталь', /на фасаде h″ идёт вдоль оси x/, M=>{ const h=M.vec.h; return h?zero(h[2]):null; }],
];
function hName(M){ if(M.type!=='ng3') return null; const m=/h = ([A-D])([A-D])/.exec((M.V.steps[0]||{}).title||''); return m?m[1]+m[2]:null; }

/* ── ответы «по варианту» (ошибка / так и должно быть): решение пересчитывается здесь → true, если бывает; null — не знаем ── */
const VERDICT={
  'z1-mn-skew':(M,cx)=>{ const s=seg(M,'M','N'); if(!s||!cx.p) return null; const d=prj(sub(s[1],s[0]),cx.p); return !zero(d[0])&&!zero(d[1]); },
  'z1-k-out':(M)=>{ const s=seg(M,'M','N'); return s&&M.P.A?!inside(param(M.P.A,s[0],s[1])):null; },
  'z1-v-out':(M,cx)=>{ const s=seg(M,'M','N'); if(!s) return null; let l=['B','C','D'].filter(x=>new RegExp('(?<![a-z0-9])'+x.toLowerCase()+'(?![a-z0-9])').test(cx.s)); if(!l.length||/равносторонн/.test(M.cond)&&!l.includes('D')) l=['B','C'];
    const t=l.map(x=>M.P[x]).filter(Boolean).map(p=>inside(param(p,s[0],s[1]))); return t.length?t.some(x=>!x):null; },
  'z5-at-out':(M)=>{ const s=seg(M,'A','B'), z=/z = (\d+)/.exec(M.cond); if(!s||!z) return null; return !inside((+z[1]-s[0][2])/(s[1][2]-s[0][2])); },
  'z3-ang-obtuse':(M,cx)=>{ const e=/сделать ребро ([A-C])([A-C])/.exec(M.V.steps.map(x=>x.title).join(' ')); if(!e) return null; const c=['A','B','C'].find(x=>x!==e[1]&&x!==e[2]), [a,b,s,t]=[e[1],e[2],'S',c].map(k=>M.P[k]); if(!a||!b||!s||!t) return null;
    const d=sub(b,a); return dot(cross(d,sub(s,a)),cross(d,sub(t,a)))<0; },
  'z3-ht-foot':(M)=>{ const P=M.P, h=hName(M), s=h&&seg(M,h[0],h[1]); if(!s||!P.S) return null; const d=sub(s[1],s[0]), w=[-d[1]/Math.hypot(d[0],d[1]),d[0]/Math.hypot(d[0],d[1]),0], on=p=>[dot(p,w),p[2]];
    const b=['A','B','C'].map(k=>on(P[k])), far=b.reduce((m,p)=>len(sub(p,b[0]))>len(sub(m,b[0]))?p:m,b[0]), u=sub(far,b[0]), t=b.map(p=>dot(sub(p,b[0]),u)/dot(u,u)), x=dot(sub(on(P.S),b[0]),u)/dot(u,u); return !(x>=Math.min(...t)-TOL.seg&&x<=Math.max(...t)+TOL.seg); },
  'z2-s-out':(M)=>efOut(M,'S'), 'z2-a-out':(M)=>efOut(M,'A'), 'z2-b-out':(M)=>efOut(M,'B'),
  'z2-vis-all':(M,cx)=>{ const V=['A','B','C','S'].map(k=>M.P[k]); if(!V.every(Boolean)) return null; const all=ax=>edgesSeen(V,ax); return cx.p===1?all(2):cx.p===2?all(1):all(2)&&all(1); },
};
function efOut(M,x){ const s=seg(M,'E','F'), p=M.P[x]; return s&&p?!inside(param(p,s[0],s[1])):null; }
/* выпуклое тело: ребро видно, если видна хотя бы одна из двух его граней */
function edgesSeen(V,ax){ const faces=[0,1,2,3].map(o=>{ const f=[0,1,2,3].filter(i=>i!==o), n=cross(sub(V[f[1]],V[f[0]]),sub(V[f[2]],V[f[0]])); const out=dot(n,sub(V[o],V[f[0]]))>0?mul(n,-1):n; return {f, seen:out[ax]>1e-6}; });
  for(let i=0;i<4;i++) for(let j=i+1;j<4;j++) if(!faces.some(f=>f.seen&&f.f.includes(i)&&f.f.includes(j))) return false; return true; }

/* ── задачи ── */
/* --wide — по 25 билетов каждого вида (полторы минуты); RARE — редкие билеты, найденные так: отрезок почти параллелен плоскости проекций */
const WIDE=process.argv.includes('--wide'), RK3_PER=WIDE?25:3, RK3_SEEDS=WIDE?500:40, RARE=[['apex',34],['apex',351],['figx',201]];
let tasksMemo=null;
function tasks(){ if(tasksMemo) return tasksMemo; const out=[];
  for(const d of ['ng1','ng2','ng3','ng4','ng5','ig3','ig4','ig5','ig6']) for(let n=1;n<=30;n++){ const C=SITES.taskOf({id:'d'+d+'v'+n, seed:1}); if(C) out.push(C); }
  for(const t of GEN.TOPICS){ const have={}; for(let s=1;s<=RK3_SEEDS;s++){ const q=GEN.make(t.id,s); if(!q) continue; const k=q.type+':'+(q.kind||'')+':'+(q.view||''); if((have[k]=(have[k]||0)+1)<=RK3_PER) out.push({id:t.id, q}); } }
  for(const [t,s] of RARE){ const q=GEN.make(t,s); if(q) out.push({id:t, q}); }
  return tasksMemo=out; }

/* ── реплики, на которых записи показывают все свои тексты ── */
const BASE=['горизонталь наклонная','фронталь наклонная','mn наклонная','k вышла за отрезок mn','точка b вышла за отрезок mn','вершины вышли за отрезок mn','точка d вышла за отрезок mn','точка k не лежит на прямой','прямой угол у ak не перпендикулярен mn','a0 вышла ближе к mn','a0 за листом','в треугольнике a0 стороны не равны','на проекциях треугольник стороны не равны','стороны параллелограмма не параллельны','угол высоты получился тупой','углы плоскости и высоты не равны',
  'n не перпендикулярна h','n не перпендикулярна f','n не перпендикулярна сторонам треугольника','s вышла за отрезок ef','точка a ушла за ef','точка b ушла за ef','s не лежит на ef','все ребра видимые','все ребра пунктиром','k не середина bc','ребра куба разной длины','грань куба получилась ромб','ребра не параллельны',
  'ось x14 не перпендикулярна h','ось x14 наклонная','основание a4b4c4 не на прямой','основание a4b4c4 наклонное','s4 с другой стороны от оси x14 у вершины s','s4 легла на прямую a4b4c4','перпендикуляр из s4 не попадает на основание','угол между гранями тупой','b1 ближе к оси чем b','b1 за листом','c1 не лежит на прямой через d','точка a сдвинулась','точка d при вращении осталась на месте','s1 не в ту сторону',
  'линии посредники не пересекаются окружности','излом на линии у ребра','линия зигзагом','на линии петля','точка линии вышла за очерк','часть линии штриховая','вся линия видимая','линия из двух кусков','линия не симметрична','касательная t пересекает окружность основания в двух точках','касательная t не перпендикулярна радиусу','at вышла за отрезок ab','след не пересекает окружность основания','k1 вышла за отрезок ab','k не лежит на прямой ab','участок между k1 и k2 сплошной','нормаль не идет к оси','плоскость касается вдоль всей образующей а не в одной точке',
  'горизонталь h не перпендикулярна a','фронталь f не перпендикулярна a','прямые 12 и a не пересекаются','d не лежит на прямой a','m не лежит на прямой a','a не лежит на прямой a','d вышла за участок прямой','ad не перпендикулярна прямой','b и c не равны от середины m','b и c не равны от середины k','b и d не равны от середины k','стороны треугольника не равны','вершина b вышла за участок','вершина d вышла далеко за прямую',
  'прямые h и f пересекают очерк плоскость касательная','плоскость не касается очерка','точка a\' выше центра','точка a не на окружности параллели','a не под a на линии связи','a\' за окружностью параллели','нормаль не проходит через центр','центр s образующей окружности не с той стороны','касательная t не проходит через a','нормаль не проходит через вершину s','нормаль не по радиусу',
  'получилось две окружности параллели','на уровне окружности не пересекаются','точки на фасаде не на одном уровне линия связи','точка не на обеих окружностях','сечение проецируется эллипсом','прямая a не пересекает сечение','точки очерка фасада на плане не касаются очерка точки','сечение на плане не симметрично','видимость на фасаде и на плане не совпадает видимость','сечение из двух кусков кривая','центр o1 далеко','отрезки сфер не пересекаются',
  'вид слева выше главного высоты','ширина вида слева уже глубины вида сверху','точка дальше от оси','вид сверху не под главным','отверстие на разрезе заштриховано','штриховка в разную сторону','на половине вида остались штриховые линии','вырез на виде слева весь штриховой','линия выреза с изломом','эллипс не касается очерка','сфера эллипс','на ступенчатом разрезе линия перегиба','на разрезе нет штриховки'];
/* реплики под записи с узким предметом */
const MORE=['проекция ak получилась длиннее натуральной длины','натуральная длина ak получилась короче проекции','проекция ak короче натуральной длины почему','проекция ak получилась больше 80 мм','на плане проекция an получилась равна катету','линии связи наклонные','натуральная высота h получилась слишком длинная','a0 не на линии связи под a\'','точка q вышла за пределы линия ската','точки 1 и 2 горизонтали вышли за треугольник','перпендикуляр n ушел не в ту сторону','проекция an равна катету','плоскости beta не параллельны','плоскость beta оказалась с другой стороны','горизонталь h плоскости mu не перпендикулярна bc','горизонталь h вышла за треугольник и не пересекает сторону','ось x14 пересекает проекции фигуры','точки a4 и b4 совпали','точки a4 и c4 совпали','высота из s4 получилась длиннее ребра sa','x14 не параллельна ребру ab','a5 и b5 не совпали ребро не точка','прямая 12 совпала с прямой a','a\' вышла за окружность параллели','наибольшая сфера rmax не касается очерка','наименьшая сфера не касается ни одной образующей','наименьшая сфера не касается очерка','промежуточная сфера не касается очерка окружности','отрезок окружности не перпендикулярен оси линия','сфера с центром не касается очерка окружности','у всех отрезков центр один и тот же центры совпали','точки с очерка фасада на плане касаются очерка','вид слева шириной уже глубины вида сверху','на ступенчатом разрезе линия перегиба сплошная',
  'засечка вышла посередине между точками','получились две засечки это нормально','засекать дугу из a0 или откуда','дуга не достает до прямой mn','можно ли продлить mn чтобы k была на продолжении','k делит bc пополам','высота k попадает в середину bc','меньшее основание ad сколько длина','ad получилось короче bc это так','трапеция симметрична через середины оснований перпендикулярно','зеркально получилась трапеция','как проверить диагонали трапеции','100 мм отмерил на плане без искажения','ad отложил в ту же сторону направление что bc','как идет ad относительно mn','с каким раствором брать поворот a0','синус это разность высот на плане','60 градусов откладывать от высоты','по z значит мн горизонталь на плане','боковая сторона на плане разной длины не совпадает',
  'точка d при вращении сдвинулась','высота h это расстояние s до оси по линии связи','на новый вид перенес с фасада','ось вдоль горизонтали h можно','грани лучами слились в точку','истинной длины ребра ab хватит для угла','угол с нормалью нашел дальше 90','радиус на плане получился маловат','где найти центр вращения o','нормаль перпендикулярна радиусу oa','нормаль в точке одна или несколько','нормаль продолжить за oa','параллель это окружность или отрезок','фронталь f на фасаде вдоль оси x','почему горизонталь на фасаде ровная параллельно'];
const PROBES=BASE.concat(MORE).flatMap(b=>[b, b+' на плане', b+' на фасаде']);
let parsed=null;
const probes=()=>parsed||(parsed=PROBES.map(raw=>{ const s=SY.norm(raw); return {raw, s, sym:SY.syms(s), p:SY.proj(s), who:SY.who(s)}; }));
const WPROBES=['можно без','а если провести иначе','можно где угодно','нельзя выше','а что если в другую сторону','можно ли отмерить ab линейкой на плане','можно ли измерить диагональ прямо на плане','а если c без d через радиус','можно ли фронтальную плоскость резать','можно ли взять другую точку b и c поменять местами','b и d поменять местами можно','можно ли посредник где угодно','можно ли за одну замену','а если горизонтальный посредник','а если фронтальный посредник','а если взять сферы как посредник','можно ли отложить на фасаде треугольник натуральной длины','а можно проецирующий посредник горизонтально проецирующую','можно ли фронтально проецирующую',
  'обязательно ли сначала горизонталь','можно ли прямой угол строить на плане','можно ли прямой угол строить на фасаде','можно ли ось вдоль проекции ab','можно ли ось наклонно','можно ли центр образующей s','можно ли взять центр тора для нормали','можно ли расстояния взять с плана','можно ли расстояния взять с фасада'];
const CTXK=[1,2,3];

function outputsSymptom(e,C){ const type=C.site?C.site.d:C.q.type; if(e.t[0]!=='*'&&!e.t.includes(type)) return [];
  const FX=FACTS.of(C), G=SY.geo(C), out=[], seen=new Set(), last=FX.n-1;
  let steps=[]; if(e.at){ for(let i=0;i<=last;i++) if(e.at.test(SY.stepText(FX.steps[i]))) steps.push(i); } else steps=[last]; if(!steps.length) return [];
  for(const {raw,s,sym,p,who} of probes()){ if(!e.sym.some(x=>sym.has(x))||!e.obj.test(s)) continue;
    for(const j of [steps[0]]){ let r; try{ r=e.f({s, sym, p, who, C, k:j, j, FX, G}); }catch(err){ r={v:'err', cause:'СБОЙ '+err.message, check:''}; }
      if(!r) continue; const text=r.cause+' Проверь: '+r.check, key=r.v+'|'+text+'|'+(r.variant?p+raw:''); if(seen.has(key)) continue; seen.add(key); out.push({text, v:r.v, variant:!!r.variant, k:j, s, p, probe:raw}); } }
  return out; }
function outputsWhatif(e,C){ if(!e.on.some(x=>WI.group(C).includes(x))) return []; const n=C.q.steps.length, out=[], seen=new Set();
  let ks=[]; for(let k=0;k<n;k++){ const w=WI.where(e,C,k); if(w===3||w===2) ks.push(k); } if(!ks.length) return [];
  if(e.on[0]!=='dz4') ks=[ks[0]];
  const val=(x,ctx)=>typeof x==='function'?x(ctx):x;
  for(const k of ks) for(const kind of CTXK){ const ctx={C,k,kind};
    const push=(v,head,why,then,probe)=>{ const text=[head,why,then].filter(Boolean).join(' '); if(!text||seen.has(k+text)) return; seen.add(k+text); out.push({text, v, k, probe}); };
    if(e.v!=='fn') push(e.v, e.head, val(e.why,ctx), val(e.then,ctx), '');
    else for(const raw of WPROBES){ const q=WI.norm(raw); if(!e.q.every(r=>r.test(q))&&e.q.length>1) continue; let g; try{ g=e.fn(q,ctx); }catch(err){ g={why:'СБОЙ '+err.message}; } if(g) push(g.v,g.head,g.why,g.then,raw); } }
  return out; }
function outputsWays(C,ri){ if(!C.site&&C.q.type!=='tsph') return []; const r=WAYS.R[ri], e=WAYS.env(C); if(!e||r.d!=='*'&&r.d!==e.d||r.ty&&r.ty.split('|').indexOf(e.ty)<0) return []; const out=[], seen=new Set();
  for(const raw of PROBES.concat(WPROBES)){ const q=WAYS.low(raw); let a; try{ a=r.f(q,e); }catch(err){ a={text:'СБОЙ '+err.message}; } if(a&&!seen.has(a.text)){ seen.add(a.text); out.push({text:a.text, v:String(a.v), k:0, probe:raw}); } }
  return out; }

/* ── проверка факта-тройки (yn-facts, dzfacts): отношения прямых считаются по направлениям ── */
function vecOf(M,w){ if(w==='x') return X; if(!M.site){ if(M.vec[w]) return M.vec[w]; if(/^[a-z]{2}$/.test(w)){ const s=seg(M,w[0].toUpperCase(),w[1].toUpperCase()); return s?sub(s[1],s[0]):null; } return null; }
  if(w==='ak'&&M.type==='ng1'){ const s=namedSeg(M,'AK'); return s?sub(s[1],s[0]):null; }
  if(/^[a-z]{2}$/.test(w)){ const s=seg(M,w[0].toUpperCase(),w[1].toUpperCase()); return s?sub(s[1],s[0]):null; }
  if(M.type==='ng2'||M.type==='ng3'){ if(w==='h'||w==='hg') return level(M,true); if(w==='f'||w==='fg') return level(M,false); if(w==='n') return planeN(M); }
  return null; }
const NOT_LINE=/^(x|h|f|n|hg|fg|ak|[a-ek-ns]{2})$/;
/* → список {ok, what}: что проверено в этом варианте; пусто — проверить нечем */
function checkTriple(M,words,yes,no,views,text){ const res=[]; if(!words.length||words.length>2||!words.every(w=>NOT_LINE.test(w))) return res;
  /* ДЗ 2: в фактах о плоскости μ ⟂ BC (AK) буквы h и f — её прямые уровня, а не основания */
  const mu=M.type==='ng2'&&/Плоскость μ перпендикулярна (BC|AK)/.exec(text||''), own=w=>{ if(!mu||(w!=='h'&&w!=='f')) return vecOf(M,w); const s=namedSeg(M,mu[1]); if(!s) return null; const d=cross(sub(s[1],s[0]),w==='h'?[0,0,1]:[0,1,0]); return len(d)<1e-9?null:d; };
  const v=words.map(own); if(v.some(x=>!x)) return res;
  const vs=[...String(views||'-')].filter(c=>c==='1'||c==='2').map(Number), list=vs.length?vs:[0];
  const test=(val,p)=>{ const a=p?prj(v[0],p):v[0], b=v[1]?(p?prj(v[1],p):v[1]):null;
    if(b) return val==='par'?parallel(a,b):val==='perp'?perpend(a,b):null;
    const d=v[0], n=len(d); const par=i=>Math.abs(d[i])/n<TOL.sin, perp=i=>[0,1,2].every(j=>j===i||Math.abs(d[j])/n<TOL.sin);
    if(val==='par1') return par(2); if(val==='par2') return par(1); if(val==='perp1') return perp(2); if(val==='perp2') return perp(1);
    if(p&&(val==='true'||val==='distort')){ const t=Math.abs(d[p===1?2:1])/n<TOL.sin; return val==='true'?t:!t; } return null; };
  for(const p of list){ for(const val of yes){ const r=test(val,p); if(r!=null) res.push({ok:r===true, what:words.join(' ')+' '+val+(p?' на π'+p:'')}); }
    for(const val of no){ const r=test(val,p); if(r!=null) res.push({ok:r===false, what:words.join(' ')+' не '+val+(p?' на π'+p:'')}); } }
  return res; }

/* ── прогон ── */
/* mutate — для теста самой проверки: (таблица, id, ответ) → изменённый ответ */
function audit(o){ o=o||{}; const mut=o.mutate||((t,id,x)=>x), list=o.tasks||tasks();
  const R=new Map(), rec=(table,id,src)=>{ const key=table+':'+id; let r=R.get(key); if(!r) R.set(key,r={table, id, src, outputs:0, checked:0, wrong:new Map(), claims:new Set(), text:''}); return r; };
  const judge=(r,M,out)=>{ r.outputs++; if(!r.text) r.text=out.text; let any=false;
    const bad=(what)=>{ const w=r.wrong.get(what)||{variants:new Set(), text:out.text}; w.variants.add(M.key); r.wrong.set(what,w); };
    if(/СБОЙ /.test(out.text)) bad('сбой записи');
    for(const [name,re,fn] of CLAIMS){ const m=re.exec(out.text); if(!m) continue; let ok; try{ ok=fn(M,m,out.k); }catch(e){ ok=null; } if(ok==null) continue; any=true; r.claims.add(name); if(!ok) bad(name); }
    const vf=out.variant&&VERDICT[r.id]; if(vf){ const happens=vf(M,out); if(happens!=null){ any=true; r.claims.add('решение по координатам'); if(happens!==(out.v==='ok')) bad('решение «'+(out.v==='ok'?'так бывает':'ошибка')+'» по координатам'); } }
    if(any) r.checked++; };
  for(const e of SY.T) rec('symptom',e.id,e.src); for(const e of WI.ENTRIES) rec('whatif',e.id,e.src); WAYS.R.forEach((x,i)=>rec('ways','way-'+i,'метод'));
  for(const C of list){ const M=model(C);
    for(const e of SY.T) for(const x of outputsSymptom(e,C)) judge(rec('symptom',e.id,e.src),M,mut('symptom',e.id,x,M));
    for(const e of WI.ENTRIES) for(const x of outputsWhatif(e,C)) judge(rec('whatif',e.id,e.src),M,mut('whatif',e.id,x,M));
    WAYS.R.forEach((_,i)=>{ for(const x of outputsWays(C,i)) judge(rec('ways','way-'+i,'метод'),M,mut('ways','way-'+i,x,M)); });
    /* факты-тройки */
    const n=C.q.steps.length, seen=new Set();
    for(let k=0;k<n;k++){ const sets=[]; let a=[]; try{ a=YN.of(C,k)||[]; }catch(e){} for(const f of a) if(f.keys&&f.keys.length) sets.push(['yn-facts',f.t,f.keys,f.yes,f.no,f.views]);
      const d=C.site&&DZF.of(C,k); if(d) for(const f of d.facts) if(f.g==='rel'&&!/^pi/.test(f.k)) sets.push(['dzfacts',f.t,[String(f.k).split(' ').filter(w=>!/^pi\d$/.test(w))],['par','perp'].includes(f.v)?[f.v]:[], f.v==='-'?['par','perp']:/^!/.test(f.v)?[f.v.slice(1)]:[], f.p==null||f.p==='*'?'-':String(f.p)]);
      for(const [table,t,keys,yes,no,views] of sets){ const id=(C.site?C.site.d:C.q.type)+' '+keys.map(q=>q.join(' ')).join('|')+' ['+yes.join(' ')+(no.length?' !'+no.join(' !'):'')+'] '+views;
        if(seen.has(table+id)) continue; seen.add(table+id); const r=rec(table,id,'факт'); r.outputs++; if(!r.text) r.text=t;
        const f=mut(table,id,{keys, yes, no, views, t},M); let any=false;
        for(const words of f.keys) for(const c of checkTriple(M,words,f.yes,f.no,f.views,f.t)){ any=true; if(!c.ok){ const w=r.wrong.get(c.what)||{variants:new Set(), text:t}; w.variants.add(M.key); r.wrong.set(c.what,w); } }
        for(const [name,re,fn] of CLAIMS){ const m=re.exec(f.t); if(!m) continue; let ok; try{ ok=fn(M,m,k); }catch(e){ ok=null; } if(ok==null) continue; any=true; if(!ok){ const w=r.wrong.get(name)||{variants:new Set(), text:t}; w.variants.add(M.key); r.wrong.set(name,w); } }
        if(any) r.checked++; } } }
  const all=[...R.values()], wrong=all.filter(r=>r.wrong.size), right=all.filter(r=>!r.wrong.size&&r.checked), rest=all.filter(r=>!r.wrong.size&&!r.checked);
  return {all, wrong, right, rest, tasks:list.length}; }

const reason=r=>!r.outputs?'на вариантах и банке реплик не сработала':r.table==='yn-facts'||r.table==='dzfacts'?'свойство фигуры или приём из шага: направлений прямых в нём нет':r.src==='курс'?'общее утверждение курса или совет':r.src==='step'?'пересказ приёма из шага':'нет утверждения о геометрии варианта';

module.exports={audit, tasks, model, CLAIMS, VERDICT, TOL, checkTriple, reason};
if(require.main===module){ const r=audit();
  const by=a=>a.reduce((o,x)=>{ o[x.table]=(o[x.table]||0)+1; return o; },{});
  console.log('Задач: '+r.tasks+'. Записей: '+r.all.length);
  console.log('Проверено по координатам и верно: '+r.right.length+' '+JSON.stringify(by(r.right)));
  console.log('Неверно: '+r.wrong.length+' '+JSON.stringify(by(r.wrong)));
  for(const x of r.wrong) for(const [what,w] of x.wrong) console.log('  '+x.table+' '+x.id+' — '+what+' — в вариантах '+w.variants.size+': '+[...w.variants].slice(0,6).join(', ')+' — «'+w.text.slice(0,160)+'»');
  console.log('Программой не проверить: '+r.rest.length+' '+JSON.stringify(by(r.rest)));
  const why={}; for(const x of r.rest){ const k=reason(x); (why[k]=why[k]||[]).push(x); }
  for(const [k,a] of Object.entries(why)){ console.log('  '+k+': '+a.length); if(process.argv.includes('--list')) for(const x of a) console.log('    '+x.table+' '+x.id+' — '+String(x.text).slice(0,170)); } }
