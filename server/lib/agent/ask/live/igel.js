/* Инженерная графика, ДЗ 3–6: вопрос про ЭЛЕМЕНТ СВОЕЙ детали — что это, где он на виде, какой ширины и откуда снять, каким выйдет, что в разрезе,
   на каком ребре точка N; и «построил … что дальше» во всех задачах сайта и РК3 — следующее действие шага без «верно».
   Факты считаются по паспорту модели (ig-data.json): размеры примитивов, куда выходят концы пустот, какими линиями элемент виден на трёх видах, что режет
   секущая плоскость. Чисел с чертежа в ответе нет — только «от верхней грани», «справа от оси». Не уверен или данных нет — null: остаётся прежний ответ.
   match(text, C, k) → {id, text} | null. Моделей нет, текст студента не хранится. */
'use strict';
const PK=require('../../../tutor/pack');
let data=null; const DATA=()=>data||(data=require('./ig-data.json'));

const strip=s=>String(s||'').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
const norm=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[′″‴'’"`«»]/g,'').replace(/π\s*/g,'п').replace(/[?!.,;:()—–]+/g,' ').replace(/(^|\s)а-а(?=\s|$)/g,'$1аа').replace(/(^|\s)а а(?=\s|$)/g,'$1аа').replace(/\s+/g,' ').trim();
const low=s=>s.charAt(0).toLowerCase()+s.slice(1), up=s=>s.charAt(0).toUpperCase()+s.slice(1);
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' и '+a[a.length-1];

/* чужое: готовое, числа и координаты, жалобы, сверка своего, не по курсу — слой молчит */
const SKIP=/у меня|получил|получает|получается|получилось|вышл|вышел|не получ|не сход|не сошл|не сошлось|криво|косо|уехал|поплыл|съехал|зеркальн|бесит|тупой|дурак|координат|(^| )мм( |$)|миллиметр|чему равн|сколько (будет|равн|стоит|мм|балл)|ответ|реши |за меня|скинь|пришли|(^| )дай( |$)|напиши|назови|покажи|нарисуй|начерти|оплат|подписк|балл|зачет|дедлайн|сдать|сдавать|погод|анекдот|привет|спасибо|(^| )сайт|проверь|диаметр\S* (выреза|отверсти\S*|шара) в|какой диаметр|какой радиус|размер\S* (в )?мм/;

/* ── «построил … что теперь» ── */
const DONE=/(^| )(построил|построила|построили|провел|провела|соединил|соединила|перенес|перенесла|нарисовал|нарисовала|начертил|начертила|сделал|сделала|отложил|отложила|отметил|отметила|обвел|обвела|заштриховал|заштриховала|поставил|поставила)( |$)/;
const NEXT=/(что|чего) (мне )?(теперь|дальше|потом)( |$)|(^| )дальше (то )?что|а дальше( что)?$|что дальше|(^| )дальше$|(^| )и что( теперь| дальше)?$|что теперь/;
const VERB=[[/соедин/,/[Сс]оедини/],[/перенес/,/[Пп]еренеси/],[/отлож/,/[Оо]тлож/],[/отмет/,/[Оо]тметь/],[/заштрих/,/[Зз]аштрихуй/]];
const clean=s=>strip(s).replace(/\s*\([^()]*\d[^()]*\)/g,'').replace(/\s*=\s*\d+(?:,\d+)?\s*(мм|°)?/g,'').replace(/^• /,'');
const howOf=st=>[].concat(st&&st.x&&st.x.how||[]).map(clean).filter(s=>s&&!/^Проверь себя|Что за точки|\d\s*мм|\d{2,}/.test(s)&&(s.match(/[а-яё]{3,}/gi)||[]).length>1);
const WORDS=['нормал','отрезок','ось','сфер','шар','паз','вырез','отверсти','выемк','призм','пирамид','конус','цилиндр','параллелепипед','полост','горизонтал','фронтал','перпендикуляр','плоскост','окружност','проекц','точк'];
/* буквы и номера, названные студентом (h, f, ad, 1, 2) */
const marks=t=>(t.match(/(^| )([a-z]{1,2}|[0-9]{1,2}|σ|δ)(?= |$)/g)||[]).map(x=>x.trim()).filter(x=>x!=='i');
const hasMark=(text,m)=>new RegExp('(^|[^a-zа-я0-9])'+(m.length===2&&/[a-z]/.test(m)?m[0]+'[′″‴]?'+m[1]:m)+'(?![a-zа-я0-9])','i').test(String(text).replace(/[′″‴']/g,''));
const words=t=>WORDS.filter(w=>new RegExp('(^| )'+w).test(t));

/* следующее действие: igStep(C, j) → фраза шага ДЗ по инженерной графике (там x.how — только «проверь себя») */
function igAct(C,j){ const st=C.q.steps[j]; if(!st) return null; const t=strip(st.title);
  if(/^(Дано)/.test(t)) return 'перечерти главный вид и вид сверху из задания и разберись, из каких тел и вырезов состоит деталь.';
  if(/^Ось/.test(t)) return 'проведи ось симметрии вида слева — от неё будешь откладывать глубины.';
  if(/^Вид сверху: /.test(t)) return 'на виде сверху дострой '+low(t.slice(12))+': ширины — вертикальными линиями связи с главного вида.';
  if(/^Фронтальный разрез/.test(t)) return 'фронтальный разрез на месте главного вида: где секущая плоскость вскрывает пустоты, их контур — сплошной, по материалу — штриховка.';
  if(/^Профильный разрез/.test(t)) return 'профильный разрез на виде слева: открывшиеся внутренние контуры обведи сплошной, материал в секущей плоскости заштрихуй.';
  if(/^Разрез А/.test(t)) return 'разрез А–А на месте вида сверху: горизонтальная секущая плоскость, штриховка только по материалу.';
  if(/^Разрезы/.test(t)) return 'разрезы: внутренние контуры в секущей плоскости обведи сплошной и заштрихуй материал.';
  if(/^Готовый/.test(t)) return 'проверь проекционную связь, нанеси оси, размеры и заполни основную надпись.';
  if(C.site.d==='ig4'){ if(/^Тело на/.test(t)) return 'построй тело на виде слева: высоту каждой вершины бери с главного вида, глубину — с вида сверху от оси.';
    if(/^Анализ/.test(t)) return 'разберись с формой тела и выреза K по главному виду и виду сверху.';
    if(/точки \d/.test(t)) return 'вырез K: найди его точки на трёх видах — высоту линией связи с главного вида, глубину засечкой от оси.';
    if(/соединяем/.test(t)) return 'соедини точки выреза K в порядке обхода контура, невидимые участки — штриховой.';
    if(/^Стираем/.test(t)) return 'сотри участки рёбер тела, которые вырез унёс вместе с материалом.';
    if(/^Размеры/.test(t)) return 'поставь размеры тела и выреза, каждый — один раз, где он виден лучше.';
    return null; }
  return 'перенеси точки элемента «'+t+'»: высоту с главного вида, глубину от оси с вида сверху, затем соедини — видимое сплошной, невидимое штриховой.'; }
const nextTitle=(C,j)=>C.q.steps[j]?strip(C.q.steps[j].title):'';

function next(raw,C,k){ if(!C||!C.q||!C.q.steps||!C.q.steps[k]||String(raw).length>90) return null; const t=norm(raw); if(SKIP.test(t)||t.split(' ').length>10) return null; if(!NEXT.test(t)||!DONE.test(t)) return null; const steps=C.q.steps, ig=!!(C.site&&/^ig[3-6]$/.test(C.site.d));
  const own=s=>strip(s.title)+' '+(howOf(s).join(' '))+' '+strip(s.t), M=marks(t), W=words(t);
  if(ig){ const cur=steps[k], title=norm(cur.title), mine=W.filter(w=>new RegExp(w).test(title)), prev=W.length&&!mine.length&&steps.slice(0,k).some(s=>W.some(w=>new RegExp(w).test(norm(s.title))));
    const general=/(^| )(это|этот|эти|все|шаг|элемент|точки|его|ее)( |$)/.test(t)||!W.length;
    if(prev&&!general&&!(W.indexOf('сфер')>=0||W.indexOf('шар')>=0)){ const a=igAct(C,k); return a&&{id:'next.here', text:'Дальше — этот шаг, «'+strip(cur.title)+'»: '+a}; }
    const a=igAct(C,k+1); return a&&{id:'next.after', text:'Дальше — «'+nextTitle(C,k+1)+'»: '+a}; }
  const how=howOf(steps[k]); if(!how.length) return null;
  const earlier=steps.slice(0,k).map(own).join(' '), here=own(steps[k]);
  const old=(M.length||W.length)&&M.every(m=>hasMark(earlier,m))&&W.every(w=>new RegExp(w).test(norm(earlier)));
  /* действия следующего шага ещё закрыты лестницей — не пересказываем их */
  const after=i=>i+1<how.length?{id:'next.how', text:'Дальше по этому шагу: '+how[i+1]}
    :{id:'next.step', text:'Действия этого шага закончились: сверь чертёж кнопкой «Сверить» и открывай следующий шаг.'};
  for(const [said,in_] of VERB) if(said.test(t)){ const i=how.map((h,i)=>in_.test(h)&&M.every(m=>hasMark(h,m))?i:-1).filter(i=>i>=0).pop(); if(i!=null) return after(i); }
  if(old) return {id:'next.begin', text:'Дальше по этому шагу: '+how.slice(0,2).join(' ')};
  if(!M.length&&!W.length&&!/(^| )(это|этот|все|шаг)( |$)/.test(t)) return null;
  if(M.length&&!M.every(m=>hasMark(here,m))) return null;
  return after(how.length-1); }

/* ── паспорт детали ── */
function ctx(C,k){ const s=C&&C.site; if(!s||s.kind!=='dz'||!/^ig[3-6]$/.test(s.d)) return null; const P=DATA()[s.d+'.'+s.n], v=(PK.pack(s.d).variants||{})[s.n]; if(!P||!v||!v.steps[k]) return null;
  const E=[]; if(s.d!=='ig4') v.steps.forEach((x,j)=>{ const m=/^feat-(\d+)$/.exec(x.id); if(m&&P.feats[+m[1]]) E.push({i:+m[1], j, name:strip(x.title), F:P.feats[+m[1]]}); });
  const m=/^(?:feat|topk)-(\d+)$/.exec(v.steps[k].id), cur=m?E.find(e=>e.i===+m[1])||null:null;
  return {d:s.d, n:s.n, P, C, k, E, cur, st:v.steps[k], steps:v.steps, title:v.title, head:strip(v.steps[k].title)}; }

const NOUN=[['cyl',/цилиндр(?!\S*ическ)/,/^Цилиндр/],['hole',/отверсти|дырк|дырочк/,/отверсти/i],['slot',/(^| )паз/,/^Паз/],['pocket',/выемк|выемок/,/^Выемка/],['cut',/вырез/,/^Вырез/],
  ['box',/параллелепипед|паралелепипед|паралеллепипед|брус/,/^Параллелепипед/],['prism',/призм/,/призма/i],['pyr',/пирамид(?!альн)/,/пирамида/i],['cone',/конус(?!ическ)/,/конус/i],['cavity',/полост/,/полость/i],['ball',/(^| )шар(?!\S*ик)/,/^Шар/]];
const ADJ=[[/квадратн/,/^Квадратное/],[/прямоугольн/,/прямоугольное/i],[/коническ/,/Коническое/],[/поперечн/,/Поперечное/],[/пирамидальн/,/Пирамидальное/],[/тр[ее]хгранн|треугольн/,/Тр[её]хгранн/]];
/* о каком элементе речь: названный словом, иначе элемент шага. null — не понять */
function pick(t,X){ let words_=NOUN.filter(w=>w[1].test(t)); const sub=words_.filter(w=>/^(hole|slot|pocket|cut|cavity)$/.test(w[0])); if(sub.length) words_=sub;
  const adj=ADJ.filter(a=>a[0].test(t)), dia=(/(?:ø|⌀|отверсти\S* )(\d{1,3})(?![\d.,])/.exec(t)||[])[1];
  if(!words_.length&&!adj.length&&!dia) return X.cur;
  let L=X.E.slice(); if(words_.length) L=L.filter(e=>words_.some(w=>w[2].test(e.name))); adj.forEach(a=>{ L=L.filter(e=>a[1].test(e.name)); }); if(dia) L=L.filter(e=>e.name.indexOf('Ø'+dia)>=0);
  if(X.cur&&L.indexOf(X.cur)>=0) return X.cur; if(L.length>1&&/(^| )(вырез|паз|отверстие|выемка)( |$)/.test(t)){ const one=L.filter(e=>!/\(\d+ шт/.test(e.name)); if(one.length===1) return one[0]; } return L.length===1?L[0]:null; }

/* ── геометрия элемента ── */
const box=X=>({x:[X.P.box[0][0],X.P.box[1][0]], y:[X.P.box[0][1],X.P.box[1][1]], z:[X.P.box[0][2],X.P.box[1][2]], flat:!/^(sph|cone|cyl)$/.test(X.P.feats[0].prims[0].t)});
/* пределы примитива по осям */
function span(p){ const r=p.r!=null?p.r:p.r0!=null?Math.max(p.r0,p.r1):null;   /* у призм и пирамид размер по x, y зависит от поворота — не утверждаем */
  if(p.t==='box') return {x:[p.x-p.sx/2,p.x+p.sx/2], y:[p.y-p.sy/2,p.y+p.sy/2], z:[p.z0,p.z1]};
  if(p.t==='sph') return {x:[(p.x||0)-p.r,(p.x||0)+p.r], y:[(p.y||0)-p.r,(p.y||0)+p.r], z:[(p.z||0)-p.r,(p.z||0)+p.r]};
  if(p.t==='hcyl') return p.ax==='y'?{x:[p.cx-p.r,p.cx+p.r], y:[p.u0,p.u1], z:[p.cz-p.r,p.cz+p.r]}:p.ax==='x'?{x:[p.u0,p.u1], y:[(p.cy||0)-p.r,(p.cy||0)+p.r], z:[p.cz-p.r,p.cz+p.r]}:null;
  if((p.t==='cyl'||p.t==='cone'||p.t==='ngon'||p.t==='npyr')&&p.z0!=null) return {x:r?[(p.x||0)-r,(p.x||0)+r]:null, y:r?[(p.y||0)-r,(p.y||0)+r]:null, z:[p.z0,p.z1]};
  return null; }
const prims=e=>e.F.prims.map((p,i)=>({p, s:p.t==='hp'?null:span(p), end:(e.F.ends||[])[i]})).filter(x=>x.p.t!=='hp');
/* высота: по долям габарита. flat — у тела есть плоские грани снизу и сверху */
function heightOf(z,B){ const H=B.z[1]-B.z[0], a=Math.max(0,(z[0]-B.z[0])/H), b=Math.min(1,(z[1]-B.z[0])/H), bot=B.flat?'нижней грани':'самого низа', top=B.flat?'верхней грани':'самого верха';
  if(a<0.02&&b>0.98) return 'по всей высоте — от '+bot+' до '+(B.flat?'верхней':'самого верха');
  if(a<0.02) return 'снизу: от '+bot+' '+(b<0.4?'на небольшую высоту, ниже середины':b<=0.6?'до середины высоты':'вверх выше середины, но не до верха');
  if(b>0.98) return 'сверху: от '+top+' вниз '+(a>0.6?'неглубоко, не доходя до середины':a>=0.4?'до середины высоты':'ниже середины, но не до низа');
  const m=(a+b)/2; return (Math.abs(m-0.5)<0.1?'посередине по высоте':m<0.5?'в нижней половине':'в верхней половине')+', не доходя ни до низа, ни до верха'; }
/* глубина: на виде слева передняя сторона — справа от оси */
function depthOf(y,B){ const full=y[0]<=B.y[0]+0.5&&y[1]>=B.y[1]-0.5, f=B.flat?'передней грани':'переднего края', r=B.flat?'задней грани':'заднего края'; if(full) return 'во всю глубину детали — от '+r+' до '+f;
  if(Math.abs(y[0]+y[1])<1.5) return 'симметрично относительно оси, '+(B.flat?'не доходя до передней и задней граней':'не доходя до переднего и заднего краёв');
  if(y[1]<=0.5) return 'справа от оси (это спереди)'+(y[0]<=B.y[0]+0.5?', до самой '+(B.flat?f:'передней стороны'):'');
  if(y[0]>=-0.5) return 'слева от оси (это сзади)'+(y[1]>=B.y[1]-0.5?', до самой '+(B.flat?r:'задней стороны'):'');
  return y[0]+y[1]<0?'ближе к передней стороне: большая часть справа от оси':'ближе к задней стороне: большая часть слева от оси'; }
const sideOf=x=>Math.abs(x[0]+x[1])<1.5?'посередине по ширине':x[0]+x[1]<0?'слева':'справа';
const uniq=a=>[...new Set(a)];
/* один ответ на все копии элемента: одинаковые — одной фразой, разные — через «и» */
function each(e,B,fn){ const a=uniq(prims(e).filter(x=>x.s).map(x=>fn(x.s,x.p)).filter(Boolean)); return a.length&&a.length<=3?a:null; }
const where=(e,B,axis,fn)=>{ const L=prims(e).filter(x=>x.s&&x.s[axis]); return L.length===prims(e).length?uniq(L.map(x=>fn(x.s[axis],B))):null; };
const two=a=>a.length<2?a[0]:a.join('; ещё — ');
const vis=(e,V)=>{ const o=e.F.v[V]||{}, v=o.vis||0, h=o.hid||0; return v||h?(h===0?'vis':v===0?'hid':'mix'):null; };
const VIS={vis:'сплошные: с этой стороны перед элементом нет материала', hid:'штриховые: с этой стороны элемент закрыт телом детали', mix:'частью сплошные, частью штриховые: где открыто — сплошная, за материалом — штриховая'};
const PLURAL=e=>/\(\d+ шт|^Отверстия/.test(e.name);
const said=e=>low(e.name.replace(/\s*\(\d+ шт\.?\)/,''));
const Name=e=>up(said(e))+(PLURAL(e)&&!/^Отверстия/.test(e.name)?' (их несколько)':'');
/* куда выходит пустота: концы по паспорту модели (out — наружу, mat — дно, cav — в другую полость). Стенки кармана (mat с обеих сторон) дном не считаем.
   Части элемента ведут себя по-разному или концов в паспорте нет — не утверждаем */
const SIDES={x:['слева','справа'], y:['спереди','сзади'], z:['снизу','сверху']};
function opening(end){ const A=Object.keys(end||{}); if(!A.length) return null; const th=A.find(a=>end[a][0]==='out'&&end[a][1]==='out'); const open=[]; let blind=false;
  A.forEach(a=>{ end[a].forEach((v,j)=>{ if(v==='out') open.push(SIDES[a][j]); }); if(end[a].filter(v=>v==='mat').length===1) blind=true; });
  return {kind:th?'thru':blind&&!A.some(a=>end[a].includes('cav'))?'blind':'cav', axis:th||null, open}; }
/* через элемент проходит пустота, про концы которой паспорт молчит (выемка с полуцилиндром) — про «дно» не утверждаем */
const meets=(a,b)=>['x','y','z'].every(k=>a[k]&&b[k]&&a[k][0]<b[k][1]-0.5&&b[k][0]<a[k][1]-0.5);
const eaten=(e,X)=>!!X&&X.P.feats.some(F=>F!==e.F&&F.kind==='sub'&&(F.ends||[]).every(o=>!Object.keys(o).length)&&prims({F}).some(q=>q.s&&q.s.x&&q.s.y&&prims(e).some(p=>p.s&&meets(p.s,q.s))));
function openings(e){ const O=prims(e).map(x=>opening(x.end)); if(!O.length||O.some(o=>!o)||uniq(O.map(o=>o.kind+o.axis)).length>1) return null;
  return {through:O[0].axis, blind:O[0].kind==='blind', open:uniq([].concat(...O.map(o=>o.open)))}; }
const THRU={x:'насквозь слева направо', y:'насквозь спереди назад', z:'насквозь сверху донизу'};
/* концы доходят до граней всей детали; иначе один из них — в вырезе или на уступе */
const spans=(e,X,a)=>{ const B=box(X); return prims(e).every(p=>p.s&&p.s[a]&&p.s[a][0]<=B[a][0]+0.7&&p.s[a][1]>=B[a][1]-0.7); };
const gender=e=>PLURAL(e)?3:/отверсти/i.test(e.name)?2:/^(Выемка|Сферическая полость)/.test(e.name)?1:0;
const G=(e,f)=>f[gender(e)], PRON=['он','она','оно','они'];
function thruText(e,X){ if(e.F.kind!=='sub') return null; const o=openings(e); if(!o) return null; if(o.through) return spans(e,X,o.through)?THRU[o.through]:'насквозь: проходит весь материал на своём пути'; if(o.blind&&eaten(e,X)) return null;
  const no='не '+G(e,['сквозной','сквозная','сквозное','сквозные'])+': ', opn=G(e,['открыт','открыта','открыто','открыты']);
  if(o.blind) return no+(o.open.length?opn+' '+list(o.open)+', а дно — внутри детали':'дно внутри детали, наружу прямо не '+G(e,['выходит','выходит','выходит','выходят']));
  return o.open.length?G(e,['проходит','проходит','проходит','проходят'])+' стенку насквозь: '+list(o.open)+' '+G(e,['выходит','выходит','выходит','выходят'])+' наружу, а другим концом — в соседнюю пустоту':null; }

/* какой формы выходит на виде слева (по типу примитива) */
function shapeL(e,X){ const P=prims(e), T=uniq(P.map(x=>x.p.t)); if(e.F.prims.some(p=>p.t==='hp')||T.length!==1) return null; const t=T[0], p=P[0].p, name=e.name;
  const curved=X.P.feats[0].prims.some(q=>/^(sph|cyl|hcyl|cone)$/.test(q.t))&&e.F.kind==='sub';
  if(t==='box') return 'прямоугольник'+(curved?', а где он выходит на круглую поверхность, края — по точкам':'');
  if(t==='cyl') return 'прямоугольник: по бокам две образующие, ширина между ними — диаметр';
  if(t==='sph') return 'окружность: шар и сфера с любой стороны дают круг';
  if(t==='hcyl') return uniq(P.map(x=>x.p.ax)).length!==1?null:p.ax==='x'?'окружность: ты смотришь вдоль его оси':p.ax==='y'?'прямоугольник: две горизонтальные образующие, а круг виден на главном виде':null;
  if(t==='cone') return Math.min(p.r0,p.r1)<0.5?'треугольник':'трапеция';
  if(t==='ngon') return 'прямоугольник с вертикальными линиями рёбер';
  if(t==='npyr') return /^Усеч/.test(name)?'трапеция с наклонными рёбрами':/^Пирамида|гранная пирамида/.test(name)&&!/Усеч/.test(name)?'треугольник с рёбрами к вершине':'линии наклонные — ширина меняется с высотой';
  return null; }

/* ── ответы об элементе ── */
function whereL(e,X){ const B=box(X), h=where(e,B,'z',heightOf), d=where(e,B,'y',depthOf); if(!h) return null;
  const v=vis(e,'L'), o=e.F.kind==='sub'?openings(e):null, hor=o&&o.through==='y'&&spans(e,X,'y')?'насквозь, от передней поверхности до задней':d?d.join(' и '):''; return Name(e)+' на виде слева — '+two(h)+(hor?'; по горизонтали '+hor:'')+'.'+(v?' Линии там '+VIS[v]+'.':''); }
function whereF(e,X){ const B=box(X), h=where(e,B,'z',heightOf), s=where(e,B,'x',(x)=>sideOf(x)); if(!h||!s) return null; return Name(e)+' на главном виде — '+list(s)+', '+two(h)+'.'; }
function whereT(e,X){ const B=box(X), s=where(e,B,'x',x=>sideOf(x)), d=where(e,B,'y',y=>Math.abs(y[0]+y[1])<1.5?'на горизонтальной оси':y[0]+y[1]<0?'ниже оси (спереди)':'выше оси (сзади)'); if(!s||!d) return null; return Name(e)+' на виде сверху — '+list(s)+', '+list(d)+'.'; }
function describe(e,X){ const B=box(X), h=where(e,B,'z',heightOf), s=where(e,B,'x',x=>sideOf(x)); if(!h) return null;
  const th=thruText(e,X), sh=shapeL(e,X), sub=e.F.kind==='sub';
  const head=up(said(e))+' — это '+(sub?'пустота':'тело')+(PLURAL(e)&&sub?' (таких несколько)':'')+'. '+(s?up(list(s))+'; по высоте — ':'По высоте — ')+two(h).replace(/^по всей высоте — /,'')+'.';
  return head+(th?' '+up(PRON[gender(e)])+' '+th+'.':'')+(sh?' На виде слева выйдет '+sh+'.':''); }
function widthL(e,X){ const t=uniq(prims(e).map(x=>x.p.t)); const n=said(e);
  if(t.length===1&&t[0]==='cyl') return 'На виде слева ширина — это диаметр: тот же, что у окружности '+(PLURAL(e)?'этих отверстий':'этого элемента')+' на виде сверху. Отложи по половине в обе стороны от его оси.';
  if(t.length===1&&t[0]==='sph') return 'Ширина на виде слева — диаметр самой сферы, тот же, что на главном виде.';
  if(t.length===1&&t[0]==='hcyl'&&e.F.prims[0].ax==='x') return 'На виде слева это круг: ширина равна диаметру — тому же, что виден на главном виде по высоте.';
  return 'На виде слева ширина элемента «'+n+'» — это его глубина: сними на виде сверху расстояние от горизонтальной оси до его передней и задней кромок и отложи от оси вида слева.'; }

/* ── разрезы ── */
const halfOf=v=>/half|stepH/.test(v||'');
const planeOf=(t,X)=>/(^| )аа( |$)/.test(t)||/^Разрез А/.test(X.head)?'H':/слева|профильн/.test(t)||/^Профильный/.test(X.head)?'L':/фронтальн|главн/.test(t)||/^Фронтальный/.test(X.head)?'F':null;
const PL={F:'фронтального разреза', L:'профильного разреза', H:'разреза А–А'};
/* пустоты, которые эта плоскость вскрывает; null — по паспорту не понять */
function cutSubs(X,c){ const L=X.E.length?X.E:X.P.feats.map((f,i)=>({i, name:f.name, F:f})); const s=L.filter(e=>e.F.kind==='sub'&&e.F.cut[c]===true); return s.length?uniq(s.map(said)):null; }
const solidify=a=>a.length>3?a.slice(0,3).concat('другие пустоты'):a;
function section(t,X){ const kind=/(^| )(что|чего)( \S+){0,3} (штрихов(ать|ать|уют|уем)|штрихуют|штрихуется|штрихуй|заштрихов)|(что|где) (тут |здесь )?штриховать( тут| здесь)?$/.test(t)&&!/(^| )вид(?!\S)/.test(t)?'hatch'
    :/(какие|что за) (штриховые )?лини\S*( \S+){0,3} (появ|станут|будут видн)|какие лини\S* появ|что (видно|будет видно|открывается|покажет|показывает|попадет|попадает) (в |на )?(\S+ )?(разрез\S*|сечени\S*|аа)( |$)|лини\S* станут (видим|сплошн)|^((а|и|ну) )?что (он|она|этот разрез) (покажет|показывает|показать должен)$/.test(t)?'appear'
    :/(какие|что за) (штриховые )?лини\S*( \S+){0,3} (пропад|убрать|убирать|убираются|убираем|стереть|исчезн)|какие штриховые убрать|какие лини\S*( \S+){0,3} убрать/.test(t)?'gone'
    :/где (тут |здесь )?фигур\S* сечени|где фигура/.test(t)?'figure':null;
  if(!kind) return null; const c=planeOf(t,X), sec=c&&X.P.sp[c]; if(!c&&!X.C) return null;
  const sectionStep=/разрез/i.test(X.head); if(!sectionStep&&!/разрез|аа|сечени/.test(t)&&kind!=='hatch') return null; if(sec==='view') return null;
  const subs=c?cutSubs(X,c):null, rib=X.P.feats.some(f=>f.rib&&c&&f.cut[c]!==false)?' Тонкое ребро вдоль секущей плоскости не штрихуют.':'';
  const both=c?[sec]:[X.P.sp.F,X.P.sp.L].filter(v=>v!=='view'), half=both.every(halfOf), full=!both.some(halfOf);
  if(kind==='hatch') return {id:'sec.hatch', text:'Только материал, по которому прошла секущая плоскость'+(c?' '+PL[c]:'')+'. Пустоты'+(subs?' ('+list(solidify(subs))+')':'')+' не штрихуют.'+rib};
  if(kind==='appear'&&!c){ const p=['F','L'].filter(v=>X.P.sp[v]!=='view').map(v=>[PL[v],cutSubs(X,v)]).filter(x=>x[1]); if(p.length) return {id:'sec.appear2', text:'Плоскость '+p.map(x=>x[0]+' вскрывает: '+list(solidify(x[1]))).join('; плоскость ')+'. Контуры вскрытых пустот в разрезе — сплошные, а материал в самой плоскости штрихуют.'}; }
  if(kind==='appear') return {id:'sec.appear', text:'Контуры пустот, которые вскрывает '+(c?'плоскость '+PL[c]:'секущая плоскость')+(subs?' ('+list(solidify(subs))+')':'')+', из штриховых становятся сплошными. Материал в самой плоскости заштрихуй.'};
  if(kind==='gone'){ if(!half&&!full) return {id:'sec.gone', text:'Где изображение половинное — на половине вида убери все штриховые. Где разрез полный — убери наружные линии снятой части, а контуры вскрытых пустот обведи сплошными.'}; if(half) return {id:'sec.gone', text:'На половине вида убери все штриховые — внутреннее уже показано разрезом. В половине разреза убери наружные линии, что были на снятой части детали; контуры вскрытых пустот становятся сплошными.'};
    return {id:'sec.gone', text:'Разрез полный: наружные линии снятой части детали убираются, а контуры вскрытых пустот из штриховых становятся сплошными. Штриховых в разрезе обычно не остаётся.'}; }
  if(kind==='figure'){ const side=c==='L'?(half?'справа от оси, в половине разреза':'на всём виде слева'):c==='H'?(sec==='halfD'?'ниже горизонтальной оси, в половине разреза':half?'справа от вертикальной оси, в половине разреза':'на всём виде сверху'):c==='F'?(half?'справа от оси, в половине разреза':'на всём главном виде'):null; if(!side) return null;
    return {id:'sec.figure', text:'Фигура сечения — там, где секущая плоскость прошла по материалу: '+side+'. Её и заштрихуй'+(subs?', а '+list(solidify(subs))+' оставь без штриховки':'')+'.'}; }
  return null; }
/* сечение тела горизонтальной плоскостью А–А: только когда тело одно и простое */
const POLY=[[/тр[её]хгранн|треугольн/i,'треугольник'],[/четыр[её]хгранн/i,'четырёхугольник'],[/пятигранн/i,'пятиугольник'],[/шестигранн/i,'шестиугольник'],[/^(шар|цилиндр|конус|усеч[её]нный конус)/i,'круг']];
function bodyIg4(X){ const a=X.C.q.steps.find(s=>/^Анализ/.test(strip(s.title))), how=a?strip([].concat(a.x&&a.x.how||[]).join(' ')):'', m=/Тело:? ([^—]+?)— габарит/.exec(how), n=/Вырез K — (\S+)/.exec(how); return m&&n?{body:m[1].trim(), cut:n[1].replace(/[.,;]$/,'')}:null; }
function formAA(X){ if(X.P.sp&&X.P.sp.H==='view') return null; let body=null, subs=null; if(X.d==='ig4'){ const b=bodyIg4(X); body=b&&b.body; subs=['вырез K'].concat(b&&/отверсти/.test(b.body)?['отверстие']:[]); }
  else { const add=X.P.feats.filter(f=>f.kind!=='sub'); if(add.length!==1||add[0].prims.length!==1||add[0].prims[0].t==='hp'||/срез/.test(add[0].name)) return null; body=add[0].name; subs=cutSubs(X,'H'); }
  const own=String(body||'').replace(/ с .*/,''), f=body&&!/,| и /.test(own)&&POLY.find(x=>x[0].test(own));   /* форма — по самому телу, а не по отверстию в нём */ if(!f) return null;
  return {id:'aa.form', text:'Плоскость А–А горизонтальная, и тело ('+low(own)+') она режет по фигуре «'+f[1]+'».'+(subs?' Где на этом уровне проходит пустота ('+list(solidify(subs))+'), там фигура прервана и не штрихуется.':'')}; }
const whyAA='Секущая плоскость А–А горизонтальная, смотрят на неё сверху, поэтому разрез стоит на месте вида сверху — в проекционной связи с главным видом.';

/* ── деталь целиком ── */
function whole(X){ const B=box(X);
  if(X.d==='ig4'){ const a=X.C.q.steps.find(s=>/^Анализ/.test(strip(s.title))), m=a&&/Тело:? ([^—]+?)— габарит/.exec(strip([].concat(a.x&&a.x.how||[]).join(' '))), n=a&&/Вырез K — (\S+)/.exec(strip([].concat(a.x&&a.x.how||[]).join(' ')));
    if(!m||!n) return null; return {id:'whole', text:'Представь так: тело — '+low(m[1].trim())+', а из него спереди назад насквозь выбран вырез K — '+n[1]+' на главном виде.'}; }
  const E=X.E; if(!E.length) return null; const place=e=>{ const h=where(e,B,'z',heightOf); if(!h||h.length>1) return ''; return /^снизу/.test(h[0])?' снизу':/^сверху/.test(h[0])?' сверху':/^по всей/.test(h[0])?' во всю высоту':' посередине по высоте'; };
  const add=uniq(E.filter(e=>e.F.kind!=='sub'&&!e.F.rib).map(e=>said(e)+place(e))), sub=uniq(E.filter(e=>e.F.kind==='sub').map(e=>{ const o=openings(e); return said(e)+place(e)+(o&&o.through?' (насквозь)':''); }));
  if(!add.length) return null;
  return {id:'whole', text:'Представь по частям. Тело: '+list(add.slice(0,5))+'.'+(sub.length?' Из него вырезано: '+list(sub.slice(0,6))+'.':'')}; }

/* ── дуги на шаре ── */
function arcs(t,X){ if(!X.P.cuts) return null; const sph=X.P.cuts.filter(c=>c.s==='sph'&&c.line==='circ'&&/^[xyz]$/.test(c.f)); if(!sph.length) return null;
  const named=X.cur&&X.cur.F.kind==='sub'&&sph.some(c=>c.a===X.cur.i)?sph.filter(c=>c.a===X.cur.i):sph; const F=uniq(named.map(c=>c.f)), el=uniq(named.map(c=>c.a));
  const inner=named.some(c=>named.some(d=>d.a===c.a&&d.f===c.f&&d.b!==c.b));
  const VW={x:'на виде слева', y:'на главном виде', z:'на виде сверху'};
  if(/дв[ае] дуг/.test(t)) return {id:'arc.two', text:inner?'Одна и та же плоская грань выреза режет и наружный шар, и сферическую полость — это две дуги: большая по шару, малая по полости. В натуральную величину они видны там, где смотришь прямо на эту грань, на других видах это отрезки.':'Каждая плоская грань выреза режет шар по своей окружности, поэтому дуг несколько. Дуга видна в натуральную величину там, где смотришь прямо на грань, на других видах это отрезок.'};
  return {id:'arc.which', text:'Это дуги окружностей: плоская грань выреза режет шар по окружности. В натуральную величину дугу видно '+list(F.map(f=>VW[f]))+' — там грань смотрит прямо на тебя, на остальных видах это отрезок.'}; }

/* ── точки выреза ДЗ 4 ── */
const PTS=new Map();
function pointsOf(X){ const key=X.d+'.'+X.n; if(PTS.has(key)) return PTS.get(key); const M={};
  X.C.q.steps.forEach(st=>{ if(!/точки \d/.test(st.title)) return; [].concat(st.x&&st.x.how||[]).map(strip).forEach(l=>{ let m=/^• ([\d, ′]+) — (.*?)(?:\s*\(\d+: x.*)?\.?(?:Как найти.*|На виде слева:.*)?$/.exec(l); if(!m) return;
      const ids=m[1].split(',').map(s=>s.trim()), dash=ids[0].indexOf('′')>=0, body=m[2].replace(/\s*\(\d+: x[^)]*\)\.?/g,'').replace(/\.$/,'');
      ids.forEach(x=>{ const n=parseInt(x,10); if(!n) return; const o=M[n]=M[n]||{}; if(dash) o.top=body; else o.what=body; }); }); });
  if(PTS.size>60) PTS.clear(); PTS.set(key,M); return M; }
function topWay(top,n){ if(!top) return null;
  if(/гранях ⟂ π₃/.test(top)) return 'глубину берут с вида слева: горизонтальная линия связи от '+n+'″ до линии этой грани, потом то же расстояние от оси переносят на вид сверху';
  if(/на рёбрах тела/.test(top)) return 'на виде сверху это пересечение вертикальной линии связи из '+n+'″ с проекцией того же ребра';
  if(/поверхности ⟂ π₁/.test(top)) return 'на виде сверху эта поверхность видна линией — вертикальная линия связи из '+n+'″ упирается в неё';
  if(/общего положения/.test(top)) return 'через точку проведи горизонтальное сечение тела: на виде сверху '+n+'′ — на его контуре, на вертикальной линии связи из '+n+'″';
  if(/смены видимости/.test(top)){ const m=new RegExp('(?:^|[( ;])'+n+' — как (\\d+)').exec(top); return 'на виде сверху — на вертикальной линии связи из '+n+'″, глубина та же, что у точки '+(m?m[1]:'над ней на том же ребре выреза'); }
  return null; }
function point(t,X){ if(X.d!=='ig4') return null; const n=(/точ\S* (\d{1,2})(?![\d,.])/.exec(t)||[])[1];
  if(!n){ if(/почему|зачем/.test(t)&&/точк\S* (\S+ )?на ребр|почему точка на ребр/.test(t)) return {id:'pt.edge', text:'Там сторона выреза K пересекает это ребро тела: вырез уносит часть ребра, и контур переходит с одной грани на другую. Без этой точки линию выреза не провести верно.'};
    if(/(почему|зачем)/.test(t)&&/(столько|много) точек|точек (так )?(много|столько)|почему тут так много точек/.test(t)) return {id:'pt.many', text:'Точки берут в вершинах выреза K, там, где его стороны пересекают рёбра тела, и там, где меняется видимость. Вырез идёт спереди назад, поэтому спереди и сзади точки идут парами.'};
    return null; }
  const P=pointsOf(X)[n]; if(!P||!P.what) return null;
  if(/почему|зачем/.test(t)){ if(!/ребр|тут|здесь/.test(t)) return null; return {id:'pt.why', text:'Точка '+n+' — '+P.what+'. Без неё линию выреза в этом месте не провести верно.'}; }
  if(!/глубин|ребр|гран|где|откуда/.test(t)) return null; const w=topWay(P.top,n);
  if(/глубин|откуда/.test(t)) return w?{id:'pt.depth', text:'Точка '+n+' — '+P.what+'. Глубина: '+w+'.'}:null;
  if(/слева|сбоку/.test(t)) return {id:'pt.left', text:'Точка '+n+' — '+P.what+'. На виде слева: '+(/гранях ⟂ π₃/.test(P.top||'')?'горизонтальная линия связи от '+n+'″ до линии этой грани.':/на рёбрах тела/.test(P.top||'')?'горизонтальная линия связи от '+n+'″ до проекции того же ребра.':'горизонтальная линия связи от '+n+'″, а глубина от оси — та же, что на виде сверху.')};
  return {id:'pt.where', text:'Точка '+n+' — '+P.what+'.'+(w?' Как найти: '+w+'.':'')}; }

/* ── разбор вопроса ── */
/* прежний ответ уже прямой и об этом же (или об элементе из разговора: «а снизу он виден») — не перебиваем */
const DIRECT=/^(Да|Нет), (не )?насквозь|^Не видно:|^Видно|^«[^»]+»( на виде слева| —|:)|^Штрихуют только|^Нет: штрихуют|^Это (сквозн|пуст)/;
function match(text,C,k,was){ const g=answer(text,C,k); return g&&was&&!/^(next|whole|pt)/.test(g.id)&&DIRECT.test(was)&&!(/^Это (сквозн|пуст)/.test(was)&&g.id==='el.shape')&&!(g.id==='el.what'||g.id==='el.where')?null:g; }
function answer(text,C,k){ if(!C||!C.q||!C.q.steps||!C.q.steps[k]) return null; const raw=String(text||''); if(raw.length>90) return null;
  const t=norm(raw); if(!t||t.split(' ').length>10||SKIP.test(t)) return null;
  const nx=next(raw,C,k); if(nx) return nx; if(DONE.test(t)&&NEXT.test(t)) return null;
  const X=ctx(C,k); if(!X) return null;
  if(DONE.test(t)) return null;
  const pt=point(t,X); if(pt) return pt;
  if(/(^| )аа( |$)/.test(t)&&/почему|зачем/.test(t)&&/сверху|под главн|внизу/.test(t)) return {id:'aa', text:whyAA};
  if(/как (она |это )?выглядит( эта| вся)? детал|не (могу )?представ\S*( \S+)? детал|не представляю( себе)? детал|как (мне )?представить детал|не пойму.* детал|выглядит деталь не пойму/.test(t)) return whole(X);
  if(/(какая|какие|что за) дуг|почему дв[ае] дуг|дуг\S* у вырез/.test(t)) return arcs(t,X);
  if(/^(а )?(это )?(какое|что за|какое это) тело$|из чего (она|он|деталь|это)?( \S+)?( )?состоит|из чего состоит|что (тут |здесь |в ней |в детали )?вырезан/.test(t)) return whole(X);
  if(X.d==='ig4'&&/(что за|какая|какой|какую)( \S+)? (фигур|форм)\S*( у)? (этого )?вырез|вырез\S*( \S+)? какой формы|какой формы вырез/.test(t)){ const b=bodyIg4(X); return b&&{id:'cut.form', text:'Вырез K на главном виде — '+b.cut+'. Он идёт насквозь спереди назад, поэтому на других видах его стороны — грани во всю глубину тела.'}; }
  if(/(^| )аа( |$)|сечени/.test(t)&&planeOf(t,X)==='H'){
    if(/форм|какая фигура|какой фигур/.test(t)) return formAA(X);
    if(/откуда/.test(t)) return {id:'aa.size', text:'На главном виде плоскость А–А — горизонталь: где она пересекает контуры тела и пустот, оттуда ширины вертикальными линиями связи. Глубины — от оси вида сверху.'}; }
  if(/^(а )?почему (тут |здесь )?половин\S*$/.test(t)){ const c=planeOf(t,X); return c&&/^half/.test(X.P.sp[c]||'')?{id:'sec.half', text:'Потому что это изображение симметрично: по ГОСТ половину вида совмещают с половиной разреза, и сразу видно деталь снаружи и внутри.'}:null; }
  const sc=section(t,X); if(sc) return sc;
  const view=/(^| )(слева|сбоку)( |$)|вид\S* (слева|сбоку)/.test(t)?'L':/сверху|на плане/.test(t)?'T':/главн|спереди|фронтальн/.test(t)?'F':null;
  const asksWhere=/(^| )(где|куда|до куда|докуда)( |$)/.test(t), q=t.replace(/(^| )(а|ну|и) /g,'$1');
  const e=pick(t,X); if(!e) return null;
  const named=NOUN.some(w=>w[1].test(t))||ADJ.some(a=>a[0].test(t));
  const th=/насквозь|сквозн/.test(q), hid=/(^| )штрихов(ая|ой|ые|ым|ыми|ую|ое)( |$)|не видн|невидим/.test(q), sees=/видно|видны|виден|видн[аоы] /.test(q)||/видн\S* (слева|на виде)/.test(q);
  if(/внутри детали/.test(q)&&e.F.kind!=='sub') return {id:'el.outer', text:'Нет, это наружная часть детали: '+said(e)+' — само тело, а не пустота в нём.'};
  /* сквозное ли */
  if(th&&!/(^| )(где|почему|какой|какая|какое|какие|как)( |$)/.test(q)&&!/или (?!нет)/.test(q)){ if(e.F.kind!=='sub') return {id:'el.body', text:'Это не отверстие, а само тело: «'+said(e)+'» — материал детали. Насквозь идут только пустоты.'}; const x=thruText(e,X); if(!x) return null; const yes=/насквозь/.test(x), sent=Name(e)+' — '+x+'.';
    return {id:'el.thru', text:(yes?'Да: ':'Нет: ')+low(sent)}; }
  if(e.F.kind==='sub'&&/в каком направлении|(^| )куда (он |она |оно )?(идет|проходит|направлен)|как (он|она|оно) (идет|проходит)/.test(q)){ const x=thruText(e,X); return x?{id:'el.dir', text:Name(e)+' — '+x+'.'}:null; }
  const dim=/(^| )(какой|какая|какие|какую)( \S+)? (ширин|высот|глубин)|откуда (\S+ )?(взять|брать|снять|снимать|берется|берут)|глубин\S* откуда|откуда глубин/.test(q);
  if(dim){ if(/ширин/.test(q)){ if(view==='T'||view==='F'||!view&&/^Вид сверху/.test(X.head)) return {id:'el.wt', text:'Ширины на виде сверху берут с главного вида вертикальными линиями связи.'}; if(!view&&!X.cur) return null; return {id:'el.width', text:widthL(e,X)}; }
    if(/высот/.test(q)&&!/резать|режут|режем|разрез/.test(q)) { const h=where(e,box(X),'z',heightOf); return {id:'el.height', text:'Высоту '+(PLURAL(e)?'этих элементов':'элемента «'+said(e)+'»')+' бери с главного вида горизонтальными линиями связи'+(h?': он — '+two(h):'')+'.'}; }
    if(/глубин/.test(q)){ if(/какой|какая/.test(q)){ const d=where(e,box(X),'y',depthOf); const h=d?' На виде слева он — '+two(d)+'.':''; const o=thruText(e,X); return {id:'el.depthq', text:'Глубину снимают на виде сверху от горизонтальной оси.'+(o&&/^насквозь спереди/.test(o)?' '+Name(e)+' идёт '+o+' — на всю глубину.':h)}; }
      return {id:'el.depth', text:'Глубину снимают на виде сверху: расстояние от горизонтальной оси до кромок элемента «'+said(e)+'», и откладывают от оси вида слева — передние точки вправо, задние влево.'}; } }
  /* по высоте / по глубине — где */
  if(asksWhere&&/по высоте|до куда|докуда/.test(q)){ const h=where(e,box(X),'z',heightOf); const o=thruText(e,X); return h?{id:'el.z', text:Name(e)+' — '+two(h)+(o&&/^насквозь сверху/.test(o)?': идёт '+o:'')+'.'}:null; }
  if(asksWhere&&/по глубине/.test(q)){ const d=where(e,box(X),'y',depthOf); return d?{id:'el.y', text:Name(e)+' по глубине: на виде слева '+two(d)+'.'}:null; }
  if(/(спереди или сзади|сзади или спереди)/.test(q)){ const d=where(e,box(X),'y',depthOf); return d?{id:'el.fb', text:Name(e)+' на виде слева — '+two(d)+'.'}:null; }
  /* где на виде */
  const whereQ=asksWhere&&(view||/(он|она|оно|они|эти|эт\S+)( |$)/.test(q))||/(^| )(где|куда) (он|она|оно|они|эт\S+)/.test(q);
  if(whereQ&&!/почему|зачем/.test(q)){ const a=view==='F'?whereF(e,X):view==='T'?whereT(e,X):whereL(e,X); return a?{id:'el.where', text:a}:null; }
  /* видимость и «почему штриховой» */
  if((hid||sees)&&(view==='L'||!view)&&!/лини|тоже|да$/.test(q)&&(named||/(^| )(он|она|оно|они|этот|это|его|ее|их)( |$)/.test(q))){ const v=vis(e,'L'); if(!v) return null; const why=/почему|зачем/.test(q); if(why&&v!=='hid'&&hid) return null;   /* спрашивают «почему штриховой», а по модели он не штриховой — не спорим наугад */
    const tail=v==='hid'&&e.F.kind==='sub'?' Это пустота внутри детали.':''; return {id:'el.vis', text:(why?'Потому что на':hid&&v!=='mix'&&!/(^| )или( |$)/.test(q)?(v==='hid'?'Да: на':'Нет: на'):'На')+' виде слева линии ('+said(e)+') '+VIS[v]+'.'+tail}; }
  /* форма */
  if(view==='L'&&/^(каким|какой|какая) (он |она |оно |они )?(будет|выйдет|станет)( \S+)? (слева|сбоку)$/.test(q)||/(каким|какой|какая) (он|она|оно|они)( (будет|выйдет|выглядит))?( на виде)?( слева| сбоку)?$|какой формы|какой она формы|каким оно будет|как (он|она|оно) выглядит/.test(q)){ const s=shapeL(e,X); if(!s) return null; const v=vis(e,'L');
    return {id:'el.shape', text:'На виде слева '+low(Name(e))+' — '+s+(v?'; линии '+(v==='vis'?'сплошные':v==='hid'?'штриховые':'частью штриховые'):'')+'.'}; }
  /* что это за элемент */
  if(/^(объясни|расскажи)( \S+){0,3}( элемент| элимент| вырез| паз| отверсти\S*| выемк\S*| призм\S*| полост\S*| конус\S*| цилиндр\S*)|что (это )?за (\S+ )?(элемент|вырез|паз|отверсти\S*|выемк\S*|призм\S*)|^(а )?что это( такое)?$|^это что( такое| внутри)?$|^объясни элемент$|^как(ое|ой|ая) (это |тут )?(отверсти\S*|вырез|паз|выемка)$|что за элемент/.test(q)){ const a=describe(e,X); return a?{id:'el.what', text:a}:null; }
  return null; }

module.exports={match, next, ctx, openings, norm};
