/* РК3, этап «материал» (09.12): варианты, закрывающие оставшиеся типы билетов кафедры.
   csph: тор и цилиндр (lemc), тор-веретено и сфера (lsph); esph: тор и конус с осью ∥ x (xcone); шаг «Теорема Монжа»: два цилиндра, цилиндр и конус, два конуса;
   касательная к цилиндру с осью ∥ x (tocyl, xcyl). Каждый собирается, числа верны, всё, что называет текст шага, подписано,
   разборы разных типов не совпадают, рамка «Теорема Монжа» — там, где теорема применяется. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const GEN=require('../lib/rk3/gen');
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], sub=(a,b)=>a.map((v,i)=>v-b[i]), len=a=>Math.hypot(...a);
const V=[['csph','lemc'],['csph','lsph'],['esph','xcone'],['monge','yy'],['monge','cc'],['monge','kk'],['tocyl','xcyl']];
const strip=s=>String(s||'').replace(/<[^>]+>/g,'');
function labels(q,nm,bad){ const labs=new Set(), add=L=>(L||[]).forEach(x=>{ if(x.l) labs.add(strip(x.l).replace(/\s/g,'')); }); add(q.given);
  q.steps.forEach((s,k)=>{ add(s.it); if(!s.it||!s.it.length) bad.push(nm+' шаг '+(k+1)+': ничего не рисует');
    if(!s.x||!s.x.goal||!s.x.how||!s.x.how.length||!s.x.why||!s.x.chk||!s.x.err) bad.push(nm+' шаг '+(k+1)+': неполное объяснение');
    (strip(s.t).match(/(?<![A-Za-zА-Яа-я])[A-ZА-Я0-9][₀-₉0-9]?[′″‴]/g)||[]).forEach(tk=>{ if(!labs.has(tk)) bad.push(nm+' шаг '+(k+1)+': «'+tk+'»'); });
    if(/NaN|undefined|Infinity/.test(strip(s.t))) bad.push(nm+' шаг '+(k+1)+': NaN'); }); }

test('новые варианты собираются; подписи на чертеже для всего, что называет текст; объяснения полные',()=>{ const bad=[];
  for(const [t,k] of V) for(let s=1;s<=4;s++){ const q=GEN.make(t,s*13+1,false,k); if(!q){ bad.push(t+':'+k+' #'+s+' нет'); continue; } labels(q,t+':'+k+' #'+s,bad); }
  assert.deepEqual([...new Set(bad)].slice(0,10),[]); });

test('линия пересечения лежит на обеих поверхностях',()=>{
  for(const [t,k] of V.filter(v=>v[0]!=='tocyl')) for(let s=1;s<=3;s++){ const q=GEN.make(t,s*7+2,false,k), [A,B]=q.surfs;
    q.tr.flat().forEach(p=>{ assert.ok(Math.abs(A.f(p))<.05&&Math.abs(B.f(p))<.05,t+':'+k); }); } });

test('теорема Монжа: на π₂ линия — два отрезка через точки пересечения очерков, общая вписанная сфера, рамка в шаге',()=>{
  for(const k of ['yy','cc','kk']) for(let s=1;s<=4;s++){ const q=GEN.make('monge',s*5+3,false,k); assert.ok(q,k);
    const segs=q.steps[3].it.filter(x=>x.k==='res'&&x.a&&x.b); assert.equal(segs.length,2,k+': два отрезка');
    const d2=(p,a,b)=>{ const u=[b[0]-a[0],b[1]-a[1]], L=Math.hypot(...u), w=[p[0]-a[0],p[1]-a[1]]; return Math.abs(w[0]*u[1]-w[1]*u[0])/L; };
    /* F(p) = (−x·S, −z·S), S = 3,2: каждая точка линии — на прямой одного из двух отрезков (±0,5 мм) */
    q.tr.flat().forEach(p=>{ const P=[-p[0]*3.2,-p[2]*3.2]; assert.ok(Math.min(...segs.map(g=>d2(P,g.a,g.b)))<.5*3.2,k+': точка вне отрезков'); });
    assert.ok(q.steps.some(st=>st.box&&/Монжа/.test(st.box.t)&&/описаны около одной сферы/.test(st.box.d)),k+': рамка «Теорема Монжа»');
    assert.match(q.answer,/описаны около сферы/); } });

