/* Инженерная графика: вопросы об элементе ТЕКУЩЕГО шага — «что за отверстие тут?», «какой диаметр у дырки?», «сколько пазов?», «это пирамида?», «оно насквозь?».
   Всё — из названия шага и таблицы elements() (elem.js). Каждое слово реплики обязано быть опознано и разрешено для этого вопроса (only), иначе молчим. Моделей нет. */
'use strict';
const W=require('./words');
const lex=W.lexer([
  ['through','сквозн\\S*|насквозь|навылет|проходит насквозь'], ['blind','глух\\S*|не сквозн\\S*|не насквозь'],
  ['dia','диаметр\\S*|диамeтр\\S*|ø'], ['count','сколько|какое количество|скока'],
  ['vfront','(?:на |с )?главн\\S*(?: вид\\S*)?|(?:на |вид\\S* )?спереди'], ['vtop','(?:на )?вид\\S* сверху|сверху|(?:на )?план[еу]?'], ['vleft','(?:на )?вид\\S* (?:слева|сбоку)|сбоку|слева'],
  ['cavity','полост\\S*|пустот\\S*'], ['hole','отверсти\\S*|дырк\\S*|дыр[ауые]?|дырочк\\S*'], ['cut','вырез\\S*'], ['pocket','выемк\\S*|выемок|углублени\\S*'], ['groove','паз\\S*'],
  ['body','тел[оау]|детал[ьи]|фигур[аы]'],
  ['box','параллелепипед\\S*|паралелепипед\\S*|паралеллепипед\\S*'], ['prism','призм\\S*'], ['pyramid','пирамид(?:а|ы|у|ой|е)?'], ['conebody','конус\\S*'], ['cylbody','цилиндр(?:а|ом)?'], ['ball','шар(?:а|ом)?|сфер[аыу]'],
  ['trunc','усеч\\S*'],
  ['f3','тр[её]хгранн\\S*'], ['f4','четыр[её]хгранн\\S*'], ['f5','пятигранн\\S*'], ['f6','шестигранн\\S*'],
  ['round','кругл\\S*|цилиндрическ\\S*'], ['circle','круг|кругом|окружност\\S*'], ['oval','овал\\S*|эллипс\\S*'],
  ['rect','прямоугольн\\S*'], ['square','квадрат\\S*'], ['tri','треугольн\\S*'], ['conic','коническ\\S*'], ['pyr','пирамидальн\\S*'], ['sph','сферическ\\S*|шаров\\S*'],
  ['what','что за|что это(?: за)?|это что|что такое|какой формы|какая форма|какого вида|что тут|что здесь'], ['which','какой|какая|какое|какие|какую'],
  ['or','или'], ['neg','не'], ['num','\\d+'], ['k','k'],
  ['place','где|куда|ставить|ставят|ставим|поставить|располагать|расположить|рисовать|рисуем|чертить|находится|должен стоять|разместить'],
  ['arrow','стрелк\\S*'], ['look','смотр\\S*|направлен\\S*|показыва\\S*|направить'], ['section','разрез\\S*'],
  ['tail',W.TAIL], ['fill',W.FILL+'|k|моей|моего|моем|внутри|имеет|назвать|называется|видно|виден|видна|что|проходит|идет|здесь'],
]);
const only=(u,...a)=>!u.unknown.length&&u.list.every(x=>x.t==='fill'||x.t==='tail'||a.indexOf(x.t)>=0);
const Cap=s=>s.charAt(0).toUpperCase()+s.slice(1), low=s=>s.charAt(0).toLowerCase()+s.slice(1);
const YES='Да, верно: ', NO='Нет, неверно: ', KINDS=['cavity','hole','cut','pocket','groove'], SOLID=['box','prism','pyramid','conebody','cylbody','ball'];
const SHAPE=['round','circle','oval','rect','square','tri','conic','pyr','sph'], FACE=['f3','f4','f5','f6'], VIEW={vfront:'на главном виде',vtop:'на виде сверху',vleft:'на виде слева'};
const out=(text,why,v)=>({text:text+(why?' '+why:''), why:why||null, v:v==null?null:v});
const SRC='Так этот элемент назван в шаге твоего варианта.';
/* тело по названию шага: вид, грани, усечённое ли */
function solid(title){ const t=title.toLowerCase().replace(/ё/g,'е'), k=/параллелепипед/.test(t)?'box':/призма/.test(t)?'prism':/пирамида(?![а-я])/.test(t)?'pyramid':/конус/.test(t)?'conebody':/^цилиндр/.test(t)?'cylbody':/^шар/.test(t)?'ball':null; if(!k) return null;
  return {k, trunc:/усечен/.test(t), face:/трехгр/.test(t)?'f3':/четырехгр/.test(t)?'f4':/пятигр/.test(t)?'f5':/шестигр/.test(t)?'f6':null, title}; }
