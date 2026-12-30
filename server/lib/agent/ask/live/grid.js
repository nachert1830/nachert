/* Сплошная сетка «шаг × предмет × вид вопроса» (AGENT_GRID, по умолчанию вкл.; 0 — выкл.). Данные РК3 — live/grid-rk3.js.
   Реплика разбирается по словам: вид вопроса + названные предметы + вид (π₁ / π₂). Незнакомое слово — реплика не наша.
   Предмет: названный → из разговора → главный на шаге. Прежний ответ меняем только когда он потерял нить или это пересказ текста шага,
   в котором на заданный вид вопроса прямого ответа нет (первой фразой). match(o) → {text, id, card, kind} | null · note(C,k,text) → что запомнить. */
'use strict';
const DATA=require('./grid-rk3'), DZ=require('./grid-dz'), D4=require('./grid-d4'), IG=require('./grid-ig');
/* ДЗ 4 и инженерная графика: свои карточки, слова и два-три добавочных правила; для остальных всё как было */
const extOf=C=>!C.site?null:C.site.d==='ng4'?'d4':/^ig[3-6]$/.test(C.site.d)?'ig':null;
const cardsOf=(C,k)=>!C.site?DATA.cards(C,k):({d4:D4,ig:IG}[extOf(C)]||DZ).cards(C,k);

const low=s=>String(s==null?'':s).toLowerCase().replace(/ё/g,'е');
const strip=s=>String(s==null?'':s).replace(/<[^>]+>/g,'').replace(/\*\*/g,'');

/* ── слова реплики ── */
const FILL=/^(а|и|но|ну|же|то|вот|ли|вообще|тогда|теперь|сейчас|тут|здесь|там|это|этот|эта|эти|эту|этой|этом|этих|их|его|ее|ней|нее|ним|них|ними|нем|он|она|оно|они|мне|нам|я|мы|у|меня|нас|надо|нужно|нужен|нужна|нужны|все|всех|еще|будет|будут|сам|сама|само|сами|самое|самую|самая|самой|самый|именно|тоже|так|на|в|во|с|со|за|по|под|над|к|ко|о|об|или|если|не|бы|уже|есть|быть|для|чо|че|шо|блин|ладно|штука|штуку|штуки|буква|букву|раз|первый|первая|первую|первой|первые|второй|вторая|вторую|второе|вторые|другой|другая|другую|другие|обе|оба|две|два|двух|три|четыре|один|одна|одно|одну|которая|который|которую|которые|должна|должен|должны|может|можно|дальше|потом|сначала|затем|случае|случай|раньше|опять|снова|как-то|просто|такое|такой|такая|такие|из|у|до|при|без|ей|ею|оной|хоть|типа|например|значит|получается-то)$/;
const VERB=/^(вест\S*|веду|ведем|ведешь|ведет|ведут|ведется|вед[иё]|провест\S*|проведи|проведем|проведен\S*|провожу|проводи\S*|идет|идут|идти|пойдет|став\S*|постав\S*|отлож\S*|отклад\S*|продли\S*|продле\S*|строи\S*|строю|построи\S*|построю|построен\S*|черт\S*|начерт\S*|рисова\S*|рисую|нарисова\S*|найти|найду|найдем|искать|ищ\S+|наход\S*|соедин\S*|опуст\S*|опуска\S*|восстанав\S*|восстанови\S*|выбра\S*|выбир\S*|выбер\S*|задат\S*|зада[юе]\S*|перенес\S*|перенос\S*|отмет\S*|отмеча\S*|получ\S*|узнат\S*|понят\S*|определ\S*|лежит|лежат|стоит|стоят|находится|находятся|выйдет|выйдут|бывает|смотр\S*|счита\S*|измер\S*|мерит\S*|мерить|сделат\S*|делат\S*|делаем|делаю|дела[ея]\S*|взят\S*|взял\S*|возьм\S*|брать|беру|берем|берут|берется|снят\S*|снима\S*|чертим|засеч\S*|засека\S*|пересечет|пересекает|пересекают|пересекаются|проходит|проходят|идем|нужен|опустил|пройдет|пойти|кинуть|провожить)$/;
/* [метка, шаблон слова] — предметы */
const OBJ=[
  ['gamma',/^гамм\S*$/],['sigma',/^(сигм\S*|посредник\S*)$/],['plane',/^плоскост\S*$/],['hor',/^горизонтал(ь|и|ью|ей|ям)$/],['fro',/^фронтал(ь|и|ью|ей|ям)$/],
  ['line',/^(прям(ая|ой|ую|ые|ых|ыми)|лини\S+)$/],['curve',/^(крив(ая|ой|ую|ые|ых)|эллипс\S*|лини\S+)$/],['arc',/^дуг(а|у|и|ой|е|ами)$/],['point',/^(точк\S*|точек|точечк\S*)$/],
  ['circle',/^(окружност\S*|круг\S{0,2}|параллел(ь|и|ью|ей|ям|ях))$/],['par',/^параллел(ь|и|ью|ей|ям|ях)$/],['sphere',/^(сфер\S*|шар(а|у|ом|ы|ов|ик\S*)?)$/],['radius',/^(радиус\S*|ро)$/],['center',/^центр\S*$/],
  ['leg',/^катет(а|у|ом|ы|ов|е)?$/],['hyp',/^гипотенуз\S*$/],['len',/^длин(а|у|ы|ой|е)?$/],['tri',/^треугольник\S*$/],['shape',/^(фигур\S*|ромб\S*|квадрат\S*|прямоугольник\S*|параллелограм\S*|трапеци\S*|контур\S*)$/],['vert',/^вершин\S*$/],
  ['seg',/^(отрез(ок|ка|ки|ков|ку|ком)|хорд\S*|диагонал\S*)$/],['perp',/^перпендикуляр(а|у|ом|ы|ов|е)?$/],['alt',/^высот(а|у|ы|ой|е)$/],['conn',/^связ(и|ь|ей|ью)$/],['outline',/^очерк\S*$/],['trace',/^след(а|у|ом|ы|ов|е)?$/],
  ['gen',/^образующ\S*$/],['base',/^основани\S*$/],['axis',/^(ось|оси|осей|осью|осям|осях)$/],['normal',/^нормал(ь|и|ью|ей)$/],['tang',/^касательн(ая|ой|ую|ые|ых)$/],['level',/^уров(ень|ня|ни|не|ней|нем)$/],
  ['sect',/^сечени\S*$/],['depth',/^глубин\S*$/],['part',/^(участ\S*|част(ь|и|ей))$/],['ref',/^(опорн\S*|крайн\S*|высшая|высшей|низшая|низшей|высшую|низшую)$/],['cyl',/^цилиндр\S*$/],['prism',/^призм\S*$/],['ray',/^луч\S{0,3}$/],
  ['step',/^шаг\S{0,2}$/],['vis',/^видимост\S*$/],['dz',/^dz$/],['nat',/^(натуральн\S*)$/],['aux',/^вспомогательн\S*$/],['merid',/^меридиан\S*$/],['rmin',/^(rmin|рмин|rмин)$/],['rmax',/^(rmax|рмакс|рмах|rмакс)$/],['r1',/^(r1|р1)$/],['r2',/^(r2|р2)$/] ];
/* только в ДЗ: свои предметы и слова (в РК3 эти слова остаются незнакомыми или общими) */
const OBJZ=[['pi4',/^pi4$/],['pi5',/^pi5$/],['edge',/^ребр\S*$/],['face',/^гран(ь|и|ью|ей|ям|ях)$/],['angle',/^(угол|угла|углом|угле|углы|альфа|бета|пси|фи)$/],
  ['dy',/^dy$/],['plan',/^план\S{0,2}$/],['base',/^(основани\S*)$/],['pyr',/^пирамид\S*$/],['check',/^проверк\S*$/]];
