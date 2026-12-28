/* Карта действий шага (live/acts.js): на конкретный вопрос — свой ответ; имена, посредники, круги и «верно / неверно» сверяются с решателем сайта
   (dz/ng/*, запускается здесь же в node:vm, без браузера). Ответов задачи нет; чужих вопросов не перехватывает. Моделей нет. */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), vm=require('vm');
const ROOT=path.join(__dirname,'..','..'), A=require('../lib/agent/ask/live/acts'), S=require('../lib/agent/sites'), F=require('../lib/agent/ask/live/facts'), PK=require('../lib/tutor/pack');

/* решатель сайта: чертёжное ядро из index.html + ядро ДЗ */
const SITE=(()=>{ let w=null; return ()=>{ if(w) return w; const any=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>'':k==='length'?0:any(), apply:any, construct:any, set:()=>true});
  w={console,Math,JSON,setTimeout,clearTimeout,performance,document:any(),localStorage:any(),navigator:any(),location:any(),addEventListener(){},requestAnimationFrame:()=>0,matchMedia:any,getComputedStyle:any}; w.window=w.self=w.globalThis=w; vm.createContext(w);
  const read=f=>fs.readFileSync(path.join(ROOT,f),'utf8'), draw=read('index.html').match(/<script>[\s\S]*?<\/script>/g).filter(b=>/const WB3 =|DRAW — векторный движок/.test(b));
  const run=(code,f)=>vm.runInContext(code,w,{filename:f}); run(read('kernel/dz.js'),'kernel/dz.js'); draw.forEach(b=>run(b.slice(8,-9),'index.html'));
  ['lib','2/variants','2/method','2/solver','4/variants','4/method','4/surf','4/solver','5/variants','5/method','5/solver-cone','5/solver'].forEach(f=>run(read('dz/ng/'+f+'.js'),f));
  return w; }; })();

const V=Array.from({length:30},(_,i)=>i+1);
const task=(d,n)=>S.taskOf({id:'d'+d+'v'+n});
const each=(d,f)=>{ for(const n of V){ const C=task(d,n); for(let k=0;k<C.q.steps.length;k++) f(C,k,n,d+' в.'+n+' шаг '+(k+1)); } };
const Q={compass:'куда ставить циркуль',connect:'какие точки тут соединять',why:'почему именно так',start:'с чего начать',check:'как проверить',from:'откуда берется точка',simple:'не понимаю, объясни проще'};
const PT=/(?<![A-Za-zА-Яа-я0-9₀-₉])[A-Z][₀-₉ₜ]*/g;   /* R120, ⌀ — числа условия, не имена */
/* имена точек в ответе: латинские буквы и номера перед штрихом или после слова «точка» */
const names=t=>{ t=t.replace(/R\d+/g,' '); const out=(t.match(PT)||[]).slice(); (t.match(/\d+(?=[′″])/g)||[]).forEach(x=>out.push(x)); for(const m of t.matchAll(/(?:точк\S*|конц\S*) ((?:\d+(?:, | и )?)+)/g)) out.push(...m[1].match(/\d+/g)); return out; };
const known=(C,k,n,d)=>{ const s=new Set(), v=PK.variant(d,n); (String(v.task).match(PT)||[]).forEach(x=>s.add(x)); v.steps.slice(0,k+1).forEach(st=>{ (st.title.match(PT)||[]).forEach(x=>s.add(x)); (String(st.short).match(PT)||[]).forEach(x=>s.add(x)); (String(st.short).match(/[AM]t/g)||[]).forEach(x=>s.add(x[0]+'ₜ')); st.points.forEach(p=>s.add(String(p.n))); }); return s; };
/* числа ответа задачи — тем же фильтром, что у check.js (facts.of().hot); номера точек и шагов — не числа ответа */
const hot=(C,t)=>F.of(C).hot(t.replace(/шаг\S* \d+/g,' ').replace(/(?:точк\S*|конц\S*) (?:\d+(?:, | и )?)+/g,' ').replace(/(?:например|в|у точки|точке) \d+(?![\d,]| ?мм)/g,' ').replace(/(?<![\d,])\d+(?=[′″])/g,' ').replace(/(?<![\d,])(?:\d+, )*\d+ и \d+(?![\d,])/g,' ').replace(/[A-Z][₀-₉]*/g,' '));