const plain=t=>low(t.replace(/\s*\(\d+ шт\.?\)/,''));

/* reply(src, C, k, E) — E: таблица elements(C) */
function reply(src,C,k,E){ const u=lex(src); if(u.list.length>14||u.unknown.length) return null; const has=(...a)=>u.has(...a), neg=u.n('neg'); if(neg>1) return null;
  const q=/\?\s*$/.test(String(src))||has('tail'), views=['vfront','vtop','vleft'].filter(v=>has(v));
  /* расположение видов и стрелки — открытый вопрос */
  if(views.length===1&&views[0]!=='vfront'&&has('place')&&only(u,views[0],'place')&&/(^| )(где|куда)( |$)/.test(u.src)) return views[0]==='vleft'?out('Вид слева ставят справа от главного вида, на одной высоте с ним.','Тогда высоты переносятся горизонтальными линиями связи.'):out('Вид сверху ставят под главным видом.','Тогда ширины переносятся вертикальными линиями связи.');
  if(has('arrow')&&has('look','place')&&only(u,'arrow','look','place','section','which')) return out('Стрелки ставят на разомкнутой линии разреза, на главном виде, — они показывают направление взгляда.','Для разреза А–А они смотрят сверху вниз: так ты глядишь на разрезанную деталь.');
  if(C.site.d==='ig4') return front(u,has,only,E,q,neg,views);
  const cur=E.find(x=>x.j===k&&x.kind!=='k'), S=cur?solid(cur.title):null, bodies=E.map(x=>solid(x.title)).filter(Boolean);
  /* что внутри шара */
  const cav=E.find(x=>x.kind==='cavity'); if(cav&&has('ball','body')&&/(^| )внутри( |$)/.test(u.src)&&(has('what')||/(^| )что( |$)/.test(u.src))&&only(u,'ball','body','what')) return out('Внутри — сферическая полость, пустой шар.','На виде её линии невидимы, а в разрезе контур обводят сплошной основной.');
  /* ── тело ── */
  const named=SOLID.filter(t=>has(t)), faces=FACE.filter(t=>has(t)), body=S||(!cur&&bodies.length===1?bodies[0]:has('body')&&bodies.length===1?bodies[0]:null);
  if(body&&!has(...KINDS)){
    if(has('what','which')&&(S||has('body'))&&(has('what')||has('body'))&&only(u,'what','which','body')&&!named.length) return out('Это '+plain(body.title)+'.',SRC);
    if(named.length===2&&has('or')&&only(u,'or','body','what',...SOLID)&&named.indexOf(body.k)>=0) return out('Это '+plain(body.title)+'.',SRC);
    if(q&&!has('or','what','which')&&only(u,'body','trunc','neg',...SOLID,...FACE)&&(named.length===1||!named.length&&(has('trunc')||faces.length===1))&&faces.length<=1){
      const p=new Set([named[0]||body.k,body.k]); if(p.has('box')&&p.has('prism')) return null;   /* параллелепипед — тоже призма */
      if(faces.length&&!body.face) return null; if(!named.length&&!has('body')&&!S) return null;
      const same=(!named.length||named[0]===body.k), t=same&&(!faces.length||faces[0]===body.face)&&(!has('trunc')||body.trunc); const y=t!==(neg===1);
      return out((y?YES:NO)+'это '+plain(body.title)+'.',SRC,y); } }
  /* ── элемент: спрошенный вид совпадает с шагом или «оно / тут» ── */
  const kinds=KINDS.filter(t=>has(t)); if(kinds.length>1||has('body',...FACE)||!has('cavity')&&has(...SOLID.filter(t=>t!=='ball'))) return null;
  let L=cur&&!S&&cur.kind!=='body'&&(!kinds.length||kinds[0]===cur.kind)?[cur]:kinds.length?E.filter(x=>x.kind===kinds[0]):[]; if(L.length!==1) return null; const x=L[0], name=plain(x.title), nk=kinds.length?kinds:[];
  const shape=x.kind==='cavity'?'sph':x.mod.find(m=>SHAPE.includes(m))||(x.kind==='hole'&&x.dia?'round':null);
  if(!views.length&&has('what','which')&&!has('dia')&&only(u,'what','which',...nk)&&(has('what')||nk.length)) return out('Это '+name+(shape==='round'?(/^отверстия/.test(name)?', то есть круглые, цилиндрические':', то есть круглое, цилиндрическое'):'')+'.',x.kind==='cavity'?'Это пустой шар внутри детали: на любом виде его контур — окружность.':x.left==='hidden'?'Оно внутри детали, поэтому на виде слева его ведут штриховой.':x.left==='mix'?'На виде слева видимые участки — сплошной линией, закрытые телом — штриховой.':SRC);
  if(has('dia')&&!has('neg')&&only(u,'dia','which','count','num',...nk,'round')){ if(!x.dia) return out('Диаметр у этого элемента в разборе не назван: это '+name+'.','Возьми размер с чертежа задания.'); const n=u.list.filter(y=>y.t==='num').map(y=>y.w);
    if(!n.length) return out('Диаметр '+x.dia+' мм — он дан в задании.','Ставят его со знаком Ø один раз, там, где элемент виден лучше всего.'); if(n.length===1&&q&&!has('which','count')) return out((n[0]===x.dia?YES:NO)+'в задании диаметр '+x.dia+' мм.','',n[0]===x.dia); return null; }
  if(has('count')&&nk.length&&only(u,'count',...nk)){ const m=/\((\d+) шт/.exec(x.title); if(!m) return null; if(E.filter(y=>y.kind===x.kind).length>1) return out('На этом шаге — '+m[1]+': «'+x.title+'».','Другие такие же элементы строят на своих шагах.'); return out('Их '+m[1]+': «'+x.title+'».',SRC); }
  if(has('through','blind')&&!(has('through')&&has('blind'))&&!nk.length&&!views.length&&q&&only(u,'through','blind','neg')){ if(x.through==null) return out(Cap(name)+': насквозь или нет, у меня не записано.','Проверь по видам задания, выходят ли его линии на обе стороны детали.'); const t=(has('through')===x.through)!==(neg===1&&!has('blind')); return out((t?YES:NO)+(x.through?'оно сквозное, проходит деталь насквозь.':'оно глухое, насквозь не проходит.'),'Так сказано в твоём варианте.',t); }
  /* форма: «отверстие круглое?», «квадратные отверстия — это круглые?» */
  if(x.kind==='cavity'&&q&&has('cylbody','conebody','box','prism','pyramid')&&!has('or','what','which')&&only(u,'cavity','neg','cylbody','conebody','box','prism','pyramid')){ const y=neg===1; return out((y?YES:NO)+'полость сферическая — это пустой шар.',SRC,y); }
  const sh=SHAPE.filter(t=>has(t)).concat(x.kind==='cavity'&&has('ball')?['sph']:[]); if(!sh.length||!q||has('what','which','or')) return null;
  if(x.kind==='cavity'){ if(!only(u,'cavity','neg','ball',...SHAPE,'vfront','vtop','vleft')||views.length>1) return null; const good=['round','circle','sph'], a=sh.every(s=>good.includes(s)), b=sh.every(s=>!good.includes(s)); if(!a&&!b) return null; if(sh.includes('round')&&/цилиндр/.test(u.src)) return null; const y=a!==(neg===1);
    return out((y?YES:NO)+'сферическая полость '+(views[0]?VIEW[views[0]]:'на любом виде')+' — окружность.','Шар с любой стороны даёт круглый контур.',y); }
  if(views.length||!shape||!only(u,...nk,'neg',...SHAPE)||has('circle','oval')) return null;
  /* сечение конического — круг, пирамидального — многоугольник; прямоугольное и квадратное спорят */
  const other=sh.filter(s=>s!==shape), AMB={conic:['round'], round:['conic'], pyr:['rect','square','tri'], rect:['square','pyr'], square:['rect','pyr'], tri:['pyr'], sph:[]}[shape]||[]; if(other.length>1||other.some(s=>AMB.includes(s))) return null;
  const t=!other.length, y=t!==(neg===1); return out((y?YES:NO)+'это '+name+'.',SRC,y); }

/* ДЗ 4: контур выреза K на главном виде назван в «Анализе формы» */
function front(u,has,only,E,q,neg,views){ const x=E.find(e=>e.kind==='k'&&e.front); if(!x||views.some(v=>v!=='vfront')||!views.length||!has('cut','hole')) return null; const sh=['tri','rect','square','round','circle','oval'].filter(t=>has(t)); if(sh.length!==1||!q||!only(u,'cut','hole','k','vfront','neg',sh[0])) return null;
  const f=x.front.toLowerCase().replace(/ё/g,'е'), tri=/треуг/.test(f), poly=/угольник|трапец|ромб|квадрат/.test(f); if(!poly) return null;
  const t=sh[0]==='tri'?tri:/round|circle|oval/.test(sh[0])?false:tri?false:null; if(t==null) return null; const y=t!==(neg===1);
  return out((y?YES:NO)+'на главном виде вырез K — '+x.front+'.','Его стороны перпендикулярны фронтальной плоскости, поэтому контур там уже готов.',y); }
module.exports={reply, lex, solid};