const PLAINZ=/^(свер\S*|крут\S*|счита\S*|режет|мелк\S*|дальн\S*|точно|придет|встан\S*|встает|куб\S{0,2}|замен\S*|вращ\S*|поворот\S*|повор\S*|поверн\S*|поворач\S*|совмещ\S*|оси|нов\S{1,3}|старой|натурал\S*|истинн\S*|разные|видно|видны|конкурир\S*|другому|по-другому|иначе|через|чем|между|дает|даст|дают|узна\S*|увид\S*|образуют|начина\S*|нее|нему|какое|отсюда|откуда|насколько|прямом|искать)$/;
/* добавочные предметы и слова ДЗ 4 и ИГ */
const OBJX={ d4:[['tor',/^(тор|тора|тору|тором|торе|полутор\S*)$/],['cone',/^конус\S*$/],['incl',/^наклонн\S*$/],['hemi',/^полусфер\S*$/],['cyl',/^(полу)?цилиндр\S*$/],['horn',/^раструб\S*$/],['body',/^(тел|тела|телу|телом|теле|телах)$/],
    ['cross',/^пересечени\S*$/],['symm',/^симметрич\S*$/],['closed',/^(замкн\S*|разомкн\S*|замыка\S*|ветв\S*)$/],['change',/^меня\S*$/],['apart',/^пересека\S*$/],['projecting',/^проецирующ\S*$/],
    ['inner',/^(внутри|внутренн\S*)$/],['hidden',/^(невидим\S*|закрыт\S*|штрих\S{0,2})$/],['erase',/^(убра\S*|убир\S*|удал\S*|пропада\S*|стира\S*)$/],['view',/^(вид|виде|виду|проекци\S*)$/],['high',/^(высш\S*)$/],['low',/^(низш\S*)$/],['near',/^(ближн\S*|близк\S*)$/],['far',/^дальн\S*$/],['end',/^(конец|конца|концы|концов)$/],['edge',/^ребр\S*$/] ],
  ig:[['hole',/^отверсти\S*$/],['cutout',/^вырез\S*$/],['slot',/^паз\S{0,2}$/],['pocket',/^(выемк\S*|карман\S*)$/],['cavity',/^полост\S*$/],['sphere',/^шар\S{0,2}$/],['cone',/^(конус\S*|коническ\S*)$/],['box',/^параллелепипед\S*$/],['pyr',/^пирамидальн\S*$/],['rect',/^прямоугольн\S*$/],['cross',/^поперечн\S*$/],
    ['body',/^(тел|тела|телу|телом|деталь|детали)$/],['el',/^(элемент\S*|выступ\S*)$/],['left',/^слева$/],['razrez',/^разрез\S{0,3}$/],['sect',/^разрез\S{0,3}$/],['half',/^(половин\S*|полный|полная|целиком)$/],['border',/^границ\S*$/],['hatch',/^(штриховк\S*|штрихуе\S*|штрихуют|штриховать|заштрих\S*)$/],
    ['erase',/^(стира\S*|стереть|стер|убира\S*|удал\S*)$/],['size',/^(размер\S*|образмер\S*)$/],['dia',/^(диаметр\S*)$/],['gost',/^гост\S*$/],['sheet',/^(лист\S*|надпис\S*)$/],['letter',/^(букв\S*)$/],['axis',/^(ось|оси|осей|осью|осям|осях)$/],['vaxis',/^симметрии$/],
    ['width',/^(ширин\S*)$/],['gab',/^габарит\S*$/],['height',/^(высот\S*)$/],['contour',/^контур\S*$/],['hidden',/^(штриховые|штриховых|невидим\S*)$/],['line',/^лини\S+$/],['stroke',/^штрих(ом|и|ов|ами)?$/],['solid',/^пустот\S*$/],['empty',/^пустот\S*$/],['constr',/^построени\S*$/],['face',/^гран\S*$/],['task',/^(задани\S*|задач\S*|дано)$/],['secp',/^секущ\S*$/],['rib',/^жесткост\S*$/],['leftview',/^вид$/] ] };
const PLAINX=/^(вынима\S*|кружок|слева|справа|главном|главный|главного|посередине|крайн\S*|берут|берется|бер\S*|получается|получится|нужны|нужен|ставить|ставят|стоит|проводить|проводят|стирать|стираем|откладывать|отклад\S*|сквозн\S*|насквозь|глух\S*|обводить|обводят|чертить|выгляд\S*|кружк\S*|кружоч\S*|кругом|видно|видна|виден|видны|невидим\S*|штрих\S*|строим|строить|строят|изображ\S*|располож\S*|проходит|идет|те|того|тех|такой|какой|какая|какие|подпис\S*|симметрич\S*|радиус\S*|центр\S*|делать|посредник\S*|сечени\S*|берешь|смотреть|лучше|хуже|бывает|пара|пары|одной|одним|каждый|каждую|раз|выреза|шара|шару|шаре|этот|эту|она|они|мы|высоты|высоту|глубины|глубину|ширины|размеры|видом|видами|сверху|снизу|сбоку|наименьш\S*|наибольш\S*|нет|достраива\S*|кто|кого|кем|всего|сам\S*|важн\S*|границ\S*|порядк\S*|куск\S*|замкн\S*|разрыва\S*|форм\S*|заканчива\S*|первым|стереть|жирн\S*|остает\S*|состоит|кругл\S*|изобраз\S*|цвет\S*|толст\S*|передн\S*|убрать|стрелк\S*|бел(ым|ой|ое)|волнист\S*|когда|лишн\S*|обязательн\S*|далеко|формат\S*|основная|называет\S*|стенк\S*|начать|наклонен\S*|достраиваем|лучше)$/;
/* слова без предмета: проекции, тела, свойства */
const PLAIN=/^(ниже|выше|проецирующ\S*|расстояни\S*|разност\S*|половин\S*|пересечени\S*|величин\S*|вдоль|главн\S*|параллельн\S*|паралельн\S*|конец|конца|концы|середин\S*|боков\S*|наклонн\S*|касани\S*|касается|всегда|только|сразу|обязательно|после|перед|чтобы|чтоб|вообще|прямо|должн\S*|мне|нам|обе|обеих|всю|вся|этого|этим|него|тот|иско\S*|так(ой|ая|ие|их)|ид[её]т|идут|проекци\S*|перпендикулярн\S*|вид|виде|виду|поверхност\S*|тел|тело|тела|телу|телом|конус\S*|тор|тора|тору|тором|торе|горизонтальн\S*|вертикальн\S*|фронтальн\S*|верхн\S*|нижн\S*|ближн\S*|дальн\S*|промежуточн\S*|остальн\S*|данн\S*|больш\S*|маленьк\S*|мал\S{0,2}|чертеж\S*|рисун\S*|лист\S*|шири\S*|высокий|прямой|угол|угла|углом|плавн\S*|настоящ\S*|самое|нужн\S*|какой-то|каждо\S*|каждую|нее|кольц\S*|сбоку|вверх|вниз|влево|вправо|между|впереди|сзади|спереди-то|внутри|снаружи|вокруг|вместе|условии|условие|задач\S*|построени\S*|способ\S*|метод\S*|равн\S*|общ\S*|лекал\S*|циркул\S*|угольник\S*|линейк\S*|штрих|штрихом|сплошн\S*|тонк\S*|основной)$/;
const QW=[['what',/^(что|чего|чему|чем|чё)$/],['where',/^где$/],['to',/^куда$/],['from',/^откуда$/],['how',/^как(им|ими)?$/],['why',/^(почему|зачем|нафиг\S*|нафига|смысл\S*)$/],['count',/^(сколько|скока|скольки)$/],
  ['which',/^как(ой|ая|ое|ую|ие|их|ого|ому|ом)$/],['through',/^через$/],['of',/^от$/],['cut',/^(режет|режем|режешь|режут|резать|режется|сечет|сечем|сечь|разрез\S*|рассека\S*|пересека\S*)$/],
  ['vis',/^(видн\S*|видим\S*|невидим\S*|виден)$/],['check',/^(провер\S*|убедит\S*|проверка)$/],['fail',/^(сошл\S*|сходит\S*|сойдет\S*|совпал\S*|совпада\S*|попал\S*|попада\S*|выходит|получается|получилось|вышло|мимо)$/],
  ['differ',/^(отлича\S*|разниц\S*|различ\S*)$/],['dir',/^(сторон(у|а|ы|е)|строну|направлени\S*)$/],['label',/^(подпис\S*|обознач\S*|назва\S*)$/],['tool',/^(обвест\S*|обводи\S*|обведи|штрихов\S*)$/],['do',/^(делать|дела[ея]м?\S*)$/] ];

