/* Точки с номерами («1 144,3 118,8 75,5», «т.1 …», «точка 12: x=… y=… z=…», «на виде слева y=44,5 z=120»), несколько точек в одной реплике,
   и своя точка ДЗ 4 — проверка по уравнениям тел. Правильных чисел и чужих номеров не называем. Моделей нет.
   read(src, C) → claim | null;  check(claim, C, k) → {v:true|false|null, text} | null */
'use strict';
const CO=require('./coords'), CAUSE=require('./causes'), SURF=require('./surfaces'), PK=require('../../../tutor/pack');
const {AXN,WHERE,WHEREIG}=CAUSE, TOL=CO.TOL;
const num=s=>+String(s).replace(',','.'), SUB='₀₁₂₃₄₅₆₇₈₉';
const N='-?\\d{1,3}(?:[.,]\\d{1,2})?(?!\\d)', SEP='(?:\\s*;\\s*|\\s*,\\s+|\\s+|,(?=\\s*-))';
const TRIPLE=new RegExp('^\\(?\\s*('+N+')'+SEP+'('+N+')'+SEP+'('+N+')(?:\\s*мм)?\\s*\\)?'), TIGHT=/^\(?(-?\d{1,3}),(-?\d{1,3}),(-?\d{1,3})(?![\d,.])\)?/;
const PAIR=new RegExp('^[\\s,;:.]*(?:и\\s+)?(икс|игрек|зет|x|х|y|у|z|глубин[а-я]*|высот[а-я]*)\\s*(?:=|:|-(?=\\s))?\\s*('+N+')(?:\\s*мм)?(?:\\s*(назад|впер[её]д))?','i');
const VIEW=/^[\s,;:]*(?:на\s+)?(?:(?:виде?\s+)?(слева|сверху|спереди)|(главном)(?:\s+виде)?|π\s?([₁₂123]))[\s,;:]*/i;
const START=/(?<![\dA-Za-zА-Яа-яЁё₀-₉.,])(?:(точ[ьъ]?к[а-яё]*|тчк|т(?:\.|(?=\s*\d))|№)\s*(?:№\s*)?(\d{1,2}|[A-Z][₀-₉]?)|(\d{1,2}|[A-Z][₀-₉]?))(?![\d])(['′″‴]?)/gi;
const NOTPOINT=/(шаг[а-я]*|радиус[а-я]*|диаметр[а-я]*|вариант[а-я]*|задани[а-я]*|задач[а-я]*|дз|формат|r|ø)\s*(№\s*)?$/i;
const ASK=/почему|зачем|(^|[\s,])как(\s|$|[?,])|что такое|построить|построй|сколько|откуда|чему|радиус|диаметр|размер|формат|куда|где /i;
const AXIS=w=>/^(x|х|икс)/i.test(w)?0:/^(y|у|игрек|глубин)/i.test(w)?1:2;
const VIEWAX={'слева':[1,2],'сверху':[0,1],'спереди':[0,2],'главном':[0,2],'1':[0,1],'₁':[0,1],'2':[0,2],'₂':[0,2]};
/* «точка 1 получилась 144 119 75», «1 вышла …» — слова между номером и числами */
const LINK=/^\s*(?:(?:у меня|получил[а-яё]*|выш(?:ла|ло|ел)|име[а-яё]+|с координатами|координат[а-яё]*|находится|лежит|стоит|это|такая|такие)\s*[:=—-]?\s*)+/i;
/* перечисление номеров («соединил точки 1 2 3 4») — не координаты */
const isList=(s,pts)=>pts.some(q=>/^\d/.test(q.p)&&q.v.every(x=>Number.isInteger(x)&&x>0&&x<=40)&&(q.v[0]===+q.p+1&&q.v[1]===q.v[0]+1&&q.v[2]===q.v[1]+1||/точки|точек|точкам|точками|соедин|обв[её]л|через/i.test(s)));
const BARE=/^(?:и|а|вот|это|так|верно|правильно|проверь|ли|да|у|меня|моя|моей|мою|своя|свою|взял[а]?|есть|точк[а-яё]*|координат[а-яё]*|промежуточн[а-яё]*|опорн[а-яё]*|перв[а-яё]*|втор[а-яё]*|трет[а-яё]*|высш[а-яё]*|низш[а-яё]*|получил[а-яё]*|выш(?:ла|ло|ел)|норм|сош[а-яё]*|сходится|пожалуйста|еще|ещё|одна|одну|ещe|\|)$/i;
const RU={А:'A',В:'B',С:'C',Е:'E',Н:'H',К:'K',М:'M',О:'O',Р:'P',Т:'T'};
function body(rest){ let pos=0, view=null, m=/^\s*(?:[):=.]|-(?=\s)|—)?\s*/.exec(rest); pos=m[0].length;
  m=LINK.exec(rest.slice(pos)); if(m) pos+=m[0].length;
  m=VIEW.exec(rest.slice(pos)); if(m){ view=m[1]||m[2]||m[3]; view=view.toLowerCase(); pos+=m[0].length; }
  const t=rest.slice(pos); m=TIGHT.exec(t)||TRIPLE.exec(t); if(m) return {v:[m[1],m[2],m[3]].map(num), len:pos+m[0].length, view};
  const v=[null,null,null]; let used=0; for(;;){ m=PAIR.exec(rest.slice(pos+used)); if(!m) break; const i=AXIS(m[1]); if(v[i]!=null) break; v[i]=num(m[2]); if(m[3]&&i===1) v[i]=/назад/i.test(m[3])?Math.abs(v[i]):-Math.abs(v[i]); used+=m[0].length; }
  if(v.filter(x=>x!=null).length>=2) return {v, len:pos+used, view};
  if(view){ m=new RegExp('^\\(?\\s*('+N+')'+SEP+'('+N+')(?:\\s*мм)?\\s*\\)?').exec(t); if(m){ const u=[null,null,null]; VIEWAX[view].forEach((a,i)=>u[a]=num(m[i+1])); return {v:u, len:pos+m[0].length, view}; } }
  return null; }
function read(src,C){ if(!C||!C.site) return null; const s=String(src||'').replace(/[−–—](?=\d)/g,'-').replace(/(?<![А-Яа-яЁёA-Za-z])([АВСЕНКМОРТ])(?=['′″]?\s*[(=:]?\s*-?\d+(?:[.,]\d+)?[\s;,]+-?\d+(?:[.,]\d+)?[\s;,]+-?\d+(?:[.,]\d+)?(?!\s+\d))/g,(m,c)=>RU[c]); if(s.length>400||!/\d/.test(s)) return null;
  const pts=[], spans=[]; START.lastIndex=0; let m;
  while((m=START.exec(s))){ const label=m[2]||m[3], before=s.slice(0,m.index); if(!m[2]&&NOTPOINT.test(before)) continue;
    /* «K 40 25 60»: число после буквы — координата, а не номер */
    if(!m[2]&&/^\d/.test(label)&&/(^|[\s,;])[A-Za-zА-Яа-я][₀-₉]?\s*$/.test(before)&&!/(^|[\s,;])[уяиавсок]\s*$/i.test(before)) continue;
    const b=body(s.slice(m.index+m[0].length)); if(!b) continue; const end=m.index+m[0].length+b.len;
    let p=label.toUpperCase(); if(/^[A-Z]\d$/.test(p)) p=p[0]+SUB[+p[1]];
    pts.push({p, v:b.v, view:b.view}); spans.push([m.index,end]); START.lastIndex=end; }
  let rest=s; for(const [a,b] of spans.slice().reverse()) rest=rest.slice(0,a)+' | '+rest.slice(b);
  if(pts.length&&isList(s,pts)) return null;
  /* три числа без номера: «получилось 144,3 118,8 75,5» — только там, где кроме слов о точке ничего нет */
  if(!pts.length&&/^(ng4|ig\d)$/.test(C.site.d)){ const T=new RegExp('(?<![\\d.,-])'+TRIPLE.source.slice(1)).exec(s); if(T&&!/мм/i.test(s)){ const r=s.slice(0,T.index)+' '+s.slice(T.index+T[0].length); if(r.split(/[\s,.:;?!()=—-]+/).filter(Boolean).every(w=>BARE.test(w))) return {kind:'coord', p:null, v:[num(T[1]),num(T[2]),num(T[3])], pts:[{p:null, v:[num(T[1]),num(T[2]),num(T[3])], view:null, bare:true, two:/^\d{1,2}$/.test(T[1])&&+T[1]<=40&&!/^\s*[;(]/.test(r)}], signed:/(^|[\s;(,])-\s?\d/.test(s)}; } }
  if(!pts.length){ const v=VIEW.exec(s.slice(Math.max(0,s.search(/на\s+(виде|главном|π)/i)))); if(!v||s.search(/на\s+(виде|главном|π)/i)<0) return null; const i=s.search(/(икс|игрек|зет|(?<![а-яa-z])[xхyуz]\s*[=:]|глубин|высот)/i); if(i<0) return null;
    const b=body(s.slice(i)); if(!b) return null; pts.push({p:null, v:b.v, view:(v[1]||v[2]||v[3]).toLowerCase()}); rest=s.slice(0,i)+' | '+s.slice(i+b.len); }
  if(ASK.test(rest)||/\d/.test(rest)) return null;
  /* одна точка с буквой — прежним путём (coords.js): там и её проверка */
  if(pts.length===1&&pts[0].p&&!/^\d/.test(pts[0].p)) return null;
  const view=VIEW.exec(s.slice(Math.max(0,s.search(/на\s+(виде|главном|π)/i)))); if(view&&s.search(/на\s+(виде|главном|π)/i)>=0) pts.forEach(q=>q.view=q.view||(view[1]||view[2]||view[3]).toLowerCase());
  const signed=/(^|[\s;(,=:])-\s?\d/.test(s)||/влево|вправо|назад|впер[её]д|вниз|вверх|ниже/i.test(s);
  return {kind:'coord', p:pts[0].p, v:pts[0].v, pts, signed}; }

/* пакет варианта: номер → {first — с какого шага (с 0), ps — координаты, opor} */
const memo=new Map();
function reg(C){ const key=C.site.d+'.'+C.site.n; let R=memo.get(key); if(R) return R; R={pts:new Map(), steps:[], minz:0};
  const v=PK.pack(C.site.d).variants[C.site.n]; v.steps.forEach((s,j)=>{ const stray=C.site.d==='ng4'&&!/опорные/.test(s.title); R.steps.push(s); (s.points||[]).forEach(p=>{ if(stray) return; const n=String(p.n); let e=R.pts.get(n); if(!e) R.pts.set(n,e={first:j, ps:[]}); if(p.x!=null&&p.y!=null&&p.z!=null){ const q=[+p.x,+p.y,+p.z]; if(!e.ps.some(a=>a.every((x,i)=>Math.abs(x-q[i])<0.06))) e.ps.push(q); if(q[2]<R.minz) R.minz=q[2]; } }); });
  if(memo.size>200) memo.clear(); memo.set(key,R); return R; }
const isIg=C=>/^(ig|wb-ig)/.test(C.site.d);
/* откуда мерить в инженерной графике — словами шагов */
const origin=C=>'Откуда мерить: x — от вертикальной оси на главном виде (влево — минус); y — глубина от оси симметрии на виде сверху и слева (назад — плюс, вперёд — минус); z — высота '+(reg(C).minz<-1?'от горизонтальной оси главного вида (ниже — минус)':'от основания (низа) на главном виде')+'.';
const nos=B=>B.length>1?'не сходятся':'не сходится';
const names=I=>I.map(i=>AXN[i]).join(', ').replace(/, (?=[^,]*$)/,' и ');
const VIEWNAME={'слева':'вид слева','сверху':'вид сверху','спереди':'главный вид','главном':'главный вид','1':'π₁','₁':'π₁','2':'π₂','₂':'π₂'};
const cap=t=>t[0].toUpperCase()+t.slice(1), lc=t=>t[0].toLowerCase()+t.slice(1);
function centers(C){ const G=C.site.d==='ng4'&&SURF.ng4(+C.site.n); return G?[G.center]:[]; }
function refsOf(C){ const T=CO.truth(C); return [...T.given].flatMap(n=>T.get(n)||[]); }
/* расхождение со своей точкой под этим номером: что не сошлось и на что похоже */
function diff(C,k,q,e){ const have=[0,1,2].filter(i=>q.v[i]!=null), off=p=>have.filter(i=>Math.abs(p[i]-q.v[i])>TOL), sum=p=>have.reduce((s,i)=>s+Math.abs(p[i]-q.v[i]),0);
  const p=e.ps.slice().sort((a,b)=>sum(a)-sum(b))[0], B=off(p); const R=reg(C), near=[];
  for(const [n,o] of R.pts) if(n!==q.p&&o.first<=k&&(o.first===e.first||Math.abs(+n-+q.p)===1)) near.push(...o.ps);
  return {p, B, good:have.filter(i=>!B.includes(i)), why:B.length?CAUSE.find(q.v,p,{tol:TOL, ig:isIg(C), refs:isIg(C)?[]:refsOf(C), near, centers:centers(C)}):null}; }
/* одна точка с номером → {v, text} */
function one(c,C,k,q){ const R=reg(C), e=R.pts.get(q.p), ig=isIg(C), W=ig?WHEREIG:WHERE, have=[0,1,2].filter(i=>q.v[i]!=null), full=have.length===3, name='точки '+q.p;
  const checked=()=>full?'':' Проверил только '+names(have)+(q.view?' ('+VIEWNAME[q.view]+')':'')+'; '+names([0,1,2].filter(i=>q.v[i]==null))+' не проверял.';
  if(C.site.d==='ng4') return own(c,C,k,q,e);
  const later={v:null, text:CO.LATER(q.p)};
  if(!e) return {v:null, text:'Точки '+q.p+' у меня в этой задаче нет — сверить не с чем. Номер возьми тот, что назван в шаге.'};
  if(e.first>k) return later;
  if(!e.ps.length) return {v:null, text:'Координат точки '+q.p+' у меня нет — по числам её не проверить. Проверь построением: линии связи на всех видах.'};
  const d=diff(C,k,q,e);
  if(!d.B.length) return {v:true, text:'Да, верно: '+(full?'все три координаты ':names(have)+' ')+name+' сходятся с расчётом.'+checked()};
  /* ИГ: числа без знака, а не сошлась только сторона — это не ошибка, а не названный знак */
  if(ig&&!c.signed&&d.B.every(i=>i<2&&Math.abs(Math.abs(d.p[i])-q.v[i])<=TOL)) return {v:null, text:'По расстоянию '+name+' сходится, а в какую сторону от оси, без знака не видно ('+names(d.B)+'). Проверь, не отложил ли в другую сторону, и напиши минус, если влево от оси или вперёд. '+origin(C)};
  if(!ig&&CO.many(C,'S')&&e.first>=7) return {v:null, text:'С моим вариантом '+nos(d.B)+' '+names(d.B)+' '+name+'. Но у этой задачи несколько верных положений: если ты откладывал в другую сторону, это может быть не ошибка. Проверь размеры из условия на натуральной величине.'};
  const head='Нет, '+nos(d.B)+' '+names(d.B)+' '+name+(d.good.length?', а '+names(d.good)+(d.good.length>1?' верны':' верна'):'')+'.';
  return {v:false, text:head+(d.why?' '+cap(d.why.text)+'.':'')+(d.why&&/^proj/.test(d.why.key)?'':' '+d.B.slice(0,2).map(i=>W[AXN[i]]).join('; ')+'.')+checked()+(ig?' '+origin(C):'')}; }
/* ДЗ 4: точку студент мог взять где угодно — номер с моим не обязан совпадать, решают уравнения обоих тел */
function own(c,C,k,q,e){ const tk=q.p?'точка '+q.p:'такая точка', G=SURF.ng4(+C.site.n), R=reg(C), have=[0,1,2].filter(i=>q.v[i]!=null), full=have.length===3, name='точки '+q.p;
  const step=R.steps[k], opor=/опорные/.test(step.title), known=e&&e.first<=k&&e.ps.length?e:null, d=known?diff(C,k,q,known):null;
  if(d&&!d.B.length) return {v:true, text:'Да, верно: '+(full?'все три координаты ':names(have)+' ')+name+' сходятся с расчётом.'+(full?'':' Проверил только '+names(have)+'.')};
  const open=G?G.pairs.filter(p=>p.k<=k).reverse():[];
  if(!open.length) return {v:null, text:e&&e.first>k?CO.LATER(q.p):'На этом шаге линии пересечения ещё не строим, поэтому точку пока не проверяю.'};
  if(!full) return {v:null, text:'Свою точку проверяю только по всем трём координатам: пришли x, y и z '+name+'.'+(known&&opor?' Если это моя точка '+q.p+', у неё '+nos(d.B)+' '+names(d.B)+'.':'')};   /* номер мог быть свой — по двум числам «нет» не говорим */
  const res=open.map(p=>({p,r:SURF.onPair(G,p,q.v)})).filter(x=>x.r); const sur=x=>'«'+x.p.a+' ∩ '+x.p.b+'»';
  const hit=res.find(x=>x.r.cross&&!x.r.deep), flat=res.find(x=>x.r.a&&x.r.b&&!x.r.deep&&!x.r.cross);
  if(hit) return {v:true, text:'Да, верно: '+tk+' лежит на обеих поверхностях пары '+sur(hit)+' — это точка линии пересечения.'+(e&&e.first<=k&&opor?' Но это не та, что у меня под номером '+q.p+': если это опорная точка, проверь, та ли это особенная точка.':'')};
  if(flat) return {v:null, text:cap(tk)+' лежит на обеих поверхностях пары '+sur(flat)+', но там они касаются или лежат в одной плоскости. На линии ли она, по числам не скажу: проверь по сечениям одного посредника.'};
  if(e&&e.first>k) return {v:null, text:CO.LATER(q.p)};
  const cur=res.find(x=>x.p===open[0]); if(!cur) return {v:null, text:'Эту пару тел по уравнениям проверить не могу, поэтому про точку '+q.p+' «да» или «нет» не скажу. Проверь, что она лежит на обоих сечениях одного посредника.'};
  const x=res.find(x=>x.r.a&&x.r.b&&x.r.deep), r=cur.r;
  /* y и z подходят, не подходит только x — это может быть и другое начало отсчёта: «нет» не говорим */
  if(!x) for(let X=0;X<=360;X+=1.5){ const h=SURF.onPair(G,cur.p,[X,q.v[1],q.v[2]]); if(h&&h.cross) return {v:null, text:'По y и z '+tk+' на линию '+sur(cur)+' ложится, а x не подходит (не сходится x). '+(known&&d.why&&!/^(swap|len)/.test(d.why.key)?cap(d.why.text)+'. ':'')+'Либо x снят неверно, либо ты меряешь его не от того начала, что на сайте. Сверь для начала x оси любого тела на своём листе и на чертеже шага: если и там сдвиг такой же, построение верное.'}; }
  const where=x?tk+' лежит на обеих поверхностях пары '+sur(x)+', но внутри третьего тела — этого участка линии нет'
    :r.a||r.b?tk+' лежит на поверхности '+(r.a?r.A:r.B).gen+', а на поверхность '+(r.a?r.B:r.A).gen+' не попала'
    :tk+' не лежит ни на поверхности '+r.A.gen+', ни на поверхности '+r.B.gen;
  const mine=known&&opor?' Если это моя точка '+q.p+': '+nos(d.B)+' '+names(d.B)+(d.why?' — '+d.why.text:'')+'.':'';
  return {v:false, text:'Нет: '+where+'.'+mine+' Проверь, что оба сечения построены одним посредником. Мерить нужно от того же начала, что на чертеже сайта: сверь сначала ось любого тела.'}; }
function check(c,C,k){ if(!C.site) return null;
  if(C.site.d==='wb-ng') return {v:null, text:'Точку по числам здесь проверить не могу: у чертежа тетради нет своих координат, сверять не с чем. Проверь построением: точка должна лежать и на линии, и на поверхности, обе проекции — на одной линии связи.'};
  if(!c.pts) return null;
  const R=c.pts.slice(0,8).map(q=>{ if(q.bare){ if(q.two){ const h=C.site.d==='ng4'?own(c,C,k,q,null):null; return h&&h.v===true?Object.assign({q},h):{q, v:null, text:'Не разобрал: первое число — это номер точки или x? Напиши номер и все три координаты: x, y и z.'}; }
      if(C.site.d==='ng4') return Object.assign({q},own(c,C,k,q,null)); const hit=[...reg(C).pts].find(([n,e])=>e.first<=k&&e.ps.some(p=>p.every((x,i)=>Math.abs(x-q.v[i])<=TOL))); return {q, v:hit?true:null, text:hit?'Да, верно: такая точка есть, у меня это точка '+hit[0]+'.':'Напиши номер точки и те же числа — тогда сверю. '+origin(C)}; }
    if(!q.p){ const have=[0,1,2].filter(i=>q.v[i]!=null); return {q, v:null, text:'Без номера точки сверить не с чем: напиши номер и те же числа, тогда проверю '+names(have)+'.'+(isIg(C)?' '+origin(C):'')}; }
    if(/^\d/.test(q.p)) return Object.assign({q},one(c,C,k,q)); const r=CO.check({p:q.p,v:q.v},C,k); return Object.assign({q},r||{v:null, text:'Точку '+q.p+' сверить не могу: её координат в моём расчёте нет.'}); });
  if(R.length===1) return {v:R[0].v, text:R[0].text};
  const all=v=>R.every(r=>r.v===v), bad=R.some(r=>r.v===false), body=R.map(r=>'Точка '+r.q.p+': '+lc(r.text.replace(/^(Да, верно|Да, сошлось|Нет)[:,]\s*/,'').replace(/ Откуда мерить:.*$/,''))+'').join(' ');
  return {v:all(true)?true:bad?false:null, text:(all(true)?'Да, верно, все точки сходятся. ':bad?'Нет, сошлись не все. ':'Проверил что смог. ')+body+(isIg(C)&&!all(true)?' '+origin(C):'')}; }
module.exports={read, check, reg, origin};
