/* «Да / нет» после живой модели выносит код. Модель только переводит реплику в разобранное утверждение claim {subject, object, property, projection, quantity, negated}
   из закрытых списков и называет номера фактов; правду держим здесь:
     ① claim → те же проверки, что у правил (acts.reply: claims3, qa, правила РК3; check.relation), каноническими фразами по полям, а не словами студента;
     ② код молчит → «да / нет» только если названный моделью факт совпал по предмету, свойству и проекции и модель сказала то же;
     ③ иначе вердикта нет: факт по существу и как проверить на своём чертеже.
   Перевод модели сверяется со словами студента: названы другая проекция, тело, форма, отрицание или «все / только» — вердикта нет. Моделей здесь нет. */
'use strict';
const F=require('./facts'), MEAN=require('./mean'), ACTS=require('./acts'), K=require('./check'), M=require('../sw/middle'), RK=require('./rk3'), CL=require('./claims3');

/* предметы — идентификаторы mean.js и как их назвать правилам */
const SUBJ={h:'горизонталь h', f:'фронталь f', n:'нормаль n', mu:'мю', beta:'бета', alpha:'альфа', gamma:'гамма', sigma:'сигма', posr:'посредник', plane:'плоскость', line:'прямая', point:'точка', leg:'катет', hyp:'гипотенуза', tri:'треугольник',
  opening:'раствор', radius:'радиус', center:'центр', ecc:'эксцентриситет', top:'верхнее основание', sphere:'сфера', hemi:'полусфера', polutor:'полутор', halfcyl:'полуцилиндр', cone:'конус', cyl:'цилиндр', torus:'тор', prism:'призма', flare:'раструб', cube:'куб', pyramid:'пирамида',
  support:'опорные точки', mid:'промежуточные точки', outline:'очерк', axis:'ось', tang:'касательная', gen:'образующая', trace:'след', parallel:'параллель', cut:'сечение', curve:'линия пересечения', dash:'штриховая', edge:'ребро', side:'сторона', angle:'угол', inside:'внутри'};
const BODY=['sphere','hemi','polutor','halfcyl','cone','cyl','torus','prism','flare','cube','pyramid'], GROUPS=[BODY, ['h','f','n','mu'], ['beta','alpha','gamma','sigma']];
const PR={'π₁':'на плане', 'π₂':'на фасаде'}, at=p=>p?PR[p]+' ':'';

/* свойства: say — фраза для правил; cue — как это сказано в факте; anti — слова студента, при которых перевод явно не о том */
const CIRC=/(^| )(круг\S*|кружк\S*|кружоч\S*|окружност\S*|кольц\S*)/, SEG=/(^| )(отрез\S*|прямой|прямая|прямую|прямыми|прямые|палоч\S*|черточ\S*|полоск\S*)( |$)/, ELL=/эллипс|(^| )овал/, TRI=/треугольник/;
/* «прямой угол», «на прямой a», «проекции прямой» — не отрезок */
const unline=q=>q.replace(/прям(ой|ым|ого|ые|ых) уг\S*/g,' ').replace(/(^| )на прямой( [a-z])?(?= |$)/g,' ').replace(/(проекци\S*|точк\S*) прямой/g,'$1');
const any=(...re)=>new RegExp(re.map(r=>r.source).join('|'));
/* group — тема утверждения; mine — как это значение называет студент (без этого «да» не голое); uses — какие предметы слов студента оно само разбирает;
   reason — о чём обязана говорить причина; para — пересказ разобранного для условного ответа */
const P=(group,para,mine,cue,anti,reason,x)=>Object.assign({group, para:()=>para, mine, cue, anti, reason},x);
const shape=(word,form,cue,others)=>({group:'shape', para:(s,p)=>`${at(p)}${s} в сечении — ${word}`, say:(s,p)=>`${at(p)}${s} режется: ${word}`, mine:cue, cue, anti:others, proj:true, shape:true, form,
  uses:['cut','plane'], reason:/окружност|круг|отрез|эллипс|треугольник|параллел[ьи]/i});
