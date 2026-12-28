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
const PT=/(?<![A-Za-zА-Яа-я0-9₀-₉])[A-Z][₀-₉ₜ]*/g;
/* имена точек в ответе: латинские буквы и номера перед штрихом или после слова «точка» */
const names=t=>{ const out=(t.match(PT)||[]).slice(); (t.match(/\d+(?=[′″])/g)||[]).forEach(x=>out.push(x)); for(const m of t.matchAll(/(?:точк\S*|конц\S*) ((?:\d+(?:, | и )?)+)/g)) out.push(...m[1].match(/\d+/g)); return out; };
const known=(C,k,n,d)=>{ const s=new Set(), v=PK.variant(d,n); (String(v.task).match(PT)||[]).forEach(x=>s.add(x)); v.steps.slice(0,k+1).forEach(st=>{ (st.title.match(PT)||[]).forEach(x=>s.add(x)); st.points.forEach(p=>s.add(String(p.n))); }); return s; };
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

test('ДЗ 4: невнятный и чужой вопрос не перехватывает',()=>{ const C=task('ng4',8);
  for(const q of ['почему горизонталь а не фронталь','что такое тор','какая погода','дай ответ','как это построить','что дальше','а это что за линия','сколько ветвей в ответе','как соединить точку 9 с точкой 40','мне не нравится']) assert.equal(A.find(q,C,1),null,q);
  assert.equal(A.card(task('ng1',1),1),null); assert.equal(A.find('куда ставить циркуль',task('ng3',1),1),null); });
