/* «Проверь мою величину»: длина отрезка, высота, радиус, угол, Δ, катет — со своего чертежа. Сверяем с координатами задачи и числами шагов.
   Отвечаем «сошлось / не сошлось» и вероятную причину (causes.js, для РК3 — ещё misc.diagnose). Верных чисел в ответе нет, «больше / меньше» не говорим.
   Нечем сверить или неясно, о чём число, — просим уточнить и не хвалим. Несколько величин и несколько точек в реплике — ответ по каждой.
   answer(text, C, k) → {v: true|false|null, text} | null (реплика не о своей величине — прежние слои). Моделей нет. */
'use strict';
const CO=require('./coords'), CAUSE=require('./causes');
const F=require('./facts');
const strip=s=>String(s==null?'':s).replace(/<[^>]+>/g,''), num=s=>+String(s).replace(',','.'), uniq=a=>a.filter((x,i)=>a.indexOf(x)===i);
const LAT={'а':'A','в':'B','с':'C','е':'E','н':'H','к':'K','м':'M','о':'O','р':'P','т':'T','х':'X','д':'D','ф':'F','п':'P','ь':'B'};
const SUB='₀₁₂₃₄₅₆₇₈₉', sub=d=>d?d.replace(/\d/g,x=>SUB[+x]):'';
const NUMRX='\\d{1,3}(?:[.,]\\d{1,2})?';

/* ── что в задаче ── */
const memo=new Map();
function book(C){ const q=C.q, key=q.type+'|'+q.seed+'|'+(q.kind||'')+'|'+(C.site?C.site.d+'.'+C.site.n:''); if(memo.has(key)) return memo.get(key);
  const T=CO.truth(C), list=[], put=(name,v,j,src)=>{ if(Number.isFinite(v)&&v>0) list.push({name, v, j, src:src||''}); };
  const steps=(q.steps||[]).map(s=>{ const x=s.x||{}; return [s.t,x.goal].concat(x.how||[]).map(strip).join(' . '); });
  const scan=(t,j)=>{ let m, rx;
    rx=new RegExp('(?<![A-Za-z₀-₉′″])\\|?([A-Z][₀-₉]?[′″]?[A-Z][₀-₉]?[′″]?)\\|?\\s*(?:=|≈)\\s*(?:\\|[^|]{1,14}\\|\\s*=\\s*|[hH]\\s*=\\s*)?('+NUMRX+')\\s*(?:мм|,\\s+[A-Z]{2}|;)','g'); while((m=rx.exec(t))) put('seg:'+m[1], num(m[2]), j);
    rx=new RegExp('[Дд]?(Δ[xyz])(?:\\([^)]*\\))?\\s*=\\s*(?:\\d+\\s*[−-]\\s*\\d+\\s*=\\s*)?('+NUMRX+')','g'); while((m=rx.exec(t))) put(m[1], num(m[2]), j);
    rx=new RegExp('(Rmin|Rmax)(?:\\s*=\\s*[^=≈]{0,12})?\\s*[=≈]\\s*('+NUMRX+')','g'); while((m=rx.exec(t))) put(m[1], num(m[2]), j);
    rx=new RegExp('(?<![A-Za-z])(R[₀-₉]?|ρ[₀-₉]?)\\s*(?:=|≈)\\s*(?:√\\([^)]*\\)\\s*=\\s*|[OO][″′]?\\w*\\s*=\\s*)?('+NUMRX+')\\s*мм','g'); while((m=rx.exec(t))) put(m[1], num(m[2]), j);
    rx=new RegExp('[Мм]еньш\\S+ сфера[^≈=]{0,30}[≈=]\\s*('+NUMRX+')','g'); while((m=rx.exec(t))) put('rsmall', num(m[1]), j);
    rx=new RegExp('(?:[Вв]ысота(?:\\s+[A-Z]{2}|\\s+пирамиды|\\s+треугольника)?(?:\\s+[hH])?|(?<![A-Za-z′″])[hH])\\s*(?:=|—|≈)\\s*(?:[^=>;м]{0,30}=\\s*)?('+NUMRX+')\\s*мм','g'); while((m=rx.exec(t))) put('height', num(m[1]), j);
    rx=new RegExp('[Сс]торона(?:\\s+a|\\s+треугольника)?\\s*(?:=|—)\\s*(?:[^=.;>м]{0,20}=\\s*){0,3}('+NUMRX+')\\s*мм','g'); while((m=rx.exec(t))) put('side', num(m[1]), j);
    rx=new RegExp('[Оо]снование\\s+[A-Z]{2}\\s*—\\s*('+NUMRX+')','g'); while((m=rx.exec(t))) put('base', num(m[1]), j);
    rx=new RegExp('[Рр]асстояние от [A-Z] до [A-Za-z]+\\s*—\\s*('+NUMRX+')','g'); while((m=rx.exec(t))) put('dist', num(m[1]), j);
    rx=new RegExp('√\\(\\s*('+NUMRX+')²\\s*\\+\\s*('+NUMRX+')²\\s*\\)\\s*=\\s*('+NUMRX+')','g'); while((m=rx.exec(t))){ put('leg', num(m[1]), j); put('leg', num(m[2]), j); put('hyp', num(m[3]), j); }
    rx=new RegExp('[Гг]ипотенуза:?\\s*\\|[A-Z]{2}\\|\\s*=\\s*('+NUMRX+')','g'); while((m=rx.exec(t))) put('hyp', num(m[1]), j);
    rx=new RegExp('катеты\\s+[A-Z][′″][A-Z][′″]\\s+и\\s+Δ[xyz]\\s*=\\s*('+NUMRX+')','g'); while((m=rx.exec(t))) put('leg', num(m[1]), j);
    /* углы: «α = 36,9°», «φ плоскости = …», «β плоскости = 54,6°», «ψ = 61,6°» */
    rx=new RegExp('([αβφψ])([^=°.;]{0,14}?)=\\s*(?:90°\\s*[−-]\\s*'+NUMRX+'°\\s*=\\s*)?('+NUMRX+')°(?!\\s*[−-])','g'); while((m=rx.exec(t))) put(m[1], num(m[3]), j, /плоскост|SAB|двугран/i.test(m[2])?'plane':j>=0&&/двугран|плоскости/i.test(steps[j].slice(0,m.index).slice(-60))?'plane':''); };
  steps.forEach(scan); scan(strip(q.answer||q.ansText), -1);
  /* построенные углы («под 60°») — не измеренные */
  const made=new Set([90]); steps.concat(strip(q.cond)).forEach(t=>{ for(const m of t.matchAll(/под\s+(\d{2,3})\s*°/g)) made.add(+m[1]); });
  const B={T, list, steps, made}; if(memo.size>200) memo.clear(); memo.set(key,B); return B; }