test('касательная к цилиндру с осью ∥ x: нормаль ⟂ оси и идёт через ось, плоскость содержит образующую и прямую m',()=>{
  for(let s=1;s<=8;s++){ const q=GEN.make('tocyl',s,false,'xcyl'); assert.ok(q); assert.equal(q.type,'tocyl'); const S=q.surf, A=q.A, n=q.n;
    assert.ok(Math.abs(S.f(A))<1e-6); assert.ok(Math.abs(n[0])<1e-3,'n ⟂ оси x');
    const w=sub(A,[A[0],S.Q[1],S.Q[2]]); assert.ok(Math.abs(Math.abs(dot(unitv(w),n))-1)<1e-3,'n — по радиусу к оси');
    assert.equal(q.view,'1'); assert.ok(q.coords.A[2]==null,'неизвестна высота'); } });
const unitv=a=>{ const L=len(a); return a.map(v=>v/L); };

test('пробный РК3: все типы билетов собираются, лист «два цилиндра» — с Б на цилиндре ∥ x',()=>{ const kinds=new Set();
  for(const p of [['csph','lemc'],['csph','lsph'],['monge','yy'],['monge','cc'],['monge','kk']]){ const r=GEN.sheet2(11,p); assert.ok(r,p.join(':')); kinds.add(r.qb.type+':'+r.qb.kind);
    const bad=[]; labels(r.qb,'Б '+p.join(':'),bad); labels(r.qv,'В '+p.join(':'),bad); assert.deepEqual([...new Set(bad)].slice(0,6),[]); }
  assert.ok(kinds.has('tocyl:xcyl'),'Б на горизонтальном цилиндре: '+[...kinds].join(', '));
  assert.ok(GEN.TICKV.some(p=>p[0]==='monge'&&p[1]==='kk')&&GEN.TICKV.some(p=>p[1]==='lsph')&&GEN.TICKV.some(p=>p[1]==='lemc'));
  /* 60 билетов: состав, Б — шаг группы B, у Б на цилиндре — нормаль ⟂ образующей и касательной к направляющей */
  const Bids=GEN.MAIN.filter(T=>T.g==='B').map(T=>T.id);
  for(let s=1;s<=60;s++){ const qs=GEN.ticket(s); assert.equal(qs.length,3,'билет '+s); const b=qs[1]; assert.ok(Bids.includes(b.type),'билет '+s+': Б — '+b.type);
    assert.ok(Math.abs(b.surf.f(b.A))<1e-4,'билет '+s+': A на поверхности'); const g=b.surf.k==='cyl'?b.surf.d:b.surf.k==='ocyl'?b.surf.w:null; if(g) assert.ok(Math.abs(dot(b.n,g))/len(g)<1e-3,'билет '+s+': n ⟂ образующей'); } });

test('разборы новых типов не повторяют друг друга',()=>{ const keys=V.map(([t,k])=>GEN.make(t,9,false,k).steps.map(s=>s.t.slice(0,50)).join('|'));
  assert.equal(new Set(keys).size,keys.length); });

test('шаг «Теорема Монжа» — в конце основных, теория вопроса билета у него',()=>{ const M=GEN.MAIN; assert.equal(M[M.length-1].id,'monge');
  const T=GEN.TOP('monge'); assert.match(T.th.q,/Теорема Монжа/); assert.ok(T.idea&&T.alg.length>=4&&T.traps.length>=3&&T.chk&&GEN.QS.monge.pre);
  const TH=require('../lib/rk3/theory'); assert.equal(TH.questions().filter(q=>/Монжа/.test(q.q)).length,1,'вопрос о Монже — один'); });
