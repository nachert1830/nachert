/* Инженерная графика, ДЗ 3–6 (ig3…ig6): одна карта действий шага на все четыре задания, на общем движке dz13.js.
   Тема шага узнаётся по названию (номера у вариантов разные). Правила — только те, что есть в курсе сайта (тексты шагов, уроки, словарь).
   Про сам вариант — только записанное в его шагах: название тела или отверстия, половинный или полный разрез слева. Чего там нет, о том вердикта нет.
   Чисел, которые студент считает сам, здесь нет. Моделей нет. */
'use strict';
const MEAN=require('./mean'), D=require('./dz13'), {f}=D;

/* ── тема шага по названию ── */
const TOPIC=[['given',/^Дано/],['form',/^Анализ формы/],['axis',/^Ось /],['top',/^Вид сверху/],['conn',/соединяем/],['front',/^(Разрезы|Фронтальный разрез)/],
  ['prof',/^Профильный разрез/],['aa',/^Разрез А/],['dims',/^Размеры/],['sheet',/^Готовый/],['erase',/^Стираем/],
  ['hole',/отверстие|отверстия|^Вырез|^Выемка|^Паз|полость/i],['body',/параллелепипед|призма|пирамида|конус|цилиндр|шар|^Тело/i]];
const topicOf=t=>(TOPIC.find(x=>x[1].test(t))||['body'])[0];

/* ── общие ответы курса ── */
const T={
  depth:'Глубину берут на виде сверху: расстояние точки от горизонтальной оси там равно расстоянию от оси на виде слева. С главного вида глубину не снять.',
  height:'Высоту берут с главного вида горизонтальной линией связи: вид слева стоит с ним на одной высоте.',
  point:'Точка на виде слева получается из двух: высота — горизонтальной линией связи с главного вида, расстояние от оси — с вида сверху от его оси.',
  wtop:'Ширины на виде сверху берут с главного вида вертикальными линиями связи.',
  lines:'Видимое — сплошной основной линией, невидимое — штриховой, оси — тонкой штрихпунктирной.',
  nodash:'Там, где внутреннюю форму уже показал разрез, штриховых не проводят: на половине вида их убирают, а открытое разрезом обводят сплошной основной (ГОСТ 2.305).',
  border:'Половину вида и половину разреза разделяет ось симметрии — тонкая штрихпунктирная, не сплошная основная. Только если на ось попадает ребро, границу ведут волнистой линией.',
  wavy:'Если на ось симметрии попадает ребро, границу вида и разреза ведут волнистой линией: внутреннее ребро остаётся в разрезе, наружное — на виде.',
  half:'Симметричное изображение: половина вида и половина разреза, граница по оси, разрез справа от вертикальной оси. Несимметричное — разрез полный.',
  hatch:'Штриховка — тонкие сплошные линии под 45°, с одинаковыми наклоном и шагом на всех разрезах этой детали. Штрихуют только то, где секущая плоскость прошла по материалу.',
  hole:'Штрихуют только материал, по которому прошла секущая плоскость. Пустоту — отверстие, паз, полость — не штрихуют.',
  rib:'Тонкое ребро жёсткости, разрезанное вдоль, не штрихуют (ГОСТ 2.305): его показывают в разрезе без штриховки.',
  once:'Каждый размер ставят один раз, на том виде, где элемент виден лучше всего (ГОСТ 2.307). Повторять его на других видах не нужно.',
  nodim:'Размеры не ставят на невидимом контуре: берут вид или разрез, где эта линия видима и обведена основной.',
  dimgap:'Размерную линию ведут примерно в 10 мм от контура, а соседние — в 7 мм друг от друга.',
  axis:'Оси симметрии и оси отверстий — тонкой штрихпунктирной линией, немного за контур.',
  ellipse:'Эллипс и другие кривые сечения строят по точкам и обводят плавно по лекалу: одной дугой циркуля или отрезками по линейке их не заменить.',
  sphere:'Шар на любом виде — окружность того же диаметра; эллипсом его не рисуют.',
  aa:'Разрез А–А — горизонтальный: его ставят на место вида сверху, на главном виде показывают разомкнутую линию со стрелками и буквами, над изображением подписывают «А–А».',
  letters:'Разрез обозначают на главном виде разомкнутой линией со стрелками и буквами, а над разрезом пишут те же буквы. Не обозначают только разрез по плоскости симметрии детали, стоящий в проекционной связи.',
  partial:'Вид сверху дан не полностью: отверстие на нём достраивают по главному виду вертикальными линиями связи.',
  /* задача тетради, где вида сверху в задании нет вовсе (дан только главный) */
  task0:'Дан только главный вид: вид сверху и вид слева строят самим, затем делают разрезы и наносят размеры — всё в проекционной связи.',
  top0:'Вида сверху в задании нет — его строят под главным видом: ширины переносят вертикальными линиями связи с главного вида, глубины берут из формы тела.',
  what:'Разрез — это когда деталь мысленно разрезали и убрали часть перед плоскостью: внутренние линии становятся видимыми, а материал в месте реза штрихуют. Половинный разрез совмещает половину вида и половину разреза по оси.',
  axfirst:'От оси вида слева откладывают все глубины вперёд и назад, поэтому её проводят раньше контура: без неё не от чего отмерять.',
  cavity:'Полость — тоже шар, только пустой: на любом виде это окружность её диаметра. На виде она внутри детали и невидима — проводят штриховой, а в разрезе — сплошной основной.',
  gone:'Стирают участки рёбер тела внутри выреза: материала там больше нет. Ребро обрывается там, где его пересекла плоскость выреза.',
  why:'Разрез нужен, чтобы показать внутреннюю форму сплошными линиями: по одним штриховым чертёж читается плохо.',
  task:'По главному виду и виду сверху нужно достроить вид слева, сделать разрезы и нанести размеры — всё в проекционной связи.',
  check:'Проверь связи: высоты на виде слева совпадают с главным видом, расстояния от оси — с видом сверху; штриховка одна на всех разрезах, каждый размер стоит один раз.',
};

