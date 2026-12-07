/* ═══ GAP — «Почему так? Подробнее»: пропущенный шаг разбора → цепочка элементарных действий, каждое проверено ядром ═══
   docs/RESEARCH-AGENT-2026-12-07.md, раздел 3. Node (require) и браузер (self.GAP; кнопка — new/gap.js).
   Вход — задача РК3 (server/lib/rk3/gen.js): given / steps[k].it — элементы чертежа с координатами (pt, seg, line, conn, circ…).
   GAP.plan(q, k) → {k, points:[{name, certified, reason?, plan:[звено], see:[подписи]}], seq:[SAP v1]}
   Звенья (закрытый словарь):
     line  — «проводим прямую XY»: прямая шага, через две подписанные точки, уже построенные раньше (проверка: обе точки на ней);
     link  — «линия связи из M»: точка того же имени в другой проекции (проверка: P и M на одной линии связи, M построена раньше);
     meet  — «P — пересечение A и B»: две непараллельные линии (проверка: ядро пересекает их само и получает P в допуске).
   Звено, не прошедшее проверку, выбрасывается; точка без полной цепочки — certified:false и честная причина:
     by_table — точку ставят по координате из данных (таблица), а не построением; on — точка на линии, место — по данным шага.
   В сам разбор ничего не добавляется: план — отдельная панель, показ — SAP (только объекты шагов ≤ k). */
(function(){ 'use strict';
const TP=0.05, TC=0.5;
const fin=p=>Array.isArray(p)&&p.length>=2&&isFinite(p[0])&&isFinite(p[1]);
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]], dot=(a,b)=>a[0]*b[0]+a[1]*b[1], crs=(a,b)=>a[0]*b[1]-a[1]*b[0], len=a=>Math.hypot(a[0],a[1]), d2=(a,b)=>len(sub(a,b));
const unit=a=>{ const l=len(a)||1; return [a[0]/l,a[1]/l]; };
const strip=s=>String(s==null?'':s).replace(/<[^>]+>/g,'').trim();
const PRIME=/[′″‴]+$/, baseOf=n=>n.replace(PRIME,''), fieldOf=n=>(n.match(PRIME)||[''])[0];
const stagesOf=q=>[q.given||[]].concat((q.steps||[]).map(s=>s.it||s.add||[]));   /* стадия 0 — дано, s — шаг s−1 */
function pointsOf(q){ const P=[]; stagesOf(q).forEach((arr,si)=>arr.forEach(it=>{ if(it&&it.t==='pt'&&!it.nodot&&fin(it.at)&&it.l){ const n=strip(it.l); if(n&&!P.some(p=>p.n===n)) P.push({n,at:it.at,si}); } })); return P; }
function carriersOf(q){ const C=[]; stagesOf(q).forEach((arr,si)=>arr.forEach(it=>{ if(!it) return;
  const L=(a,b,kind)=>{ if(fin(a)&&fin(b)&&d2(a,b)>0.5) C.push({kind,a,b,si,it,l:strip(it.l)}); };
  if(it.t==='seg'||it.t==='ln'||it.t==='vec') L(it.a,it.b,'seg'); else if(it.t==='line') L(it.a,it.b,'line'); else if(it.t==='conn'||it.t==='hconn') L(it.a,it.b,'conn');
  else if((it.t==='circ'||it.t==='arc')&&fin(it.c)&&it.r>0.5) C.push({kind:'circ',c:it.c,r:it.r,si,it,l:strip(it.l)}); })); return C; }
/* точка на линии: прямая — по перпендикуляру (отрезок — с запасом 3 % за концами); окружность — по радиусу */
function onC(P,c,tol){ tol=tol||TP; if(c.kind==='circ') return Math.abs(d2(P,c.c)-c.r)<tol*2;
  const d=sub(c.b,c.a), Lh=len(d), u=unit(d); if(Math.abs(crs(u,sub(P,c.a)))>=tol) return false; if(c.kind==='line') return true; const t=dot(sub(P,c.a),u)/Lh; return t>-0.03&&t<1.03; }
