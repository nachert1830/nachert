/* Живая речь: «проверь меня». Сверяем сказанное с тем, что известно точно: отношения и принадлежность — по координатам чертежа ядра или точек пакета шага, иначе по записи шага;
   координаты и числа — с условием и расчётом; действие словами — с текстом шага и типичными ошибками. Вердикт — в первой фразе; чего проверить нечем — честно говорим и просим прислать.
   verdict(claim, cx) → {v: true | false | null, text, used, j?, why} ; число ответа студенту не называем никогда. */
'use strict';
const CO=require('./coords'), PT=require('./pts'), MEAN=require('./mean');
const F=require('./facts'), P=require('./parse');
const {low,num,NUM}=F, uniq=a=>a.filter((x,i)=>a.indexOf(x)===i), bare=l=>l.replace(/[′″‴]/g,''), prj=l=>/″/.test(l)?2:/′/.test(l)?1:/‴/.test(l)?3:0;
const memo=new Map();
/* геометрия: подписи отрезков и точек; ДЗ — точки условия и шагов ≤ k по координатам */
function geom(C,k){ const key=C.q.type+'|'+C.q.seed+'|'+(C.q.kind||'')+'|'+k; if(memo.has(key)) return memo.get(key); const pts=new Map(), segs=new Map(); let unit=1;
  if(!C.site){ unit=3.2; [].concat(C.q.given||[],...C.q.steps.slice(0,k+1).map(s=>s.it||[])).forEach(x=>{ if(!x||!x.l) return; if(x.t==='pt'&&!x.nodot&&x.at&&!pts.has(x.l)) pts.set(x.l,x.at); if(x.t==='seg'&&!segs.has(x.l)) segs.set(x.l,[x.a,x.b]); }); }
  else { const put=(n,x,y,z)=>{ const N=String(n); pts.set(N+'′',[x,-y]); pts.set(N+'″',[x,z]); pts.set(N+'‴',[y,z]); };
    for(const m of String(C.q.cond).matchAll(/([A-Z][₀-₉]?)\(([−-]?\d+(?:,\d+)?); ([−-]?\d+(?:,\d+)?); ([−-]?\d+(?:,\d+)?)\)/g)) put(m[1],num(m[2]),num(m[3]),num(m[4]));
    try{ const PK=require('../../../tutor/pack'); for(let j=0;j<=k;j++) ((PK.stepAt(C.site.d,C.site.n,j+1,'full')||{}).points||[]).forEach(p=>{ if(p.x!=null&&p.y!=null&&p.z!=null&&!pts.has(p.n+'′')) put(p.n,p.x,p.y,p.z); }); }catch(e){} }
  const G={pts, segs, unit, exact:!C.site}; if(memo.size>300) memo.clear(); memo.set(key,G); return G; }
/* отрезок по подписи: a″ — линия чертежа; A′B′ — по двум точкам */
function segOf(G,l){ if(G.segs.has(l)) return G.segs.get(l); const m=/^([A-Z][₀-₉]?[′″‴])([A-Z][₀-₉]?[′″‴])$/.exec(l); if(m&&G.pts.has(m[1])&&G.pts.has(m[2])) return [G.pts.get(m[1]),G.pts.get(m[2])]; return null; }
/* отношения, записанные в тексте шагов: «h″ ∥ x», «A′K′ ⟂ M′N′» */
const T='(?:(?:[A-Z][₀-₉]*[′″‴₄₅]?){1,3}|[a-zℓ][₀-₉]*[αβγ]?[′″]?[αβγ]?|x₁₄|x₄₅)', RX=new RegExp('(?<![A-Za-zА-Яа-я0-9₀-₉′″‴∩])('+T+')\\s*(⟂|∥)\\s*(?:оси\\s+)?('+T+')(?![A-Za-z0-9₀-₉′″‴])','g');
function written(C,FX,k){ const out=[]; for(let j=k;j>=0;j--){ const s=C.q.steps[j], x=s.x||{}, tx=[s.t,x.goal,x.why,x.chk].concat(x.how||[]).map(F.strip).join(' . '); let m; RX.lastIndex=0; while((m=RX.exec(tx))) out.push({a:m[1], rel:m[2], b:m[3], j}); } return out; }
const nm=l=>l.replace(/ₓ/g,'x').replace(/[αβγ]/g,'');
const say=(X,rel,Y)=>X+(rel==='⟂'?' перпендикулярна ':' параллельна ')+(Y==='x'?'оси x':Y);

