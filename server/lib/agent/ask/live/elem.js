/* Инженерная графика (dig3–6, wig): прямой ответ на вопрос об элементе варианта и об оформлении — первая фраза отвечает, вторая объясняет.
   Две таблицы. ① elements(C) — элементы варианта ТОЛЬКО из пакета шагов и условия: название шага (что это), приписка шага («элемент внутри детали…» — на виде
   слева невидим; «видимые части — сплошной, невидимые — штриховой» — виден частично), «сквозное» / «глухое» из названия и условия. Чего там нет — того нет и здесь,
   и агент так и говорит. ② RULES — правила оформления из текстов шагов и общих фактов курса (dzig.js), у каждого — откуда он. Моделей нет. */
'use strict';
const W=require('./words'), E2=require('./elem2'), PK=require('../../../tutor/pack');

/* ── разбор реплики ── */
const lex=W.lexer([
  ['fill','без разреза|до разреза|без разрезов'],
  ['nothrough','не сквозн\\S*|не насквозь|несквозн\\S*|глух\\S*'],
  ['through','сквозн\\S*|насквозь|навылет|прошивает'],
  ['invis','не видн\\S*|не видим\\S*|невидим\\S*|не видать|не видно'],
  ['dashdot','штрих ?пунктирн\\S*'],
  ['hatch','штриховк\\S*|полосочк\\S*|заштрихов\\S*|штрихуют|штрихуется|штрихуем|штрихуется|штриховать|штрихую|штрихуй'],
  ['dashed','штрихов\\S*|пунктир\\S*'],
  ['wavy','волнист\\S*'],
  ['dimline','размерн\\S* лини\\S*'],
  ['axis','ос[ьи]|осью|осевая|осевой|осевую|осей'],
  ['solid','сплошн\\S*'],
  ['thick','жирн\\S*|толст\\S*|основн\\S*'],
  ['thin','тонк\\S*'],
  ['arrow','стрелк\\S*|стрелочк\\S*'],
  ['letter','букв\\S*|аа|надпис\\S*|подписывают|подписать|обозначени\\S*'],
  ['dim','размер\\S*'],
  ['half','половин\\S*'],
  ['border','границ\\S*|разделя\\S*|кончается|заканчивается|начинается|разделить|разграничи\\S*'],
  ['right','справа'], ['left','слева(?= от )|левее'], ['under','под(?! каким )(?! углом )(?! 45)|снизу под|ниже'], ['above','над|выше'],
  ['vleft','вид\\S* (?:с )?(?:слева|сбоку)|(?:на )?профильн\\S* (?:вид\\S*|проекци\\S*)|слева|сбоку'],
  ['vtop','вид\\S* сверху|сверху|план\\S*'],
  ['vfront','(?:главн\\S*|передн\\S*|фронтальн\\S*)(?: вид\\S*| проекци\\S*)?|вид\\S* спереди|спереди|фасад\\S*'],
  ['inside','внутри|внутренн\\S*'],
  ['lower','снизу|нижн\\S*'],
  ['section','разрез\\S*|сечени\\S*'],
  ['contour','контур\\S*'],
  ['k','k|(?<=(?:отверсти\\S|вырез) )к'],
  ['cavity','полост\\S*|пустот\\S*'],
  ['sphere','сфер\\S*|шар\\S*'],
  ['hole','отверсти\\S*|дырк\\S*|дыр[ауыой]|дырочк\\S*|проем\\S*'],
  ['cut','вырез\\S*'], ['pocket','выемк\\S*|углублени\\S*|карман\\S*'], ['groove','паз\\S*'],
  ['rect','прямоугольн\\S*'], ['square','квадратн\\S*'], ['tri','треугольн\\S*|трехгранн\\S*'], ['conic','коническ\\S*'], ['pyr','пирамидальн\\S*'], ['transv','поперечн\\S*'], ['round','кругл\\S*|цилиндрическ\\S*'],
  ['prism','призм\\S*|тел[еоау]'],
  ['shape','форм\\S*|фигур\\S*|выглядит|выглядеть|очертани\\S*'],
  ['vis','видно|виден|видна|видны|видим\\S*'],
  ['what','что за|что это|это что|что такое'],
  ['why','почему|зачем|отчего|а чего|с чего это'],
  ['where','где|куда|в каком месте'],
  ['how','как'],
  ['which','чем|какой лини\\S*|какими лини\\S*|какая лини\\S*|какую лини\\S*'],
  ['line','лини\\S*'],
  ['angle','угл\\S*|угол|градус\\S*|наклон\\S*'],
  ['same1','один и тот же|одного и того же'],
  ['same','одинаков\\S*|в одну(?: сторону)?|в ту же(?: сторону)?|тот же|та же|ту же|одну и ту же'],
  ['diff','разн\\S+(?: стороны| сторону)?|по разному|в другую(?: сторону)?|противоположн\\S*'],
  ['twice','на двух(?: видах)?|два раза|дважды|на обоих(?: видах)?|повторять|повторяют'],
  ['once','один раз|по одному разу'],
  ['gap','расстояни\\S*|отступ\\S*|отстоит'],
  ['between','между|соседн\\S*|друг от друга'],
  ['best','лучше всего|удобнее всего|лучше'],
  ['height','на одной высоте|на одном уровне|по высоте'],
  ['place','располагается|располагают|расположен\\S*|размещают|размещается|поставить|ставим|ставить|ставят|ставится|стоит|рисуют|рисуем|строят|строим|строится|помещают'],
  ['first','сначала|сперва|раньше|вначале|первым'],
  ['then','потом|затем|после|позже'],
  ['remove','убирают|убираем|убрать|убираются|не проводят|стирают|стирать'],
  ['keep','оставляют|оставляем|оставить|оставлять|остаются|проводят|проводим|проводить'],
  ['mm','мм|миллиметр\\S*|сколько'],
  ['num','\\d+'],
  ['neg',W.NEG],
  ['tail',W.TAIL],
  ['draw','чертить|чертят|чертим|чертится|черчу|чертить ли|обводить|обводят|обводим|обводится|проводить|проведи|рисовать|делать|делают|делаем|делается|делаются|писать|пишут|пишется|указывать|показывают|показать|ведут|вести|рисую|рисуют|рисуем|обвожу|веду|проведу|нарисовать|начертить'],
  ['thing','то что|изображени\\S*|вид|виде|вида|детал\\S*|чертеж\\S*|первом|втором|другом|второй|двух|обоих|нибудь|изображается'],
  ['fill',W.FILL+'|один|толщин\\S*|всех|каждом|всю|другой|наклонять|проходит|проходят|направлени\\S*|сторон\\S*'],
]);
const Q=['why','where','how','which','what','mm'];