/* пересечение двух прямых (ядро считает само, а не берёт с чертежа) */
function meet(c1,c2,near){ if(c1.kind==='circ'&&c2.kind==='circ') return null;
  if(c1.kind==='circ'||c2.kind==='circ'){ const O=c1.kind==='circ'?c1:c2, Lc=O===c1?c2:c1, u=unit(sub(Lc.b,Lc.a)), w=sub(Lc.a,O.c), b=dot(w,u), cc=dot(w,w)-O.r*O.r, D=b*b-cc; if(D<0) return null;
    const X=[-b-Math.sqrt(D),-b+Math.sqrt(D)].map(t=>[Lc.a[0]+t*u[0],Lc.a[1]+t*u[1]]); return near?X.sort((p,q)=>d2(p,near)-d2(q,near))[0]:X[0]; }   /* прямая ∩ окружность: из двух точек — та, что на чертеже */
  const r=sub(c1.b,c1.a), s=sub(c2.b,c2.a), den=crs(r,s); if(Math.abs(den)<1e-9) return null;
  const t=crs(sub(c2.a,c1.a),s)/den; return [c1.a[0]+t*r[0],c1.a[1]+t*r[1]]; }
const par=(c1,c2)=>c1.kind!=='circ'&&c2.kind!=='circ'&&c1.kind!=='x'&&Math.abs(crs(unit(sub(c1.b,c1.a)),unit(sub(c2.b,c2.a))))<1e-3;