/* прямые уровня: на названной проекции решает она. ⟂ у горизонтали виден только на π₁, у фронтали — на π₂; вдоль оси x горизонталь идёт на π₂, фронталь — на π₁ */
const LEVEL={h:{see:1, ax:2}, f:{see:2, ax:1}}, MARK=['','′','″'];
function level(X,rel,Y){ for(const [a,b] of [[X,Y],[Y,X]]){ const L=LEVEL[bare(a)], p=prj(a); if(!L||!p||LEVEL[bare(b)]||rel==='—') continue;
    if(b==='x'){ const ok=rel==='∥'&&p===L.ax; return {v:ok, text:(ok?'Да, верно: ':'Нет, неверно: ')+bare(a)+MARK[L.ax]+' параллельна оси x, а на другой проекции она наклонная.'}; }
    if(rel==='⟂'&&p!==L.see&&(!prj(b)||prj(b)===p)) return {v:false, text:'Нет, неверно: на этой проекции прямой угол с '+(bare(a)==='h'?'горизонталью':'фронталью')+' искажён. Он виден на π'+(L.see===1?'₁':'₂')+': там '+say(bare(a)+MARK[L.see],'⟂',bare(b)+MARK[L.see])+'.'}; }
  return null; }
/* горизонталь и фронталь одной плоскости друг другу не перпендикулярны и не параллельны (в общем случае): прямой угол с каждой образует нормаль */
const HFTEXT='Нет, неверно: горизонталь h и фронталь f лежат в одной плоскости и пересекаются, но прямого угла между ними в общем случае нет. Под прямым углом к ним идёт нормаль: n′ ⟂ h′ на π₁ и n″ ⟂ f″ на π₂.';
function hf(text){ const t=low(text), u=MEAN.parse(String(text||'')), S=u.subj; if(/нормал|плоскост|перпендикуляр(?!н)/.test(t)||!/перпендикулярн|⟂|прям\S* угл|90|параллельн|∥/.test(t)||/(^| )(не|нет|нельзя|почему|зачем|как|какой|что|где|когда)( |$)/.test(u.q)||S.some(x=>!/^(@?h|@?f|n|angle)$/.test(x))) return null;
  const L=(String(text).match(/(?<![A-Za-zА-Яа-яёЁ₀-₉])[A-Za-z][A-Za-z₀-₉α-ω]*[′″']*/g)||[]).map(l=>l.replace(/[′″'₀-₉α-ω]/g,'')); if(L.some(l=>l!=='h'&&l!=='f')) return null;
  const h=/горизонтал(ь|и|ью)(?![а-яё])/.test(t)||L.indexOf('h')>=0, f=/фронтал(ь|и|ью)(?![а-яё])/.test(t)||L.indexOf('f')>=0; return h&&f?HFTEXT:null; }
