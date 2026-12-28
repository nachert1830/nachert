/* «Проверь мою точку»: студент снял со своего чертежа x, y, z и прислал — сверяем с расчётом. Правильных чисел не называем (решение владельца:
   на сайте только «сошлось / не сошлось»), но говорим, какая координата не та, где её мерить и на что похожа ошибка. Моделей нет.
   read(src, labels) → {kind:'coord', p, v:[x|null, y|null, z|null]} | null — любая запись: «S(29; 121; 101)», «к1 105 71 86», «S x=40 y=90 z=70».
   truth(C) → Map(подпись → [[x,y,z], …]) — условие, все шаги, ответ. check(claim, C) → {v:true|false|null, text, given}. */
'use strict';
const CAUSE=require('./causes'), SURF=require('./surfaces');
const LAT={'а':'A','в':'B','с':'C','е':'E','н':'H','к':'K','м':'M','о':'O','р':'P','т':'T','х':'X','д':'D','ф':'F'}, SUB='₀₁₂₃₄₅₆₇₈₉';
const num=s=>+String(s).replace(/[−–]/,'-').replace(',','.'), N='[−-]?\\d{1,3}(?:[.,]\\d{1,2})?(?!\\d)', SEP='\\s*(?:;|,(?=\\s)|\\s)\\s*';
const lab=(c,d)=>{ const l=c.toLowerCase(), L=LAT[l]||(/[a-z]/.test(l)?l.toUpperCase():null); return L?L+(d?(/\d/.test(d)?SUB[+d]:d):''):null; };
const TRI=new RegExp("(?<![A-Za-zА-Яа-яЁё₀-₉0-9])([A-Za-zА-Яа-я])\\s?([₀-₉]|\\d(?!\\d))?['′″]?(?:\\s*[=:(—–-]\\s*|\\s+(?:[а-яё]{2,12}\\s+){0,2})\\(?\\s*("+N+")"+SEP+"("+N+")"+SEP+"("+N+")(?!\\s*[;,]?\\s*\\d)");
const NAKED=new RegExp("\\(\\s*("+N+")\\s*;\\s*("+N+")\\s*;\\s*("+N+")\\s*\\)"), TIGHT=/(?<![A-Za-zА-Яа-яЁё₀-₉0-9])([A-Za-zА-Яа-я])\s?([₀-₉]|\d(?!\d))?\s*[(=:\s]\s*\(?([−-]?\d{1,3}),([−-]?\d{1,3}),([−-]?\d{1,3})(?![\d,])/;
const AX=[/(?<![а-яa-z])(?:x|х|икс\S?)\s*(?:=|:|—|-)?\s*([−-]?\d{1,3}(?:[.,]\d{1,2})?)(?!\d)/i,/(?<![а-яa-z])(?:y|у|игрек\S?)\s*(?:=|:|—|-)?\s*([−-]?\d{1,3}(?:[.,]\d{1,2})?)(?!\d)/i,/(?<![а-яa-z])(?:z|з[еэ]т\S?)\s*(?:=|:|—|-)?\s*([−-]?\d{1,3}(?:[.,]\d{1,2})?)(?!\d)/i];
function read(src,L){ const s=String(src||''); let m=TIGHT.exec(s)||TRI.exec(s); if(m){ const p=lab(m[1],m[2]); if(p) return {kind:'coord', p, v:[m[3],m[4],m[5]].map(num)}; }
  const v=AX.map(r=>{ const z=r.exec(s); return z?num(z[1]):null; });
  if(v.filter(x=>x!=null).length>=2){ const z=/(?<![A-Za-zА-Яа-яЁё])([A-WА-Я])([₀-₉]|\d(?!\d))?(?=['′″]?[\s:(])/.exec(s)||/^(?:у меня |точка |вышл\S+ |получил\S* )*([авсенкмортдф])([₀-₉]|\d(?!\d))?\s/.exec(s), p=z&&lab(z[1],z[2])||(L||[]).filter(l=>/^[A-Z][₀-₉]?[′″]?$/.test(l)).map(l=>l.replace(/[′″]/g,''))[0]; if(p) return {kind:'coord', p, v}; }
  m=NAKED.exec(s); return m?{kind:'coord', p:null, v:[m[1],m[2],m[3]].map(num)}:null; }

const RX=/(?<![A-Z])([A-Z][₀-₉]?)?\(([−-]?\d+(?:,\d+)?); ([−-]?\d+(?:,\d+)?); ([−-]?\d+(?:,\d+)?)\)/g, strip=s=>String(s==null?'':s).replace(/<[^>]+>/g,'');
const memo=new Map();
function truth(C){ const q=C.q, key=q.type+'|'+q.seed+'|'+(q.kind||'')+'|'+(C.site?C.site.d+'.'+C.site.n:''); if(memo.has(key)) return memo.get(key);
  const T=new Map(), given=new Set(), put=(n,p,g)=>{ if(!p.every(Number.isFinite)) return; const k=n||'', A=T.get(k)||[]; if(!A.some(a=>a.every((x,i)=>Math.abs(x-p[i])<0.06))) A.push(p); T.set(k,A); if(g) given.add(k); };
  const text=(t,g)=>{ for(const m of strip(t).matchAll(RX)) put(m[1],[2,3,4].map(i=>num(m[i])),g); };
  text(q.cond,true);
  if(!C.site){ for(const [k,p] of Object.entries(q.coords||{})) if(/^[A-Z][₀-₉]?$/.test(k)&&Array.isArray(p)&&p.every(x=>x!=null)) put(k,p.map(Number),true);
    if(Array.isArray(q.A)) put('A',q.A.map(Number));
    /* подписи чертежа: F = [−x, −z]·3,2, H = [−x, y]·3,2 (L.F, L.H в rk3/gen) */
    const at={}; [].concat(q.given||[],...(q.steps||[]).map(s=>s.it||[])).forEach(x=>{ if(x&&x.t==='pt'&&x.l&&x.at&&/^[A-Z][₀-₉]?[′″]$/.test(x.l)&&!at[x.l]) at[x.l]=x.at; });
    for(const l in at) if(l.endsWith('′')){ const n=l.slice(0,-1), h=at[l], f=at[n+'″']; if(f&&Math.abs(f[0]-h[0])<0.5) put(n,[-h[0]/3.2,h[1]/3.2,-f[1]/3.2]); } }
  text(q.answer||q.ansText); (q.steps||[]).forEach(s=>{ const x=s.x||{}; [s.t,x.goal].concat(x.how||[]).forEach(t=>text(t)); });
  if(C.site) try{ const PK=require('../../../tutor/pack'); for(let j=1;j<=q.steps.length;j++) ((PK.stepAt(C.site.d,C.site.n,j,'full')||{}).points||[]).forEach(p=>{ if(p.x!=null&&p.y!=null&&p.z!=null&&/^[A-Z][₀-₉]?$/.test(String(p.n))) put(String(p.n),[+p.x,+p.y,+p.z]); }); }catch(e){}
  T.given=given; if(memo.size>200) memo.clear(); memo.set(key,T); return T; }

const {AXN,WHERE}=CAUSE, TOL=2;
/* с какого шага (с 0) точка появляется в пакете ДЗ: точки будущих шагов не проверяем */
const firstMemo=new Map();
function firstOf(C){ if(!C.site) return new Map(); const key=C.site.d+'.'+C.site.n; let M=firstMemo.get(key); if(M) return M; M=new Map();
  try{ const PK=require('../../../tutor/pack'); for(let j=0;j<C.q.steps.length;j++) ((PK.stepAt(C.site.d,C.site.n,j+1,'full')||{}).points||[]).forEach(p=>{ if(!M.has(String(p.n))) M.set(String(p.n),j); }); }catch(e){}
  if(firstMemo.size>200) firstMemo.clear(); firstMemo.set(key,M); return M; }
const notYet=(C,k,n)=>k!=null&&!truth(C).given.has(n)&&firstOf(C).has(n)&&firstOf(C).get(n)>k;
const LATER=n=>'Точку '+n+' строим дальше — до этого шага ещё не дошли. Сейчас её не проверяю: вернись к ней на том шаге.';
/* ДЗ 5: прямая и поверхность — лежит ли на них точка */
function onBoth(C,v){ if(!C.site||C.site.d!=='ng5'||v.some(x=>x==null)) return null; const G=SURF.ng5(+C.site.n); if(!G) return null; const l=G.onLine(v), s=G.onSurf(v);
  return {ok:l&&s, text:l&&s?'и на прямой AB, и на поверхности '+G.name:l?'на прямой AB, но на поверхность '+G.name+' не попала':s?'на поверхности '+G.name+', но не на прямой AB':'ни на прямой AB, ни на поверхности '+G.name}; }
/* где верных положений несколько: ДЗ 1 (B, C, D по обе стороны), ДЗ 2 (второе решение по другую сторону) */
const many=(C,p)=>!!C.site&&(/1$/.test(String(C.site.d))&&/^[BCD]/.test(p)||/2$/.test(String(C.site.d))&&/^[SBCDN]/.test(p));
function check(c,C,k){ const T=truth(C), open=n=>!notYet(C,k,n), have=c.v.map((x,i)=>x!=null?i:-1).filter(i=>i>=0), bad=(p,t)=>have.filter(i=>Math.abs(p[i]-c.v[i])>t), names=I=>I.map(i=>AXN[i]).join(', ').replace(/, (?=[^,]*$)/,' и ');
  const miss=[0,1,2].filter(i=>c.v[i]==null), rest=miss.length?' '+names(miss)+' ты не назвал'+' — пришли, сверю и её.':'';
  if(!c.p){ for(const [n,A] of T) if(open(n)&&A.some(p=>!bad(p,TOL).length)) return {v:true, given:false, text:'Да, сошлось: такая точка есть'+(n?' — у меня это '+n:' на линии')+'.'}; return null; }
  if(notYet(C,k,c.p)) return {v:null, given:false, later:true, text:LATER(c.p)};
  const base=c.p.replace(/[₀-₉]/g,''), own=T.get(c.p)||[], kin=/[₁₂]/.test(c.p)||!own.length?[...T].filter(([k])=>k&&k.replace(/[₀-₉]/g,'')===base&&k!==c.p&&/^[A-Z][₁₂]?$/.test(k)).flatMap(([,A])=>A):[], giv=T.given.has(c.p), t=giv?0.6:TOL;
  if(!own.length&&!kin.length){ const L=[...T.keys()].filter(n=>n&&open(n)&&!T.given.has(n)&&/^[A-Z][₁₂]?$/.test(n)).slice(0,6); return L.length?{v:null, given:false, text:'Точку '+c.p+' сверить не могу: её координат в моём расчёте нет. Могу сверить '+L.join(', ')+' — пришли x, y, z любой из них.'}:null; }
  if(own.some(p=>!bad(p,t).length)||kin.some(p=>!bad(p,TOL).length)) return {v:true, given:giv, text:(giv?'Да, верно: у точки '+c.p+' в условии именно такие координаты. Откладывай их и строй дальше.':'Да, верно: '+(miss.length?names(have):'все три координаты')+' точки '+c.p+' сходятся с расчётом.')+rest};
  const near=(own.length?own:kin).slice().sort((a,b)=>have.reduce((s,i)=>s+Math.abs(a[i]-c.v[i])-Math.abs(b[i]-c.v[i]),0))[0], B=bad(near,t), d=Math.max(...B.map(i=>Math.abs(near[i]-c.v[i])));
  if(giv) return {v:false, given:true, text:'Нет, неверно: у точки '+c.p+' в условии другая координата '+names(B)+'. Сверь с карточкой задачи и переставь точку.'};
  /* ДЗ 5: точку пересечения проверяем и по самим прямой и поверхности */
  const S=/^K/.test(c.p)?onBoth(C,c.v):null;
  if(S&&S.ok) return {v:true, given:false, text:'Да, верно: эта точка лежит '+S.text+' — это точка пересечения.'};
  const on=S?' По условию: твоя точка '+(S.text.startsWith('ни')?'не лежит '+S.text:'лежит '+S.text)+'.':'';
  const refs=[...T.given].flatMap(n=>T.get(n)||[]), nearby=[...T].filter(([n])=>n&&n!==c.p&&!T.given.has(n)&&open(n)).flatMap(([,A])=>A);
  const why=CAUSE.find(c.v,near,{tol:TOL, refs, near:nearby});
  if(why&&/^swap/.test(why.key)){ const [i,j]=[+why.key[4],+why.key[5]]; return {v:false, given:false, text:'Нет: похоже, ты поменял местами '+AXN[i]+' и '+AXN[j]+' точки '+c.p+'. '+WHERE[AXN[i]]+'; '+WHERE[AXN[j]]+'.'+on}; }
  const other=[...T].find(([n,A])=>n&&n!==c.p&&open(n)&&A.some(p=>have.length===3&&!bad(p,TOL).length)); if(other) return {v:false, given:false, text:'Такая точка в задаче есть, но у меня она названа '+other[0]+', а не '+c.p+'. Если ты просто обозначил наоборот — построение верное.'};
  if(many(C,c.p)) return {v:null, given:false, text:'С моим вариантом не сходится '+names(B)+' точки '+c.p+'. Но у этой задачи несколько верных положений: если ты откладывал в другую сторону, это может быть не ошибка. Проверь размеры из условия на натуральной величине — сойдутся, значит верно.'};
  const good=have.filter(i=>!B.includes(i));
  return {v:false, given:false, text:'Нет, '+(B.length>1?'не сходятся ':'не сходится ')+names(B)+' точки '+c.p+(good.length?', а '+names(good)+(good.length>1?' верны':' верна'):'')+'. '+(why?why.text[0].toUpperCase()+why.text.slice(1)+'. ':d<=5?'Расхождение маленькое — похоже на неточность: перемерь и проверь, что линия проведена точно. ':'Это не неточность, а ошибка в построении. ')+B.slice(0,2).map(i=>WHERE[AXN[i]]).join('; ')+'.'+on}; }
/* какую точку предложить прислать: строится на этом шаге (или раньше), не дана условием */
function ask(C,k){ const T=truth(C), names=[...T.keys()].filter(n=>n&&!T.given.has(n)&&/^[A-Z][₁₂]?$/.test(n)); if(!names.length) return null; let best=null;
  for(let j=k;j>=0&&!best;j--){ const s=(C.q.steps||[])[j]||{}, x=s.x||{}, t=[s.t,x.goal].concat(x.how||[]).map(strip).join(' '); best=names.find(n=>new RegExp('(?<![A-Z])'+n+'(?![₀-₉])').test(t))||null; } return best; }
/* «проверь мою точку» без координат: что снять линейкой и как прислать */
function howTo(C,k,p){ const n=p&&truth(C).has(p)?p:ask(C,k); return n?'Давай сверим. Сними линейкой со своего чертежа точку '+n+': x — вдоль оси, на обоих видах одна; y — на π₁, от оси x до '+n+'′; z — на π₂, от оси x до '+n+'″. Пришли три числа, например «'+n+' 40 25 60», — скажу, что сошлось, а что нет. Другую точку — так же.':null; }
module.exports={read, truth, check, ask, howTo, TOL, firstOf, notYet, LATER, many};
