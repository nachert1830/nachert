/* ═══════════ Откуда точка (05.12.2026) ═══════════
   «Как мы получили точку 7?» — ответ по каждой подписанной точке любого разбора по шагам (тетрадь, ДЗ, курс, тренировка),
   без модели и без сети. Чертёж читается как построение (тот же подход, что у проверки «Евклид», tests/euclid.js):
     1) шаг, на котором точка впервые появилась;
     2) линии, уже нарисованные к этому шагу, которые через неё проходят: линия связи (из какой точки), подписанная прямая или
        след, отрезок между подписанными точками (ребро S′L′), окружность или дуга (с каким центром), кривая (очерк, линия
        сечения), ось x. Две линии — точка их пересечения; одна — точка на ней;
     3) фразы пояснения этого шага, где точка названа (у решателей ДЗ — ещё строка «по точкам»: координаты и посредник).
   Числа в ответе — только из текста разбора: радиусы и расстояния с чертежа не пересчитываются (масштаб у задач разный).
   ORIGIN.find(part, q)            → имена точек части по запросу «7», «7′», «A1», «2₁»
   ORIGIN.explain(part, name, o)   → {name, step, title, html, see:[имена для подсветки]} | null
   ORIGIN.newPoints(part, k)       → подписи точек, появившихся на шаге k
   ORIGIN.hl(svg, names)           → подписи на чертеже мигают (data-l у подписей точек — DRAW.text) */