function common(d){ let steps=0; each(d,(C,k,n,id)=>{ steps++; const K=A.card(C,k); assert.ok(K,id+': нет карты'); const R={};
  for(const [i,q] of Object.entries(Q)){ const r=A.find(q,C,k); assert.ok(r&&r.intent===i,id+' «'+q+'» → '+(r&&r.intent)); R[i]=r.text; }
  const five=['compass','connect','why','start','check'].map(i=>R[i]); assert.equal(new Set(five).size,5,id+': одинаковые ответы '+five.join(' | '));
  const kn=known(C,k,n,d);
  for(const t of Object.values(R).concat((K.claims||[]).map(c=>c.text))){ for(const x of names(t)) assert.ok(kn.has(x),id+': имя «'+x+'» ещё не появлялось: '+t); assert.equal(hot(C,t),false,id+': число ответа: '+t); assert.ok(F.sents(t).length<=3,id+': длинно: '+t); }
  const yes=K.claims.filter(c=>c.v), no=K.claims.filter(c=>!c.v); assert.ok(yes.length>=2&&no.length>=2,id+': утверждения '+yes.length+'/'+no.length);
  for(const c of K.claims){ const r=A.find(c.say,C,k); assert.ok(r&&r.intent==='claim',id+' «'+c.say+'» → '+(r&&r.intent)); assert.equal(r.v,c.v,id+' «'+c.say+'» → '+r.text); assert.match(r.text,c.v?/^Да, верно\. /:/^Нет, неверно\. /); } });
  assert.ok(steps>=30*5,d); }

test('ДЗ 4: по всем вариантам и шагам свои ответы, имена с этого шага, чисел ответа нет',()=>common('ng4'));

test('ДЗ 4: посредники, круги, концы и видимость — как у решателя',()=>{ const w=SITE(), Dz=w.DZR.get('ng4'), P=require('../lib/agent/ask/live/acts4').PAIRS; let circles=0;
  for(const n of V){ const C=task('ng4',n), type=PK.variant('ng4',n).type, R=Dz._solve4(type,Dz.V[n]), B=R.sc.B; let num=0;
    /* номера точек раздаёт разбор: по каждой линии сверху вниз */
    R.lines.forEach(L=>L.chars.slice().sort((p,q)=>q.p[2]-p.p[2]).forEach(c=>{ c.n=++num; }));
    for(const L of R.lines){ const pair=B[L.a].nom+' ∩ '+B[L.b].nom, id='ng4 в.'+n+' '+pair, x=P[type+'|'+pair]; assert.ok(x,id);
      assert.equal(x.med,L.fk,id+': посредник');
      const k=C.q.steps.findIndex((s,i)=>PK.variant('ng4',n).steps[i].title==='Линия «'+pair+'»: опорные точки'), K=A.card(C,k), J=A.card(C,k+2);
      const chars=new Map(L.chars.map(c=>[String(c.n),c])); assert.deepEqual(K.pts.map(p=>p.n).sort(),[...chars.keys()].sort(),id+': номера точек');
      /* «раствор до точки»: окружность с центром на оси тела, проходящая через точку, целиком лежит на теле */
      for(const c of K.circ){ if(!c.through) continue; const p=chars.get(c.through).p, b=B[c.body], on=q=>Math.min(...b.patches.map(pc=>Math.abs(pc.f(q))));
        const seg=b.axes.filter(a=>a.v==='F'), i=c.on==='π₁'?2:1;
        let cx;
        if(b.sph) cx=b.sph.c; else if(c.on==='π₁'){ const [a,z]=seg[0].p, t=(p[2]-a[2])/(z[2]-a[2]); cx=[a[0]+(z[0]-a[0])*t, a[1], p[2]]; }
        else if(seg.length>1&&c.body!=='T'){ const h=seg.find(s=>Math.abs(s.p[0][2]-s.p[1][2])<1e-9), v=seg.find(s=>Math.abs(s.p[0][0]-s.p[1][0])<1e-9); cx=[v.p[0][0],p[1],h.p[0][2]]; }
        else cx=R.G.ecc?R.G.ecc.T.c:null;
        assert.ok(cx,id+' центр '+c.body);
        const [u,v]=c.on==='π₁'?[0,1]:[0,2]; for(const a of [0.15,-0.15]){ const q=p.slice(), du=p[u]-cx[u], dv=p[v]-cx[v]; q[u]=cx[u]+du*Math.cos(a)-dv*Math.sin(a); q[v]=cx[v]+du*Math.sin(a)+dv*Math.cos(a);
          assert.ok(on(p)<0.06,id+' точка '+c.through+' на '+b.nom+' '+on(p)); assert.ok(on(q)<0.06,id+' круг '+b.nom+' через '+c.through+' '+on(q)+' ('+i+')'); } circles++; }
      /* концы и видимость шага соединения */
      const ends=K.pts.filter(p=>/конец линии/.test(p.why)).map(p=>p.n), open=L.m.lines.filter(l=>!l.closed);
      for(const e of ends){ const p=chars.get(e).p; assert.ok(open.some(l=>[l.pts[0],l.pts[l.pts.length-1]].some(q=>Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])<4.5)),id+': конец '+e); }
      const hidden=v=>L.m.lines.some(l=>R.sc.visRuns(l.pts,v).some(r=>!r.vis)), all=J.claims.find(c=>/вся линия/.test(c.say)); assert.equal(all.v,!hidden('F')&&!hidden('H'),id+': видимость');
      assert.equal(J.claims.find(c=>/по номерам/.test(c.say)).v,false); }
    R.sc.free(); }
  assert.ok(circles>=45,'кругов проверено '+circles); });