/* ── правила «да / нет»: все группы понятий названы, лишнего в реплике нет ── R(группы, верно ли, объяснение, {not, also, w}) */
const R=(all,ok,t,x)=>Object.assign({all:all.split(' ').map(g=>g.split('|')), ok, t, not:[], also:[], w:0},x&&{not:x.not?x.not.split(' '):[], also:x.also?x.also.split(' '):[], w:x.w||0});
const SOFT=['draw','here','line','body','pt','place'];
const SEC='halfview|halfsec|section|psec', WHERE='vleft vtop vmain';
const RULES=[
  /* откуда берут */
  R('depth vtop',true,T.depth,{also:'vleft axis width size views'}),
  R('depth vtop vleft',true,T.depth,{also:'axis width size views hole'}),
  R('depth vmain',false,T.depth,{also:'vleft axis width size'}),
  R('width vleft vtop',true,T.depth,{also:'axis size views hole'}),
  R('width vleft vmain',false,T.depth,{also:'axis size hole'}),
  R('width vtop vmain',true,T.wtop,{also:'hole size', not:'vleft depth'}),
  Object.assign(R('depth axis',true,T.depth,{also:'vleft vtop size'}),{re:/(^| )от (этой |своей )?(ос[иь]|осев\S+)( |$)(?!x|y|z|х|у)/}),
  R('height vmain',true,T.height,{also:'vleft hole size', not:'vtop width depth'}),
  R('height vtop',false,T.height,{also:'vleft hole size', not:'vmain depth'}),
  R('height vmain depth vtop',true,T.point,{also:'vleft axis'}),
  /* линии: видимость */
  Object.assign(R('invisible dashed',true,T.lines,{also:'hole edge '+WHERE, not:SEC.split('|').join(' ')}),{view:true}),
  R('visible solid',true,T.lines,{also:WHERE+' edge'}),
  R('visible dashed',false,T.lines,{also:WHERE+' edge', not:'invisible'}),
  Object.assign(R('invisible solid',false,T.lines,{also:'hole edge thin '+WHERE, not:'halfview halfsec section psec visible'}),{view:true}),
  /* штриховые там, где разрез */
  R('dashed '+SEC,false,T.nodash,{also:'halfview halfsec section psec invisible hole '+WHERE, not:'nodraw border', w:1}),
  R('dashed nodraw '+SEC,true,T.nodash,{also:'halfview halfsec section psec invisible hole '+WHERE, w:2}),
  R('invisible nodraw halfview|halfsec',true,T.nodash,{also:'dashed section psec hole '+WHERE, w:2}),
  /* граница вида и разреза */
  R('border solid',false,T.border,{also:'halfview halfsec half section axis '+WHERE, not:'wavy'}),
  R('border dashed',false,T.border,{also:'halfview halfsec half section axis'}),
  R('border axis',true,T.border,{also:'halfview halfsec half section dashdot thin '+WHERE, not:'solid wavy nodraw edge'}),
  R('halfview halfsec axis',true,T.border,{also:'half border section dashdot thin', not:'solid wavy nodraw edge'}),
  R('border dashdot',true,T.border,{also:'halfview halfsec half section axis thin'}),
  R('edge wavy',true,T.wavy,{also:'border axis halfview halfsec half section', not:'nodraw', w:1}),
  R('edge axis nodraw',false,T.wavy,{also:'border halfview halfsec half section solid dashdot', w:2}),
  R('edge axis border dashdot',false,T.wavy,{also:'halfview halfsec half section', not:'wavy', w:2}),
  /* штриховка */
  R('hatch a45',true,T.hatch,{also:'slope section cutplane psec views same', not:'a30 a90 diff'}),
  R('hatch a90',false,T.hatch,{also:'slope section cutplane psec'}),
  R('slope section|cutplane a45',true,T.hatch,{also:'hatch psec', not:'a30 a90 diff'}),
  R('slope section|cutplane a90',false,T.hatch,{also:'hatch psec'}),
  R('hatch a30 a45',false,T.hatch,{also:'slope section aa psec vmain vleft vtop diff', w:2}),
  R('hatch|slope|pitch same',true,T.hatch,{also:'hatch slope pitch section cutplane psec aa views vmain vleft material', not:'diff', w:1}),
  R('hatch|slope|pitch diff',false,T.hatch,{also:'hatch slope pitch section cutplane psec aa views vmain vleft material', not:'same', w:1}),
  R('rib hatch',false,T.rib,{also:'section cutplane longit edge psec thin same all', not:'cross', w:3}),
  R('rib nohatch',true,T.rib,{also:'section cutplane longit edge psec thin hatch', not:'cross', w:3}),
  R('hole hatch',false,T.hole,{also:'section cutplane psec invisible '+WHERE, not:'material rib'}),
  R('hole nohatch',true,T.hole,{also:'section cutplane psec invisible '+WHERE, not:'material rib'}),
  R('material|cutplane hatch',true,T.hole,{also:'material cutplane section psec', not:'hole rib all'}),
  R('material|cutplane nohatch',false,T.hole,{also:'material cutplane section psec', not:'hole rib'}),
  /* размеры */
  R('size|dimline twice',false,T.once,{also:'views hole sphere same nodraw '+WHERE, not:'nodraw'}),
  R('size twice nodraw',true,T.once,{also:'views hole sphere same '+WHERE, w:2}),
  R('size once',true,T.once,{also:'views hole sphere same '+WHERE, not:'twice'}),
  R('size|dimline invisible|dashed',false,T.nodim,{also:'contour invisible dashed hole size dimline vleft vmain vtop', not:'nodraw'}),
  R('size|dimline invisible|dashed nodraw',true,T.nodim,{also:'contour invisible dashed hole size dimline', w:2}),
  R('dimline mm10',true,T.dimgap,{also:'contour size'}),
  R('dimline mmsmall',false,T.dimgap,{also:'contour size'}),
  /* оси */
  R('axis dashdot',true,T.axis,{also:'thin hole', not:'border halfview halfsec solid edge'}),
  R('axis solid',false,T.axis,{also:'thin hole', not:'border halfview halfsec edge dashdot depth'}),
  R('axis dashed',false,T.axis,{also:'thin hole', not:'border halfview halfsec edge dashdot depth section'}),
  /* кривые и шар */
  R('ellipse arc|ruler',false,T.ellipse,{also:'arc ruler curve vleft vtop vmain hole', not:'nodraw lekalo'}),
  R('ellipse|curve lekalo',true,T.ellipse,{also:'ellipse curve vleft vtop vmain hole', not:'arc ruler'}),
  R('ellipse arc|ruler nodraw',true,T.ellipse,{also:'arc ruler curve', w:2}),
  R('sphere circle',true,T.sphere,{also:'vleft vtop vmain views', not:'section cutplane hole'}),
  R('sphere ellipse',false,T.sphere,{also:'vleft vtop vmain', not:'section cutplane hole nodraw'}),
  /* А–А */
  R('aa vtop place',true,T.aa,{also:'section', not:'cutline arrows'}),
  R('aa vleft place',false,T.aa,{also:'section', not:'cutline arrows'}),
  R('aa vmain place',false,T.aa,{also:'section', not:'arrows letters cutline'}),
  R('aa letters',true,T.aa,{also:'section', not:'nodraw'}),
  R('arrows section|aa',true,T.aa,{also:'section aa letters vmain', not:'nodraw'}),
];