const one=(B,n)=>{ const A=B.T.get(n); return A&&A.length?A:null; };
const dist=(a,b,pl)=>pl===1?Math.hypot(a[0]-b[0],a[1]-b[1]):pl===2?Math.hypot(a[0]-b[0],a[2]-b[2]):Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function pairs(B,a,b){ const P=one(B,a), Q=one(B,b); if(!P||!Q) return null; const out=[]; P.forEach(p=>Q.forEach(q=>out.push([p,q]))); return out; }
const distinct=(a,t)=>a.filter((x,i)=>a.findIndex(y=>Math.abs(y-x)<=(t||0.3))===i);

/* ── чтение реплики ── */
const PRIME=s=>/″|"|''/.test(s)?'″':/[′'’]/.test(s)?'′':'';
const NOTSEG=new Set(['да','на','не','но','он','до','от','по','ас','ам','ах','их','ан','ба','бы','мы','ты','ок','ко','ка','ее','то','он','та','те','во','со','ни','ну','уж','же','ли','из','за','ад_','ох','эх','ха','ого','вот','там','тот','так','как','вс_','ее','ев','ха','нм','мм','см','пр','др','тд','тп','вк','мк','пт','сб','вс_','ср','чт']);
function mentions(t,B){ const out=[]; const add=(i,len,kind,x)=>{ if(!out.some(m=>i<m.end&&i+len>m.i)) out.push(Object.assign({i, end:i+len, kind},x||{})); };
  const each=(rx,fn)=>{ let m; rx.lastIndex=0; while((m=rx.exec(t))) fn(m); };
  const END='(?![а-яa-z])', BEG='(?<![а-яa-z])';
  each(new RegExp(BEG+'(?:r|р|эр)[\\s._-]?(?:min|мин\\S*)'+END,'g'), m=>add(m.index,m[0].length,'Rmin'));
  each(new RegExp(BEG+'(?:r|р|эр)[\\s._-]?(?:max|макс\\S*|мах)'+END,'g'), m=>add(m.index,m[0].length,'Rmax'));
  each(new RegExp(BEG+'r\\s?([₁₂₃123])(?![а-яa-z\\d])','g'), m=>add(m.index,m[0].length,'Rn',{n:sub(m[1]).replace(/[^₀-₉]/g,'')||m[1]}));
  each(/(?:дельт\S*|δ|Δ|(?<![а-яa-z])d)\s*-?\s*(x|y|z|х|у|з|зет|игрек|икс)(?![а-яa-z])/g, m=>add(m.index,m[0].length,'Δ',{ax:/^(x|х|икс)/.test(m[1])?'x':/^(y|у|игрек)/.test(m[1])?'y':'z'}));
  each(/(?<![а-яa-z])(?:альфа|alpha)(?![а-я])|α/g, m=>add(m.index,m[0].length,'α'));
  each(/(?<![а-яa-z])(?:бета|beta)(?![а-я])|β/g, m=>add(m.index,m[0].length,'β'));
  each(/(?<![а-яa-z])фи(?![а-я])|φ/g, m=>add(m.index,m[0].length,'φ'));
  each(/(?<![а-яa-z])пси(?![а-я])|ψ/g, m=>add(m.index,m[0].length,'ψ'));
  /* отрезок по буквам: ak, а́к, a′k′, k₁k₂, |ad| */
  each(/(?<![а-яa-z₀-₉0-9])\|?([a-hk-vа-фь])([₀-₉]|[1-9](?=[a-zа-я]))?([′″'’"]{0,2})\s?([a-hk-vа-фь])([₀-₉]|[1-9](?![\d.,]))?([′″'’"]{0,2})\|?(?![а-яa-z])/g, m=>{
    const w=m[1]+m[4]; if(NOTSEG.has(w)&&!m[3]&&!m[6]) return; const L=c=>LAT[c]||c.toUpperCase(), a=L(m[1])+sub(m[2]), b=L(m[4])+sub(m[5]); if(a===b) return;
    const known=n=>B.T.has(n)||B.T.has(n+'₁')||B.T.has(n.replace(/[₀-₉]/g,'')); if(!known(a)||!known(b)) return;
    add(m.index,m[0].length,'seg',{a,b,pl:PRIME(m[3]||m[6])}); });
  const W=(re,kind)=>each(new RegExp(BEG+'(?:'+re+')'+END,'g'), m=>add(m.index,m[0].length,kind));
  each(new RegExp(BEG+'(?:наименьш|минимальн|наибольш|максимальн)\\S*\\s+(?:сфер\\S*|радиус\\S*(?:\\s+сфер\\S*)?)'+END,'g'), m=>add(m.index,m[0].length,/^(наим|мини)/.test(m[0])?'Rmin':'Rmax'));
  each(new RegExp(BEG+'(?:радиус\\S*\\s+)?(перв|втор|треть)\\S*\\s+сфер\\S*'+END,'g'), m=>add(m.index,m[0].length,'Rn',{n:/^п/.test(m[1])?'₁':/^в/.test(m[1])?'₂':'₃'}));
  each(/ρ|(?<![а-яa-z])ро(?![а-я])\s?[₁₂₃123]?(?=\s*(?:[=:—-]|вышл|выход|получ|равн))/g, m=>add(m.index,m[0].length,'radius'));
  each(/(?:между|от)\s+([a-hk-vа-ф])([₀-₉]|[1-9])?\s+(?:и|до)\s+([a-hk-vа-ф])([₀-₉]|[1-9])?(?![а-яa-z\d])/g, m=>{ const L=c=>LAT[c]||c.toUpperCase(), a=L(m[1])+sub(m[2]), b=L(m[3])+sub(m[4]); if(a!==b&&B.T.has(a)&&B.T.has(b)) add(m.index,m[0].length,'seg',{a,b,pl:''}); });
  W('высот[а-я]*|h','height'); W('радиус[а-я]*','radius'); W('гипотенуз[а-я]*','hyp'); W('катет[а-я]*','leg'); W('сторон[аыуе]й?','side'); W('основани[еяи]','base');
  W('расстояни[еяю]','dist'); W('ребр[оау]','edge'); W('перпендикуляр[а-я]*','perp'); W('угол|угла|уголок','angle'); W('длин[аыу]','length'); W('половин[аыу]','halfw');
  return out.sort((a,b)=>a.i-b.i); }

/* реплика не о своей величине */
const SKIP=new RegExp('(^|[^а-я])(почему|зачем|откуда|как (найти|постро|сделать|отлож|определ|получить|провести|измерить)|что (такое|значит)|если|где|куда|какая|какой|какое|какую|каким|сколько|во сколько|по условию|из условия|в условии|дано|дан[аы]?|задан|шрифт|толщин|формат|рамк|балл|дедлайн|семестр|успею)|(взять|возьму|берем|беру|взял бы|отложить|отложу|провести|провожу|проведи|построить|построю|нарисовать|отступить|отступ|отложил[аи]?|засек[а-я]*|засеч[а-я]*|провел[аи]?|построил[аи]?|начертил[аи]?|соединил[аи]?|взял[аи]?|сделал[аи]?|откладываю|засекаю|можно|нельзя|надо|нужно|должн[а-я]+|(длиннее|короче|больше|меньше)( чем)? \\d+)(?![а-я])|к оси');
const SKIPPED=/((?<![а-я])под|точк[а-я]*|шаг[а-я]*|вариант[а-я]*|дз|задач[а-я]*|пункт[а-я]*|№|ø|⌀|диаметр[а-я]*|лист[а-я]*)\s*№?\s*$/i;
const AFTER=/^\s*(точ|прям|лини|вид|минут|мин(?![а-я])|час|шаг|вариант|задач|балл|раз(?![а-я])|%|дн[еяй]|лет|семестр|\/)/;
const VERB=/(получил|получается|получилось|выш[ел]|выход|вылез|намерил|измерил|насчитал|посчитал|равен|равна|равно|примерно|около|=|мм(?![а-я])|°|градус)/;
function numbers(t){ const out=[]; const rx=new RegExp('(?<![a-zа-яα-ψ₀-₉\\d.,^])('+NUMRX+')(?![\\d₀-₉])','g'); let m;
  while((m=rx.exec(t))){ const before=t.slice(0,m.index), after=t.slice(m.index+m[0].length);
    if(SKIPPED.test(before)||/(^|[^a-zа-яδ])[xyz]\s*=\s*[−-]?$/.test(before)&&!/(дельт\S*|разност\S*)\s*[xyz]\s*=\s*$/.test(before)||AFTER.test(after)||/[a-zа-я]$/.test(before)) continue;
    const cm=/^\s*(см|сантиметр\S*)(?![а-я])/.test(after), u=/^\s*(°|градус)/.test(after)?'deg':cm||/^\s*мм/.test(after)?'mm':''; out.push({i:m.index, end:m.index+m[0].length, v:num(m[1])*(cm?10:1), u}); }
  return out; }
const low=s=>String(s).toLowerCase().replace(/ё/g,'е').replace(/(^|\s)п[ ]?([12])(?![\d])/g,(x,a,d)=>a+'π'+(d==='1'?'₁':'₂'));

/* пара «величина — число»: число берёт ближайшее имя перед ним в той же части фразы, иначе сразу после */
const GEN={height:1, radius:1, hyp:1, leg:1, side:1, base:1, dist:1, edge:1, perp:1, angle:1, length:1, halfw:1};
function claims(t,B){ const M=mentions(t,B), N=numbers(t); if(!N.length) return null;
  /* соседние имена — одно: «высота ak», «угол альфа», «ребро sa», «радиус rmin» */
  const G=[]; for(const m of M){ const p=G[G.length-1]; if(p&&/^[\s=|,:—-]{0,4}(?:(?:пирамиды|треугольника|плоскости|перпендикуляра|отрезка)\s+)?$/.test(t.slice(p.end,m.i))){
      const strong=x=>x.kind==='seg'?3:GEN[x.kind]?1:2; const keep=strong(m)>strong(p)?m:p, other=keep===m?p:m;
      G[G.length-1]=Object.assign({},keep,{i:p.i, end:m.end, also:(p.also||[]).concat(other.kind, m.also||[])}); }
    else G.push(Object.assign({},m)); }
  const got=new Map(), loose=[];
  for(const n of N){ let best=null; for(const m of G) if(m.end<=n.i){ const gap=t.slice(m.end,n.i); if(gap.length<=34&&!/[.;!?]\s|\sи\s|\sа\s|,\s*(?=[а-я]{3,}\s)/.test(gap)) best=m; }
    if(!best) best=G.find(m=>m.i>=n.end&&/^\s*(мм|°|градус[а-я]*)?\s*$/.test(t.slice(n.end,m.i)));
    if(!best){ loose.push(n); continue; } if(!got.has(best)) got.set(best,[]); got.get(best).push(n); }
  return {G, got, loose, N}; }

/* ── верные значения для названной величины: {vals:[…], alts:[[key,значение]], label, angle} | {ask} | {later} ── */
function byName(B,name,k,filter){ let L=B.list.filter(x=>x.name===name&&(!filter||filter(x))); if(!L.length) return null;
  const vals=a=>distinct(a.map(x=>x.v)), all=vals(B.list.filter(x=>x.name===name)), res=v=>({vals:v.vals, j:v.j, other:all.filter(a=>!v.vals.some(b=>Math.abs(a-b)<0.3))});
  if(vals(L).length===1) return res({vals:vals(L), j:L[0].j});
  const here=L.filter(x=>x.j===k); if(here.length&&vals(here).length===1) return res({vals:vals(here), j:k});
  if(here.length) return {many:true};
  const past=L.filter(x=>x.j>=0&&x.j<k).sort((a,b)=>b.j-a.j); if(past.length){ const near=past.filter(x=>x.j===past[0].j); return vals(near).length===1?res({vals:vals(near), j:past[0].j}):{many:true}; }
  return {many:true, later:L.every(x=>x.j>k)}; }
function segInfo(B,C,k,a,b,pl){ for(const n of [a,b]) if(CO.notYet(C,k,n)) return {later:true};
  const P=pairs(B,a,b);
  if(!P){ const tx=byName(B,'seg:'+a+pl+b+pl,k)||byName(B,'seg:'+b+pl+a+pl,k); if(tx&&tx.vals) return {vals:tx.vals, alts:[]};
    const sb=[a,b].find(n=>!B.T.has(n)&&B.T.has(n+'₁')); return {ask:sb?'Точек '+sb+' две: '+sb+'₁ и '+sb+'₂. Напиши, до какой из них отрезок.':'Отрезок '+a+b+' сверить не могу: координат одного из его концов у меня нет. Пришли координаты этой точки (x, y, z) или назови отрезок между точками из условия.'}; }
  const plane=pl==='′'?1:pl==='″'?2:0, vals=distinct(P.map(([p,q])=>dist(p,q,plane)));
  if(vals.length>2) return {ask:'У отрезка '+a+b+' в этой задаче несколько положений. Пришли координаты концов — сверю.'};
  const alts=[]; P.forEach(([p,q])=>{ const d=dist(p,q), h=Math.hypot(p[0]-q[0],p[1]-q[1]), f=Math.hypot(p[0]-q[0],p[2]-q[2]);
    if(!plane){ alts.push(['proj',h],['proj',f],['dy',Math.hypot(h,p[1]-q[1])],['half',d/2],['dbl',d*2]); }
    else { alts.push(['full',d],['other',dist(p,q,3-plane)],['half',dist(p,q,plane)/2],['dbl',dist(p,q,plane)*2]); } });
  return {vals, alts}; }
/* Δ: значение из шага; причины — разности тех же двух точек по другим осям */
function deltaInfo(B,C,k,ax,seg){ const i='xyz'.indexOf(ax), name='Δ'+ax;
  let vals, alts=[];
  const around=(p,q)=>{ [0,1,2].forEach(j=>{ if(j!==i) alts.push(['d'+'xyz'[j],Math.abs(p[j]-q[j])]); }); const d=Math.abs(p[i]-q[i]); alts.push(['half',d/2],['dbl',d*2]); };
  if(seg){ const P=pairs(B,seg.a,seg.b); if(!P) return {ask:'Разность '+name+' для '+seg.a+seg.b+' сверить не могу: нет координат. Пришли координаты точки.'}; vals=distinct(P.map(([p,q])=>Math.abs(p[i]-q[i]))); P.forEach(([p,q])=>around(p,q)); return {vals, alts}; }
  const r=byName(B,name,k); if(!r) return {ask:'Какую разность '+name+' ты имеешь в виду? Назови отрезок, например «Δz у AK», — сверю.'};
  if(!r.vals){ const here=uniq(B.list.filter(x=>/^Δ/.test(x.name)&&x.j===k).map(x=>x.name)); return {ask:here.length===1&&here[0]!==name?'На этом шаге нужна '+here[0]+', а не '+name+': проверь, какую разность ты снял. Если это '+name+' другого отрезка — назови его, сверю.':'Разностей '+name+' в задаче несколько. Напиши, у какого она отрезка.'}; }
  vals=r.vals; const all=[...B.T].filter(([n,A])=>n&&A.length===1), at=B.steps[r.j]||'', named=n=>new RegExp('(?<![A-Z])'+n+'(?![₀-₉])').test(at);
  const fit=[]; for(let a=0;a<all.length;a++) for(let b=a+1;b<all.length;b++) if(Math.abs(Math.abs(all[a][1][0][i]-all[b][1][0][i])-vals[0])<0.15) fit.push([all[a],all[b]]);
  const own=fit.filter(([a,b])=>named(a[0])&&named(b[0])); (own.length?own:fit).forEach(([a,b])=>around(a[1][0],b[1][0]));
  if(!alts.length) alts=[['half',vals[0]/2],['dbl',vals[0]*2]]; return {vals, alts}; }
/* угол отрезка с π₁ или π₂ по координатам */
function segAngle(B,a,b,pl){ const P=pairs(B,a,b); if(!P) return null; const i=pl==='π₁'?2:1; return distinct(P.map(([p,q])=>Math.asin(Math.abs(p[i]-q[i])/dist(p,q))*180/Math.PI)); }
function angleInfo(B,C,k,m,t){ const also=[m.kind].concat(m.also||[]), letter=also.find(x=>/^[αβφψ]$/.test(x)), alts=v=>[['comp',90-v],['supp',180-v]];
  const plane=/плоскост|двугран|гран/.test(t), height=/высот/.test(t)||m.kind==='seg';
  if(m.kind==='seg'){ const pl=/π₂|фронт/.test(t)?'π₂':/π₁|горизонт/.test(t)?'π₁':null; if(!pl) return {ask:'Угол '+m.a+m.b+' к какой плоскости — π₁ или π₂? Напиши, тогда сверю.'}; const v=segAngle(B,m.a,m.b,pl); return v?{vals:v, alts:alts(v[0])}:{ask:'Угол сверить не могу: нет координат.'}; }
  if(letter){ let r=plane?byName(B,letter,k,x=>x.src==='plane'):height?byName(B,letter,k,x=>x.src!=='plane'):null; r=r||byName(B,letter,k);
    if(!r) return {ask:'Угла '+letter+' в расчёте этой задачи у меня нет. Напиши, между чем и чем ты его мерил.'};
    if(r.later) return {later:true};
    const hereA=uniq(B.list.filter(x=>/^[αβφψ]$/.test(x.name)&&x.j===k).map(x=>x.name));
    return r.vals?{vals:r.vals, other:r.other, alts:alts(r.vals[0])}:{ask:hereA.length===1&&hereA[0]!==letter?'На этом шаге ищут угол '+hereA[0]+', а не '+letter+'. Угол '+letter+' будет в другом месте: напиши, чей он, если уже построил.':'Углов '+letter+' в задаче несколько. Напиши, чей это угол: высоты, плоскости или ребра — и с какой плоскостью.'}; }
  const here=B.list.filter(x=>/^[αβφψ]$/.test(x.name)&&x.j===k), v=distinct(here.map(x=>x.v));
  if(v.length===1) return {vals:v, alts:alts(v[0])};
  return {ask:'Какой это угол? Напиши букву (α, β, φ, ψ) или между чем и чем он, — тогда сверю.'}; }
function radiusInfo(B,k,kind,m){ if(kind==='Rmin'||kind==='Rmax'){ const r=byName(B,kind,k); if(!r||!r.vals) return {ask:'Радиуса '+kind+' в этой задаче у меня нет. Напиши, что именно ты мерил.'};
    const alts=[['half',r.vals[0]/2],['dbl',r.vals[0]*2]]; if(kind==='Rmin'){ const s=byName(B,'rsmall',k); if(s&&s.vals) alts.push(['rsmall',s.vals[0]]); } return {vals:r.vals, alts}; }
  if(kind==='Rn'){ const n='R'+sub(m.n).replace(/^$/,m.n), r=byName(B,n,k); return r&&r.vals?{vals:r.vals, alts:[['half',r.vals[0]/2],['dbl',r.vals[0]*2]]}:{free:true, ask:'Радиус '+n+' сверять не с чем: в расчёте его числа нет. '+(B.list.some(x=>x.name==='Rmax')?'Проверь, что он лежит между Rmin и Rmax.':'Проверь: сфера проходит через оба конца отрезка-окружности.')}; }
  const here=B.list.filter(x=>/^(R[₀-₉]?|Rmin|Rmax|ρ[₀-₉]?)$/.test(x.name)&&x.j===k), v=distinct(here.map(x=>x.v));
  return v.length===1?{vals:v, alts:[['half',v[0]/2],['dbl',v[0]*2]]}:{ask:'Какой это радиус? Напиши, что за окружность или сфера и с каким центром (Rmin, Rmax, радиус вращения), — тогда сверю.'}; }

const NAMES={height:'высота', radius:'радиус', hyp:'гипотенуза', leg:'катет', side:'сторона', base:'основание', dist:'расстояние', edge:'ребро', perp:'перпендикуляр', angle:'угол', length:'длина', Rmin:'Rmin', Rmax:'Rmax', halfw:'половина'};
/* m — имя, t — вся реплика */
function info(B,C,k,m,t){ const also=[m.kind].concat(m.also||[]), has=x=>also.indexOf(x)>=0;
  if(has('halfw')&&m.kind!=='halfw'){ const r=info(B,C,k,Object.assign({},m,{also:(m.also||[]).filter(x=>x!=='halfw')}),t.replace(/половин\S*/g,'')); if(r.vals) return {vals:r.vals.map(v=>v/2), alts:[], whole:r.vals, name:r.label, label:'половина: '+r.label}; return r; }
  const label=m.kind==='seg'?m.a+m.pl+m.b+m.pl:m.kind==='Δ'?'Δ'+m.ax:m.kind==='Rn'?'R'+m.n:/^[αβφψ]$/.test(m.kind)?'угол '+m.kind:NAMES[m.kind];
  const done=r=>Object.assign({label},r), ang=has('angle')||/^[αβφψ]$/.test(m.kind);
  if(ang) return done(Object.assign(angleInfo(B,C,k,m,t),{angle:true}));
  if(m.kind==='seg'){ let pl=m.pl; if(!pl&&/проекц|π₁|π₂|на план|на фасад/.test(t)) pl=/π₂|фронт|фасад/.test(t)?'″':/π₁|горизонт|план/.test(t)?'′':''; const r=segInfo(B,C,k,m.a,m.b,pl), tri=B.steps.slice(0,k+1).some(s=>/Δ[yz]/.test(s));
    /* у отрезка по буквам нет «диаметра», а половина и удвоение — только при точном совпадении; Δy вместо Δz — только там, где треугольник уже строили */
    if(r.alts) r.alts=r.alts.filter(([key])=>key!=='dy'||tri).map(([key,x])=>[/^(half|dbl)$/.test(key)?key+'s':key,x]); return done(r); }
  if(m.kind==='Δ'){ const s=B.lastSeg; return done(deltaInfo(B,C,k,m.ax,s)); }
  if(m.kind==='Rmin'||m.kind==='Rmax'||m.kind==='Rn'||m.kind==='radius') return done(radiusInfo(B,k,m.kind,m));
  const names={height:['height'], hyp:['hyp'], leg:['leg'], side:['side'], base:['base'], dist:['dist']}[m.kind];
  if(m.kind==='perp'){ const A=B.list.filter(x=>x.name==='seg:AD'); if(C.q.type==='perp'&&A.length){ return done(segInfo(B,C,k,'A','D','')); } }
  if(m.kind==='edge'&&/ребр\S* куба|куб/.test(t)&&/куб/.test(B.steps.join(' '))) return done(Object.assign({},segInfo(B,C,k,'A','B',''),{label:'ребро куба'}));
  if(m.kind==='height'&&!C.site&&(C.q.type==='fig'||C.q.type==='apex')) return done(segInfo(B,C,k,'A',C.q.type==='fig'?'M':'K',''));
  if(m.kind==='leg'){ const L=B.list.filter(x=>x.name==='leg'||/^Δ/.test(x.name)), here=L.filter(x=>x.j===k); let v=distinct((here.length?here:[]).map(x=>x.v));
    if(C.q.type==='perp'&&k===3){ const P=pairs(B,'A','D'); if(P) v=distinct(v.concat(dist(P[0][0],P[0][1],1))); }
    return done(v.length?{vals:v, alts:[]}:{ask:'Какой катет? Назови его: проекция отрезка (например A′K′) или разность Δz.'}); }
  if(names){ let r=byName(B,names[0],k);
    if(m.kind==='hyp'&&(!r||!r.vals)){ const L=B.list.filter(x=>x.name==='hyp'&&x.j>=0&&x.j<=k).sort((a,b)=>b.j-a.j); if(L.length) r={vals:[L[0].v]}; }
    if(r&&r.vals){ const alts=[['half',r.vals[0]/2],['dbl',r.vals[0]*2]];
        /* та же длина, названная отрезком, даёт и причины про проекции */
        const s=B.list.find(x=>/^seg:[A-Z][A-Z]$/.test(x.name)&&Math.abs(x.v-r.vals[0])<0.2)||(m.kind==='height'?heightSeg(B,r.vals[0]):null); if(s){ const g=segInfo(B,C,k,s.name.slice(4,5),s.name.slice(5),''); if(g.alts) alts.push(...g.alts.filter(a=>a[0]==='proj'||a[0]==='dy')); }
        return done({vals:r.vals, other:r.other, alts}); }
    return done({ask:'Что именно ты мерил? Назови отрезок по точкам (например AK) — в задаче '+(r?'несколько величин «'+label+'»':'величину «'+label+'» по одному слову не определить')+'.'}); }
  return done({ask:'Напиши, между какими точками '+(label==='длина'?'эта длина':'это')+' (например AK), — тогда сверю.'}); }
/* высота без подписи: пара точек условия и построения той же длины */
function heightSeg(B,v){ const L=[...B.T].filter(([n,A])=>/^[A-Z]$/.test(n)&&A.length===1); for(let a=0;a<L.length;a++) for(let b=a+1;b<L.length;b++) if(Math.abs(dist(L[a][1][0],L[b][1][0])-v)<0.15) return {name:'seg:'+L[a][0]+L[b][0]}; return null; }

/* ── вердикт ── */
const WHY={ proj:'похоже, взята длина проекции вместо натуральной: натуральную величину даёт построение, где отрезок не искажён',
  full:'похоже, это натуральная длина, а не длина проекции', other:'похоже, длина снята с другой проекции',
  dy:'похоже, в прямоугольном треугольнике взята разность Δy вместо Δz', dx:'похоже, взята разность Δx — проверь, какая нужна',
  dz:'похоже, взята разность Δz вместо нужной', rsmall:'похоже, взята меньшая вписанная сфера вместо большей', comp:'похоже, взят угол, дополняющий искомый до прямого',
  supp:'похоже, взят смежный угол, дополняющий искомый до развёрнутого', half:'похоже, взята половина: проверь, не радиус ли это вместо диаметра и не половина ли стороны',
  halfs:'похоже, взята половина отрезка', dbls:'похоже, длина удвоена: проверь масштаб чертежа',
  dbl:'похоже, величина удвоена: проверь, не диаметр ли это вместо радиуса и не вся ли сторона вместо половины' };
const tolOf=(v,angle)=>Math.min(angle?2:CO.TOL, Math.max(angle?0.6:0.6, 0.2*v));
function why(C,x,v){ const T=tolOf(v,x.angle), hit=CAUSE.pick(v,x.vals,(x.alts||[]).filter(([key,a])=>!/s$/.test(key)||Math.abs(a-v)<=0.6),T);
  if(hit) return WHY[hit];
  /* РК3: ответ задачи — узнаём типовую ошибку ядром */
  if(!x.angle&&!C.site&&C.q.ans!=null&&x.vals.some(a=>Math.abs(a-C.q.ans)<0.2)) try{ const M=require('../../misc'); const d=M.diagnose(C.q.seed,C.q.type,v,{hard:!!C.q.hard, kind:C.q.kind}); if(d.length===1){ const s=M.DESC[d[0].err_id.split(':')[2]]; if(s) return 'похоже на типовую ошибку: '+s.replace(/^./,c=>c.toLowerCase()).replace(/\s*\([^)]*\d[^)]*\)/g,''); } }catch(e){}
  return null; }