(function(){
'use strict';
const TP=0.06, TC=0.7;   /* на линии / на кривой (ломаная) — в единицах чертежа: чертежи посчитаны, а не нарисованы */
const strip=s=>String(s==null?'':s).replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fin=p=>Array.isArray(p)&&p.length>=2&&isFinite(p[0])&&isFinite(p[1]);
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]], dot=(a,b)=>a[0]*b[0]+a[1]*b[1], crs=(a,b)=>a[0]*b[1]-a[1]*b[0], len=a=>Math.hypot(a[0],a[1]), d2=(a,b)=>len(sub(a,b));
const unit=a=>{ const l=len(a)||1; return [a[0]/l,a[1]/l]; };
const PRIME=/[′″‴]+$|(?:ᴵⱽ|ⱽᴵ|ⱽ|ᴵ)+$/;
const names=l=>strip(l).split(/\s*[≡=]\s*/).map(x=>x.replace(/^\(|\)$/g,'').trim()).filter(Boolean);
const baseOf=n=>n.replace(PRIME,'');
const fieldOf=n=>/‴$/.test(n)?'π₃':/″$/.test(n)?'π₂':/′$/.test(n)?'π₁':/ᴵⱽ$/.test(n)?'π₄':/ⱽ$/.test(n)?'π₅':'';
const SUBS='₀₁₂₃₄₅₆₇₈₉';
/* запрос студента → имя: «A1» → A₁, «7'» → 7′, «7''» / «7"» → 7″ */
function norm(q){ q=String(q||'').trim().replace(/[«»"]/g,m=>m==='"'?'″':'').replace(/''/g,'″').replace(/'/g,'′').replace(/`/g,'′');
  q=q.replace(/^([A-Za-zА-ЯЁа-яё])(\d+)/,(m,a,d)=>a+[...d].map(c=>SUBS[+c]).join('')).replace(/_(\d)/g,(m,d)=>SUBS[+d]);
  const lat={'А':'A','В':'B','С':'C','Е':'E','К':'K','М':'M','Н':'H','О':'O','Р':'P','Т':'T','Х':'X'};
  return q.replace(/^[А-ЯЁ]/,c=>lat[c]||c); }

/* элементы по стадиям: 0 — «дано», k — шаг k */
function stages(part){ return [part.given||[]].concat((part.steps||[]).map(s=>s.add||[])); }
function points(part){ const P=[]; stages(part).forEach((arr,si)=>arr.forEach(it=>{ if(it&&it.t==='pt'&&fin(it.at)&&it.l) names(it.l).forEach(n=>{ if(!P.some(q=>q.n===n)) P.push({n,at:it.at,si,it}); }); })); return P; }

/* линия — носитель точки */
function arcOf(ps){ if(!ps||ps.length<7) return null; const a=ps[0], b=ps[Math.floor(ps.length/2)], c=ps[ps.length-1];
  const D=2*(a[0]*(b[1]-c[1])+b[0]*(c[1]-a[1])+c[0]*(a[1]-b[1])); if(Math.abs(D)<1e-9) return null;
  const s=p=>p[0]*p[0]+p[1]*p[1], cx=(s(a)*(b[1]-c[1])+s(b)*(c[1]-a[1])+s(c)*(a[1]-b[1]))/D, cy=(s(a)*(c[0]-b[0])+s(b)*(a[0]-c[0])+s(c)*(b[0]-a[0]))/D, r=Math.hypot(a[0]-cx,a[1]-cy);
  return ps.every(p=>Math.abs(Math.hypot(p[0]-cx,p[1]-cy)-r)<0.05)?{c:[cx,cy],r}:null; }
function carriers(it){ const out=[]; if(!it) return out;
  const S=(a,b,kind)=>{ if(fin(a)&&fin(b)&&d2(a,b)>0.5) out.push({kind:kind||'seg',a,b,it}); };
  if(it.t==='seg'||it.t==='vec'||it.t==='ln') S(it.a,it.b);
  else if(it.t==='line') S(it.a,it.b,'line');
  else if(it.t==='conn'||it.t==='hconn'){ if(Array.isArray(it.p)) for(let i=1;i<it.p.length;i++) S(it.p[i-1],it.p[i],'conn'); else S(it.a,it.b,'conn'); }
  else if(it.t==='axis') out.push({kind:'axis',it});
  else if((it.t==='circ'||it.t==='arc')&&fin(it.c)&&it.r>0.5) out.push({kind:'circ',c:it.c,r:it.r,it});
  else if((it.t==='poly'||it.t==='curve')&&Array.isArray(it.p)&&it.p.every(fin)){ const o=arcOf(it.p);
    if(o) out.push({kind:'circ',c:o.c,r:o.r,it,arc:true});
    else if(it.p.length<=6){ for(let i=1;i<it.p.length;i++) S(it.p[i-1],it.p[i]); if(it.close) S(it.p[it.p.length-1],it.p[0]); }
    else out.push({kind:'curve',ps:it.close?it.p.concat([it.p[0]]):it.p,it}); }
  return out; }
function onC(P,c){
  if(c.kind==='axis') return Math.abs(P[1])<TP;
  if(c.kind==='circ') return Math.abs(d2(P,c.c)-c.r)<TP*2;
  if(c.kind==='curve'){ for(let i=1;i<c.ps.length;i++){ const a=c.ps[i-1], b=c.ps[i], d=sub(b,a), L=dot(d,d); if(L<1e-12) continue; let t=Math.max(0,Math.min(1,dot(sub(P,a),d)/L)); if(d2(P,[a[0]+d[0]*t,a[1]+d[1]*t])<TC) return true; } return false; }
  const d=sub(c.b,c.a), L=len(d), u=unit(d); if(Math.abs(crs(u,sub(P,c.a)))>=TP) return false;
  if(c.kind==='line') return true; const t=dot(sub(P,c.a),u)/L; return t>-0.03&&t<1.03; }
const dirOf=c=>c.kind==='axis'?[1,0]:c.a?unit(sub(c.b,c.a)):null;

/* как назвать линию — по её подписи, по подписанным точкам на ней, по виду */
function nameC(c,P,pts,si,self){
  const at=p=>pts.filter(q=>q.si<=si&&d2(q.at,p)<TP*2&&q.n!==self);
  const l=strip(c.it&&c.it.l||'').trim();
  if(c.kind==='axis') return {txt:'ось x',see:[]};
  if(c.kind==='conn'){ const on=pts.filter(q=>q.si<=si&&q.n!==self&&onC(q.at,c)&&d2(q.at,P)>1);
    const sb=baseOf(self), mate=on.find(q=>baseOf(q.n)===sb)||on.find(q=>baseOf(q.n).replace(/[₀-₉]+$/,'')===sb.replace(/[₀-₉]+$/,''))||on[0];
    return mate?{txt:'линия связи из '+mate.n,see:[mate.n],mate:mate.n}:{txt:'линия связи',see:[]}; }
  if(c.kind==='circ'){ const ctr=at(c.c)[0]; const w=c.arc||c.it.t==='arc'?'дуга':'окружность';
    if(l) return {txt:w+' '+l,see:[]};
    return ctr?{txt:w+' с центром '+ctr.n,see:[ctr.n]}:{txt:w+(c.it.k==='aux'||c.it.col?' — сечение посредником':''),see:[]}; }
  if(c.kind==='curve'){ const k=c.it.k||'main';
    if(l) return {txt:'кривая '+l,see:[]};
    return {txt:/^res/.test(k)?'построенная кривая (линия ответа)':/^aux/.test(k)||c.it.col?'вспомогательная кривая — сечение посредником':'очерк (контур) тела',see:[]}; }
  if(l){ const tr=/^[hfp][₀₁₂₃0]/.test(l)||/₀/.test(l); return {txt:(tr?'след ':'прямая ')+l,see:[]}; }
  if(/^axis/.test(c.it.k||'')) return {txt:'осевая (штрихпунктирная) линия',see:[]};
  const ea=at(c.a)[0], eb=at(c.b)[0], sb=baseOf(self);
  /* отрезок от проекции той же точки на другом поле (перенос на новую плоскость проекций, π₃) — это линия связи */
  { const e=[ea,eb].find(q=>q&&baseOf(q.n)===sb&&fieldOf(q.n)!==fieldOf(self)); if(e) return {txt:'линия связи из '+e.n,see:[e.n],mate:e.n}; }
  if(ea&&eb&&fieldOf(ea.n)===fieldOf(eb.n)&&fieldOf(ea.n)){ const f=ea.n.match(PRIME)[0]; return {txt:'прямая '+baseOf(ea.n)+f+baseOf(eb.n)+f,see:[ea.n,eb.n]}; }
  if(ea||eb){ const e=ea||eb; return {txt:'прямая через '+e.n,see:[e.n]}; }
  const on=pts.filter(q=>q.si<=si&&q.n!==self&&onC(q.at,c)&&d2(q.at,P)>1).slice(0,2);
  if(on.length===2&&fieldOf(on[0].n)===fieldOf(on[1].n)&&fieldOf(on[0].n)){ const f=on[0].n.match(PRIME)[0]; return {txt:'прямая '+baseOf(on[0].n)+f+baseOf(on[1].n)+f,see:on.map(q=>q.n)}; }
  if(on.length) return {txt:'прямая через '+on[0].n,see:[on[0].n]};
  const k=c.it.k||'main'; return {txt:/^res/.test(k)?'линия ответа':/^aux/.test(k)||c.it.col?'вспомогательная прямая':'линия контура тела (ребро)',see:[]}; }

/* фразы пояснения, где точка названа */
function stepTexts(st){ if(!st) return {main:[],per:[]}; const main=[], per=[];
  [st.t,st.d,st.why].forEach(x=>{ if(x) main.push(strip(x)); });
  if(st.tbl){ if(/hw-ladder/.test(st.tbl)&&typeof document!=='undefined'){ const d=document.createElement('div'); d.innerHTML=st.tbl;
      ['l3','l2'].forEach(c=>{ const e=d.querySelector('details.'+c+'>div'); if(e) main.push(strip(e.innerHTML)); });
      const e4=d.querySelector('details.l4>div'); if(e4) strip(e4.innerHTML).split('\n').forEach(s=>{ if(s.trim()) per.push(s.trim()); }); }
    else if(!/<table/.test(st.tbl)) main.push(strip(st.tbl)); }
  return {main,per}; }
const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function mentions(texts,n){ const b=baseOf(n), full=new RegExp('(^|[^\\p{L}\\p{N}₀-₉])'+reEsc(n)+'(?![\\p{L}\\p{N}₀-₉])','u'), bare=new RegExp('(^|[^\\p{L}\\p{N}₀-₉=+−\\-.,])'+reEsc(b)+'(?=[′″‴₀-₉]|[,\\s]|$)(?![\\s]*(мм|°|%))','u');
  const sents=[]; texts.forEach(t=>String(t).split(/(?<=[.!?;])\s+(?=[А-ЯЁA-Z0-9«(])/).forEach(s=>{ s=s.trim(); if(s&&!sents.includes(s)) sents.push(s); }));
  const a=sents.filter(s=>full.test(s)); if(a.length) return a.slice(0,2);
  return sents.filter(s=>bare.test(s)).slice(0,2); }
function perLine(per,n){ const b=baseOf(n).replace(/[₀-₉]+$/,''); return per.find(s=>new RegExp('^'+reEsc(b)+'(?:[₀-₉]+)?\\s*\\(').test(s))||per.find(s=>new RegExp('^'+reEsc(baseOf(n))+'\\b').test(s))||''; }

function find(part,q){ const P=points(part), n=norm(q); if(!n) return [];
  let r=P.filter(p=>p.n===n); if(r.length) return r.map(p=>p.n);
  const b=baseOf(n), hasMark=b!==n;
  r=P.filter(p=>hasMark?baseOf(p.n).replace(/[₀-₉]+$/,'')===b&&fieldOf(p.n)===fieldOf(n):baseOf(p.n)===b||baseOf(p.n).replace(/[₀-₉]+$/,'')===b);
  if(!r.length) r=P.filter(p=>baseOf(p.n).toLowerCase()===b.toLowerCase());
  return r.sort((x,y)=>x.si-y.si).map(p=>p.n); }

function newPoints(part,k){ return points(part).filter(p=>p.si===k).map(p=>p.n); }

function explain(part,name,o){ o=o||{}; const P=points(part), me=P.find(p=>p.n===name); if(!me) return null;
  const si=me.si, st=si>0?(part.steps||[])[si-1]:null, title=st?strip(st.t).trim():'';
  const where=si===0?'дана в условии':'появилась на шаге '+si+(title?' «'+esc(title)+'»':'');
  let html='<b>Точка '+esc(name)+'</b> — '+where+'.', see=[name], how='';
  if(si>0){
    /* линии того же шага, проведённые ЧЕРЕЗ найденную точку (сторона сечения, кривая ответа), — следствие, а не построение:
       их не считаем; линии связи и вспомогательные линии шага — считаем (точку на них и находят) */
    const after=c=>{ if(c.s!==si||c.kind==='conn'||c.kind==='axis') return false; const k=String(c.it.k||'main'); if(/^aux/.test(k)||c.it.col&&!/^res/.test(k)) return false;
      if(c.kind==='curve') return true; if(c.kind==='circ') return /^res/.test(k); return d2(c.a,me.at)<TP*2||d2(c.b,me.at)<TP*2||/^res/.test(k); };
    const C=[]; stages(part).slice(0,si+1).forEach((arr,s)=>arr.forEach(it=>carriers(it).forEach(c=>{ c.s=s; if(onC(me.at,c)&&!after(c)) C.push(c); })));
    /* одна линия — один носитель (ломаная линия связи даёт несколько кусков); порядок: линия связи, подписанные, окружности, остальное */
    const rank=c=>c.kind==='conn'?0:strip(c.it.l||'')?1:c.kind==='circ'?2:c.kind==='curve'?4:c.kind==='axis'?5:3;
    const uniq=[]; C.sort((a,b)=>rank(a)-rank(b)||a.s-b.s).forEach(c=>{ const d=dirOf(c); if(uniq.some(u=>u.it===c.it)) return;
      if(c.kind==='circ'&&uniq.some(u=>u.kind==='circ'&&d2(u.c,c.c)<TP*2&&Math.abs(u.r-c.r)<TP*2)) return;   /* окружность и её дуга — одна линия */
      if(d&&uniq.some(u=>{ const e=dirOf(u); return e&&u.kind!=='circ'&&u.kind!=='curve'&&Math.abs(crs(d,e))<1e-3&&Math.abs(crs(e,sub(c.a||[0,0],u.a||[0,0])))<TP; })) return; uniq.push(c); });
    const two=[]; uniq.forEach(c=>{ if(two.length>=2) return; const d=dirOf(c); if(two.length===1&&d){ const e=dirOf(two[0]); if(e&&Math.abs(crs(d,e))<1e-3) return; } two.push(c); });
    const nm=two.map(c=>Object.assign(nameC(c,me.at,P,si,name),{s:c.s}));
    nm.forEach(x=>x.see.forEach(n=>{ if(!see.includes(n)) see.push(n); }));
    const tag=x=>esc(x.txt)+(x.s===0?' (дано)':x.s<si?' (шаг '+x.s+')':'');
    if(nm.length===2) how='пересечение двух линий: '+tag(nm[0])+' и '+tag(nm[1])+'.';
    else if(nm.length===1) how=nm[0].mate?'перенесена с '+esc(nm[0].mate)+' по линии связи'+(nm[0].s<si?' (шаг '+nm[0].s+')':'')+'; где именно на ней — сказано в пояснении шага ниже.':'лежит на линии: '+tag(nm[0])+'; где именно на ней — сказано в пояснении шага ниже.';
    else how='поставлена по данным (координаты или размер, отложенный циркулем) — см. пояснение шага.';
    html+='<br><b>Как построена:</b> '+how;
    const mate=nm.length===2&&nm.find(x=>x.mate); if(mate){ const m=P.find(p=>p.n===mate.mate); if(m&&m.si<si) html+=' Сначала нашли '+esc(m.n)+(m.si?' (шаг '+m.si+')':' (дано)')+', отсюда по линии связи — '+esc(name)+'.'; } }
  const T=stepTexts(st), pl=perLine(T.per,name), ms=si>0?mentions(T.main,name):[];
  if(si===0){ const tx=[o.q,o.intro,o.data].map(strip).join(' '), b=baseOf(name).replace(/[₀-₉]+$/,''), m=new RegExp('(^|[^\\p{L}])'+reEsc(b)+'\\s*\\(([^()]{3,40})\\)','u').exec(tx);
    if(m) html+=' Координаты в условии: '+esc(b)+'('+esc(m[2])+').'; }
  if(pl) html+='<br><b>По точкам:</b> '+esc(pl);
  if(ms.length) html+='<br><b>Из пояснения шага:</b> «'+ms.map(esc).join(' ')+'»';
  else if(si>0&&!pl){ const d=T.main[1]||T.main[2]||''; const f=String(d).split(/(?<=[.!?])\s+(?=[А-ЯЁA-Z0-9«(])/)[0]; if(f) html+='<br><b>Что делаем на шаге:</b> «'+esc(f)+'»'; }
  return {name,step:si,title,html,see}; }

/* подписи на чертеже мигают: у подписи точки — data-l (сырое имя, DRAW.text) */
function hl(svg,ns){ if(!svg) return; const set=new Set(ns||[]);
  svg.querySelectorAll('text[data-l]').forEach(t=>{ const hit=names(t.getAttribute('data-l')).some(n=>set.has(n)); if(!hit) return; t.classList.remove('or-hl'); void t.getBoundingClientRect(); t.classList.add('or-hl'); setTimeout(()=>t.classList.remove('or-hl'),3200); }); }

/* касание чертежа → подпись ближайшей точки (по подписи или по самой точке, ≤ 16 px экрана) */
function hit(svg,ev){ if(!svg||!svg.getScreenCTM) return null; const t=ev.target&&ev.target.closest&&ev.target.closest('text[data-l]'); if(t) return names(t.getAttribute('data-l'));
  const m=svg.getScreenCTM(); if(!m) return null; const sc=Math.hypot(m.a,m.b)||1; let best=null, bd=16/sc;
  svg.querySelectorAll('text[data-l]').forEach(x=>{ const ax=+x.getAttribute('data-ax'), ay=+x.getAttribute('data-ay'); if(!isFinite(ax)) return;
    const p=svg.createSVGPoint(); p.x=ev.clientX; p.y=ev.clientY; const q=p.matrixTransform(m.inverse()); const d=Math.hypot(q.x-ax,q.y-ay); if(d<bd){ bd=d; best=x; } });
  return best?names(best.getAttribute('data-l')):null; }


/* ── ИГ (05.12): точка n — три проекции: n″ на главном виде, n′ на виде сверху, n‴ на виде слева ──
   S — шаги [{k, id, title, short, points:[{n, x, y, z, how}]}] (IGUI.tutor — тетрадь и ДЗ; IG4S.tutor — ДЗ №4).
   Как построена каждая проекция — из вида шага (feat/topk/body/kP/secL/aa) и координат точки: высота — горизонтальной линией связи,
   ширина — вертикальной, глубина |y| — от оси вида сверху и тот же отрезок от оси вида слева (y<0 — к нам: на виде сверху ниже оси, слева — правее). */
const IGM={'″':'F','′':'T','‴':'L'}, IGN={F:'″',T:'′',L:'‴'};
function igParse(q){ const s=String(q||'').trim().replace(/'''/g,'‴').replace(/[`´]/g,"'"), n=norm(s).replace(/^точк[аиу]\s*/i,''), m=/^(\d{1,3})\s*([″′‴])?$/.exec(n);
  return m?{n:+m[1],v:m[2]?IGM[m[2]]:null}:null; }