/* правда варианта о разрезе слева: записана в его шагах; не записана — вердикта нет */
function leftCut(steps){ const t=steps.map(s=>s.title+' '+s.short+' '+s.more).join(' ');
  const full=/разрез полный \(ГОСТ|Вид слева — полный профильный разрез/.test(t), half=/Вид слева — так же: половина вида|соединяем половину вида и половину разреза, граница — ось симметрии/.test(t);
  return full===half?null:half?'half':'full'; }
function cutRules(kind){ if(!kind) return [];
  const t=kind==='half'?'В этом варианте на виде слева соединяют половину вида и половину разреза: разрез справа от оси.':'В этом варианте на виде слева разрез полный: деталь спереди и сзади разная, половину вида с половиной разреза тут соединить нельзя.';
  const x={also:'half halfview halfsec full section psec vleft axis right', w:4};
  return ['half|halfview|halfsec','full'].map((g,i)=>Object.assign(R(g,(kind==='half')===(i===0),t,x),{left:true}))
    .concat(kind==='half'?[Object.assign(R('right section|psec',true,t,x),{left:true})]:[]); }

/* ── ответы темы: восемь вопросов ── */
function baseOf(topic,title){ const name='«'+title+'»';
  const body={start:'Отметь у элемента '+name+' характерные точки на главном виде и на виде сверху, потом переноси их по одной на вид слева.',
    connect:'Соединяй точки так же, как идут рёбра и контуры самого элемента: прямые рёбра — отрезками, окружности и кривые — по форме. Видимое — сплошной основной, скрытое — штриховой.',
    from:T.point, compass:T.depth+' '+T.height, why:'Два заданных вида дают про каждую точку высоту и глубину — вид слева складывается именно из них, без догадок.',
    simple:'Смотришь на деталь сбоку: высота у точки та же, что на главном виде, а насколько она вперёд или назад — видно на виде сверху.', check:'Проверь каждую точку: на одной высоте с главным видом, а от оси — столько же, сколько на виде сверху.'};
  const cutting={start:'Найди, где проходит секущая плоскость, и отметь, что она режет: эту фигуру построишь и заштрихуешь, а открывшиеся линии обведёшь.',
    connect:'Контур сечения и открывшиеся за плоскостью линии — сплошной основной; штриховку — тонкой под 45°. Штриховые на месте разреза не нужны.',
    from:T.point, compass:T.hatch, why:T.why, simple:T.what, check:'Проверь: штриховка только по материалу, одна на всех разрезах, а внутри разреза нет штриховых.'};
  const by={
    given:{start:'Сначала прочитай оба вида: из каких тел состоит деталь и где её отверстия и вырезы. Потом — ось вида слева и построение.', connect:T.lines, from:'Всё берётся из двух заданных видов: главного и вида сверху.', compass:T.point,
      why:'Главный вид и вид сверху вместе задают все размеры детали, поэтому третий вид из них строится однозначно.', simple:T.task, check:'Для каждого элемента найди его на обоих видах: если не находишь, форму прочитал не до конца.'},
    form:{start:'Разбери деталь на простые тела и найди контур выреза на главном виде: там он виден целиком.', connect:T.lines, from:'Форму выреза дают главный вид, а его глубину — вид сверху и вид слева.', compass:T.point,
      why:'Пока не понятно, какие грани режет вырез, его линии не построить.', simple:'Это тело и сквозной вырез в нём: на главном виде вырез виден целиком, а на двух других его линии надо построить по точкам.', check:'Покажи на главном виде, где вырез входит в тело и где выходит.'},
    axis:{start:'Проведи тонкой штрихпунктирной ось вида слева справа от главного вида, затем горизонтальными линиями связи перенеси верх и низ.', connect:T.axis, from:'Ось ставят справа от главного вида на свободном месте; ширина вида слева равна глубине вида сверху.', compass:T.depth,
      why:'От этой оси откладывают все глубины вида слева — так же, как на виде сверху от его оси.', simple:'Сначала ставим «середину» будущего вида сбоку: от неё всё отмеряется вперёд и назад.', check:'Ширина вида слева должна равняться глубине вида сверху, а верх и низ — совпадать с главным видом.'},
    body,
    hole:Object.assign({},body,{why:'Отверстие или вырез меняет и наружные, и внутренние линии детали; без его точек вид слева будет неполным.', simple:'Это пустое место в детали: найди его границы на двух заданных видах и перенеси на вид слева так же, как обычные точки. Внутри детали его линии штриховые.'}),
    top:{start:'Найди элемент на главном виде и проведи от его краёв вертикальные линии связи вниз.', connect:T.lines, from:T.wtop, compass:T.wtop,
      why:'Вид сверху дан не полностью: без этих линий нечего будет переносить на вид слева.', simple:'Ширина элемента на виде сверху та же, что на главном: просто опусти его края вниз.', check:'Каждый край на виде сверху должен стоять под своим краем на главном виде.'},
    conn:{start:'Иди по контуру выреза на главном виде и соединяй на других видах только соседние по этому контуру точки.', connect:'Соединяй точки в порядке обхода контура выреза: соседние на главном виде — соседние и здесь. Видимые участки сплошной, закрытые телом — штриховой; кривые — плавно по лекалу.', from:T.point, compass:T.point,
      why:'Соседние точки лежат на одной грани выреза, поэтому линия идёт по материалу только между ними.', simple:'Обведи вырез в том же порядке, в каком он нарисован на главном виде.', check:'Каждая точка линии выреза должна стоять на одной линии связи на всех видах.'},
    erase:{start:'Найди рёбра, которые пересекает вырез, и убери их участки внутри выреза.', connect:T.lines, from:'Где обрывается ребро, видно по точкам его пересечения с вырезом.', compass:T.point, why:'Материала там больше нет, значит и ребра нет.', simple:'Вырез унёс кусок тела вместе с его рёбрами — эти куски на чертеже стираем.', check:'Ни одна линия тела не должна идти через пустоту выреза.'},
    front:cutting, prof:cutting,
    aa:Object.assign({},cutting,{start:'Покажи след секущей плоскости на главном виде и переноси точки сечения вниз вертикальными линиями связи; глубины — с вида слева.', from:'Ширины точек — с главного вида вертикальной линией связи, глубины — с вида слева от оси. Сам разрез встаёт на место вида сверху.'}),
    dims:{start:'Сначала размеры самого тела, потом положение и размеры отверстий и вырезов.', connect:'Размерные и выносные линии — тонкие сплошные. '+T.dimgap, from:'Каждый размер ставят там, где элемент виден лучше всего.', compass:T.dimgap,
      why:'По размерам деталь изготавливают: пропущенный или повторённый размер путает.', simple:'Подпиши, что какого размера, — каждый один раз и там, где это лучше видно.', check:'Каждый размер встречается ровно один раз и ни один не стоит на штриховой линии.'},
    sheet:{start:'Пройди по всем изображениям и проверь связи, оси, штриховку и размеры.', connect:T.lines, from:'Все изображения берутся из проекционной связи: вид слева — справа от главного, вид сверху — под ним.', compass:T.dimgap,
      why:'Проверка ловит пропущенные линии и повторённые размеры до сдачи.', simple:'Посмотри на лист целиком: всё на своих местах, подписано и обведено.', check:T.check}};
  return by[topic]; }

/* предметные факты: общие для всех шагов */
const FACTS=[
  f('measure from why simple','depth',T.depth,{w:1}), f('measure from why simple','width vleft',T.depth,{need:'width vleft', w:2}), f('measure from why simple','height',T.height,{w:1}),
  f('measure from why simple','width vtop',T.wtop,{need:'width vtop', w:1}), f('measure from why simple start connect check','depth height',T.point,{need:'depth height', w:3}),
  f('from simple connect start measure','vleft',T.point),
  f('connect why simple measure','invisible dashed',T.lines), f('connect why simple','hole dashed invisible solid',T.lines,{need:'dashed|solid|invisible'}),
  f('why simple connect check','dashed halfview halfsec',T.nodash,{need:'dashed|invisible halfview|halfsec|section', w:6}),
  f('connect simple why from measure','border halfview halfsec',T.border,{need:'border|halfsec', w:3}), f('connect simple why from measure','wavy edge',T.wavy,{need:'edge|wavy', w:6}),
  f('connect why simple start check','halfview halfsec half',T.half,{need:'half|halfview|halfsec', w:2}),
  f('measure connect why simple check','hatch slope a45 pitch',T.hatch,{need:'hatch|pitch', w:4}), f('measure connect why simple from','material cutplane hatch hole',T.hole,{need:'hatch|material', w:5}),
  f('why simple connect','rib',T.rib,{w:8}),
  f('measure connect why simple check from start','size once twice',T.once,{need:'size', w:2}), f('measure from why simple connect','dimline contour mm10',T.dimgap,{need:'dimline', w:4}),
  f('connect why simple measure','axis dashdot',T.axis,{need:'axis', not:'depth'}), f('connect why simple measure from','ellipse lekalo curve',T.ellipse,{w:4}),
  f('from why simple connect measure','sphere circle',T.sphere,{need:'sphere', not:'hole', w:1}), f('from why simple connect measure start','sphere hole',T.cavity,{need:'sphere hole', w:5}),
  f('why','axis',T.axfirst,{need:'axis', not:'dashdot solid dashed border halfview halfsec half edge section psec hole', w:5}),
  f('from measure connect why simple start','aa',T.aa,{w:6}),
  f('connect why simple measure check from','letters arrows',T.letters,{need:'letters|arrows', w:4}),
  f('from measure connect simple why','section axis side right',T.half,{need:'section axis', w:4}),
  f('simple why from','partial',T.partial,{w:8}),
  f('why','section',T.why), f('simple connect','section half halfview halfsec',T.what,{need:'section'}),
];

/* линии выреза на этом шаге: если по тексту шага часть из них штриховая, «все сплошные» — неверно */
const hidden=step=>/штрихов/.test(step.short+' '+step.more)?[R('all solid hole',false,'Часть линий выреза закрыта телом — их проводят штриховыми, а видимые участки — сплошной основной.',{also:'visible'})]:[];
/* дан один главный вид (тетрадь): про «два заданных вида» и «достроить по ним» здесь не говорим */
function scratched(topic,base){ if(topic==='given') return Object.assign({},base,{from:'Всё берётся из главного вида: по нему строят вид сверху, а по двум видам — вид слева.', why:'По одному виду не видно глубину, поэтому сначала строят вид сверху, потом вид слева.', simple:T.task0});
  if(topic==='top') return Object.assign({},base,{start:T.top0, from:T.top0, compass:T.top0, why:T.top0, simple:T.top0}); return base; }
function build(c,j){ const step=c.steps[j], topic=topicOf(step.title), cut=topic==='prof'||/^Разрезы/.test(step.title)?leftCut(c.steps):null, scratch=/^Построить вид сверху/.test(c.task);
  const task=scratch?T.task0:T.task, all=scratch?FACTS.filter(x=>x.t!==T.partial).concat(f('from why simple connect start measure','vtop',T.top0,{need:'vtop', w:6})):FACTS;
  return {base:scratch?scratched(topic,baseOf(topic,step.title)):baseOf(topic,step.title), facts:topic==='given'?all.concat(f('simple start why from','task',task,{need:'task', w:6})):topic==='erase'?all.filter(x=>x.t!==T.wavy&&x.t!==T.border).concat(f('from why simple connect start measure check','edge',T.gone,{need:'edge', w:8})):all, props:cutRules(cut).map(r=>Object.assign({here:topic==='prof'},r)).concat(topic==='conn'?hidden(step):[], /^(front|prof|aa)$/.test(topic)?[{insec:true}]:[]), topics:[]}; }

/* ── чтение реплики ── */
const INTENT=[
  ['check',/как (мне )?(понять|проверить|убедиться|узнать что|перепроверить)|проверить|перепроверить|проверк/],
  ['why',/(^| )(почему|зачем|нафиг\S*|нахрен|для чего|на кой|чего ради|ради чего)( |$)|в чем смысл|что дает/],
  ['start',/с чего|как (тут |здесь )?начать|первым делом|первое действие|что сначала|начинать$/],
  ['measure',/(^| )откуда( |$)|(^| )(где|как|куда)( \S+){0,6} (брать|взять|снять|снимать|мерить|отклад\S*|отмер\S*|ловить|переносить)( |$)|с какого вида|под каким|какой (наклон|угол|шаг)|с какой стороны|какое расстояние|на каком расстоянии|на какую высоту|сколько/],
  ['connect',/соедин|соеденя|как(ой|ими?) лини\S*|чем (\S+ )?(чертить|обводить|обвести|обвожу|штриховать|разделя\S*|делить|показыва\S*)|какими (\S+ )?делать|в каком порядке|обводить/],
  ['from',/(^| )(где|куда)( |$)|на (какое )?место|как (\S+ ){0,3}(найти|получить|построить|начертить|перенести)|какой фигурой|это что будет|что будет/],
  ['simple',/на пальцах|проще|попроще|простыми|по человечески|по простому|не понял\S*|не понимаю|объясни\S*|что такое|что значит|это как|не догоняю|не вкуриваю|что (вообще )?(тут )?(надо|нужно|требуется|дано|за)|какой итог|что (\S+ ){0,3}(начертить|построить|строить)/],
];
const TAG=/(^| )(да|норм|нормально|ок|окей|верно|правильно|так|так ведь|правда|пойдет|сойдет|ага|можно)$/;
const WH=/(^| )(почему|зачем|откуда|как|где|куда|сколько|чему|когда|чем|какой|какая|какую|какие|каким|какими|что)( |$)/;
function read(src){ const u=MEAN.igread(src), q=u.q, p=MEAN.parse(src);
  const w=q.replace(/как (все|и)( |$)|так же как( |$)|как на /g,' '), tag=TAG.test(q)&&!/(как|что) так$/.test(q);
  const yn=!MEAN.choice(q)&&!/(^| )(что будет|или нет|что если|то что)( |$)/.test(q)&&!/^(а )?(как|что|где|куда|откуда|почему|зачем|чем|какой|какую|какие|под каким|с чего)( |$)/.test(q)&&(tag||!WH.test(w)&&(p.yn||/\?\s*$/.test(String(src).trim())));
  return Object.assign(u,{P:new Set(), PW:new Set(), I:INTENT.filter(x=>x[1].test(q)).map(x=>x[0]), yn, vx:null}); }

/* «да / нет»: правило подходит, если названы все его понятия и ничего сверх разрешённого; самые подробные должны быть согласны */
function verdict(u,props,k){ if(u.neg) return null; let best=[], top=0; const insec=props.some(p=>p.insec&&p.j===k);
  for(const r of RULES.concat(props.filter(p=>p.all))){ if(r.view&&insec) continue; /* на шаге разреза «невидимое — штриховой» уже не правило: разрез его открыл */
    if(r.re&&!r.re.test(u.q)) continue;
    if(r.left&&!(r.here&&r.j===k)&&!u.C.has('vleft')&&!u.C.has('psec')) continue;
    if(!r.all.every(g=>g.some(x=>u.C.has(x)))||r.not.some(x=>u.C.has(x))) continue;
    const may=new Set(r.all.flat().concat(r.also, SOFT)); if([...u.C].some(x=>!may.has(x))) continue;
    const s=r.all.length+r.w; if(s>top){ top=s; best=[r]; } else if(s===top) best.push(r); }
  return best.length&&best.every(r=>r.ok===best[0].ok)?{v:best[0].ok, t:best[0].t}:null; }

/* слова, при которых вопрос без названного предмета всё ещё о шаге */
const MINE=/^(точ(ка|ки|ку|ек)|паралл?елл?епипед\S*|паралел\S*пипед\S*|призм\S*|пирамид\S*|конус\S*|цилиндр\S*|этом|этой|этому|здесь|задании|задачу|дано|данный|вид|вида|виде|видом|виды|видов|деталь|детали|чертеж\S*|задани\S*|задач\S*|построить|начертить|чертить|черчу|делать|сделать|требуется|получиться|получается|итог|стартовать|действие|первое|профиля?|фигур\S*|лист\S*|конце|сдачей|сдать|готов|ошиб\S*|кривой|перед|все|вообще|тут|это|этот|эта|для|по|на|в|с|у|а|и|то|же|не|как|что|чего|чем|чтобы|убедиться|догоняю|вкуриваю|человечески|обьясни|собой|себя|нужно|надо|какой|должен|должно)$/;
const bare=q=>q.split(' ').every(w=>D.BARE.test(w)||MINE.test(w));
const KNOWN=['A','B','K'];
/* просьба готового — не вопрос о шаге */
const foreign=u=>/(^| )(скинь|кинь|пришли|вышли|сфоткай)( |$)|(^| )(дай|покажи|скинуть)( \S+){0,3} (готов\S*|решени\S*|чертеж|ответ)/.test(u.q);
const number=q=>/(сколько|чему равн|какой (будет )?размер)/.test(q)&&/(ширин|высот|глубин|размер|диаметр|длин|радиус)/.test(q)&&!/(^| )(откуда|где|как|раз|линию|линии|размерн\S*)( |$)/.test(q);
const OPT={define:true, read, verdict, number, bare, foreign, known:KNOWN, named:u=>[...u.C].some(a=>!['draw','here','line','nodraw','body','pt'].includes(a)),
  /* голое «почему так», «с чего начать», «не понял», «как проверить» отвечает прежний путь фразами самого шага — без названного предмета карта берёт только «что соединять» */
  barely:['compass','connect']};

function card(c){ return D.card(c,j=>build(c,j),OPT); }
module.exports=card;
module.exports.topicOf=topicOf; module.exports.leftCut=leftCut; module.exports.read=read; module.exports.RULES=RULES;