test('ДЗ 2: по всем вариантам и шагам свои ответы, имена с этого шага, чисел ответа нет',()=>common('ng2'));

test('ДЗ 2: раствор циркуля, середина, построения и видимость — по координатам решателя',()=>{ const sub=(a,b)=>a.map((x,i)=>x-b[i]), len=a=>Math.hypot(...a), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const SUB='₀₁₂₃₄₅₆₇₈₉'; let pairs=0, levels=0, radii=0;
  for(const n of V){ const C=task('ng2',n), v=PK.variant('ng2',n), P=new Map(), id='ng2 в.'+n;
    for(const m of String(v.task).matchAll(/([A-Z])\((\d+(?:,\d+)?); (\d+(?:,\d+)?); (\d+(?:,\d+)?)\)/g)) P.set(m[1],m.slice(2,5).map(x=>+x.replace(',','.')));
    v.steps.forEach(s=>s.points.forEach(p=>{ if(p.x!=null&&!P.has(String(p.n))) P.set(String(p.n),[p.x,p.y,p.z]); }));
    const G=x=>{ const p=P.get(x); assert.ok(p,id+': нет точки '+x); return p; }, ab=()=>len(sub(G('A'),G('B')));
    /* конкурирующие точки 5–8 в пакете без координат — берём с чертежа решателя: F = [−x, −z]·S, H = [−x, y]·S */
    { const w=SITE(), sc=vm.runInContext('NGLIB.S',w), at={}; const t=w.DZR.solve('ng2',n).task; t.steps.forEach(s=>s.add.forEach(it=>{ if(it&&it.t==='pt'&&it.l) String(it.l).split('≡').forEach(l=>{ if(/^\d[′″]$/.test(l)) at[l]=it.at; }); }));
      for(const l of Object.keys(at)) if(l.endsWith('′')){ const k=l.slice(0,-1), h=at[l], f=at[k+'″']; if(f) P.set(k,[-h[0]/sc,h[1]/sc,-f[1]/sc]); } }
    C.q.steps.forEach((_,k)=>{ const K=A.card(C,k), M=K.meta, at=id+' шаг '+(k+1);
      if(K.kind==='segment'){ assert.ok(Math.abs(len(sub(G(M.end),G('A')))-M.len)<0.3,at+' длина'); assert.ok(K.compass.includes('Центр — '+M.center)&&K.compass.includes(M.len+' мм'),at); radii++; }
      if(K.kind==='onRay'){ assert.ok(Math.abs(len(sub(G('D'),G('A')))-ab())<0.3,at+' AD = AB'); const u=sub(G('D'),G('A')), w=sub(G('K'),G('A')); assert.ok(len(cross(u,w))/len(w)<0.3,at+' D на AK'); assert.ok(K.compass.includes('раствор — A'+M.view+'B₀'),at); radii++; }
      if(K.kind==='cubeEdge'){ assert.ok(Math.abs(len(sub(G('A₁'),G('A')))-ab())<0.3,at+' AA₁ = AB'); for(const s of ['B','D']) assert.ok(Math.abs(dot(sub(G('A₁'),G('A')),sub(G(s),G('A'))))/ab()<0.4,at+' AA₁ ⟂ грани'); radii++; }
      if(K.kind==='middle') assert.ok(len(sub(G('K'),G('B').map((x,i)=>(x+G('C')[i])/2)))<0.2,at);
      if(K.kind==='level'){ for(const [kind,axis] of [['h',2],['f',1]]){ const m=M[kind], p=G(m.n), [a,b]=[G(m.side[0]),G(m.side[1])]; assert.ok(Math.abs(p[axis]-G(m.through)[axis])<0.2,at+' '+kind+': одна координата'); assert.ok(len(cross(sub(p,a),sub(b,a)))/len(sub(b,a))<0.3,at+' '+m.n+' на стороне'); levels++; } }
      if(K.kind==='normal'){ const d=sub(G(v.steps[k+1].points.map(p=>String(p.n)).pop()),G('A')); for(const s of ['B','C']) assert.ok(Math.abs(dot(d,sub(G(s),G('A'))))/len(d)/len(sub(G(s),G('A')))<0.01,at+' n ⟂ α'); }
      if(K.kind==='meet'){ const p=G(M.V), e=G('E'), f=G('F'); assert.ok(len(cross(sub(p,e),sub(f,e)))/len(sub(f,e))<0.3,at+' на EF'); }
      /* кто кого закрывает: у точки на верхнем ребре больше y (на π₂) или z (на π₁), а проекции пары совпадают */
      if(K.kind==='visibility') for(const r of M.pairs){ const top=r.a.edge===r.over?r.a:r.b, low=top===r.a?r.b:r.a, i=r.on==='π₂'?1:2, j=r.on==='π₂'?2:1, p=G(top.n), q=G(low.n);
        assert.equal(top.edge,r.over,at); assert.ok(p[i]>q[i],at+' видимость '+r.over); assert.ok(Math.abs(p[0]-q[0])<0.3&&Math.abs(p[j]-q[j])<0.3,at+' проекции совпадают');
        for(const x of [top,low]){ const [a,b]=x.edge.match(new RegExp('[A-Z]['+SUB+']?','g')).map(G), pt=G(x.n); assert.ok(len(cross(sub(pt,a),sub(b,a)))/len(sub(b,a))<0.4,at+' '+x.n+' на '+x.edge); } pairs++; } }); }
  assert.ok(pairs>=55&&levels>=60&&radii>=40,[pairs,levels,radii].join(' ')); });