function igAt(S,n){ for(const s of S||[]){ const p=(s.points||[]).find(q=>+q.n===n); if(p) return {s,p}; } return null; }
const igKind=s=>{ const id=String(s.id||''); return /^topk/.test(id)?'topk':/^feat/.test(id)?'feat':/^aa/.test(id)?'aa':/^sec/.test(id)?'sec':id==='kP'||id==='kL'?'k':id==='body'?'body':'feat'; };
/* порядок проекций: FTL — вид сверху, потом слева; FLT — сначала вид слева (грань ⟂ π₃, разрез А–А); topk — только вид сверху */
function igChain(s,p){ const k=igKind(s); return k==='topk'?['F','T']:k==='aa'||k==='k'&&p.how==='L'?['F','L','T']:['F','T','L']; }
function igNew(S,k){ const s=(S||[])[k-1]; if(!s) return []; return (s.points||[]).map(p=>{ const c=igChain(s,p); return p.n+IGN[c[c.length-1]]; }); }
const mm=v=>String(Math.round(Math.abs(v)*10)/10).replace('.',',');
function igLine(s,p,v,o){ const z0=o.z0, k=igKind(s), n=p.n, ch=igChain(s,p), dep=Math.abs(p.y)>0.3, el=strip(s.title||'').replace(/^Вид сверху:\s*/,''), hgt=isFinite(z0)?' Высота — '+mm(p.z-z0)+' мм от низа детали.':'';
  const dT=dep?' От горизонтальной оси вида сверху она '+(p.y<0?'ниже (ближе к нам)':'выше (дальше от нас)')+' на '+mm(p.y)+' мм — это глубина точки.':' Она на горизонтальной оси вида сверху: глубина 0 (точка на плоскости симметрии).';
  const dL=dep?' От оси вида слева откладываем глубину '+mm(p.y)+' мм '+(p.y<0?'вправо':'влево')+' — тот же отрезок, что от оси до '+n+'′ на виде сверху (засечки на чертеже — равные отрезки).':' Глубина 0 — точка на оси вида слева.';
  if(v==='F'){ const w=k==='body'?'вершина тела — видна на главном виде из задания':k==='k'?(p.how==='vis'?'точка смены видимости на ребре выреза K':'точка выреза K на главном виде: вершина K или место, где сторона K выходит на поверхность тела')+' — берём с главного вида':k==='sec'?'точка фигуры сечения: на главном виде она лежит на следе секущей плоскости (на оси) — где след пересекает линии тела':k==='aa'?'точка разреза А–А: на главном виде — на следе плоскости А, где он пересекает линии детали':'характерная точка элемента'+(el?' «'+esc(el)+'»':'')+' (верх, низ или излом его линии) — берём прямо с главного вида, он дан в задании';
    return '<b>'+n+'″</b> — главный вид: '+w+'.'+hgt; }
  if(v==='T'){ if(ch[1]==='L') return '<b>'+n+'′</b> — вид сверху: ширину берём с главного вида — вертикальная линия связи из '+n+'″; глубину '+(dep?mm(p.y)+' мм':'(0)')+' — с вида слева (от оси до '+n+'‴) и откладываем от горизонтальной оси вида сверху'+(dep?(p.y<0?' вниз':' вверх'):'')+'. '+n+'′ — на пересечении.';
    const how=k==='topk'?' Это крайняя по ширине точка элемента «'+esc(el)+'»: линия связи доходит до его контура на виде сверху.':k==='k'&&p.how==='edge'?' Точка на ребре тела: '+n+'′ — где линия связи встречает это ребро на виде сверху.':k==='k'&&p.how==='T'?' Поверхность, на которой точка, перпендикулярна π₁ — на виде сверху она линия; '+n+'′ сразу на этой линии.':k==='k'&&p.how==='P'?' Через параллель: на высоте '+n+'″ проводим горизонтальное сечение тела — на виде сверху это его контур; '+n+'′ — где на него попадает линия связи.':k==='k'&&p.how==='vis'?' Точка внутри тела на ребре выреза — на виде сверху она под краем выреза.':k==='sec'?' Секущая плоскость на виде сверху — линия (ось); точка — на ней.':(o.noTop?' Вид сверху уже построен (шаг «Вид сверху»)':' Вид сверху дан')+': точка — на линии элемента там, где её встречает линия связи.';
    return '<b>'+n+'′</b> — вид сверху: вертикальная линия связи из '+n+'″ (ширина та же).'+how+(k==='topk'?'':dT); }
  if(ch[1]==='L') return '<b>'+n+'‴</b> — вид слева, строим раньше вида сверху: '+(k==='aa'?'плоскость А на виде слева — горизонтальная линия на высоте разреза; '+n+'‴ — где она пересекает контур детали, на той же высоте, что '+n+'″.':'грань, на которой точка, перпендикулярна π₃ — на виде слева она линия; горизонтальная линия связи из '+n+'″ (та же высота) встречает её в '+n+'‴.');
  return '<b>'+n+'‴</b> — вид слева: горизонтальная линия связи из '+n+'″ (высота та же).'+dL+' '+n+'‴ — на пересечении.'; }