function relation(c,cx){ const {C,k,FX}=cx, G=geom(C,k); let {X,rel,Y}=c;
  { const z=[bare(nm(X)),bare(nm(Y))].map(l=>l.replace(/[α-ω]/g,'')).sort().join(''); if(z==='fh'&&!/плоскост/i.test(String(c.text||''))) return {v:false, j:k, text:HFTEXT, used:[], why:'отношение: h и f'}; }
  /* «f сверху», «h на фасаде» — проекция названа словами, а не штрихом */
  const where=MEAN.parse(String(c.text||cx.text||'')).proj, mark=l=>where&&l!=='x'&&!prj(l)?l+MARK[where==='π₁'?1:2]:l;
  X=mark(X); Y=mark(Y);
  const lv=level(X,rel,Y); if(lv) return {v:lv.v, j:k, text:lv.text, used:[], why:'отношение: прямая уровня'};
  const cand=[X,Y]; /* штрихи забыли: «h перпендикулярно a» — ищем запись с теми же буквами */
  const W=written(C,FX,k), eq=(a,b)=>nm(a)===nm(b)||!prj(b)&&bare(nm(a))===bare(nm(b));
  const sx=l=>l==='x'?[[0,0],[1,0]]:segOf(G,l), a=sx(X), b=sx(Y);
  const rec=W.find(r=>eq(r.a,X)&&eq(r.b,Y)||eq(r.a,Y)&&eq(r.b,X));
  let truth=null, by=null;
  if(a&&b&&(X==='x'||Y==='x'||prj(X)===prj(Y))){ const u=[a[1][0]-a[0][0],a[1][1]-a[0][1]], v=[b[1][0]-b[0][0],b[1][1]-b[0][1]], n=Math.hypot(...u)*Math.hypot(...v); if(n>0){ const cs=Math.abs((u[0]*v[0]+u[1]*v[1])/n), sn=Math.sqrt(Math.max(0,1-cs*cs)), e=G.exact?0.004:0.03; truth=cs<e?'⟂':sn<e?'∥':'—'; by='geom'; } }
  if((!truth||truth==='—'&&!G.exact)&&rec){ truth=rec.rel; by='text'; }
  /* прямой угол записан на другой проекции: n″ ⟂ f″ есть, а сказано n′ ⟂ f′ — на этой он искажён */
  if(!truth&&rel==='⟂'&&prj(X)&&prj(X)===prj(Y)&&prj(X)<3){ const same=(a,b)=>bare(nm(a))===bare(nm(b)), o=W.find(r=>r.rel==='⟂'&&prj(r.a)===3-prj(X)&&prj(r.b)===3-prj(X)&&(same(r.a,X)&&same(r.b,Y)||same(r.a,Y)&&same(r.b,X)));
    if(o) return {v:false, j:o.j, text:'Нет, неверно: на этой проекции прямой угол искажён. Он виден на '+(prj(X)===1?'π₂':'π₁')+': там '+say(o.a,'⟂',o.b)+'.', used:[], why:'отношение: другая проекция'}; }
  if(!truth) return null;
  const st=FX.steps[k], j=rec?rec.j:k, sj=FX.steps[j], b1=[bare(X),bare(Y)], touch=s=>{ const L=(s.match(/[A-Za-zℓ][₀-₉]*[′″₄₅]?/g)||[]); return [X,Y].filter(l=>l!=='x').every(l=>s.indexOf(l)>=0)||[X,Y].some(l=>l!=='x'&&L.indexOf(l)>=0); };
  const reason=uniq(sj.why.concat(sj.goal,rel==='—'?[]:sj.chk)).filter(touch)[0]||'', chk=sj.chk.find(touch)||sj.chk[0];
  /* «h″ вышла наклонной»: у линии, параллельной или перпендикулярной оси, это ошибка; наклонная на деле — верно */
  if(rel==='—'){ if(truth==='—'&&by!=='geom') return null; const ok=truth==='—'; return {v:ok, j, text:ok?'Да, верно: '+X+' здесь наклонная.'+(reason?' '+reason:''):'Нет, неверно: '+X+' не должна быть наклонной, она '+(truth==='⟂'?'перпендикулярна':'параллельна')+' оси x.'+(reason?' '+reason:''), used:[reason].filter(Boolean), why:'отношение: '+by}; }
  if(truth===rel) return {v:true, j, text:'Да, верно: '+say(X,rel,Y)+'.'+(reason?' '+reason:'')+' Можно идти дальше по шагу.', used:[reason].filter(Boolean), why:'отношение: '+by};
  const open=rec&&(j<k||sj.why.concat(sj.goal,sj.chk).some(s=>s.indexOf(rec.a)>=0&&s.indexOf(rec.rel)>=0));   /* верное отношение уже сказано открытым текстом шага */
  return {v:false, j, text:'Нет, неверно: '+X+' не '+(rel==='⟂'?'перпендикулярна':'параллельна')+' '+(Y==='x'?'оси x':Y)+'.'+(open&&truth!=='—'?' Должно быть '+(truth==='⟂'?'перпендикулярно':'параллельно')+'.':'')+(reason?' '+reason:'')+(chk&&chk!==reason?' Проверь: '+lcf(chk):' Перепроверь угольником и поправь эту линию.'), used:[reason,chk].filter(Boolean), why:'отношение: '+by}; }