test('ДЗ 5: по всем вариантам и шагам свои ответы, имена с этого шага, чисел ответа нет',()=>common('ng5'));

test('ДЗ 5: круги и раствор — из окружностей решателя, точки P, Q и K — по координатам',()=>{ const sub=(a,b)=>a.map((x,i)=>x-b[i]), len=a=>Math.hypot(...a); const w=SITE(), sc=vm.runInContext('NGLIB.S',w), types=new Set(); let circs=0, ks=0;
  for(const n of V){ const C=task('ng5',n), v=PK.variant('ng5',n), type=v.type, id='ng5 в.'+n, P=new Map(); types.add(type);
    v.steps.forEach(s=>s.points.forEach(p=>{ if(p.x!=null&&!P.has(String(p.n))) P.set(String(p.n),[p.x,p.y,p.z]); }));
    const G=x=>{ const p=P.get(x); assert.ok(p,id+': нет точки '+x); return p; };
    const t=w.DZR.solve('ng5',n).task, steps=[].concat(...t.parts.map(p=>p.steps));
    /* числа поверхности из условия: ось, основание(я), радиус очерка */
    const D=+/[⌀Ø](\d+)/.exec(v.task)[1], ax=/x = (\d+), y = (\d+)/.exec(v.task), cyl=/центры \((\d+); (\d+); (\d+)\) и \((\d+); (\d+); (\d+)\)/.exec(v.task), z0=+((/на плоскости z = (\d+)/.exec(v.task)||/на z = (\d+)/.exec(v.task)||[])[1]||0), R=+(/R(\d+)/.exec(v.task)||[])[1];
    const axis=z=>{ if(!cyl) return [+ax[1],+ax[2]]; const a=cyl.slice(1,4).map(Number), b=cyl.slice(4).map(Number), f=(z-a[2])/(b[2]-a[2]); return [a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f]; };
    C.q.steps.forEach((_,k)=>{ const K=A.card(C,k), title=v.steps[k].title, at=id+' шаг '+(k+1);
      if(/^Образующие: P|^Образующие через/.test(title)){ assert.equal(K.meta.diam,D,at); for(const x of K.meta.pts){ const p=G(x), c=axis(p[2]); assert.ok(Math.abs(Math.hypot(p[0]-c[0],p[1]-c[1])-D/2)<0.3,at+' '+x+' на окружности основания с центром '+K.meta.center); } }
      if(/^Параллели/.test(title)){ /* центр и радиусы — из circ решателя: центр — проекция оси на π₁, каждая точка i′ на своей окружности, радиус — до очерка на высоте точки */
        const add=steps[k].add.filter(Boolean), circ=add.filter(a=>a.t==='circ'), pt=add.filter(a=>a.t==='pt'), c=axis(0); assert.ok(circ.length>=3,at);
        for(const o of circ){ assert.ok(Math.abs(o.c[0]+c[0]*sc)<0.5&&Math.abs(o.c[1]-c[1]*sc)<0.5,at+' центр окружности — ось на π₁'); circs++; }
        for(const x of K.meta.pts){ const q=pt.find(p=>p.l===x+'′'); if(!q) continue; const r=Math.hypot(q.at[0]+c[0]*sc,q.at[1]-c[1]*sc), o=circ.find(o=>Math.abs(o.r-r)<0.6); assert.ok(o,at+' '+x+'′ на окружности'); const f=pt.find(p=>String(p.l).split('≡').includes(x+'″')); assert.ok(f,at+' нет '+x+'″'); const z=-f.at[1]/sc; assert.ok(Math.abs(o.r/sc-(Math.sqrt(R*R-z*z)-(R-D/2)))<0.4,at+' раствор до очерка '+x); } }
      if(/^Точки пересечения/.test(title)){ const a=G('K₁'), b=G('K₂'), m=a.map((x,i)=>(x+b[i])/2);
        const rad=(p)=>{ const c=axis(p[2]); return Math.hypot(p[0]-c[0],p[1]-c[1]); };
        const H=type==='cone'?+/высота (\d+)/.exec(v.task)[1]:0, surf=p=>type==='cyl'?D/2:type==='cone'?D/2*(z0+H-p[2])/H:Math.sqrt(R*R-(p[2]-z0)**2)-(R-D/2);
        for(const p of [a,b]) assert.ok(Math.abs(rad(p)-surf(p))<0.4,at+' K на поверхности '+(rad(p)-surf(p))); assert.ok(rad(m)<surf(m)-0.3,at+' между K₁ и K₂ прямая внутри тела'); ks++; }
      if(/^Нормаль через центр/.test(title)){ const c=G('C'), kk=G(K.meta.K); assert.ok(Math.abs(len(sub(c,kk))-K.meta.R)<0.5,at+' |KC| = R'); assert.ok(c[2]-z0<0.2,at+' C на уровне основания'); } }); }
  assert.deepEqual([...types].sort(),['cone','cyl','ogive']); assert.ok(circs>=30&&ks===30,circs+' '+ks); });