const through=(word,mine,cue,anti,reason)=>P('through',`нормаль проходит ${word}`,mine,cue,anti,reason,{subj:['n'], needs:'n', uses:['n','point','axis']});
const centers=(para,mine,cue,anti)=>P('centers',para,mine,cue,anti,/центр/i,{subj:['sphere','center'], needs:'sphere', uses:['sphere','point']});
const connect=(para,mine,cue,anti)=>P('connect',para,mine,cue,anti,/соедин|обвед|крив|лекал/i,{every:true, uses:['curve','point','line','side']});
const radius=(para,mine,cue,anti)=>P('radius',para,mine,cue,anti,/радиус|очерк|раствор/i,{uses:['outline','axis','point','parallel','opening','radius']});
const rel=(r,word,mine,anti)=>({group:'rel', rel:r, mine, cue:mine, anti, proj:true, uses:['axis','line'], reason:/перпендикуляр|параллельн|прям\S+ угол|⟂|∥|наклонн/i, word});
const PERP=/перпендикуляр|⟂|под прямым|прям\S* уг|(^| )90( |$)/, PARA=/параллельн|∥|вдоль/;
const PROPS={
  circle:shape('окружность','circle',CIRC,any(SEG,ELL,TRI)), segment:shape('отрезок','lines',SEG,any(CIRC,ELL,TRI)), ellipse:shape('эллипс','ellipse',ELL,any(CIRC,SEG,TRI)), triangle:shape('треугольник','tri',TRI,any(CIRC,SEG,ELL)),
  through_center:through('через центр O',/(через|по) центр(?! основания)|по радиусу/,/через центр(?! основания)|по радиусу/,/вершин|основани|(^| )(ос[ьи]|осью)( |$)|мимо|касательн/,/центр|радиус/i),
  through_vertex:through('через вершину',/через вершин/,/через вершину/,/центр|радиус|основани/,/вершин/i), through_axis:through('через ось',/через ось|по оси/,/через ось/,/вершин|центр|радиус/,/(^|[^а-я])ос[ьи]/i),
  through_radius:through('по радиусу',/по радиусу/,/по радиусу/,/вершин|основани|касательн|мимо/,/радиус/i), through_base_center:through('через центр основания',/через центр основания/,/через центр основания/,/вершин|радиус/,/основани/i),
  horizontal_planes:P('planes','режем горизонтальными плоскостями',/горизонтальн|уровня/,/горизонтальн\S* плоскост|плоскост\S* уровня/,/фронтальн|проецирующ|наклонн/,/горизонтальн|уровн|параллел[ьи]/i,{uses:['plane','parallel','cut']}),
  frontal_planes:P('planes','режем фронтальными плоскостями',/фронтальн/,/фронтальн\S* плоскост/,/горизонтальн|уровня|проецирующ|наклонн/,/фронтальн|уровн|горизонтальн|параллел[ьи]/i,{uses:['plane','parallel','cut']}),
  one_center:centers('у всех сфер один общий центр',/(^| )(один|одна|одной|общ\S*)( |$)/,/центр\S*[^.]*(один|общий)|(один|общий)[^.]*центр/,/свой|свои|разн|кажд|переменн/),
  own_center:centers('у каждой сферы свой центр',/свой|свои|разн|кажд/,/свой|переменный центр/,/(^| )(один|одна|общ\S*|одинаков\S*)( |$)/),
  smooth:connect('точки соединяют плавной кривой по лекалу',/лекал|плавн/,/плавн|лекал/,/ломан|линейк|отрезк|прямыми|дуг|циркул|угольник/),
  straight:connect('точки соединяют по линейке отрезками',/линейк|ломан|отрезк/,/отрезк|прямыми/,/лекал|плавн|крив|дуг|циркул/),
  arc:connect('точки соединяют дугой окружности',/дуг/,/дуг/,/лекал|плавн|ломан|линейк|отрезк|прямыми/),
  by_triangle:P('length','натуральную длину отрезка берут из прямоугольного треугольника',/треугольник/,/прямоугольн\S* треугольник/,/линейк|прямо|сразу|циркул/,/треугольник|натуральн|укороч|катет/i,{uses:['side','line','tri','leg','hyp','edge']}),
  direct:P('length','длину отрезка снимают прямо с проекции линейкой',/линейк|прямо|сразу/,/натуральн\S* величин/,/треугольник|катет/,/длин|натуральн|укороч|треугольник/i,{uses:['side','line','edge']}),
  visible_all:P('visible','линия видна вся целиком, без штрихов',/вся|всю|целиком|полностью|везде|сплошн/,/видн\S* (вся|целиком|полностью)/,/(^| )(част\S*|не вся)( |$)|(есть|будет) (штрих|пунктир|невидим)/,/видн|видим|штрих/i,{whole:true, uses:['curve','outline']}),
  visible_part:P('visible','часть линии невидима и чертится штриховой',/част|штрих|пунктир|невидим/,/невидим|штрих/,/(^| )(вся|всю|целиком|полностью|везде)( |$)|без (штрих|пунктир)|все сплошн/,/видн|видим|штрих/i,{whole:true, uses:['curve','outline']}),
  ready:{group:'ready', para:(s,p)=>`${at(p)}проекция линии уже готова`, say:(s,p)=>`${at(p)}проекция линии уже дана, строить не надо`, mine:/уже|готов/, cue:/уже (готова|есть|дана)/, anti:/(^| )по точкам( |$)/, proj:true, uses:['curve','line','outline'], reason:/готов|проекци/i},
  by_links:P('transfer','точку переносят по линии связи',/лини\S* связи|по вертикал|вертикальн\S* лини/,/лини\S* связи/,/по горизонтал|горизонтальн\S* лини|циркул|на глаз|параллельно оси/,/связи/i,{uses:['curve','point','trace']}),
  radius_axis_outline:radius('радиус берут от оси до очерка',/от (своей )?оси.*очерк/,/от (своей )?оси до очерка/,/до (самой )?точк|между очерк|от очерка до|диаметр|от центра|на глаз/),
  radius_to_point:radius('радиус берут от оси до самой точки A',/до (самой )?точки/,/до (самой )?точки/,/очерк/),
  near_point:P('point','берут ближнюю точку',/ближн|ближе/,/ближн/,/дальн/,/ближн|ближе|дальн/i,{uses:['point','parallel']}),
  far_point:P('point','берут дальнюю точку',/дальн/,/дальн/,/ближн|ближе/,/ближн|ближе|дальн/i,{uses:['point','parallel']}),
  along_generatrix:P('along','идут по образующей',/по образующ/,/по образующ/,/параллел|окружност/,/образующ/i,{uses:['gen','parallel','curve','point','line']}),
  along_parallel:P('along','идут по параллели (окружности)',/по параллел/,/по параллел/,/образующ|параллельно/,/параллел[ьи](?![а-яё])|окружност/i,{uses:['gen','parallel','curve','point','line']}),
  perpendicular:rel('⟂','перпендикулярна',PERP,/параллел|∥|вдоль/),
  parallel:rel('∥','параллельна',PARA,/перпендикуляр|⟂|прям\S* угл|под прямым|90/),
};
/* канонические фразы для проверок правил — те, что их регулярки узнают */
const SAY={through_center:'нормаль проходит через центр O', through_vertex:'нормаль проходит через вершину', through_axis:'нормаль проходит через ось', through_radius:'нормаль идет по радиусу', through_base_center:'нормаль проходит через центр основания', horizontal_planes:'режем горизонтальными плоскостями', frontal_planes:'режем фронтальными плоскостями', one_center:'у всех сфер один общий центр', own_center:'у каждой сферы свой центр', smooth:'соединяем точки плавной кривой по лекалу', straight:'соединяем точки по линейке отрезками', arc:'соединяем точки дугой окружности', by_triangle:'натуральную длину отрезка берем из прямоугольного треугольника', direct:'длину отрезка снимаем прямо с проекции линейкой', visible_all:'линия видна вся целиком без штрихов', visible_part:'часть линии штриховая невидимая', by_links:'переносим точку по линии связи', radius_axis_outline:'радиус берем от оси до очерка', radius_to_point:'радиус берем от оси до самой точки A', near_point:'берем ближнюю точку', far_point:'берем дальнюю точку', along_generatrix:'идем по образующей', along_parallel:'идем по параллели окружности'};
for(const k in SAY) PROPS[k].say=()=>SAY[k];
/* какие темы назвал сам студент */
function groups(q0){ const G=new Set(), add=(g,y)=>{ if(y) G.add(g); }, q=unline(q0), t=q.replace(/по радиусу/g,' '), cut=/реж|сечени|срез/.test(q);
  add('shape', CIRC.test(q)||SEG.test(q)||ELL.test(q)||cut&&TRI.test(q));
  add('through', /(^| )(через|мимо)( |$)|по радиусу/.test(q));
  add('planes', /горизонтальн|фронтальн|(^| )уровня( |$)|проецирующ|наклонн\S+ плоск/.test(q));
  add('centers', /центр/.test(q)&&/(^| )(один|одна|одной|общ\S*|свой|свои|разн\S*|кажд\S*)( |$)/.test(q));
  add('connect', /соедин|соеденя|лекал|плавн|ломан|линейк|(^| )дуг(ой|ами|у)( |$)|обвод|обвест/.test(q));
  add('length', /длин|натуральн|катет/.test(q)||!cut&&TRI.test(q));
  add('visible', /видим|штрих|пунктир|сплошн|(вся|всю|целиком|полностью|часть)( \S+){0,2} видн|видн\S*( \S+){0,2} (вся|целиком|полностью|часть)/.test(q));
  add('ready', /(^| )(уже|готов\S*)( |$)/.test(q));
  add('transfer', /перенос|переносим|перенести|переношу|поднима|поднять|опуска|опустить|(^| )тяну|лини\S* связи/.test(q));
  add('radius', /радиус|раствор|(^| )ножк|циркул/.test(t));
  add('point', /ближн|(^| )ближе|дальн/.test(q));
  add('along', /образующ|по параллел/.test(q));
  add('rel', /перпендикулярн|параллельн|⟂|∥|под прямым|прям\S* уг|(^| )90( |$)|вдоль (оси|икса|x)/.test(q0));
  return G; }