function next(C,k,no){ const st=F.of(C).steps[k]; const s=(st&&st.chk||[]).find(s=>!/\d/.test(s.replace(/[₀-₉]/g,''))); const d=s&&s.replace(/^./,(c,i)=>/[А-ЯЁ]/.test(c)&&!/^[А-ЯЁ][′″₀-₉]/.test(s)?c.toLowerCase():c); return no?(d?' Проверь: '+d:' Перемерь и проверь построение, которым это получено.'):d?' Дальше проверь: '+d:' Дальше проверь, что вспомогательные линии проведены точно.'; }
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
function judge(C,k,x,n){ const L=cap(x.label);
  if(x.later) return {v:null, text:L+': это строим дальше, до этого шага ещё не дошли. Вернись с этим числом на том шаге.'};
  if(x.ask) return {v:null, text:x.ask};
  if((n.u==='deg')!==!!x.angle&&n.u) return {v:null, text:L+': '+(x.angle?'это угол, а число в миллиметрах':'это длина, а число в градусах')+'. Уточни, что ты мерил.'};
  if(x.whole&&x.whole.some(a=>Math.abs(a-n.v)<=tolOf(a))) return {v:true, vals:x.whole, text:x.name+' целиком: да, сошлось. Если мерил только половину — нет.'};
  const v=n.v, exact=(x.alts||[]).some(([,a])=>Math.abs(a-v)<=0.3)&&x.vals.every(a=>Math.abs(a-v)>1); if(!exact&&x.vals.some(a=>Math.abs(a-v)<=tolOf(a,x.angle))) return {v:true, vals:x.vals, text:L+': да, сошлось.'};
  if((x.other||[]).some(a=>Math.abs(a-v)<=tolOf(a,x.angle)&&Math.abs(a-v)<=1)) return {v:null, text:L+': таких величин в задаче несколько. Напиши, чья она (высоты, плоскости, ребра) или назови отрезок по точкам, — тогда сверю.'};
  const w=why(C,x,v);
  return {v:false, vals:x.vals, why:!!w, text:L+': нет, не сходится.'+(w?' '+cap(w)+'.':'')}; }