test('ДЗ 4: невнятный и чужой вопрос не перехватывает',()=>{ const C=task('ng4',8);
  for(const q of ['почему горизонталь а не фронталь','что такое тор','какая погода','дай ответ','как это построить','что дальше','а это что за линия','сколько ветвей в ответе','как соединить точку 9 с точкой 40','мне не нравится']) assert.equal(A.find(q,C,1),null,q);
  assert.equal(A.find('куда ставить циркуль',task('ng5',1),0)&&A.find('почему горизонталь а не фронталь',task('ng5',1),0),null);
  for(const q of ['покажи где тут гипотенуза?','а гипотенуза это что?','дай мне лекало по точкам?']) for(const [d,k] of [['ng2',3],['ng4',3],['ng5',1]]) assert.notEqual((A.find(q,task(d,1),k)||{}).intent,'claim',d+' '+q);
  assert.equal(A.card({site:{d:'wb-ig',n:'7'}},0),null);   /* без карты действий — тетрадь; у ДЗ 3–6 карта есть (dzig.js) */
  for(const d of ['ng1','ng3']) for(const q of ['какая погода','дай ответ','что дальше','мне не нравится','где купить зимнюю резину','сколько спят коалы','объясни почему курс валют скачет','хочу выучить испанский с чего начать']) assert.equal(A.reply(q,task(d,1),1),null,d+' '+q); });