/* ── таблица элементов варианта ── */
const KIND=[['cavity',/сферическая полость/i],['sphere',/^Шар/],['hole',/отверсти/i],['cut',/^Вырез/],['pocket',/^Выемка/],['groove',/^Паз/],['body',/.*/]];
const memo=new Map();
function elements(C){ const key=C.site.d+'.'+C.site.n; if(memo.has(key)) return memo.get(key);
  const cond=String(C.q.cond||''), steps=C.q.steps, v=PK.variant(C.site.d,+C.site.n)||{}, E=[];
  steps.forEach((s,j)=>{ const title=String(s.title||''); if(/^(Дано|Ось|Готовый|Разрез|Фронтальный разрез|Профильный|Вид сверху|Анализ|Размеры|Стираем|Тело на)/.test(title)) return;
    const kind=KIND.find(k=>k[1].test(title))[0]; if(C.site.d==='ig4') return;
    const t=[s.t].concat(s.x&&s.x.goal||'', s.x&&s.x.how||[]).join(' ');
    E.push({j, title, kind, dia:(/Ø(\d+)/.exec(title)||[])[1]||null, many:/\(\d+ шт/.test(title),
      mod:['rect:прямоугольн','square:квадратн','tri:трехгранн|треугольн','conic:коническ','pyr:пирамидальн','transv:поперечн'].filter(p=>new RegExp(p.split(':')[1],'i').test(title.replace(/ё/g,'е'))).map(p=>p.split(':')[0]),
      through:/сквозн/i.test(title)?true:null,
      /* на виде слева — по приписке шага этого элемента */
      left:/Элемент внутри детали/.test(t)?'hidden':/Видимые части — сплошной/.test(t)?'mix':null}); });
  /* условие тетради и ДЗ 4: что записано о сквозном / глухом */
  const low=cond.replace(/ё/g,'е');
  const K={j:0, title:'отверстие K', kind:'k', mod:[], dia:null, through:null, left:null};
  if(C.site.d==='ig4'){ const st=steps.find(s=>/вырез K — /.test(s.t)), m=st&&/вырез K — (\S+) на главном виде[^.]*насквозь/.exec(st.t); if(m){ K.title='вырез K'; K.through=true; K.front=m[1]; K.j=steps.indexOf(st); E.push(K); } }
  else if(/K — сквозное отверстие/.test(low)||/со сквозным отверстием K/.test(String(v.title||''))){ K.through=true; const m=/(пятиугольное|прямоугольное|призматическое)/i.exec(low); if(m){ K.shapeName=m[1].toLowerCase(); if(/прямоуг/.test(K.shapeName)) K.mod.push('rect'); }
    K.j=Math.max(0,steps.findIndex(s=>/отверсти|вырез|паз|выемк/i.test(s.title))); E.push(K); }
  const g=/Снизу — глухое цилиндрическое отверстие Ø(\d+) \(штриховые на главном виде и штриховая окружность на виде сверху\)/.exec(cond);
  if(g) for(const x of E) if(x.dia===g[1]&&x.kind==='hole'){ x.through=false; x.lower=true; x.front='hidden'; x.top='circle-hidden'; x.why='в условии сказано: оно глухое, цилиндрическое, снизу'; }
  const xax=/цилиндрическое отверстие Ø(\d+) идет вдоль оси x из полости наружу/.exec(low);
  if(xax) for(const x of E) if(x.dia===xax[1]&&x.kind==='hole') x.axisX=true;
  if(memo.size>600) memo.clear(); memo.set(key,E); return E; }

/* элементы, о которых спросили: вид элемента, его приписки, диаметр */
function pick(E,u){ const ask=['cavity','sphere','hole','cut','pocket','groove'].filter(t=>u.has(t)), nums=u.list.filter(x=>x.t==='num').map(x=>x.w);
  if(u.has('cavity')||u.has('sphere')&&u.has('inside')) return E.filter(x=>x.kind==='cavity');
  if(u.has('k')){ const k=E.filter(x=>x.kind==='k'); if(k.length) return k; }
  let L=E.filter(x=>ask.indexOf(x.kind)>=0||x.kind==='k'&&u.has('hole','cut'));
  for(const m of ['rect','square','tri','conic','pyr','transv']) if(u.has(m)) L=L.filter(x=>x.mod.indexOf(m)>=0);
  if(u.has('lower')) L=L.filter(x=>x.lower);
  const byDia=L.filter(x=>x.dia&&nums.indexOf(x.dia)>=0); if(byDia.length) return byDia;
  if(nums.length) return [];
  return L; }
const nameOf=x=>x.kind==='k'?x.title:x.kind==='cavity'?'сферическая полость':'«'+x.title+'»';
const Cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const agree=(L,f)=>L.length&&L.every(x=>f(x)===f(L[0]))?f(L[0]):null;
const VIEW={vfront:'на главном виде', vtop:'на виде сверху', vleft:'на виде слева'};
const viewOf=u=>{ const v=['vfront','vtop','vleft'].filter(t=>u.has(t)); return v.length===1?v[0]:v.length?'many':null; };
const out=(text,x)=>Object.assign({text, v:null},x);
const YES='Да, верно: ', NO='Нет, неверно: ';
const WHY_IN='Элемент лежит внутри детали, поэтому снаружи его линии закрыты материалом.';
const SPHERE_WHY='Шар и сферическая полость с любой стороны дают один и тот же круглый контур.';

/* ── вопрос об элементе варианта ── */
const ELEM=['cavity','sphere','hole','cut','pocket','groove','k'];
function element(u,C){ if(!u.has(...ELEM)) return null;
  if(u.has('why','hatch','dim','letter','arrow','where','border','angle','first','then','axis')) return null;
  const known=u.unknown.filter(w=>!/^(что|как|нет|или|так|какого|проходит|идет)$/.test(w)); if(known.length) return null;
  const E=elements(C), L=pick(E,u), view=viewOf(u), neg=u.n('neg')%2===1; if(view==='many') return null;
  const tagged=u.has('tail'), ynq=!u.has('which','what','how','shape','contour')&&!/(^| )или( |$)/.test(u.src);
  /* сквозное ли */
  if(u.has('through','nothrough')){ if(view||/(^| )(как\S*|что|где|почему|зачем)( |$)/.test(u.src)) return null; if(!L.length) return null; const t=agree(L,x=>x.through), x=L[0];
    if(t==null) return L.every(y=>y.through==null)&&L.length===1?out(Cap(nameOf(x))+': сквозное оно или нет, у меня не записано. Проверь по видам задания, выходят ли его линии на обе стороны детали.',{why:'В разборе варианта про этот элемент это не сказано.'}):null;
    const claim=u.has('nothrough')?false:true, yes=(neg?!claim:claim)===t;
    const fact=t?Cap(nameOf(x))+' — сквозное, оно проходит деталь насквозь.':Cap(nameOf(x))+' — глухое, не сквозное: насквозь оно не проходит.';
    const why=t?'Так сказано в разборе твоего варианта.':x.why?Cap(x.why)+'.':'Так сказано в условии твоего варианта.';
    return out((ynq?(yes?YES:NO)+fact.charAt(0).toLowerCase()+fact.slice(1):fact)+' '+why,{v:ynq?yes:null, why}); }
  if(!L.length) return null;
  const x=L[0];
  if(u.has('half')) return null;
  if(u.has('section')){ if(x.kind!=='cavity'||!u.has('dashed','solid','thick','which','vis','invis')) return null; const c=u.has('solid','thick')&&!u.has('dashed')?true:u.has('dashed')?false:null, fact='в разрезе контур полости обводят сплошной основной линией.', why='Секущая плоскость открыла полость, и её контур стал видимым.';
    return c==null||!tagged&&!/\?\s*$/.test(u.raw)||u.has('which','what','how')?out(Cap(fact)+' '+why,{why}):out(((c!==neg)?YES:NO)+fact+' '+why,{v:c!==neg, why}); }
  /* «невидимое отверстие какой линией» — вопрос о правиле, не об этом элементе */
  if(u.has('invis')&&u.has('which')) return null;
  /* видно ли и какой линией */
  const lineQ=u.has('vis','invis','dashed','solid','thick')||u.has('which')&&(u.has('draw','line')||/лини/.test(u.src));
  if(lineQ&&!u.has('shape','contour','what')){
    const claim=u.has('dashed','invis')&&!u.has('vis')?'hidden':u.has('solid','thick')&&!u.has('invis')?'seen':null;
    const st=agree(L,y=>y.kind==='cavity'?'hidden':view==='vleft'||!view?y.left:view==='vfront'?y.front||null:view==='vtop'?(y.top==='circle-hidden'?'hidden':null):null);
    if(st==null) return L.length===1&&view&&view!=='vleft'?out(Cap(nameOf(x))+': видно ли его '+VIEW[view]+', у меня не записано. Видимое проводят сплошной основной, а закрытое материалом — штриховой.',{why:'Линия зависит от того, закрыт ли элемент материалом со стороны взгляда.'}):null;
    const where=x.kind==='cavity'&&!view?'на любом виде':VIEW[view||(x.front?'vfront':'vleft')];
    if(st==='mix'){ if(claim&&ynq&&tagged) return out(Cap(nameOf(x))+' '+where+' видно только частично, поэтому одним «да» или «нет» не отвечу. Видимые участки — сплошной основной, закрытые телом — штриховой.',{why:'Часть линий элемента закрыта материалом, а часть нет.'});
      return out(Cap(nameOf(x))+' '+where+' — частично: видимые участки сплошной основной, закрытые телом штриховой. Так записано в шаге этого элемента.',{why:'Часть линий элемента закрыта материалом, а часть нет.'}); }
    const why=x.kind==='cavity'?'Полость лежит внутри детали и закрыта материалом; сплошной основной она становится только в разрезе.':x.why?'Это глухое отверстие снизу, со стороны взгляда оно закрыто материалом.':WHY_IN+' В разрезе его контур обводят сплошной основной.';
    const fact=where+' '+(x.kind==='cavity'?'полость':nameOf(x))+' не видно — проводи штриховой (пунктиром).';
    if(claim&&ynq&&(tagged||u.has('dashed','solid','thick','invis'))){ const yes=(claim==='hidden')!==neg; return out((yes?YES:NO)+fact+' '+why,{v:yes, why}); }
    return out(Cap(fact)+' '+why,{why}); }
  /* какой формы, что это */
  if(u.has('shape','contour','what')||u.has('how')&&view){ if(tagged&&u.has('tail')&&!/или нет/.test(u.src)&&!u.has('what','shape','contour')) return null;
    if(x.kind==='cavity'||x.kind==='sphere'&&!u.has('hole','cut')){ const c=x.kind==='cavity';
      return out((c?'Это сферическая полость: пустой шар внутри детали, '+(view?VIEW[view]:'на любом виде')+' её контур — окружность.':(view?Cap(VIEW[view]):'На любом виде')+' шар — окружность того же диаметра.')+(c?' На виде она невидима (штриховая), а в разрезе — сплошная основная.':' Эллипсом его не рисуют.'),{why:SPHERE_WHY, key:x.kind}); }
    if(x.kind==='k'&&x.front&&x.front!=='hidden'){ if(view==='vfront'||!view&&u.has('shape','what')) return out((view?'На главном виде ':'')+(view?'вырез K — '+x.front:'Вырез K — '+x.front+' на главном виде')+', он сквозной. Его стороны — плоскости, перпендикулярные фронтальной плоскости, поэтому контур на главном виде уже готов.',{why:'Стороны выреза перпендикулярны фронтальной плоскости и видны на главном виде линиями.'});
      return out('Контур выреза K '+VIEW[view]+' готовой фигурой не задан — его строят по точкам. Где его закрывает материал, линия штриховая.',{why:'Стороны выреза режут грани и рёбра тела, и линию пересечения находят по точкам.'}); }
    if(x.axisX&&view==='vleft') return out('На виде слева '+nameOf(x)+' — окружность. Это цилиндрическое отверстие идёт вдоль оси x, то есть по направлению взгляда слева.',{why:'Отверстие смотрит вдоль оси x — вдоль взгляда на вид слева.'});
    if(x.top==='circle-hidden'&&view==='vtop') return out('На виде сверху '+nameOf(x)+' — штриховая окружность. Отверстие глухое, снизу, сверху его не видно.',{why:'Отверстие снизу, со стороны взгляда сверху оно закрыто материалом.'});
    if(x.front==='hidden'&&view==='vfront') return out('На главном виде '+nameOf(x)+' показано штриховыми линиями. Оно глухое и закрыто материалом.',{why:'Отверстие закрыто материалом со стороны взгляда спереди.'});
    if(u.has('what')&&L.length===1) return out('Это '+nameOf(x)+' из разбора твоего варианта, его строят на шаге '+(x.j+1)+'. '+(x.left==='hidden'?'На виде слева оно невидимо — штриховой.':x.left==='mix'?'На виде слева оно видно частично.':'Какой линией оно идёт на виде слева, там не сказано.'),{why:WHY_IN});
    if(L.length===1&&view) return out('Какой формы контур '+nameOf(x)+' '+VIEW[view]+', у меня не записано. Найди его на видах задания: каждая точка переносится линией связи.',{why:'В разборе варианта форма этого контура не названа.'});
    return null; }
  return null; }

/* ── правила оформления: ключ, формулировка, причина ── */
const RULES={
  /* шаг «Разрез А–А» (short «на главном виде… разомкнутую линию со стрелками и буквами»; dzig T.aa, T.letters) */
  letters:['Буквы ставят у разомкнутой линии со стрелками на главном виде и над самим разрезом — «А–А».','Те же буквы есть и у линии разреза, и над изображением, а сам разрез стоит в проекционной связи.'],
  /* dzig T.aa; ig4, шаг «Разрез А–А: фигура сечения»: «разомкнутая линия со стрелками (направление взгляда — сверху вниз)» */
  arrows:['Стрелки ставят на разомкнутой линии разреза на главном виде и направляют по взгляду — для разреза А–А сверху вниз.','Это направление взгляда на разрезанную деталь.'],
  /* dzig T.lines; шаг «Тело на виде слева» ig4 */
  lineInvis:['Невидимый контур чертят штриховой линией (пунктиром).','Штриховая показывает, что линия есть, но закрыта материалом.'],
  lineVis:['Видимый контур обводят сплошной основной (толстой) линией.','Так видимое сразу отличается от невидимого, которое идёт штриховой.'],
  lineAxis:['Ось симметрии чертят тонкой штрихпунктирной линией, немного за контур.','Штрихпунктирная отличает ось от контура детали.'],
  /* шаг «Разрезы»: «В секущей плоскости — штриховка 45°»; dzig T.hatch */
  hatchAngle:['Штриховку ведут тонкими сплошными линиями под 45°.','Наклон и шаг одинаковы на всех разрезах, потому что это одна и та же деталь.'],
  hatchLine:['Штриховка — тонкие сплошные линии под 45°.','Штрихуют только там, где секущая плоскость прошла по материалу.'],
  hatchSame:['На всех разрезах этой детали штриховка одинаковая: в ту же сторону и с тем же шагом.','Это одна и та же деталь.'],
  /* dzig T.hole; шаг «Профильный разрез»: «отверстие внутри — без штриховки» */
  hole:['Отверстие, паз и полость в разрезе не штрихуют.','Штрихуют только материал, по которому прошла секущая плоскость, а там пусто.'],
  /* dzig T.border, T.wavy; шаг «Фронтальный разрез» */
  border:['Половину вида и половину разреза разделяет ось симметрии — тонкая штрихпунктирная линия.','Деталь симметрична, поэтому по оси и соединяют две половины; если на ось попадает ребро, границу ведут волнистой.'],
  wavy:['Если на ось симметрии попадает ребро, границу вида и разреза ведут волнистой линией.','Иначе ребро потерялось бы под осью: внутреннее ребро остаётся в разрезе, наружное — на виде.'],
  /* dzig T.nodash; шаг «Профильный разрез: половина вида» */
  nodash:['На половине вида штриховые линии не проводят.','Внутреннее устройство уже показано разрезом.'],
  /* dzig T.once, T.nodim, T.dimgap (ГОСТ 2.307) */
  dimOnce:['Каждый размер ставят один раз, на том виде, где элемент виден лучше всего.','Повторять его на других видах не нужно: это лишний размер.'],
  dimBest:['Размер ставят на том виде, где элемент виден лучше всего, и только один раз.','Повторять его на других видах не нужно.'],
  dimHidden:['На невидимом (штриховом) контуре размеры не ставят — берут вид или разрез, где линия видима.','Размер берут там, где эта линия видима и обведена основной.'],
  dimGap:['Размерную линию ведут примерно в 10 мм от контура.','Соседние размерные линии идут примерно в 7 мм друг от друга.'],
  dimBetween:['Соседние размерные линии ведут примерно в 7 мм друг от друга.','Первую от контура ведут примерно в 10 мм.'],
  /* dzig T.aa; шаг «Разрез А–А» */
  aaPlace:['Разрез А–А ставят на место вида сверху.','Он горизонтальный, поэтому стоит в проекционной связи под главным видом.'],
  aaName:['Надпись «А–А» пишут над разрезом.','Теми же буквами отмечена линия разреза на главном виде.'],
  /* шаг «Дано»: «Вид слева строим справа от главного вида, на одной высоте с ним»; dzig T.top0: «под главным видом» */
  placeLeft:['Вид слева ставят справа от главного вида, на одной высоте с ним.','Тогда высоты переносятся горизонтальными линиями связи.'],
  placeTop:['Вид сверху ставят под главным видом.','Тогда ширины переносятся вертикальными линиями связи.'],
  order:['Сначала проводят ось вида слева, потом контур.','От оси откладывают все глубины, без неё не от чего отмерять.'],
};
const rule=(key,pre)=>{ const [t,why]=RULES[key]; return {text:(pre?pre+t.charAt(0).toLowerCase()+t.slice(1):t)+' '+why, why, key, v:pre===YES?true:pre===NO?false:null}; };

/* что обязано быть в первой фразе ответа на этот вопрос: прежний ответ это уже называет — его и оставляем */
const NEED={sphere:/шар[^.]*окружност/, cavity:/полост[^.]*окружност/, letters:/букв/, arrows:/стрелк/, lineInvis:/штрихов/, lineVis:/сплошн/, lineAxis:/штрихпунктир/, hatchAngle:/45/, hatchLine:/тонк/, hatchSame:/одинаков/, hole:/не штрихуют|без штриховки/,
  border:/ос[ьи]/, wavy:/волнист/, nodash:/штрихов/, dimOnce:/один раз/, dimBest:/лучше всего/, dimHidden:/невидим/, dimGap:/10 мм/, dimBetween:/7 мм/, aaPlace:/место вида сверху/, aaName:/над /, placeLeft:/справа/, placeTop:/под /, order:/ос[ьи]/};
/* ── «что и где»: открытый вопрос об оформлении ── */
function howTo(u){ if(!u.has('where','how','which','what','mm','angle','same','diff','best')||u.has('num','tail')) return null;
  if(u.has('why','cavity','k','sphere')) return null;
  if(u.unknown.filter(w=>!/^(что|как|или|так|нет|ставить|на|сколько|каким|какая|одну|сторону|сделать)$/.test(w)).length) return null;
  const has=(...a)=>u.has(...a);
  if(has('arrow')) return has('where','how')?rule('arrows'):null;
  if(has('letter')&&!has('dim','hatch')) return has('where','how')?rule(/надпис/.test(u.src)&&!has('arrow')&&!/букв/.test(u.src)?'aaName':'letters'):null;
  if(has('hatch')){ if(has('same','diff')) return rule('hatchSame'); if(has('angle')) return has('section')&&/втор|друг/.test(u.src)?rule('hatchSame'):rule('hatchAngle'); if(has('hole')) return null; if(has('which','line')) return rule('hatchLine'); return null; }
  if(has('dim','dimline')){ if(has('gap','mm')||has('dimline')&&has('between')) return has('between')?rule('dimBetween'):rule('dimGap'); if(has('invis','dashed')) return rule('dimHidden'); if(has('twice')) return rule('dimOnce'); if(has('where')&&(has('best')||has('place'))) return rule('dimBest'); return null; }
  if(has('border')||has('half')&&has('section')&&has('line','which')) return has('where','which','how')?rule('border'):null;
  if(has('which','line')&&!has('hole','cut','pocket','groove')){ const what=['invis','axis'].filter(t=>has(t)); if(has('vis')&&!has('invis')) what.push('vis');
    if(what.length===1&&!has('dashed','solid','thick','thin','wavy','dashdot')) return rule({invis:'lineInvis', axis:'lineAxis', vis:'lineVis'}[what[0]]);
    if(!what.length&&has('which')){ if(has('thick')&&!has('dashed')) return rule('lineVis'); if(has('dashed')&&!has('solid','thick')) return rule('lineInvis'); if(has('dashdot')) return rule('lineAxis'); } }
  return null; }

/* ── «верно ли»: тема, значение, отрицание; каждое слово обязано быть опознано ── */
function claim(u){ if(u.unknown.length) return null;
  if(/^(а |и |ну )?(как|где|куда|чем|какой|какая|какую|какие|каким|почему|зачем|что|сколько)( |$)/.test(u.src)) return null;
  if(u.has('why','where','how','which','what')) return null;
  const has=(...a)=>u.has(...a), neg=u.n('neg'); if(neg>1) return null;
  if(!has('tail')&&!/\?\s*$/.test(u.raw)) return null;
  /* правило штриховки записано про разрезы ОДНОЙ детали: про разные детали вердикта нет */
  if(has('hatch')&&/(разных|двух|соседних) детал/.test(u.src)) return out('Это правило у меня записано только для разрезов одной детали: на них штриховка одинаковая. Про разные детали сказать «да» или «нет» не могу.',{why:'В задании деталь одна.'});
  const C=[];   /* все распознанные утверждения: [правило, верно ли] */
  const lines=['dashed','solid','thick','thin','wavy','dashdot'].filter(t=>has(t));
  /* расположение видов */
  const dirs=['right','left','under','above'].filter(t=>has(t));
  if(has('vleft')&&dirs.length===1&&has('place','vfront','thing')&&!has('vtop','section','hatch','dim','half','axis','hole','contour')&&!lines.length) C.push(['placeLeft',dirs[0]==='right']);
  if(has('vtop')&&dirs.length===1&&has('place','vfront')&&!has('vleft','section','hatch','dim','half','axis','hole','contour')&&!lines.length) C.push(['placeTop',dirs[0]==='under']);
  if(has('vleft')&&has('height')&&!dirs.length&&has('vfront')&&!has('section','dim')) C.push(['placeLeft',true]);
  if(has('first')&&has('axis')&&has('contour')&&has('then')&&!has('hole','section','hatch','cut','pocket','groove')){ const a=u.list.findIndex(x=>x.t==='axis'), c=u.list.findIndex(x=>x.t==='contour'); C.push(['order',a<c]); }
  /* линии */
  const subj=['invis','axis','hatch','border'].filter(t=>has(t)); if(has('vis')&&!has('invis')) subj.push('vis');
  if(lines.length&&subj.length===1&&!has('dim','hole','cut','pocket','groove','cavity','sphere','half','twice','remove','place-','letter','angle','first')){ const s=subj[0], OK={invis:['dashed'], vis:['solid','thick'], axis:['dashdot','thin'], hatch:['thin','solid'], border:['dashdot','thin','axis']}[s];
    const all=lines.every(x=>OK.indexOf(x)>=0), none=lines.every(x=>OK.indexOf(x)<0);
    /* «штриховая невидимая» и «тонкая штриховая» без темы — не берём; волнистая граница зависит от ребра */
    if(s==='border'&&has('wavy')) return null; if(s==='invis'&&has('thin','thick')&&!has('solid')) return null;
    if(all) C.push([{invis:'lineInvis', vis:'lineVis', axis:'lineAxis', hatch:'hatchLine', border:'border'}[s], true]); else if(none||!neg) C.push([{invis:'lineInvis', vis:'lineVis', axis:'lineAxis', hatch:'hatchLine', border:'border'}[s], false]); }
  /* штриховка: угол, одинаковость, пустота */
  if(has('hatch')&&!lines.length){ const nums=u.list.filter(x=>x.t==='num').map(x=>+x.w);
    if((has('angle')||/ под \d+ /.test(' '+u.src+' '))&&nums.length===1&&!has('hole','same','diff')) C.push(['hatchAngle',nums[0]===45]);
    if(has('same','diff')&&!(has('same')&&has('diff'))&&!nums.length&&!has('hole')&&!/детал(ей|ях|ям|и)( |$)|(разных|двух|соседних) детал/.test(u.src)) C.push(['hatchSame',has('same')]);
    if(has('hole','cavity','groove')&&!has('same','diff','angle','dim','rect')&&!nums.length) C.push(['hole',false]); }
  /* размеры */
  if(has('dim','dimline')&&has('invis','dashed')&&has('contour','line','dashed')&&!has('twice','gap','mm','remove','once','section','half','hole','cavity','cut','pocket','groove')) C.push(['dimHidden',false]);
  if(has('dim')&&has('twice')&&!has('invis','dashed','gap','once')&&(has('same1')||/(^| )(размер|дважды|два раза|повторя\S+)( |$)/.test(u.src))) C.push(['dimOnce',false]);
  if(has('dim')&&has('once')&&!has('invis','dashed','gap','twice')) C.push(['dimOnce',true]);
  /* штриховые на половине вида */
  if(has('dashed','invis')&&has('half')&&(has('remove','keep')||has('draw')&&!has('solid','thick','thin'))&&!(has('remove')&&has('keep'))&&!has('dim','border','axis')) C.push(['nodash',has('remove')]);
  /* разрез А–А на месте вида сверху */
  if(has('letter')&&has('section')&&has('vtop')&&/(^| )(на место|на месте|вместо) /.test(u.src)&&!/букв|надпис|лини|обознач/.test(u.src)&&!has('arrow','dim','vleft')&&!dirs.length) C.push(['aaPlace',true]);
  if(!C.length) return null;
  const t=C[0][1]; if(C.some(c=>c[1]!==t)) return null;   /* два правила спорят — вердикта нет */
  /* «не убирают» — отрицание уже сказано словом «убирают» / «не проводят» */
  const yes=t!==(neg===1);
  return rule(C[0][0],yes?YES:NO); }

/* reply(src, C) → {text, v, why} | null */
function reply(src,C,k){ const two=k==null?null:E2.reply(src,C,k,elements(C)); if(two) return two; const u=lex(src); u.raw=String(src||''); if(u.list.length>18) return null;
  return claim(u)||element(u,C)||howTo(u)||null; }
module.exports={reply, elements, lex, RULES, NEED};