/* ── несколько точек или точка словами «x=… это точка k» ── */
const PT=new RegExp('(?<![A-Za-zА-Яа-яЁё₀-₉0-9])([A-Za-zА-Яа-я])\\s?([₀-₉]|\\d(?!\\d))?[′″]?\\s*(?:[=:(—–-]\\s*|\\s+)\\(?\\s*([−-]?'+NUMRX+')\\s*(?:;|,(?=\\s)|\\s)\\s*([−-]?'+NUMRX+')\\s*(?:;|,(?=\\s)|\\s)\\s*([−-]?'+NUMRX+')\\)?','g');
function points(src,C,k){ const found=[]; let m; PT.lastIndex=0; while((m=PT.exec(src))){ const l=m[1].toLowerCase(), L=LAT[l]||(/[a-z]/.test(l)?l.toUpperCase():null); if(L) found.push({p:L+sub(m[2]), v:[m[3],m[4],m[5]].map(s=>num(s.replace('−','-')))}); }
  if(found.length<2){ const t=/(?:точк[аиуе]|это)\s+(?:точк\S\s+)?([A-Za-zА-Яа-я])\s?([₀-₉]|\d)?\s*[?.!)]*\s*$/.exec(src), ax=CO.read(src,[]);
    if(!t||found.length||ax&&ax.p) return null; const l=t[1].toLowerCase(), L=LAT[l]||(/[a-z]/.test(l)?l.toUpperCase():null), a=['x','y','z'].map(c=>new RegExp('(?<![a-zа-я])'+c+'\\s*[=:]?\\s*([−-]?'+NUMRX+')','i').exec(src));
    if(!L||a.filter(Boolean).length<2||!CO.truth(C).has(L+sub(t[2]))) return null; found.push({p:L+sub(t[2]), v:a.map(z=>z?num(z[1].replace('−','-')):null)}); }
  const R=found.map(c=>({c, r:CO.check(c,C,k)||{v:null, text:'Точку '+c.p+' сверить не могу: её координат в моём расчёте нет.'}}));
  if(R.length===1) return {v:R[0].r.v, text:R[0].r.text};
  const v=R.every(x=>x.r.v===true)?true:R.some(x=>x.r.v===false)?false:null;
  return {v, text:(v===true?'Да, сошлось всё. ':v===false?'Нет, сошлось не всё. ':'Проверил, что смог. ')+R.map(x=>'Точка '+x.c.p+': '+x.r.text.replace(/^./,c=>c.toLowerCase())).join(' ')}; }