/* предметы, которые нельзя молча потерять: назван студентом — должен быть в claim или разобран самим свойством */
const THINGS=BODY.concat('h','f','n','mu','beta','alpha','gamma','sigma','posr','plane','line','point','parallel','cut','curve','tang','gen','outline','axis','edge','side','trace','support','mid');
const LABEL=/^(x|[a-z][₀-₉]?[′″]?|[A-Z][₀-₉]?[′″]?(?:[A-Z][₀-₉]?[′″]?)?)$/;
const POINT=/^[A-Z][₀-₉]?[′″]?$/;
const DAT={h:'горизонтали h', f:'фронтали f', n:'нормали n', x:'оси x'};

/* неизвестное значение = нет значения */
function clean(c){ c=c&&typeof c==='object'&&!Array.isArray(c)?c:{}; const str=v=>typeof v==='string'?v.trim():'', own=(o,v)=>Object.prototype.hasOwnProperty.call(o,v);
  const term=v=>own(SUBJ,v)||LABEL.test(v)?v:null, pj=str(c.projection).replace('1','₁').replace('2','₂'), q=str(c.quantity);
  return {subject:term(str(c.subject)), object:term(str(c.object)), property:own(PROPS,str(c.property))?str(c.property):null, projection:PR[pj]?pj:null, quantity:q==='all'||q==='only'?q:null, negated:c.negated===true||c.negated==='true'}; }