/* o: {k — текущий шаг, z0 — низ детали}. Ответ как у плеера начерта: {list:[{name,step,title,html,see}], k, off} */
function ig(S,q,o){ o=o||{}; const r=igParse(q); if(!r) return null; const f=igAt(S,r.n); if(!f) return {none:true,q};
  const {s,p}=f, ch=igChain(s,p), v=r.v&&ch.includes(r.v)?r.v:null, name=r.n+(v?IGN[v]:''), title=strip(s.title||''), step=s.k;
  let html='<b>Точка '+esc(name)+'</b> — '+(v==='F'?'взята с главного вида на шаге ':'построена на шаге ')+step+(title?' «'+esc(title)+'»':'')+'.';
  if(r.v&&!v) html='<b>Точки '+esc(r.n+IGN[r.v])+'</b> в разборе нет — у точки '+r.n+' строим '+ch.map(x=>r.n+IGN[x]).join(', ')+' (шаг '+step+(title?' «'+esc(title)+'»':'')+').';
  if(v){ const i=ch.indexOf(v); html+='<br><b>Как построена:</b> '+igLine(s,p,v,o);
    if(i>0) html+='<br><b>Откуда взяли:</b> '+ch.slice(0,i).map(x=>igLine(s,p,x,o)).join(' '); }
  else html+='<br><b>Цепочка:</b> '+ch.map(x=>r.n+IGN[x]).join(' → ')+'<br>'+ch.map(x=>igLine(s,p,x,o)).join('<br>');
  const d=String(s.short||'').split(/(?<=[.!?])\s+(?=[А-ЯЁA-Z0-9«(])/)[0]; if(d) html+='<br><b>Что делаем на шаге:</b> «'+esc(d)+'»';
  return {list:[{name,step,title,html,see:ch.map(x=>r.n+IGN[x])}],k:o.k||0,off:0}; }
/* подписи ИГ: <text>7″</text>, у ДЗ №4 — «5″ (6″)», «10″…14″» */
function igNames(t){ return (String(t||'').match(/\d{1,3}\s*[″′‴]/g)||[]).map(x=>x.replace(/\s+/g,'')); }
function igHl(svg,ns){ if(!svg) return; const set=new Set(ns||[]);
  svg.querySelectorAll('text').forEach(t=>{ if(!igNames(t.textContent).some(n=>set.has(n))) return; t.classList.remove('or-hl'); void t.getBoundingClientRect(); t.classList.add('or-hl'); setTimeout(()=>t.classList.remove('or-hl'),3200); }); }
function igHit(svg,ev){ if(!svg||!svg.getScreenCTM) return null; const t=ev.target&&ev.target.closest&&ev.target.closest('text'); if(t){ const n=igNames(t.textContent); if(n.length) return n; }
  const m=svg.getScreenCTM(); if(!m) return null; const sc=Math.hypot(m.a,m.b)||1; let best=null, bd=22/sc; const p=svg.createSVGPoint(); p.x=ev.clientX; p.y=ev.clientY; const q=p.matrixTransform(m.inverse());
  svg.querySelectorAll('text').forEach(x=>{ if(!igNames(x.textContent).length) return; let b; try{ b=x.getBBox(); }catch(e){ return; } const dx=Math.max(b.x-q.x,0,q.x-b.x-b.width), dy=Math.max(b.y-q.y,0,q.y-b.y-b.height), d=Math.hypot(dx,dy); if(d<bd){ bd=d; best=x; } });
  return best?igNames(best.textContent):null; }

self.ORIGIN={find,explain,newPoints,hl,hit,norm,_points:points,ig,igNew,igHl,igHit,igParse};
})();