function answer(src,C,k){ if(!C||!C.q||C.exam||C.kind!=='topic'||C.site&&!/^ng[1235]$/.test(C.site.d)) return null;   /* ДЗ 4, тетрадь и инженерная графика — прежние слои: верных величин у них здесь нет */ const raw=String(src||'').slice(0,300); k=Math.max(0,k|0);
  const t=low(raw); if(SKIP.test(t)) return null;
  const p=points(raw,C,k); if(p) return p;
  if(CO.read(raw,[])) return null;
  if(/\d\s*(мм|°|градус\S*)?\s*(или|либо)\s*\d/.test(t)||/\d\s*[,;]?\s+\d{2}(?!\d)\s*[,;]?\s+\d{2}/.test(t)) return null;
  const B=Object.assign({},book(C)), c=claims(t,B); if(!c) return null;
  const items=[...c.got].sort((a,b)=>a[0].i-b[0].i);
  if(items.some(([m,n])=>n.length>1||n[0].v===0||n[0].v===90&&m.kind!=='seg')||/(^|[^а-я])(минус|плюс|сумм\S*)([^а-я]|$)|\d\s*°?\s*[−+-]\s*[αβφψ\d]/.test(t)) return null;   /* 0 и 90 — особый случай или «под прямым», а не измерение: отвечают прежние слои */
  if(!items.length){ /* число без имени: «получилось 47» — не хвалим и не гадаем; «…верно?» — прежняя сверка по числам шага */
    if(c.N.length!==1||!VERB.test(t)||/верн|правильн|так\s*\?|сход|норм|ок\s*\?/.test(t)) return null; const n=c.N[0]; if(n.u==='deg'&&B.made.has(n.v)) return null;
    if(!/получил|получается|выш[ел]|выход|намерил|измерил|насчитал|посчитал|равен|равна|равно|^\s*(примерно |около )?\d+([.,]\d+)?\s*(мм|°|градус\S*)?\s*[.!?]*$/.test(t)) return null;
    return {v:null, text:'По одному числу сверять не буду: напиши, о чём оно — какой отрезок (по точкам), угол или радиус, и на каком виде мерил.'}; }
  const out=[];
  for(const [m,[n]] of items){ if(m.kind==='seg') B.lastSeg=m;
    const x=info(B,C,k,m,t); if((x.angle||n.u==='deg')&&B.made.has(n.v)&&!(x.vals&&x.vals.some(a=>Math.abs(a-n.v)<=tolOf(a,true)))&&![m.kind].concat(m.also||[]).some(k=>/^[αβφψ]$/.test(k))) return null;
    if(x.free&&/(взя|бер|возьм|провел|сдела)/.test(t)) return null;
    /* слово без числа-значения: «за 2 линии», «вариант» уже отсеяны; мелкое число без «мм / = / вышло» — не измерение */
    if(n.v<5&&!n.u&&!/=|получил|выш[ел]|равн/.test(t)) return null;
    if((x.ask||x.later)&&!VERB.test(t)&&t.split(/\s+/).filter(w=>/[a-zа-я]{2}/.test(w)).length>3) return null;   /* уточняем только то, что прислано как измерение */
    /* тупой угол с плоскостью проекций — это жалоба «так не бывает»: на неё отвечает live/symptom.js */
    if(x.angle&&n.v>=90&&x.vals&&x.vals.every(a=>a<=90)&&[m.kind].concat(m.also||[]).some(a=>/^[αβ]$/.test(a))) return null;
    out.push(Object.assign({m, key:x.label, n:n.v},judge(C,k,x,n))); }
  if(!out.length) return null;
  const v=out.every(o=>o.v===true)?true:out.some(o=>o.v===false)?false:null, judged=out.filter(o=>o.v!==null).map(o=>({key:o.key, n:o.n, ans:C.q.ans!=null&&(o.vals||[]).some(a=>Math.abs(a-C.q.ans)<0.2)}));
  if(out.length===1){ const o=out[0], body=o.text.replace(/^([^:]{1,30}): ((?:да|нет), [^.]+)\./,(_,a,b)=>b+': '+(/^[А-ЯЁ][а-яё]/.test(a)?a[0].toLowerCase()+a.slice(1):a)+'.');
    if(o.v===null) return {v, text:o.text};
    return {v, text:cap(body)+(o.v?next(C,k):o.why?'':next(C,k,true)), items:judged}; }
  return {v, text:(v===true?'Да, сошлось всё. ':v===false?'Нет, сошлось не всё. ':'Проверил, что смог. ')+out.map(o=>o.text).join(" "), items:judged}; }
module.exports={answer, book};