function plan(q,k){ const P=pointsOf(q), C=carriersOf(q), si=k+1, out=[], known=new Set(P.filter(p=>p.si<si).map(p=>p.n));
  const nameOf=(c,self)=>{ if(c.l) return c.l; if(c.kind==='conn'){ const m=P.find(p=>p.n!==self&&p.si<=si&&onC(p.at,c)&&known.has(p.n)); return m?'линия связи из '+m.n:'линия связи'; }
    const on=P.filter(p=>p.n!==self&&p.si<=si&&onC(p.at,c)&&known.has(p.n)); if(on.length>=2&&fieldOf(on[0].n)===fieldOf(on[1].n)) return 'прямая '+on[0].n+on[1].n;
    if(c.kind==='circ'){ const o=P.find(p=>d2(p.at,c.c)<TP*2); return 'окружность'+(o?' с центром '+o.n:''); }
    return /axis/.test(String(c.it&&c.it.k||''))?'осевая линия':'вспомогательная прямая'; };
  /* как получена линия шага si: через две уже построенные точки — звено line; иначе — линия из данных/предыдущих шагов */
  const lineLink=(c,self)=>{ if(c.kind==='circ'){ if(c.si<si) return null; const o=centre(c); return o?{op:'arc',c:o.n,say:'Проводим окружность с центром '+o.n+' (радиус — из данных шага).',see:[o.n],ok:true}:null; }
    if(c.si<si||c.kind==='conn') return null; const on=P.filter(p=>p.n!==self&&known.has(p.n)&&onC(p.at,c));
    if(on.length<2) return null; const [X,Y]=on; const ok=onC(X.at,c)&&onC(Y.at,c);
    return ok?{op:'line',through:[X.n,Y.n],out:nameOf(c,self),say:'Проводим прямую через '+X.n+' и '+Y.n+'.',see:[X.n,Y.n],ok:true}:null; };
  /* носители точки: линии стадий ≤ шага; линии результата того же шага, которые КОНЧАЮТСЯ в точке, — следствие, а не построение */
  const carr=me=>C.filter(c=>c.si<=si&&onC(me.at,c)&&!(c.si===si&&c.kind!=='conn'&&/^res/.test(String(c.it&&c.it.k||''))&&(d2(c.a,me.at)<TP*2||d2(c.b,me.at)<TP*2)));
  /* линия годится как вход: из прошлых стадий, или прямая этого шага через две уже построенные точки (звено line) */
  const centre=c=>P.find(p=>known.has(p.n)&&d2(p.at,c.c)<TP*2);
  const usable=(c,self)=>c.kind!=='conn'&&(c.kind==='circ'?(c.si<si||!!centre(c)):(c.si<si||!!lineLink(c,self)));
  const meetLink=(A,B,name,me)=>{ const X=meet(A,B,me.at), ok=!!X&&d2(X,me.at)<TP*4; const nA=nameOf(A,name), nB=nameOf(B,name);
    return {op:'meet',a:nA,b:nB,out:name,say:name+' — на пересечении: '+nA+' и '+nB+'.',see:[name].concat([A.l,B.l].filter(Boolean)),ok,err:X?d2(X,me.at):null}; };
  const solve=(name,depth,seen)=>{ const me=P.find(p=>p.n===name); if(!me) return null; if(known.has(name)) return {name,certified:true,plan:[],see:[name],known:true};
    if(depth>3||seen.has(name)) return null; seen=new Set(seen); seen.add(name);
    const here=carr(me), lines=[]; here.filter(c=>usable(c,name)).forEach(c=>{ if(!lines.some(u=>par(u,c)&&onC(c.a,{kind:'line',a:u.a,b:u.b}))) lines.push(c); });
    const fin2=chain=>{ const good=chain.every(x=>x.ok), plan=chain.filter(x=>x.ok); if(good) known.add(name);
      return {name,certified:good,reason:good?undefined:'check',plan,see:[...new Set([name].concat(...plan.map(x=>x.see||[])))]}; };
    /* 1) пересечение двух линий, уже построенных (или проведённых на этом шаге через построенные точки) */
    for(let a=0;a<lines.length;a++) for(let b=a+1;b<lines.length;b++){ const A=lines[a], B=lines[b]; if(par(A,B)) continue;
      const chain=[]; [A,B].forEach(c=>{ const l=lineLink(c,name); if(l) chain.push(l); }); chain.push(meetLink(A,B,name,me)); const r=fin2(chain); if(r.certified) return r; }
    /* 2) линия связи от одноимённой точки другой проекции (её сначала находим) + пересечение с линией */
    for(const c of here.filter(c=>c.kind==='conn')){ const m=P.find(p=>p.n!==name&&baseOf(p.n)===baseOf(name)&&fieldOf(p.n)!==fieldOf(name)&&p.si<=si&&onC(p.at,c)); if(!m) continue;
      const pre=[]; if(!known.has(m.n)){ const r=solve(m.n,depth+1,seen); if(!r||!r.certified) continue; pre.push(...r.plan); }
      known.add(m.n); const lk={op:'link',from:m.n,say:'Из '+m.n+' проводим линию связи (перпендикулярно оси x).',see:[m.n],ok:onC(m.at,c)&&onC(me.at,c)};
      const B=lines.find(L=>!par(L,c)); if(!B) return {name,certified:false,reason:'on',on:'линия связи из '+m.n,plan:pre.concat([lk]),see:[name,m.n]};
      const chain=pre.concat([lk]); const l=lineLink(B,name); if(l) chain.push(l); chain.push(meetLink(c,B,name,me)); return fin2(chain); }
    if(lines.length) return {name,certified:false,reason:'on',on:nameOf(lines[0],name),plan:[],see:[name]};
    return {name,certified:false,reason:'by_table',plan:[],see:[name]}; };
  P.filter(p=>p.si===si).forEach(p=>{ if(out.some(o=>o.name===p.n)) return; const r=solve(p.n,0,new Set()); if(r&&!r.known) out.push(r); });
  /* показ: открыть шаг, кадр на новые точки, по звену — подсветка (только подписи шагов ≤ k) */
  const seq=[{do:'step',k}], all=[...new Set([].concat(...out.map(o=>o.see)))].slice(0,8);
  if(all.length) seq.push({do:'focus',targets:all,zoom:1.5});
  out.forEach(o=>o.plan.forEach(x=>{ if(x.see&&x.see.length&&seq.length<11) seq.push({do:'highlight',targets:x.see}); }));
  return {k,points:out,seq}; }
/* текст плана без модели: честно — «проверено ядром» только у сертифицированных точек */
function text(R){ if(!R||!R.points.length) return 'На этом шаге нет новых точек — строятся линии по уже найденным.';
  return R.points.map(o=>{ const L=o.plan.map((x,i)=>(i+1)+') '+x.say);
    if(o.certified) return o.name+': '+L.join(' ')+' ✓ проверено ядром.';
    if(o.reason==='on') return o.name+': '+(L.length?L.join(' ')+' ':'')+'лежит на линии «'+o.on+'»; где именно — откладывают по данным шага (координата или размер), построением это место не выводится.';
    if(o.reason==='by_table') return o.name+': точка берётся по таблице (координаты из условия), а не построением.';
    return o.name+': цепочку построения проверить не удалось — показываю только то, что проверено: '+(L.join(' ')||'—')+'.'; }).join('\n'); }
const M={plan,text,pointsOf,carriersOf,onC,meet,TP};
if(typeof module!=='undefined'&&module.exports) module.exports=M; else self.GAP=Object.assign(self.GAP||{},M);
})();