/* опечатки: одна лишняя, пропущенная или другая буква в важном слове */
const KEY='где куда откуда почему зачем сколько какой какая какую какие через чему перпендикулярна плоскость посредник гамма сигма прямая прямую точка точки точек окружность параллель сфера радиус центр катет гипотенуза треугольник вершина отрезок перпендикуляр горизонталь фронталь образующая основание нормаль касательная очерк кривая линия сторону проверить провести построить отложить соединить катеты радиусы центры'.split(' ');
function near(w,k){ if(Math.abs(w.length-k.length)>1) return false; let i=0; while(i<w.length&&w[i]===k[i]) i++; const a=w.slice(i), b=k.slice(i);
  return a.slice(1)===b.slice(1)||a.slice(1)===b||a===b.slice(1)||a[0]===b[1]&&a[1]===b[0]&&a.slice(2)===b.slice(2); }
const known=w=>FILL.test(w)||VERB.test(w)||PLAIN.test(w)||OBJ.some(x=>x[1].test(w))||QW.some(x=>x[1].test(w));
const fix=w=>w.length<5||known(w)?w:KEY.find(k=>near(w,k))||w;

const HOMO={'а':'a','б':'b','в':'b','с':'c','д':'d','е':'e','к':'k','м':'m','н':'h','о':'o','т':'t','ф':'f','х':'h','г':'g'};
function parse(raw,dz,ext){ let s=low(raw); const leftObj=ext==='ig'&&/(^| )вид слева/.test(s)&&!/на вид слева|на виде слева/.test(s); const left=!leftObj&&ext==='ig'&&/(^| )(слева|сбоку)( |\?|$)|вид\S* слева|профильн\S* (вид|проекци)/.test(s);
  if(dz) s=s.replace(/α/g,' альфа ').replace(/β/g,' бета ').replace(/ψ/g,' пси ').replace(/φ/g,' фи ').replace(/(π\s*[₄4]|(^| )п ?4(?!\d))/g,' pi4 ').replace(/(π\s*[₅5]|(^| )п ?5(?!\d))/g,' pi5 ').replace(/(δ|дельт\S* ?)(y|у|игрек)(?![а-я])/g,' dy ').replace(/по[- ]другому/g,' иначе ').replace(/(на )?(x|х|икс) ?([₁1][₄4])/g,' x14 ').replace(/(x|х|икс) ?([₄4][₅5])/g,' x45 ');
  s=s.replace(/δ\s*z/g,' dz ').replace(/дельт\S* ?(z|зет)/g,' dz ').replace(/γ/g,' гамма ').replace(/σ/g,' сигма ').replace(/ρ/g,' ро ');
  let view=null; if(/(\S″|π\s*₂|(п|пи|p)\s?-?2(?!\d)|фасад|спереди|главн\S* вид|на виде спереди|фронтальн\S* проекци)/.test(s)) view='2';
  else if(/(\S′|π\s*₁|(п|пи|p)\s?-?1(?!\d)|на плане|(^| )плане?( |$)|сверху|вид\S* сверху|горизонтальн\S* проекци)/.test(s)) view='1';
  if(ext){ if(!view&&left) view='3'; if(!view&&/на главном|на фасаде/.test(s)) view='2'; if(view==='3') s=s.replace(/(на )?(вид\S* слева|слева|сбоку|профильн\S* (вид|проекци\S*))/g,' '); if(view==='2') s=s.replace(/на главном( виде)?/g,' '); }
  s=s.replace(/(^| )(на )?(π\s*[₁₂]|(п|пи|p)\s?-?[12](?!\d))/g,' ').replace(/(на )?(фасаде?|спереди|плане|сверху|главном виде|виде спереди|виде сверху|(фронтальн|горизонтальн)\S* проекци\S*)/g,' ')
    .replace(/[₀-₉]/g,c=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(c)).replace(/(\d) ?штрих\S*( штрих\S*)?/g,'$1').replace(/([a-zа-я]) штрих( |$)/g,'$1 ').replace(/[′″‴'’"`«»]/g,'').replace(/[^a-zа-я0-9]+/g,' ').trim();
  const W=s?s.split(' '):[], tags=[], q=new Set(), letters=[], rest=[];
  for(let i=0;i<W.length;i++){ const w=W[i], prev=W[i-1]||'', last=i===W.length-1; let m;
    if((m=/^(1[0-4]|[1-9])$/.exec(w))){ letters.push('N:'+w); continue; }
    if(dz&&/^x(14|45)$/.test(w)){ letters.push('L:'+w); continue; }
    if(dz&&/^pi[45]$/.test(w)){ tags.push(w); continue; }
    if((m=/^([a-zа-я])([0-9])$/.exec(w))&&!/^(п|p)$/.test(m[1])){ letters.push('L:'+(HOMO[m[1]]||m[1])+m[2]); continue; }
    if(/^[a-z]$/.test(w)){ letters.push('L:'+w); continue; }
    if(/^[a-z]{2,4}$/.test(w)&&!OBJ.some(x=>x[1].test(w))){ letters.push('L:'+w); continue; }
    /* русская буква вместо латинской: «а» в конце, «точка к», «где б» */
    if(w.length===1&&HOMO[w]&&i>0&&(last||/^точк/.test(prev))&&(!/^(а|и|о|с|к|в)$/.test(w)||/^(точк\S*|найти|где|центр|именно)$/.test(prev)||last&&/^(а|к|б|д|е|м|т)$/.test(w)&&!/^(а|и|ну)$/.test(w))){ letters.push('L:'+HOMO[w]); continue; }
    if(w.length===1&&HOMO[w]&&W.length===2&&i===1){ letters.push('L:'+HOMO[w]); continue; }
    const f=ext&&PLAINX.test(w)?w:fix(w); let hit=false;
    for(const [t,re] of OBJ) if(re.test(f)&&!(ext&&w==='лучше')){ tags.push(t); hit=true; }
    if(dz) for(const [t,re] of OBJZ) if(re.test(f)){ tags.push(t); hit=true; }
    if(ext) for(const [t,re] of OBJX[ext]) if(re.test(f)){ tags.push(t); hit=true; }
    for(const [t,re] of QW) if(re.test(f)){ q.add(t); hit=true; }
    if(!hit&&!FILL.test(f)&&!VERB.test(f)&&!PLAIN.test(f)&&!(dz&&PLAINZ.test(f))&&!(ext&&PLAINX.test(f))) rest.push(w); }
  const t=' '+W.map(fix).join(' ')+' ', has=re=>re.test(t);
  /* в ДЗ «плоскость бета» — не угол */
  if(dz&&tags.indexOf('plane')>=0&&tags.indexOf('angle')>=0) tags.splice(tags.indexOf('angle'),1);
  /* виды вопроса — от узкого к широкому */
  const K=[]; const add=k=>{ if(K.indexOf(k)<0) K.push(k); };
  if(has(/ не (\S+ )?(сошл|сходит|сойдет|совпал|совпада|попал|попада|получ|выход|вышл)/)) add('fail');
  if(q.has('check')) add('check');
  if(q.has('count')) add('count');
  if(q.has('why')){ if(has(/ (две|два|двух|обе|оба|три|четыре|одна|одно|один|одну|2|4) /)) add('whyn'); add('why'); }
  if(q.has('differ')) add('differ');
  if(has(/ (чему|к чему) (\S+ )?(она |он )?перпендикуляр| перпендикуляр\S* (к )?чему| чему перпендикуляр/)) add('perp');
  if(has(/ через (что|какую|какие|какой|чего|которую|кого) /)||has(/ (что|какую|какие) .*через /)) add('through');
  if(has(/ от (какой|чего|какого|каких|которой) /)) add('of');
  if(has(/ (чему|чем) равн/)) add('equal');
  if(q.has('cut')) add('cut');
  if(q.has('dir')&&has(/ как(ую|ой) |куда/)) add('dir');
  if(q.has('label')) add('label');
  if(q.has('vis')) add('vis');
  if(q.has('tool')&&has(/ (чем|как|что) /)) { add('tool'); add('do'); }
  if(q.has('from')||has(/ где (\S+ )?(брать|взять|берем|берется|мерить|снять|снимать) /)) add('from');
  if(q.has('to')) add('to');
  if(has(/ что (мы |нам )?(тут |здесь |сейчас |теперь |вообще )*(делаем|строим|делать|строить|чертим|чертить|выбираем|ищем|находим) /)||has(/ что за шаг| что (на )?(этом )?шаге/)) add(letters.length||tags.some(x=>x!=='step')?'do':'build');
  else if(has(/ что .*(делать|делаем) /)) add('do');
  if(has(/ (на какой|на какую|на каком|по какой|по какому|по чему|на чем) /)){ add('on'); add('where'); }
  if(has(/ (к чему|с чем|к какой|к какому|с какой|с какими|до чего|до какой|до какого) /)) add('to');
  if(has(/ из (чего|какой|какого) /)) add('of');
  if(has(/ (продл\S+|тяну\S*) /)&&q.has('to')) add('dir');
  if(has(/ как(ой|ую|ие|ая) .*(брать|взять|беру|берем|выбрать|выбирать) /)) add('take');
  if(q.has('where')) add('where');
  if(dz){ if(has(/ вокруг (чего|какой|какого|которой) /)) add('around'); if(has(/ между (чем|какими|кем) /)) add('between');
    if(has(/ на сколько | сколько (надо |нужно )?(отклад|отлож|мерить|брать|взять)/)) add('howmuch');
    if(has(/ что (\S+ ){0,4}(дает|даст|получ\S+|узна\S+|найдем|увидим|выйдет) /)) { add('gives'); const i=K.indexOf('fail'); if(i>=0&&!/ не /.test(t)) K.splice(i,1); }
    if(has(/ (иначе|тогда как|а как тогда|другой способ|другим способом) /)) add('other'); }
  if(has(/ (вторая|второй|вторую|второе|другая|другой|другую) /)&&!has(/ (проекци|плоскост|поверхност|прям)\S* /)) add('second');
  if(q.has('how')) add('how');
  if(has(/ как(ие|ой|ую) .*(соединя|соединить|проводить|провести|отложить|откладывать) /)) { K.unshift('how'); }
  if(q.has('which')){ add('which'); }
  if(q.has('what')&&!has(/ (что )?перпендикуляр/)) add('what');
  if(q.has('through')) add('through');
  if(view){ const v='p'+view; if(!K.length||K.every(k=>/^(how|where|what|which|second)$/.test(k))) K.unshift(v); else add(v); }
  if(dz&&/ сторон/.test(t)){ const i=K.indexOf('second'); if(i>=0) K.splice(i,1); if(K.indexOf('dir')<0) K.push('dir'); }
  if(dz&&/ прямой угол| угол прямой/.test(t)) K.unshift('perp');
  if(ext){ const i=K.indexOf('cut'); if(i>=0&&tags.indexOf('razrez')>=0&&!/режет|режем|режут|резать|сечет/.test(t)) K.splice(i,1);
    if(/ сквозн| насквозь | глух/.test(t)) K.unshift('thru'); if(/ кружк| кружоч| кругом | окружностью /.test(t)) K.unshift('round');
    /* «как ее найти слева» — о построении, а не о видимости на этом виде; «где виден» — о видимости, а не о месте */
    if(/ вырезаем | вырезать | убираем | вынимаем | вынимать /.test(t)) add('cut');
    if(/ (найти|построить|искать|провести|чертить|нарисовать|переносить|перенести) /.test(t)&&/^p[123]$/.test(K[0]||'')) K.push(K.shift());
    if(K.indexOf('vis')>=0){ const j=K.indexOf('where'); if(j>=0) K.splice(j,1); }
    if(ext==='ig'&&/ штрих(ом|и|овой|овая|овые)? | невидим/.test(t)&&K.indexOf('vis')<0) K.push('vis'); }
  if(leftObj) tags.push('leftview');
  return {words:W, tags:[...new Set(tags)], letters, rest, kinds:K, view}; }

/* чего нет в виде — берём из родственного */
const BACK={thru:[], round:['where'], axis:['where','what'], p3:['where'], gives:['what'], around:['where'], between:['where','of'], howmuch:['from','take','radius'], other:['how'], to:['how','through','where'], how:['to','do'], where:['on','through','p2','p1'], through:['to','where'], from:['of','take'], of:['from','center'], on:['where'], take:['from'], do:['how','to'], which:['take','what'], tool:['do'], fail:['check'], radius:['from'], center:['where'], label:[], perp:[], build:[], what:[], dir:[], count:[], whyn:[], why:[], cut:[], vis:[], p1:['where'], p2:['where'], check:[], differ:[], second:[], equal:[]};

/* на шаге без своей видимости и толщины линий */
const ANY={check:['Проверь: обе проекции каждой точки стоят на одной линии связи, а точка лежит и на той линии, по которой её нашли.','лини\\S* связи'],
  vis:['Видимость на этом шаге не определяют: построения веди тонкими линиями, штрихи расставляют в конце.','видимост|тонк|штрих'],
  tool:['Построения на этом шаге веди тонкими линиями, основной обводят в конце то, что искали.','тонк|основн|лекал']};
/* ── предмет ── */
const GENERIC=['point','line','plane','circle','curve','step','aux','nat','ref'];
function pick(cards,P,recent,strict,keys=['center','radius']){ const names=P.letters.concat(P.tags.filter(t=>t!=='step'&&t!=='aux'));
  if(!names.length){ const r=recent.map(id=>cards.find(c=>c.id===id)).filter(c=>c&&c.id!=='build');
    return {named:false, list:r.concat(cards.filter(c=>c.main&&r.indexOf(c)<0))}; }
  const score=c=>{ let s=0; for(const t of keys) if(P.tags.indexOf(t)>=0&&c.a[t]&&c.w.indexOf(t)<0) s+=2; for(const l of P.letters){ const base=l.replace(/\d$/,'');
      if(c.w.indexOf(l)>=0||c.w.indexOf(l.slice(2))>=0) s+=6; else if(/^L:[a-z][12]$/.test(l)&&c.w.indexOf(base)>=0) s+=5; }
    for(const t of P.tags) if(c.w.indexOf(t)>=0) s+=t==='point'||t==='line'||t==='plane'?1:3;
    if(s&&recent.indexOf(c.id)>=0) s+=0.5; if(s&&c.main) s+=0.25; return s; };
  const list=cards.filter(c=>c.id!=='build').map(c=>({c, s:score(c)})).filter(x=>x.s>0);
  /* названа буква или номер, а карточки с ней нет — о другом не отвечаем */
  if(P.letters.length&&!list.some(x=>x.s>=5)) return {named:true, list:[]};
  /* назван редкий предмет («катет», «нормаль»), которого на шаге нет, — тоже молчим */
  const rare=P.tags.filter(t=>GENERIC.indexOf(t)<0&&t!=='step');
  if(!P.letters.length&&rare.length&&!cards.some(c=>rare.some(t=>c.w.indexOf(t)>=0||c.a[t]))) return {named:true, list:[]};
  /* названы только общие слова («точки», «линия»), а такой карточки нет — речь о главном предмете шага */
  if(!list.length&&!P.letters.length&&!rare.length) return {named:false, list:strict&&names.length?[]:cards.filter(c=>c.main)};
  list.sort((a,b)=>b.s-a.s);
  return {named:true, list:list.map(x=>x.c)}; }

/* ДЗ 4 и ИГ: спросили о названном предмете («секущая», «шар»), а в прежнем ответе нет ни его, ни ответа сетки — ответ не о том */
const VAGUE=['point','line','plane','circle','curve','step','aux','nat','ref','body','el','view','task'];
/* ДЗ 4 и ИГ: длинная общая справка, в первых двух фразах которой спрошенного нет, — и спрошен названный предмет или точный вид вопроса */
function wide(o,g,was,ok){ const S=sents(was); if(S.length<3) return false; if(S.slice(0,2).some(t=>new RegExp(ok,'i').test(t))) return false;
  const P=parse(o.text,true,extOf(o.C)); return !/^(how|do|why|build|what)$/.test(g.kind)||P.letters.length>0||P.tags.some(t=>VAGUE.indexOf(t)<0); }
const NODEF=/^Отдельного определения у меня нет/;
function offTopic(o,was,ok){ const x=extOf(o.C); if(!x||new RegExp(ok,'i').test(was)) return false; const P=parse(o.text,true,x), w=flat(was);
  if(!P.tags.some(t=>VAGUE.indexOf(t)<0)) return false;
  const named=P.words.filter(v=>v.length>2&&OBJ.concat(OBJZ,OBJX[x]).some(o2=>VAGUE.indexOf(o2[0])<0&&o2[1].test(v)));
  return named.length>0&&!named.some(v=>w.indexOf(v.slice(0,Math.max(3,Math.min(4,v.length-1))))>=0); }
/* ── пересказ: прежний ответ составлен из предложений текста шага и подсказок своего варианта ── */
const flat=s=>low(strip(s)).replace(/[^a-zа-я0-9₀-₉′″α-ω]+/g,' ').trim();
const CORPUS=new WeakMap();
function corpus(C){ let t=CORPUS.get(C.q); if(t==null){ const all=[]; for(const s of C.q.steps){ all.push(s.t); const x=s.x||{}; for(const v of [x.goal,x.how,x.why,x.chk,x.err]) [].concat(v||[]).forEach(y=>all.push(y)); } t=' '+all.map(flat).join(' | ')+' '; CORPUS.set(C.q,t); } return t; }
const sents=s=>String(s).replace(/^(Давай по шагам|В конце проверь себя|Проверь себя)[.:]\s*/,'').replace(/(^|\s)(коротко|Потом|Затем|Дальше|После этого|Наконец):\s*/g,'$1').split(/(?<=[.!?])\s+(?=[А-ЯA-ZΓΣΔ0-9«])/).map(x=>x.trim()).filter(Boolean);
function retell(C,was){ const T=corpus(C); let all=0, hit=0;
  for(const s of sents(was)){ const w=flat(s).split(' '); if(!w[0]) continue; all+=w.length;
    if(T.indexOf(' '+w.join(' ')+' ')>=0){ hit+=w.length; continue; }
    if(w.length<4) continue; let n=0; for(let i=0;i+3<=w.length;i++) if(T.indexOf(w[i]+' '+w[i+1]+' '+w[i+2])>=0) n++; if(n>=0.6*(w.length-2)) hit+=w.length; }
  return all>0&&hit>=0.55*all; }
/* общая фраза: ни одной буквы, проекции и обозначения — не о чертеже студента */
const general=was=>!/[A-Za-z′″₀-₉ΓΣΔ]|π/.test(was);
const COUNTED=/(^|[^а-я])(один|одна|одно|одну|два|две|двух|двум|обе|оба|три|четыре|четырех|пять|несколько|\d)/i;
const LOST=/не по курсу|В итоге на чертеже появ|спроси ещё раз|^Давай по шагам|^Не понял|^Не уверен|Наверняка не скажу|гадать не буду|Такого понятия|^Уточни|^Про что спрашиваешь|^Давай проще|не записано|^(Ответ не скажу|Готовый ответ не назову)|^Сейчас (шаг|— «)|уже сказано/;
const direct=(C,was,ok)=>{ const S=sents(was); if(!S.length) return false; if(S.length>2) return false; return new RegExp(ok,'i').test(S[0]); };

/* реплика не о построении: ответ, сверка числа, просьба готового, усталость, благодарность */
const NOT=/(^| )(верно|правильно|норм|ок|окей|спасибо|спс|понятно|понял\S*|ясно|ответ\S*|реши\S*|скажи|назови|дай|покажи|скинь|пришли|напиши|устал\S*|надоел\S*|экзамен\S*|балл\S*|оценк\S*|зачет\S*|подписк\S*|стоит рубл\S*|дз|домашк\S*|кр|рк)( |$)/;
function ours(raw,dz){ const s=low(raw).replace(/[^a-zа-я0-9₀-₉′″]+/g,' ').trim(); if(!s||s.length>70||s.split(' ').length>10||NOT.test(s)) return false;
  /* порядок действий, «почему X, а не Y», «а вторую какую» и полный вопрос («плоскость Γ», «образующую SA») — не наше */
  if(/^чем /.test(s)&&/задать|задаем|задают|задается/.test(s)) return false;
  /* «на каком я шаге», «почему так», «вся прямая видимая получилась» — не о предмете шага */
  if(/на как(ом|ой) (я )?шаг|^где я( |$)|^почему( так| это)?$|(^| )(получил\S*|вышел|вышла)( |$)/.test(s)&&!/не (получ|вышл|вышел)/.test(s)) return false;
  if(/дальше|сначала|сперва|как(ой|ая|ое|ие) то |^ ?а (вторая|другая) где|почему (.* а не |.*не две|.*не од|(это |тут )?не )|чему равн\S* (длина|расстояние)|^ ?а (вторую|другую) какую/.test(s)) return false;
  if(/(плоскост\S*|образующ\S*|прям(ую|ой|ая)) (Γ|Σ|S[A-ZА-Я]′?)(?![A-Za-zА-Яа-я])/i.test(String(raw))) return false;
  /* «а потом что», выбор одного из нескольких, самый маленький, вписанная, «что куда» — вопросы не о предмете шага: их ведут другие слои */
  if(dz) return !/(^| )(до|после) (поворот|вращени|совмещени|замен)|(^| )(потом|затем|обязательно|всегда|если(?! не))( |$)|(^| )из (них|сторон|двух)( |$)|(^| )сам(ый|ая|ую|ое|ой)( |$)|меньш|маленьк|наимен|касается|вписан|описан|расстояни|что куда|^о |взялось|^(перв\S*|втор\S*|трет\S*|clr.*|\d)$/.test(s)&&!(s.split(' ').length>2&&!QW.some(q=>!/^(through|of|cut)$/.test(q[0])&&s.split(' ').some(w=>q[1].test(w)))&&!/^(а|и|ну) |\?/.test(low(raw))&&!/(иначе|другому)/.test(s))&&!/\d\s*(мм|°)|\d[.,]\d|\d{3}|(^| )(1[5-9]|[2-9]\d)( |$)/.test(low(raw))&&!/какая длина|какой длин|длин\S* (\S+ )?(какая|какой)|сколько (стоит|мм|миллиметр|градус)/.test(s)&&!(s.split(' ').length>5&&/(^| )(у меня|получил\S*|получается|вышл\S*|провел|построил|соединил|поставил|отложил|взял|нарисовал|отметил|начертил|сделал)(а|и)?( |$)/.test(s));
  if(/(^| )(потом|затем|обязательно|всегда|если(?! не)|другую сторону)( |$)|(^| )из (них|сторон|двух)( |$)|(^| )сам(ый|ая|ую|ое|ой)( |$)|меньш|больш|маленьк|наимен|касается|вписан|описан|расстояни|натуральная$|что куда|^о |взялось|^концы |пересекаются в |^(перв\S*|втор\S*|трет\S*|clr.*|\d)$|(^| )вторая окружност/.test(s)) return false;
  /* утверждение без вопросного слова («окружности не пересекаются») — не вопрос */
  if(s.split(' ').length>2&&!QW.some(q=>s.split(' ').some(w=>q[1].test(w)))&&!/^(а|и|ну) |\?/.test(low(raw))) return false;
  if(/\d\s*(мм|°)|\d[.,]\d|\d{3}|(^| )(1[5-9]|[2-9]\d)( |$)/.test(low(raw))) return false; if(/какая длина|какой длин|сколько (стоит|мм|миллиметр|градус)/.test(s)) return /отрезок|отрезка/.test(s);
  /* рассказ о своём чертеже («у меня получилось…») — это слой симптомов и ошибок */
  if(s.split(' ').length>5&&/(^| )(у меня|получил\S*|получается|вышл\S*)( |$)/.test(s)) return false;
  if(s.split(' ').length>5&&/(^| )(провел|построил|соединил|поставил|отложил|взял|нарисовал|отметил|начертил|сделал)(а|и)?( |$)/.test(s)) return false;
  return true; }

function analyse(o){ const dz=!!o.C.site, ext=extOf(o.C); if(!ours(o.text,dz)) return null;
  if(ext&&/(^| )(у меня|не сходится|не получается|что такое|с какой точки начин[а-я]*)( |$)|касани|касател/i.test(o.text)) return null;   /* рассказ о своём чертеже, определение, порядок работы — не наши */
  if(ext&&/,/.test(o.text)&&o.text.trim().split(/\s+/).length>7) return null;   /* длинная реплика с запятой — своя ситуация, а не короткий вопрос */ const cards=cardsOf(o.C,o.k); if(!cards.length) return null; const P=parse(o.text,dz,ext); if(P.rest.length) return null;
  const mem=o.mem||{}, recent=(mem.ids||[]).slice().reverse();
  let kinds=P.kinds.slice(); const bare=!kinds.length||kinds.every(k=>/^p[123]$/.test(k));
  if(bare&&String(o.text).trim().split(/\s+/).length>5) return null;
  /* «а f», «а 2», «а на п1» — тот же вопрос, что прошлый, но о другом */
  if(!kinds.length){ if(!(P.letters.length||P.tags.length)||P.words.length>4||!/^(а|и|ну)$/.test(P.words[0]||'')) return null; kinds=(mem.kind?[mem.kind]:[]).concat('where','what'); }
  else if(bare&&mem.kind&&!(P.letters.length||P.tags.length)) kinds=kinds.concat(mem.kind);
  if(kinds.indexOf('differ')>=0) kinds=['differ'];
  /* голое обозначение («S″») — это не вопрос */
  if(bare&&!mem.kind&&!/^(а|и|ну)$/.test(P.words[0]||'')&&P.words.length<2) return null;
  return {cards, P, kinds, recent, bare}; }

const VIEWRX={p1:/π₁|сверху/, p2:/π₂|главн|спереди/, p3:/слева/};
/* ДЗ 4 и ИГ: короткие обороты, где предмет ясен из самого вопроса: «где кружок», «куда смотрит ось», «это пустота?», «центр где», «куда ставить» */
function plainAsk(o,cards){ const x=extOf(o.C); if(!x) return null; const t=' '+low(o.text).replace(/[^a-zа-я0-9]+/g,' ').trim()+' '; if(t.trim().split(' ').length>5) return null;
  const get=(id,...ks)=>{ const c=cards.find(e=>e.id===id); if(!c) return null; for(const k of ks) if(c.a[k]) return {card:c, kind:k, a:c.a[k]}; return null; };
  if(x==='d4') return /^ (а )?(где )?сам(ая|ую) (верхн|высок)\S* (точк\S* |где |как |найти )*$/.test(t)?get('hi','where'):/^ (а )?(где )?сам(ая|ую) (нижн|низк)\S* (точк\S* |где |как |найти )*$/.test(t)?get('lo','where'):null;
  if(/ где (будет |тут |здесь |у него )?(кружок|кружочек|круг|окружность) | (кружок|окружность) где /.test(t)) return get('el','round');
  if(/ куда (смотрит|направлена|идет) (его |у него )?ось | ось (его )?(куда|какая) /.test(t)) return get('el','axis');
  if(/^ (а )?это (же )?(пустота|полость|отверстие|материал|тело) $/.test(t)) return get('el','what');
  if(/ центр где | где (у него |тут |здесь )?центр |^ (а )?центр $/.test(t)) return get('el','center')||get('ball','center');
  if(/^ (а )?(какой )?(у него |тут |здесь )?радиус (какой |откуда )?$/.test(t)) return get('el','radius')||get('ball','radius');
  if(/ с какой стороны (будет |тут )?(разрез|вид) /.test(t)) return get('half','where');
  if(/ куда (его |разрез |это )?(ставить|ставят|поставить) $/.test(t)) return get('place','to')||get('dims','where');
  return null; }

function answer(o){ const p0=o.C.site&&extOf(o.C)?plainAsk(o,cardsOf(o.C,o.k)):null; if(p0) return p0; const a=analyse(o); if(!a) return null; const {cards,P,recent}=a; let kinds=a.kinds;
  if(kinds[0]==='build'&&!P.letters.length&&!P.tags.some(t=>t!=='step')){ const c=cards.find(x=>x.id==='build'); return c?{card:c, kind:'build', a:c.a.build}:null; }
  /* «как это сделать», «зачем это надо», «почему» без предмета в начале разговора — о шаге целиком: это прежним слоям */
  if(!recent.length&&!P.letters.length&&!P.tags.length&&!P.view&&(P.words.length<2||/^(how|why|do|check|fail|to)$/.test(kinds[0]))) return null;
  if(o.C.site&&/отклад|отлож/i.test(o.text)&&!/катет|dz|dy|дельт|Δ/i.test(o.text)){ const lay=cards.find(c=>c.id==='lay'||c.id==='gamma'&&c.a.howmuch); if(lay) return {card:lay, kind:'howmuch', a:lay.a.howmuch}; }
  const ext=extOf(o.C), sel=pick(cards,P,recent,!!o.C.site,ext==='ig'?['center','radius','axis']:undefined); let list=sel.list;
  if(!sel.named){
    /* «что это», «а как» без названия, местоимения и прежнего предмета — непонятно, о чём: не гадаем */
    if(!recent.length&&!(o.C.site&&/соедин|измер|штрих/i.test(o.text))&&kinds.every(k=>/^(how|what|which|second|do)$/.test(k))&&!P.words.some(w=>/^(он|она|оно|они|его|ее|их|ней|ним|этой|эту|эти|это)$/.test(w))) return null; }
  if(!list.length) return null;
  /* спросили точное («что режет», «сколько», «откуда») — общим «что это» не отвечаем */
  if(kinds.some(k=>/^(cut|count|whyn|why|from|through|perp|of|dir|equal|label|check|fail|vis|around|between|howmuch|gives|other|thru|round)$/.test(k))) kinds=kinds.filter(k=>k!=='what'&&k!=='which');
  const any=kinds.find(k=>k==='vis'||k==='tool'||k==='check'||k==='fail');
  if(any&&!sel.named&&!cards.some(c=>c.a[any]||any==='fail'&&c.a.check)){ const b=cards.find(x=>x.id==='build'); if(b) return {card:b, kind:any, a:ANY[any==='fail'?'check':any]}; }
  /* «где центр», «откуда радиус» — сначала ответ именно о центре и радиусе */
  for(const t of ext==='ig'?['center','radius','axis']:['center','radius']) if(P.tags.indexOf(t)>=0&&kinds.some(k=>/^(where|what|from|take|which)$/.test(k))&&list.some(c=>c.a[t])) kinds=[t].concat(kinds);
  /* «что обводить» — о линиях и фигуре, а не о точке */
  if(kinds.indexOf('tool')>=0&&!sel.named){ const c=cards.find(x=>x.id==='join'&&x.a.tool); if(c) return {card:c, kind:'tool', a:c.a.tool}; }
  /* «а вторая» — второй из пары: своё поле second или следующий предмет после прежнего */
  if(kinds.indexOf('second')>=0&&!sel.named){ const prev=list[0];
    if(prev.a.second) return {card:prev, kind:'second', a:prev.a.second};
    const i=cards.indexOf(prev), n=i>=0?cards[i+1]:null; if(n&&n.id!=='build') list=[n].concat(list); }
  const tried=sel.named?list.slice(0,3):list.concat(/^(where|why|from|through|count|check|fail|cut|around|between|gives|howmuch)$/.test(kinds[0])?cards.filter(c=>c.id!=='build'&&list.indexOf(c)<0):[]);
  for(const k1 of kinds) for(const c of tried){ if(ext&&c.id==='el'&&/сколько (\S+ )?точ|обвод/i.test(o.text)) continue; for(const k2 of [k1].concat(o.C.site&&k1==='through'?[]:BACK[k1]||[])){ if(c.a[k2]&&(k2===k1||!/^p[123]$/.test(k1)||(ext?VIEWRX[k1].test(c.a[k2][0]):c.a[k2][0].indexOf(k1==='p1'?'π₁':'π₂')>=0))) return {card:c, kind:k2, a:c.a[k2]}; } }
  /* предмет не назван, а у него такого вида нет — ответ шага: «что», «зачем» */
  if(!sel.named){ const b=cards.find(x=>x.id==='build'); if(b&&kinds.some(k=>k==='build'||k==='do')) return {card:b, kind:'build', a:b.a.build}; }
  return null; }

const mark=name=>{ const m=String(name).match(/[ΓΣΔ]z?|[A-Z][A-Z₀-₉′″]*/); return m?m[0].replace(/[′″]/g,''):null; };
function strayed(o,g,was){ if(!/^(where|to|how|through|perp)$/.test(g.kind)||(o.mem&&o.mem.ids||[]).slice(-1)[0]!==g.card.id) return false;
  const P=parse(o.text,!!o.C.site,extOf(o.C)), m=mark(g.card.name); return !!m&&!P.letters.length&&!P.tags.length&&P.words.some(w=>/^(он|она|оно|они|его|ее|их|ней)$/.test(w))&&was.indexOf(m)<0; }
function checked(C,k,was){ const x=C.q.steps[k].x||{}, c=flat([].concat(x.chk||[], C.site?(x.how||[]).filter(h=>/^Проверь себя/.test(h)):[]).join(' ')); return !!c&&sents(was).some(t=>c.indexOf(flat(t))>=0); }
/* прежний ответ по-своему отвечает на этот вид вопроса: причина на «почему» (или названное слово вопроса), указания шага на «как» */
function said(o,kind,was){ const S=sents(was), P=parse(o.text,!!o.C.site,extOf(o.C));
  if(kind==='check') return checked(o.C,o.k,was);
  /* на «почему» прежний ответ — объяснение из этого же шага: это и есть ответ */
  if(kind==='why'||kind==='whyn'){ const x0=o.C.q.steps[o.k].x||{}, y=flat([].concat(x0.why||[], o.C.site?x0.goal||[]:[]).join(' | ')); /* но если спрошено слово («крайние»), которого в нём нет, — ответ не о том */
    const own=P.words.map(fix).filter(x=>x.length>4&&!FILL.test(x)&&!VERB.test(x)&&!QW.some(q=>q[1].test(x)));
    /* «почему она там» — рассуждение из текста шага и есть причина */
    if(P.words.length<=3&&!P.letters.length&&!P.tags.length&&S.length>0&&retell(o.C,was)) return true;
    if(y&&S.some(t=>y.indexOf(flat(t))>=0)&&(!own.length||own.some(x=>flat(was).indexOf(x.slice(0,x.length-3))>=0))) return true; }
  /* «какая плоскость касательная»: прежний ответ даёт определение того самого — «Касательная плоскость — …» */
  if(/^(what|which|take)$/.test(kind)&&!/(^| )(тут|здесь)( |\?|$)/i.test(o.text)){ const long=P.words.map(fix).filter(x=>x.length>5&&!FILL.test(x)&&!QW.some(q=>q[1].test(x)));
    if(long.length&&S.some(t=>{ const i=t.indexOf(' — '); return i>0&&long.every(x=>flat(t.slice(0,i)).indexOf(x.slice(0,x.length-3))>=0); })) return true; }
  /* «какие прямые проводить»: прежний ответ называет их по обозначениям */
  if(/^\s*(а |и )?каки[ех]\s/i.test(o.text)&&(was.match(/[A-Za-z0-9₀-₉][′″]/g)||[]).length>1) return true;
  /* «как соединить», «какие прямые проводить»: прежний ответ говорит именно об этом действии */
  if([[/соедин/,/соедин/],[/пров(од|ед|ест)/,/пров(од|ед|ест)/]].some(v=>v[0].test(flat(o.text))&&v[1].test(flat(was)))) return true;
  if(kind==='why'||kind==='whyn'){ if(/^(Почему так|Нужн)|потому|поэтому|чтобы|так как/i.test(S[0]||'')) return true;
    const w=flat(was); return P.words.map(fix).some(x=>x.length>3&&!FILL.test(x)&&!QW.some(q=>q[1].test(x))&&w.indexOf(x.slice(0,Math.max(4,x.length-3)))>=0); }
  if(kind==='how'||kind==='to'){ const h=flat([].concat((o.C.q.steps[o.k].x||{}).how||[]).join(' | ')); const goal=flat([].concat((o.C.q.steps[o.k].x||{}).goal||[]).join(' | ')+' | '+o.C.q.steps[o.k].t);
    if(kind==='how'&&!P.letters.length&&!P.tags.length&&S.length&&goal.indexOf(flat(S[0]))>=0&&/^[А-Я][а-яё]*(ем|им|й|йте|ь)(?![а-яё])/.test(S[0])) return true;   /* первая фраза уже говорит, что делать */
    return S.length<=3&&S.length>0&&S.every(t=>h.indexOf(flat(t))>=0); }
  return false; }
/* то же самое другими словами: три четверти слов ответа уже прозвучали */
function same(a,b){ const A=flat(a).split(' '), B=flat(b).split(' ').filter(w=>w.length>2); return B.length>4&&B.filter(w=>A.indexOf(w)>=0).length>=B.length*0.75; }
/* ДЗ 4 и ИГ: слова похожи, а вопрос другой: «на какой высоте резать», «где менять линию», «какой формы», «почему точек столько»; «отверстие» на шаге паза; «где он» — не о точках */
function foreign(o,g){ const x=extOf(o.C); if(!x) return false; const q=low(o.text);
  if(/(какие|что) .*главн|(^| )менять|(^| )понять|состоит|столько|форм[аыуе](?![а-яё])|высоте (рез|сеч|плоск)|резать на/.test(q)) return true;
  if(/провер/.test(q)&&g.kind!=='check') return true;
  if(/начина|начать/.test(q)&&/точк/.test(q)) return true;
  if(x==='d4'&&/^(where|what|which)$/.test(g.kind)&&(q.match(/тор|конус|сфер|цилиндр|призм|раструб/g)||[]).length>1) return true;   /* «а конус с цилиндром» — о паре тел */
  if(g.card.id==='el'){ const m=/отверсти|вырез|(^| )паз|выемк|полост/.exec(q); if(m&&low(g.card.name).indexOf(m[0].trim())<0) return true; }
  return /^(refs|pts|cross)$/.test(g.card.id)&&/(^| )(он|она|оно)( |\?|$)/.test(q); }
function match(o){ const g=answer(o); if(!g||foreign(o,g)) return null; const [text,ok]=g.a, was=String(o.was||'');
  if(was===text) return null;
  const q=low(o.text);
  /* спросили о действии («соединять», «циркулем»), а в ответе сетки его нет */
  if(o.C.site&&/друг(ой|ом) (проекци|вид)/.test(q)) return null;   /* «а на другой проекции» — это ведут прежние слои */
  if(o.C.site&&[/соедин/,/циркул/,/штрих/,/получается/].some(v=>v.test(q)&&!v.test(low(text)))) return null;
  if(/^(Про [а-я]|Это шаг \d+, до него|Бывает\.)/.test(was)) return null;   /* выбранное из переспроса; вопрос о будущем шаге */
  if(/^(Да|Нет|Можно|Нельзя)(?![а-яё])/.test(was)&&!/^p[12]$|^to$|^how$|^where$/.test(g.kind)) return null;
  if(g.kind==='to'&&/^(Веди|Проведи|Отложи|Опусти)/.test(was)&&sents(was).length<2) return null;
  if(/Строгого числа нет/.test(was)&&g.kind==='count'||/штрих/.test(q)&&/штрих/i.test(was)||/катет.*гипотенуз|гипотенуз.*катет/.test(q)||/^why/.test(g.kind)&&/(^| )по (ней|нему|ним)( |\?|$)/.test(q)) return null;
  /* переспрос на «и что с ним», когда о предмете ещё не говорили, честнее догадки */
  if(g.kind!=='other'&&/^Не понял, о чём именно/.test(was)&&!(o.mem&&o.mem.ids||[]).length&&!/[a-zγσδ]|точк|плоскост|сфер|окружн|нормал|радиус|центр/.test(q)) return null;
  /* одна короткая фраза о том самом слове из вопроса — уже прямой ответ */
  if(sents(was).length===1&&was.length<90&&parse(o.text).words.map(fix).some(x=>x.length>5&&!FILL.test(x)&&!VERB.test(x)&&flat(was).split(' ').slice(0,3).join(' ').indexOf(x.slice(0,x.length-3))>=0)) return null;
  if(g.kind==='vis'&&/видн|видим/i.test(was)) return null;
  if(g.kind==='count'&&(sents(was).slice(0,2).some(t=>/(^|[^а-яё])(одн[аоу]|один|два|две|три|четыре|пять|\d+)(?![а-яё\d″′])/i.test(t))||/отклад|отлож|мер[ия]/.test(q))) return null;   /* число уже названо; «сколько откладывать» — о длине */
  if(/(^|[^а-яё])мер[ия]/.test(q)&&!/ от |^от |сними|радиус/i.test(text)) return null;
  /* «куда ее вести» о предмете из разговора, а прежний ответ его даже не называет — нить потеряна */
  const lost=o.lost||(o.said||[]).length>0&&LOST.test(was)||/^(Не понял|Не уверен|Наверняка не скажу|Такого понятия)|[Нн]е по курсу/.test(was)||(o.said||[]).indexOf(was)>=0||strayed(o,g,was)
    /* ДЗ: «t ты строишь на этом шаге. …» и дальше общие слова — о самом предмете не сказано */
    ||!!o.C.site&&/^\S{1,3} ты строишь на этом шаге/.test(was)
    /* ДЗ 3: прежний ответ про другую ось (на шаге строят x₄₅, а речь о x₁₄) */
    ||!!o.C.site&&/x₄₅/.test(text)&&/x₁₄/.test(was)&&!/x₄₅/.test(was)&&/ос[ьи]/.test(q)
    /* ДЗ 4 и ИГ: ответ про другой шаг, когда о шаге не спрашивали; «сфер тут нет» на вопрос о центре */
    ||!!extOf(o.C)&&(NODEF.test(was)||/^Это (было|будет) на шаге \d/.test(was)&&!/шаг/.test(q)||g.kind==='center'&&/^Сфер тут нет/.test(was));
  /* в ДЗ повтор объяснения на «почему» — всё равно объяснение */
  if(o.C.site&&/^why/.test(g.kind)&&/потому|поэтому/i.test(sents(was)[0]||'')) return null;
  /* ДЗ: «а как это сделать» без названного предмета — о шаге целиком, это прежним слоям и после переспроса */
  if(o.C.site&&g.kind==='how'){ const P=parse(o.text,true,extOf(o.C)); if(!P.letters.length&&!P.tags.length&&!P.view) return null; }
  /* первая реплика: текст шага о том же — уместное начало разговора; меняем его только на точный вопрос («сколько», «что режет», «через что», «где центр») */
  if(!lost&&!(o.said||[]).length&&!/^(count|cut|through|center|radius|perp|second|differ|whyn|around|between|howmuch)$/.test(g.kind)&&!(sents(was).length>1&&offTopic(o,was,ok))&&!(extOf(o.C)&&(/^(round|thru)$/.test(g.kind)||NODEF.test(was)||wide(o,g,was,ok)))) return null;
  /* «а как», «почему» без названного предмета: прежний ответ о шаге остаётся */
  if(!lost&&/^(how|do|why|build)$/.test(g.kind)){ const P=parse(o.text,!!o.C.site,extOf(o.C)); if(!P.letters.length&&!P.tags.length&&!P.view&&!P.words.some(w=>/^(он|она|оно|они|его|ее|их|ней|ним)$|^(отлож|провест|соедин|найти)/.test(w))) return null; }
  /* в ДЗ прицельные слои отвечают не из текста шага, поэтому «пересказ» по нему не узнать: заменяем всё, где спрошенного не сказано.
     Прямой ответ прицельного слоя оставляем, кроме точного вопроса («через что», «от чего», «что получим», «где точка t»); голое «а фронталь» не трогаем */
  if(!lost&&o.C.site){ const P=parse(o.text,true,extOf(o.C)), asked=P.letters.filter(l=>/^L:[a-z]{1,2}$/.test(l));
    const own=!retell(o.C,was);   /* ответ не из текста шага: у прицельного слоя — оставляем, общую справку заменяем, если в ней нет спрошенного */
    /* точный вопрос («вокруг чего», «через что», «между чем»), а в прицельном ответе этого нет вовсе */
    const miss=(o.said||[]).length>0&&/^(around|through|between|gives|of|perp)$/.test(g.kind)&&!new RegExp(ok,'i').test(was)&&!/^(Через|Вокруг|Между|От|Из|На π[₁₂] )/.test(was)
      ||!!extOf(o.C)&&(o.said||[]).length>0&&/^(round|thru|axis)$/.test(g.kind)&&!new RegExp(ok,'i').test(was)||offTopic(o,was,ok)||!!extOf(o.C)&&g.kind==='count'&&(o.said||[]).length>0&&!COUNTED.test(was);
    if(o.aimed&&!miss&&(own&&!(extOf(o.C)&&wide(o,g,was,ok))||sents(was).length<3)) return null; if(own&&sents(was).slice(0,2).some(t=>new RegExp(ok,'i').test(t))) return null;
    if(!(extOf(o.C)&&/^а /.test(q)&&(o.said||[]).length&&(P.tags.length||P.view))&&P.words.filter(w=>!FILL.test(w)).length<2&&!P.words.some(w=>/^(где|куда|откуда|зачем|почему|сколько|чем|что|как|через)$/.test(w))) return null;
    if(g.kind==='where'&&asked.some(l=>l.length===3&&new RegExp('(^|[^A-Za-z])'+l[2]+'(?![A-Za-z])','i').test(was))) return null;
    if(said(o,g.kind,was)||new RegExp(ok,'i').test(sents(was)[0]||'')) return null; }
  else if(!lost){ if(o.aimed&&sents(was).length<3) return null;
    /* проверка самого шага на «как проверить» и причина на «почему» — уже ответ */
    if(said(o,g.kind,was)) return null;
    const uncounted=g.kind==='count'&&!COUNTED.test(sents(was)[0]||''); if(!uncounted){ if(!retell(o.C,was)&&!(general(was)&&o.text.trim().split(/\s+/).length<=4)) return null; if(direct(o.C,was,ok)&&!(general(was)&&/(^| )(тут|здесь)( |\?|$)/i.test(o.text))) return null; } }
  if((o.said||[]).indexOf(text)>=0||o.C.site&&(o.said||[]).some(t=>same(t,text)&&!(extOf(o.C)&&/^p[123]$/.test(g.kind)))) return null;
  return {text, id:g.card.id+'/'+g.kind, card:g.card.id, kind:g.kind}; }

/* что запомнить из реплики, на которую ответил другой слой */
function note(o){ const a=analyse(o); if(!a) return null; const sel=pick(a.cards,a.P,a.recent), g=sel.named?null:answer(o), c=sel.named?sel.list[0]:g&&g.card;
  return {ids:c&&c.id!=='build'?[c.id]:[], kind:a.kinds.find(k=>!/^p[12]$/.test(k))||null}; }

module.exports={match, answer, note, parse, retell, ours, cards:cardsOf};