const primes=t=>String(t||'').replace(/([A-Za-z][₀-₉0-9]?)\s*(?:''|"|”|\s(?:два|двумя)\s+штрих(?:а|ами)?)/g,'$1″').replace(/([A-Za-z][₀-₉0-9]?)\s*(?:['’`]|\sштрих(?![а-яё]))/g,'$1′');
/* что назвал сам студент */
function said(text){ const t=primes(text), u=MEAN.parse(t), proj=new Set(); if(/(^| )план(а|е|у|ом)?( |$)/.test(u.q)||/′/.test(t)) proj.add('π₁'); if(/(^| )фасад(а|е|у|ом)?( |$)/.test(u.q)||/″/.test(t)) proj.add('π₂');
  return {t, q:u.q, yn:u.yn||/,[^,?]{2,30}\?\s*$/.test(t), proj, subj:u.subj, labels:t.match(/(?<![A-Za-zА-Яа-я₀-₉])(?:[A-Z][₀-₉]?[′″]?|[a-z][₀-₉]?[′″]?)(?![a-z])/g)||[]}; }

/* перевод модели не спорит со словами студента */
function faithful(c,S,C,k){ const p=PROPS[c.property]; if(!p||c.subject&&c.subject===c.object) return false;
  if(S.subj.some(t=>THINGS.indexOf(t)>=0&&t!==c.subject&&t!==c.object&&p.uses.indexOf(t)<0)) return false;   /* назван предмет, которого в переводе нет */
  if(S.proj.size>1) return false; const sp=[...S.proj][0]||null; if(c.projection&&c.projection!==sp) return false; if(sp&&!c.projection&&(p.proj||p.shape)) return false;
  let q=S.q.replace(/(^| )или нет( |$)/,' '); if(p.whole) q=q.replace(/без (штрих|пунктир)\S*/g,' целиком '); if(c.property==='ready') q=q.replace(/(^| )не (надо|нужно)( |$)/g,' ');
  if(/(^| )(не|нет|нельзя|без|ни)( |$)/.test(q)!==c.negated) return false;
  const all=q.replace(/(^| )(все|всех|всеми)( эти| найденные| полученные)? точ\S*/g,' точки'); if(!p.whole&&(c.quantity||/(^| )(все|всю|вся|весь|всех|всеми|только|лишь|исключительно|всегда|везде|любой|любую|любая|любые|целиком|полностью)( |$)/.test(all))) return false;
  if(p.anti.test(q)) return false;
  if(p.rel&&/(^| )(оси x|ось x|x|икс\S*)( |$)/.test(q)&&c.subject!=='x'&&c.object!=='x') return false;   /* названа ось x — она и есть второй предмет */
  if(p.subj&&c.subject&&p.subj.indexOf(c.subject)<0) return false; if(p.shape&&!c.subject) return false;
  for(const G of GROUPS){ const named=S.subj.filter(s=>G.indexOf(s)>=0); if(named.length&&[c.subject,c.object].some(t=>G.indexOf(t)>=0&&named.indexOf(t)<0)) return false; }
  const bodies=S.subj.filter(s=>BODY.indexOf(s)>=0); if(p.shape&&bodies.length&&bodies.indexOf(c.subject)<0) return false;
  /* тело, которого в задаче нет, — чужое */
  if(BODY.indexOf(c.subject)>=0){ const FX=F.of(C), have=MEAN.parse([C.q.cond].concat(...FX.steps.slice(0,k+1).map(s=>[s.title||''].concat(s.goal,s.why,s.how,s.chk))).join(' . ')).subj; if(have.indexOf(c.subject)<0) return false; }
  if(p.rel){ if(!c.subject||!c.object||!LABEL.test(c.subject)||!LABEL.test(c.object)) return false; if(POINT.test(c.subject)||POINT.test(c.object)) return false; if((c.subject==='x'||c.object==='x')&&!c.projection) return false;   /* в пространстве и на чертеже ответ про ось x разный */
      /* ∥ и ⟂ — о прямых: у точки направления нет */ const bare=l=>l.replace(/[′″]/g,'').toLowerCase(), mine=S.labels.filter(l=>l!=='x'), L=[c.subject,c.object].filter(l=>l!=='x');
    /* названы буквы — все они должны быть в утверждении, и штрихи те же */
    if(mine.some(l=>!L.some(z=>bare(z).indexOf(bare(l))>=0))) return false; if(L.some(z=>/[′″]/.test(z)&&!(S.proj.has(/″/.test(z)?'π₂':'π₁')))) return false; }
  return true; }

const S_lc=t=>/^[А-ЯЁ][а-яё]/.test(t)?t[0].toLowerCase()+t.slice(1):t;
const strip=t=>String(t).replace(/^(Да, верно|Нет, неверно)[.:,]?\s*/,'');
const made=(v,text,neg)=>({v:neg?!v:v, text:((neg?!v:v)?'Да, верно. ':'Нет, неверно. ')+F.cap(strip(text))});

/* слова, которые перевод объясняет: связки, проекции, действия и термины свойств. Любое другое («просто», «второй», «сначала») может менять смысл — тогда только условно */
const PLAIN=/^(да|так|верно|правильно|же|ведь|ага|ок|окей|норм|нормально|правда|и|а|но|ну|на|в|во|с|со|по|к|ко|от|до|из|за|под|у|о|не|нет|без|это|этот|эта|эту|эти|тут|здесь|тогда|я|мы|то|что|как|все|всю|вся|весь|получается|выходит|будет|надо|нужно|можно|должна|должен|должно|[a-z][0-9]?|[a-z]{2,3}|план(а|е|у|ом)?|фасад(а|е|у|ом)?|проекци\S*|точк\S*|точек|лини\S*|прям(ая|ую|ой|ые|ым|ыми)|угол|угла|уголок|тот|нас|нам|сам(ой|у|ую|ый)?|через|два|две|двух|всех|вверх|вниз|вдоль|икс(а|у|ом)?|пересечени\S*|половине|90)$/;
const VERB=/^(реж\S*|бер\S*|ид[еу]\S*|идти|вед\S*|проход\S*|провод\S*|провож\S*|соедин\S*|перенос\S*|переноси\S*|поднима\S*|опуска\S*|видн\S*|да[ею]т|выгляд\S*|смотр\S*|сто[ия]т|леж\S*|снима\S*|образу\S*|стро\S*|чертим|откладыва\S*|тян\S*|ломан\S*|дуг(ой|ами|у))$/;
const TERM=/^(горизонтальн\S*|фронтальн\S*|уровня|плоскост\S*|центр\S*|очерк\S*|ос[ьи]|осью|вершин\S*|основани\S*|радиус\S*|раствор\S*|связи|вертикал\S*|лекал\S*|плавн\S*|крив\S*|отрез\S*|треугольник\S*|натуральн\S*|прямоугольн\S*|длин\S*|линейк\S*|штрих\S*|пунктир\S*|невидим\S*|видим\S*|сплошн\S*|целиком|полностью|ближн\S*|ближе|дальн\S*|образующ\S*|параллел\S*|перпендикуляр\S*|окружност\S*|круг\S*|кольц\S*|эллипс\S*|сечени\S*|уже|готов\S*|один|одна|общ\S*|свой|свои|разн\S*|кажд\S*)$/;
const plain=q=>q.split(' ').every(w=>!w||PLAIN.test(w)||VERB.test(w)||TERM.test(w)||MEAN.subjects(w).some(t=>t[0]!=='@'));

/* насколько прямо можно отвечать: 'direct' — студент сам назвал это свойство; 'if' — сказано новыми словами, отвечаем условно; null — он про другое */
function stance(c,S){ const p=PROPS[c.property], G=groups(S.q); if(G.size>1||G.size&&!G.has(p.group)) return null;
  if(!G.size||!p.mine.test(p.shape?unline(S.q):S.q)||!plain(S.q)) return 'if';
  const named=l=>l==='x'?/(^| )(x|икс\S*|ос[ьи]|осью)( |$)/.test(S.q):SUBJ[l]&&S.subj.indexOf(l)>=0||S.labels.some(z=>z.replace(/[′″]/g,'').toLowerCase()===l.replace(/[′″]/g,'').toLowerCase());
  if(p.rel) return named(c.subject)&&named(c.object)?'direct':'if';
  if(p.shape) return S.subj.indexOf(c.subject)>=0?'direct':'if';
  if(p.needs) return S.subj.indexOf(p.needs)>=0?'direct':'if';
  return 'direct'; }
/* условный ответ: пересказ собирает код из claim — фраза верна, даже если перевод ошибся, и студент видит, что поняли не то. y — правда о самом утверждении, без отрицания */
function hedged(c,y){ const p=PROPS[c.property], mark=l=>c.projection&&l!=='x'&&!/[′″]/.test(l)&&!SUBJ[l]?l+(c.projection==='π₁'?'′':'″'):l, word=l=>l==='x'?'оси x':SUBJ[l]||mark(l);
  const what=p.rel?`${at(c.projection)}${c.subject==='x'?'ось x':word(c.subject)} ${p.word} ${DAT[c.object]||word(c.object)}`:p.para(SUBJ[c.subject]||'',c.projection);
  return `Если ты про то, что ${what}, — ${y.v?'да, это верно':'нет, это не так'}: ${S_lc(strip(y.text))}`; }

/* ① проверки правил по полям; разные ответы разных проверок — не знаем */
function byCode(c,C,k){ const p=PROPS[c.property], out=[]; /* причина — о том же, о чём утверждение: правило подставило соседнюю фразу шага — берём из шага фразу про это свойство, а нет такой — вердикта нет */
  const own=()=>{ if(C.site||p.rel||!C.q.steps[k]||!C.q.steps[k].x) return null; const S=RK.card(C,k).steps; for(const err of [false,true]) for(let j=S.length-1;j>=0;j--){ const l=S[j].L.find(z=>(z.src==='err')===err&&(err?p.reason.test(z.t):p.cue.test(z.t.toLowerCase())&&p.reason.test(z.t)&&!p.anti.test(MEAN.norm(z.t)))); if(l) return err?'Так делать не надо: '+S_lc(l.t):l.t; } return null; };
  const add=r=>{ if(!r||r.v==null||!r.text) return; const t=p.reason.test(r.text)?r.text:own(); if(t) out.push({v:r.v, text:t}); };
  if(p.rel){ const mark=l=>c.projection&&l!=='x'&&!/[′″]/.test(l)?l+(c.projection==='π₁'?'′':'″'):l, X=mark(c.subject), Y=mark(c.object);
    try{ add(K.relation({X, rel:p.rel, Y, text:''},{C, k, FX:F.of(C), text:''})); }catch(e){}
    if(!C.site&&C.q.steps[k]&&C.q.steps[k].x) try{ const y=ACTS.reply(`${X} ${p.rel} ${Y==='x'?'x':Y}, да?`,C,k,{strict:true}); if(y&&y.intent==='claim') add(y); }catch(e){} }
  /* чем соединяют — зависит от проекции: не названа — ответ должен быть один и тот же на обеих */
  else for(const pj of p.every&&!c.projection?[null,'π₁','π₂']:[c.projection]){ const phrase=p.say(SUBJ[c.subject]||'',pj);
    try{ const y=ACTS.reply(at(p.every?pj:null)+phrase+', да?',C,k,{strict:true}); if(y&&y.intent==='claim') add(y); }catch(e){}
    if(!C.site&&C.q.steps[k]&&C.q.steps[k].x) try{ const u={subj:p.subj?[p.subj[0]]:c.subject?[c.subject]:[], proj:pj}, r=CL.judge(u,MEAN.norm(phrase),RK.card(C,k)); if(r) add({v:r.v, text:r.line.t}); }catch(e){} }
  if(c.property==='direct'&&out.some(r=>r.v===true)) return null;   /* верно лишь там, где отрезок виден без искажения, — «да» без оговорки сбивает */
  if(!out.length||out.some(r=>r.v!==out[0].v)) return null; return made(out[0].v,out[0].text,c.negated); }

/* ② названный моделью факт: в одной части фразы и предмет, и свойство; проекция та же */
function byFact(c,facts){ const p=PROPS[c.property]; if(c.property==='direct'||c.quantity||!c.subject||p.shape&&BODY.concat('plane','parallel','cut','curve').indexOf(c.subject)<0) return null;
  const projs=q=>[/(^| )план(а|е|у|ом)?( |$)/.test(q)&&'π₁', /(^| )фасад(а|е|у|ом)?( |$)/.test(q)&&'π₂'].filter(Boolean);
  const has=(cl,term)=>{ if(SUBJ[term]) return MEAN.subjects(MEAN.norm(cl)).indexOf(term)>=0; return new RegExp('(?<![A-Za-z])'+term+(/[′″]$/.test(term)?'':'(?![a-z])')).test(cl); };
  for(const f of facts){ if(f.err||f.term||f.cond) continue; const whole=projs(MEAN.norm(f.t));
    for(const cl of f.t.split(/[,;.!?:]\s+| а | но /)){ const q0=MEAN.norm(cl), q=p.shape?unline(q0):q0, here=projs(q), pj=here.length?here:whole; if(!has(cl,c.subject)||c.object&&!has(cl,c.object)) continue;
      if(!(p.rel?p.cue.test(cl.toLowerCase()):p.cue.test(q))||p.anti.test(q)||/(^| )(не|нет|нельзя|без)( |$)/.test(q)) continue;
      if(c.projection?pj.length!==1||pj[0]!==c.projection:pj.length>0) continue;
      if(p.reason.test(f.t)) return made(true,F.dot(f.t),c.negated); } }
  return null; }

/* в тексте есть хотя бы один из названных фактов: половина его слов или четыре */
const stems=t=>new Set((String(t).toLowerCase().replace(/ё/g,'е').match(/[а-я]{4,}|[a-z][₀-₉]*[′″]?/g)||[]).map(w=>/^[a-z]/.test(w)?w:w.slice(0,5)));
const quotes=(text,f)=>{ const a=stems(text), b=[...stems(f.t)], n=b.filter(w=>a.has(w)).length; return b.length>0&&(n>=4||n>=2&&n>=b.length*0.5||b.length===1&&n===1); };

const VERDICT=/^[^а-яёa-z0-9]*(да|нет|верно|неверно|правильно|неправильно|точно|именно|конечно|ага|угу|так и есть|вс[её] (так|верно|правильно)|ты прав\S*|совершенно)(?![а-яё])/i, AFFIRM=/(вс[её] (верно|правильно)|ты прав|так и (делают|надо)|именно так)/i, YNLEAD=/^[^а-яёa-z0-9]*(можно|нельзя|надо|нужно|не надо|не нужно)(?![а-яё])/i;
const REPORT=/(^| )(я )?(взял\S*|провел\S*|отложил\S*|соединил\S*|построил\S*|поставил\S*|снял\S*|обвел\S*|сделал\S*|получил\S*|начертил\S*|отметил\S*|перенес\S*|беру|берем|веду|провожу|откладываю|соединяю|строю|режу|режем)( |$)/;

/* страж лестницы и ответа задачи — тот же, что у всех ответов */
function safe(t,C,k,mode){ const g=M.guard(t,C,k,{steps:[{j:k, when:'now', rung:3, why:[t]}], concept:null},mode==='watch'?'watch':'try');
  return !g.leaks.length&&g.text.replace(/\s+/g,'')===t.replace(/\s+/g,'')&&!F.of(C).hot(t.replace(/(?<!\d)(90|180)\s?(°|градус\S*)/g,'')); }

/* decide(x — JSON модели, r — прошедший check(), B.facts, …) → {ok, kind, v, text, why} */
function decide(x,r,B,C,k,text,mode){ const bad=why=>({ok:false, kind:r.kind, why, raw:r.text}), fresh=x.claim!=null||x.facts!=null;
  const nums=x.facts==null?[]:Array.isArray(x.facts)?x.facts:[x.facts], cited=[];
  for(const n of nums){ const f=B.facts.find(z=>z.n===+n); if(!f) return bad('нет такого факта'); if(f.future) return bad('факт из будущего шага'); cited.push(f); }
  const c=clean(x.claim), S=said(text), claims=S.yn||REPORT.test(S.q);
  const verdictish=r.kind==='yes'||r.kind==='no'||VERDICT.test(x.text)||AFFIRM.test(x.text)||S.yn&&YNLEAD.test(x.text);
  if(!verdictish&&!(claims&&c.property&&(r.kind==='answer'||r.kind==='cant'))){
    if((r.kind==='refuse'||r.kind==='off')||!fresh) return r;
    if(r.kind==='answer'&&!cited.some(f=>quotes(r.text,f))) return bad('в ответе нет названного факта'); return r; }
  const way=claims&&c.property&&faithful(c,S,C,k)?stance(c,S):null;
  if(way){ let y=byCode(c,C,k), why='код', by=byCode;
    if(!y){ const z=byFact(c,cited); if(z&&(r.kind==='yes'&&z.v===true||r.kind==='no'&&z.v===false)){ y=z; why='факт'; by=d=>byFact(d,cited); } }
    if(y&&way==='direct'&&safe(y.text,C,k,mode)) return {ok:true, kind:y.v?'yes':'no', v:y.v, text:y.text, why};
    /* условный ответ хода не засчитывает: v нет */
    if(y&&way==='if'){ const base=c.negated?by(Object.assign({},c,{negated:false}),C,k):y, t=base&&hedged(c,base); if(t&&safe(t,C,k,mode)) return {ok:true, kind:'cant', v:null, text:t, why:'условно: '+why}; } }
  /* ③ без вердикта: по существу и как проверить */
  const FX=F.of(C), st=FX.steps[k], f=cited.find(z=>!z.term&&!z.cond&&!z.future), chk=st.chk.concat(st.goal).find(s=>!FX.hot(s)&&(!f||s!==f.t));
  const parts=['Наверняка «да» или «нет» тут не скажу.']; if(f) parts.push((f.err?'Где тут ошибаются: ':'По существу: ')+F.dot(f.t)); if(chk) parts.push('Проверь на своём чертеже: '+F.dot(chk));
  const t=parts.join(' '); if(parts.length<2||!safe(t,C,k,mode)) return bad('нечем ответить без вердикта'); return {ok:true, kind:'cant', v:null, text:t, why:'без вердикта'}; }

module.exports={decide, stance, groups, clean, faithful, byCode, byFact, said, SUBJ, PROPS};