function onLine(c,cx){ const {C,k,FX}=cx, G=geom(C,k), st=FX.steps[k]; let P1=c.P, R=[];
  for(const q of c.Q){ let p=P1; if(!prj(p)&&prj(q)) p=p+q.slice(-1); const pt=G.pts.get(p), sg=segOf(G,q); if(!pt||!sg||prj(p)!==prj(q)) { R.push(null); continue; }
    const u=[sg[1][0]-sg[0][0],sg[1][1]-sg[0][1]], w=[pt[0]-sg[0][0],pt[1]-sg[0][1]], d=Math.abs(u[0]*w[1]-u[1]*w[0])/Math.hypot(...u)/G.unit; R.push(d<(G.exact?0.3:0.6)?true:d>1.5?false:null); }
  const W=F.strip([C.q.steps[k].t].concat((C.q.steps[k].x||{}).how||[]).join(' ')), tx=c.Q.map(q=>{ const e=P1.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'), f=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); return new RegExp('(?<![A-Z₀-₉])'+e+'\\s*(∈|на|—\\s*на|лежит на)\\s+'+f+'(?![A-Za-z′″₀-₉])').test(W)?true:null; });
  R=R.map((r,i)=>r===null?tx[i]:r); if(R.every(r=>r===null)) return null;
  const bad=c.Q.find((q,i)=>R[i]===false), about=uniq(st.chk.concat(st.why,st.goal)).filter(s=>s.indexOf(P1)>=0||s.indexOf(bare(P1))>=0)[0]||st.chk[0]||st.goal[0];
  if(bad) return {v:false, j:k, text:'Нет, неверно: '+P1+' не лежит на '+bad+'.'+(about?' '+about:'')+' Проверь линию связи этой точки и перенеси её.', used:[about].filter(Boolean), why:'принадлежность'};
  if(R.every(r=>r===true)) return {v:true, j:k, text:'Да, верно: '+P1+' лежит на '+c.Q.join(' и ')+'.'+(about?' '+about:''), used:[about].filter(Boolean), why:'принадлежность'};
  return null; }

/* координаты точки со своего чертежа — coords.js */
function coord(c,cx){ const {C,k,FX}=cx, r=c.pts||C.site&&C.site.d==='wb-ng'?PT.check(c,C,k):CO.check(c,C,k); if(!r) return null; const tip=r.v===false&&!r.given&&!c.pts&&c.p&&FX.steps[k].chk.find(s=>new RegExp('(?<![A-Z])'+c.p+'(?![₀-₉])').test(s))||'';
  return {v:r.v, j:k, text:r.text+(tip?' '+tip:''), used:tip?[tip]:[], why:'координаты', own:!!c.pts}; }

function number(c,cx){ const {C,k,FX}=cx, st=FX.steps[k], v=Math.abs(c.v), near=(a,t)=>Math.abs(Math.abs(a)-v)<=t; let ok=false, sure=false;
  if(!C.site&&C.q.ans!=null&&isFinite(+C.q.ans)){ sure=true; ok=[+C.q.ans].concat((C.q.alt||[]).map(Number)).filter(isFinite).some(a=>near(a,Math.min(2,Math.max(0.5,+C.q.tol||2)))); }
  const nums=j=>{ const s=C.q.steps[j], x=s.x||{}; return ([s.t].concat(x.how||[]).map(F.strip).join(' ').match(NUM)||[]).map(num); };
  if(!ok) for(let j=0;j<=k;j++) if(nums(j).some(a=>Math.abs(a)>=5&&near(a,0.6))){ ok=true; break; }
  if(!ok&&C.site) ok=(String(C.q.ansText||'').match(NUM)||[]).map(num).some(a=>Math.abs(a)>=5&&near(a,0.6));
  const chk=st.chk[0]||st.goal[0];
  /* длины и углы на проекции искажены: «на чертеже ровно столько» числом расчёта не подтверждаем */
  if(ok&&/чертеж|проекц|(^|\s)на\s+(план|фасад|π)/.test(low(c.text||cx.text))) return {v:null, j:k, text:'По числу на проекции «да» не скажу: длины и углы там искажаются. Сверь построением: '+lcf(chk), used:[chk], why:'число'};
  if(ok) return {v:true, j:k, text:'Да, верно, число сходится с расчётом. Для уверенности: '+lcf(chk), used:[chk], why:'число'};
  if(!sure) return {v:null, j:k, text:'По одному числу не скажу наверняка: в расчёте этого шага такого нет. Напиши, что именно ты мерил и на какой проекции, — тогда сверю. А пока проверь: '+lcf(chk), used:[chk], why:'число: нечем сверить'};
  const e=st.err[0]; return {v:false, j:k, text:'Нет, не сходится с расчётом. '+(e?'Частая причина на этом шаге: '+lcf(e):'')+' Проверь: '+lcf(chk), used:[e,chk].filter(Boolean), why:'число'}; }

/* действие словами: чей текст ближе — ошибка шага или сам шаг */
const STOP=/^(правил|верно|нормал|можно|пойдет|сойдет|сделал|взял|взяла|просто|провел|постро|начерт|отложи|снял|сняла|нужно|надо|тогда|потом|этот|этой|здесь|сейчас|беру|своем|чертеж|точно|вроде|начал)/;
const ANT=[[/(?<!наи)меньш/,/(?<!наи)больш/],[/внутрен/,/внешн|наружн/],[/выше/,/ниже/],[/слева|левы|левую/,/справа|правы[йм]|правую/],[/ломан/,/плавн/],[/горизонтал/,/фронтал/],[/параллельн/,/перпендикул|⟂/],[/δz/,/δy/],[/π₁/,/π₂/],[/спереди|перед/,/сзади|задн/],[/касает|касател/,/пересека/]];
/* с маленькой буквы — только русское слово: подпись «S′», «K′» не трогаем */
const lcf=s=>/^[А-ЯЁ][а-яё]/.test(s)?s[0].toLowerCase()+s.slice(1):s;
const cue=/(а не|без|просто|прямо по|прямо на|сразу|новый|новую|меньш|ломан|на глаз|примерно|любой|любую|забил|не стал|не провел|не дел|искаж|вместо)/;
/* «Да» по совпадению слов — только если смысл не расходится: нет отрицания, фраза-опора — этого же шага, в ней есть все названные подписи,
   то же отношение (⟂ / ∥) и та же линия (сплошная / штриховая). Иначе ответ — «по словам не проверить»: зря похвалить хуже, чем переспросить. */
const REL={p:/перпенд|под прям\S+ угл|⟂/, l:/паралл|вдоль|∥/, x:/пересеч|∩/}, LBL=/(?<![A-Za-zА-Яа-я0-9₀-₉])[A-Za-zℓ][₀-₉]*[′″]/g;
function agrees(said,r,k){ const a=low(said), e=low(r.t||''); if(r.j!=null&&r.j!==k) return false; if(r.t&&!MEAN.covers(said,r.t)) return false;
  const pr=MEAN.parse(said).proj; if(pr&&r.t&&MEAN.parse(r.t).proj!==pr) return false; if(/(^|[^а-я])не(т)?(?![а-я])/.test(a)) return false; if(!r.t) return true;
  if(REL.p.test(a)&&!REL.p.test(e)||REL.l.test(a)&&!REL.l.test(e)) return false;
  if(REL.l.test(a)&&REL.p.test(e)&&!REL.p.test(a)&&!/паралл/.test(a)) return false;
  if(/сплошн/.test(a)&&/штрих/.test(e)&&!/(видим|снаружи|вне)/.test(a)) return false;
  return (String(said).match(LBL)||[]).every(l=>r.t.indexOf(l)>=0||r.t.indexOf(bare(l))>=0); }
/* похожая фраза «ошибка» — ещё не та же ошибка: «Δy вместо Δz» — ошибся тот, кто взял Δy; «не под прямым углом» — кто сказал «не»; «всю одним типом» — кто сказал «всю» */
function sameSlip(e,t){ const E=low(e).replace(/[δ]\s*([xyz])/g,'δ$1'), m=/(\S+) вместо (\S+)/.exec(E);
  if(m){ const x=m[1].replace(/[^а-яa-z0-9δ]/g,'').slice(0,6), y=m[2].replace(/[^а-яa-z0-9δ]/g,'').slice(0,6); if(x&&y&&t.includes(y)&&!t.includes(x)) return false; }
  if(/не под прям/.test(E)&&/прям\S* угл/.test(t)&&!/(^| )не /.test(t)) return false;
  for(const q of [/(^| )(всю|все|всё|весь|целиком|одним|одну|один|одной)(?![а-я])/,/(^| )только(?![а-я])/,/на глаз/]) if(q.test(E)&&!q.test(t)) return false;
  return true; }
function words(c,cx){ const {C,k,FX}=cx, t=low(c.text).replace(/(^|\s)п[ -]?([123])(?=\s|[,.?!]|$)/g,(m,a,d)=>a+'π'+'₁₂₃'[d-1]).replace(/дельта\s*([xyz])/g,'δ$1'), D=uniq(F.words(t)).filter(w=>!STOP.test(w)), full=uniq(F.words(t)); if(D.length<2) return null;
  const DF=new Map(); FX.steps.forEach(s=>uniq(F.words(s.goal.concat(s.why,s.short,s.err,s.chk,s.how).join(' '))).forEach(w=>DF.set(w,(DF.get(w)||0)+1)));
  const wt=w=>DF.has(w)?Math.log(1+FX.n/DF.get(w))+0.3:0, tot=D.reduce((a,w)=>a+(wt(w)||0.7),0);
  const cov=s=>{ const S=new Set(F.words(s)); return D.reduce((a,w)=>a+(S.has(w)?wt(w)||0.7:0),0)/tot; };
  const wrong=[], right=[]; const J=[k]; for(let j=k-1;j>=0;j--) J.push(j);
  J.forEach(j=>{ const s=FX.steps[j], p=j===k?0:-0.08; s.err.forEach(e=>{ if(sameSlip(e,t)) wrong.push({s:cov(e)+p, t:e, j}); }); s.goal.concat(s.why,s.chk,s.short,s.how).forEach(e=>right.push({s:cov(e)+p, t:e, j})); });
  /* сказано наоборот: «меньшую» там, где в шаге «большая»; «Δy» вместо «Δz»; не та проекция */
  const all=[]; J.forEach(j=>{ const s=FX.steps[j]; s.goal.concat(s.why,s.chk).forEach(e=>all.push({e, j, open:true})); s.short.concat(s.how).forEach(e=>all.push({e, j})); }); for(let j=k+1;j<FX.n;j++) FX.steps[j].goal.forEach(e=>all.push({e, j:k, open:true}));
  for(const [a,b] of ANT) for(const [x,y] of [[a,b],[b,a]]){ if(!x.test(t)||y.test(t)) continue; const R=D.filter(w=>!x.test(w)); if(!R.length) continue;
    /* сказано так же, как в самом шаге, — не «наоборот» */
    const covT=e=>{ const S=new Set(F.words(e)); return R.reduce((q,w)=>q+(S.has(w)?wt(w)||0.7:0),0)/R.reduce((q,w)=>q+(wt(w)||0.7),0); }; if(all.some(z=>x.test(low(z.e))&&covT(z.e)>=0.5)) continue; for(const z of all){ const e=low(z.e); if(!y.test(e)||x.test(e)) continue; const S=new Set(F.words(z.e)), c=R.reduce((q,w)=>q+(S.has(w)?wt(w)||0.7:0),0)/R.reduce((q,w)=>q+(wt(w)||0.7),0); if(R.filter(w=>S.has(w)).length>=1&&c>=0.5) wrong.push({s:0.35+0.5*c, t:null, j:z.j, ok:z.open?z.e:null}); } }
  /* ошибка следующих шагов — тоже предупреждение: студент забежал вперёд */
  for(let j=k+1;j<FX.n;j++) FX.steps[j].err.forEach(e=>{ if(sameSlip(e,t)) wrong.push({s:cov(e)-0.05, t:e, j:k}); });
  (FX.mis||[]).forEach(e=>wrong.push({s:cov(e), t:F.tidy(e), j:k}));
  /* банк вопросов РК3: верный и неверные варианты — для открытых шагов */
  if(!C.site){ try{ const G=require('../../../rk3/tutor'), Q=(require('../../../rk3/gen').QS||{})[C.id]||{}, V=x=>typeof x==='function'?x(C.q):x; ['why','fin'].forEach(n=>{ const q=Q[n]; if(!q) return; const at=n==='fin'?FX.n-1:q.k!=null?V(q.k):k; if(at>k) return; const o=(V(q.o)||[]).map(F.strip), qq=F.strip(V(q.q)); if(/ошиб|неверн/i.test(qq)) return; o.slice(1).forEach(e=>wrong.push({s:cov(e)-0.05, t:null, j:k})); right.push({s:cov(o[0])-0.05, t:null, j:k}); }); }catch(e){} }
  const top=a=>a.sort((x,y)=>y.s-x.s)[0]||{s:0}, w=top(wrong), r=top(right), neg=cue.test(t), st=FX.steps[k];
  const ws=w.s+(neg?0.12:0), rs=r.s;
  if(ws>=0.4&&ws>rs+0.02&&(neg||w.s>=0.5)){ const jj=w.j==null?k:w.j, S=FX.steps[jj], e=w.t||(w.ok?null:S.err[0]), ok=w.ok||S.chk[0]||S.goal[0];
    return {v:false, j:jj, text:'Нет, так неверно'+(e?': это типичная ошибка. '+e:'.')+(ok?(w.ok?' Правильно так: ':' Проверь: ')+lcf(ok):''), used:[e,ok].filter(Boolean), why:'слова: ошибка '+ws.toFixed(2)+'/'+rs.toFixed(2)}; }
  /* «взял циркуль», «отрезок сделал покороче» — одно знакомое слово или незнакомая мера: подтверждать нечего */
  const known=D.filter(w=>DF.has(w)), odd=/(^| )(по)(короче|длиннее|больше|меньше|выше|ниже|толще|тоньше|ближе|дальше)(?![а-я])/.test(t);
  if(!odd&&known.length>=2&&rs>=0.5&&rs>=ws+0.12&&!neg&&agrees(c.text,r,k)){ const S=FX.steps[r.j==null?k:r.j], y=r.t&&S.goal.concat(S.why,S.chk).indexOf(r.t)>=0?r.t:S.why[0]||S.goal[0]; return {v:true, j:r.j, text:'Да, верно, так и делают. '+y+(S.chk[0]&&S.chk[0]!==y?' Проверь себя: '+S.chk[0][0].toLowerCase()+S.chk[0].slice(1):''), used:[y,S.chk[0]].filter(Boolean), why:'слова: верно '+rs.toFixed(2)+'/'+ws.toFixed(2)}; }
  return null; }

/* «проверь мою точку» без координат: что снять линейкой и как прислать */
function point(cx,p){ const t=CO.howTo(cx.C,cx.k,p); return t?{v:null, j:cx.k, text:t, used:[], why:'как прислать точку'}:null; }

/* нечем проверить: прямо сказать, что прислать, и дать проверку шага */
function need(cx,first){ const {FX,k}=cx, st=FX.steps[k], O=require('./say').objs(st), chk=st.chk[0]||st.why[0]||st.goal[0], pt=CO.ask(cx.C,k), inv=pt?' Или сними линейкой x, y, z точки '+pt+' и пришли, например «'+pt+' 40 25 60», — скажу, сошлось ли.':'';
  return {v:null, j:k, text:(first?'По словам этого не проверить — чертежа я не вижу. ':'Чертежа я не вижу, поэтому напиши, что получилось: ')+(first?'Напиши точнее: ':'')+(O.length?'куда легли '+O.slice(0,3).join(', ')+' и что чему параллельно или перпендикулярно.':'какие линии провёл и что с чем совпало.')+inv+(chk?' Проверь себя: '+lcf(chk):''), used:[chk].filter(Boolean), why:'нечем проверить'}; }

/* «B₄ и C₄ совпали»: расстояние между точками чертежа */
function coincide(c,cx){ const G=geom(cx.C,cx.k), a=G.pts.get(c.X), b=G.pts.get(c.Y); if(!a||!b||prj(c.X)!==prj(c.Y)) return null; const d=Math.hypot(a[0]-b[0],a[1]-b[1])/G.unit; if(d>0.6&&d<1.5) return null;
  const is=d<=0.6, ok=is!==!!c.no, st=cx.FX.steps[cx.k], about=uniq(st.chk.concat(st.why,st.goal)).find(s=>s.indexOf(c.X)>=0&&s.indexOf(c.Y)>=0)||''; return {v:ok, j:cx.k, text:(ok?'Да, верно: ':'Нет, неверно: ')+c.X+' и '+c.Y+(is?' совпадают.':' — разные точки, они не совпадают.')+(about?' '+about:''), used:[about].filter(Boolean), why:'совпадение'}; }
function verdict(c,cx){ let r=null; if(c.kind==='eq') r=coincide(c,cx); else if(c.kind==='rel') r=relation(c,cx); else if(c.kind==='on') r=onLine(c,cx); else if(c.kind==='coord') r=coord(c,cx); else if(c.kind==='num') r=number(c,cx);
  if(!r&&(c.kind==='words'||cx.text)) r=words({text:c.text||cx.text},cx); return r||need(cx,true); }
module.exports={hf, verdict, need, point, relation, onLine, coord, number, words, geom};
