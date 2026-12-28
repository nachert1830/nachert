/* Рассказ студента о своих действиях («провёл …, потом отложил …, верно?»): реплика режется на действия, каждое — набор понятий
   (что, отношение, к чему, вид, откуда берут), и сверяется с правилом шага. Правило срабатывает, только когда опознано КАЖДОЕ слово
   действия; иначе «по словам не скажу». Лучше промолчать, чем соврать «верно» или «неверно».
   match(text, C, k) → {v: true | false | null, text, parts} | null (не рассказ или сказать нечего — ответ прежний) */
'use strict';
const YN=require('./yn');

/* ── понятия: порядок важен — длинное раньше короткого ── */
const LEX=[
  ['', /(?:а )?не на проекци\S*/g],
  ['proj2nd', /(?:втор\S+|друг\S+) проекци\S*|длин\S+ проекци\S*/g],
  ['dz', /разност\S* (?:по )?(?:высот\S*|z)(?: концов| точек)?|разниц\S* (?:по )?высот\S*|δ ?z|дельт\S* z/g],
  ['dy', /разност\S* (?:по )?(?:глубин\S*|y)(?: концов| точек)?|разниц\S* (?:по )?глубин\S*|δ ?y|дельт\S* y/g],
  ['vl', /(?:на |для )?вид\S* слева/g],
  ['from1', /(?:с|со|из) (?:плана|горизонтальной(?: проекции)?|вида сверху|п1|π1)/g],
  ['from2', /(?:с|со|из) (?:фасада|фронтальной(?: проекции)?|фасадной(?: проекции)?|главного(?: вида)?|вида спереди|п2|π2)/g],
  ['right', /справа от (?:главного(?: вида)?|фасада)/g], ['left', /слева от (?:главного(?: вида)?|фасада)/g],
  ['below', /под (?:главным(?: видом)?|фасадом)/g], ['above', /над (?:главным(?: видом)?|фасадом)/g],
  ['v1', /на (?:плане|горизонтальной проекции|виде сверху|п1|π1)/g],
  ['v2', /на (?:фасаде|фронтальной проекции|фасадной проекции|главном(?: виде)?|виде спереди|п2|π2)/g],
  ['v4', /на (?:новом виде|п4|π4)/g], ['v5', /на (?:п5|π5)/g],
  ['lch', /горизонтальн\S+ лини\S+ связи/g], ['lcv', /вертикальн\S+ лини\S+ связи/g], ['link', /лини\S+ связи/g],
  ['horp', /горизонтальн\S+ (?:секущ\S+ )?плоскост\S*(?: уровня)?/g],
  ['frp', /(?:фронтальн(?!о)\S+|фасадн\S+) (?:секущ\S+ )?плоскост\S*(?: уровня)?/g],
  ['fproj', /фронтально[- ]?проецирующ\S+(?: плоскост\S*)?/g],
  ['hline', /горизонтальн\S+ прям\S+|горизонталь(?!н)\S*/g],
  ['horizontal', /горизонтальн\S+/g],
  ['nat', /(?:в )?натуральн\S+(?: величин\S*| длин\S*)?|истинн\S+(?: величин\S*| длин\S*)|в натуру|без искажени\S*/g],
  ['hyp', /гипотенуз\S*/g], ['leg', /катет\S*/g],
  ['perp', /перпендикуляр\S*|перпендик\S*|под прям\S+(?: угл\S*)?|под (?:углом )?90(?: градус\S*)?|прям\S+ угл\S*|⟂/g],
  ['deg30', /под (?:углом )?30(?: градус\S*)?/g], ['deg60', /под (?:углом )?60(?: градус\S*)?/g],
  ['par', /паралл?ельн\S*|∥|вдоль/g],
  ['parallel', /параллел(?:ь|и|ью|ей)(?![а-я])/g], ['t', /касательн\S+(?! плоскост)/g],
  ['mid', /середин\S+/g], ['half', /половин\S+/g], ['bothsides', /в (?:обе|разные) стороны|по обе стороны/g],
  ['rmin', /r ?min(?![a-z])|минимальн\S+ (?:радиус\S*|сфер\S*)/g], ['rmax', /r ?max(?![a-z])|максимальн\S+ (?:радиус\S*|сфер\S*)/g],
  ['big', /(?:наи)?больш(?:ий|ую|ой|его|им|ая|ие|их)(?![а-я])/g], ['small', /(?:наи)?меньш(?:ий|ую|ой|его|им|ая|ие|их)(?![а-я])/g],
  ['far', /(?:сам\S+ )?(?:дальн\S+|далек\S+)/g], ['near', /(?:сам\S+ )?(?:ближайш\S+|ближн\S+)/g],
  ['smooth', /плавн\S+(?: крив\S+| лини\S+)?|по лекалу|лекалом/g], ['broken', /ломан\S+(?: лини\S+)?/g],
  ['rul', /по линейке|линейкой/g], ['compass', /циркулем|по циркулю/g], ['eye', /на глаз/g],
  ['hatchv', /(?:за)?штрихов(?:ал\S*|ываю|ываем)|заштрихов\S+|штриховк\S*|штрихую/g],
  ['dashdot', /штрих ?пунктирн\S+/g], ['dash', /штрихов(?!к)\S+|штрихом|пунктирн?\S+/g], ['solid', /сплошн\S+(?: основн\S+)?(?: лини\S+)?/g],
  ['hid', /невидим\S+(?: участ\S+| част\S+| лини\S+)?|закрыт\S+(?: телом)?(?: участ\S+| част\S+)?/g], ['vis', /видим\S+(?: участ\S+| част\S+| лини\S+)?/g],
  ['material', /(?:там )?где (?:секущ\S+ )?плоскост\S+ (?:прошл\S+|проход\S+|реж\S+) (?:по )?материал\S*|по материалу|металл\S*/g],
  ['outline', /очерк\S*(?: сфер\S*| конуса| тора| цилиндра)?/g],
  ['toaxis', /от (?:своей )?оси(?: симметрии)?(?![ а-я]*[x0-9])|расстояни\S+ от оси(?![ ]*x)/g],
  ['to14', /(?:до|от) (?:оси )?x14/g], ['tox', /(?:до|от) (?:оси )?x(?![0-9a-z])/g],
  ['dist', /расстояни\S+/g], ['height', /высот\S*/g], ['depth', /глубин\S+/g],
  ['rad', /радиус\S*/g], ['cen', /центр\S*/g], ['circ', /окружност\S+|круг(?:а|у|ом|и|ов)?(?![а-я])/g],
  ['cross', /пересека\S+|пересек\S+|пересечени\S+|встречает\S+/g],
  ['gen', /образующ\S+/g], ['apex', /вершин\S+/g], ['base', /основани\S+/g], ['sphere', /сфер\S*/g],
  ['chord', /отрезк\S*(?:[- ]окружност\S+)?|отрезок(?:[- ]окружност\S+)?/g],
  ['plane', /плоскост\S+/g], ['tri', /треугольник\S*/g], ['axis', /(?<![а-я])(?:ось|оси|осью)(?![а-я])/g],
  ['torus', /(?<![а-я])тор(?:а|у|ом|е)?(?![а-я])/g], ['curve', /крив\S+/g], ['hole', /отверсти\S+/g],
  ['n', /нормал(?:ь|и|ью)(?![а-я])/g],
  ['neg', /(?<![а-я])(?:не|нет|нельзя|без|вместо)(?![а-я])/g],
];
/* слова без своего смысла: что и куда — уже в понятиях */
const FILL=new Set(('второй точками я мы он она оно они у меня мне мой моя мои свой свою своей его ее их им ему ней них нее него нем сам сама само а и но да же вот ну то это этот эту эти этой этом тут там здесь потом затем дальше далее теперь сначала после этого чего первое второе третье во-первых во-вторых в во на по из с со к ко от до за у о об для через между при как так уже еще тоже также только всего все всю весь где что чтобы когда тогда вверх вниз вправо влево '+
  'взял взяла взяли беру берем провел провела провели провожу проводим отложил отложила отложили откладываю откладываем откладывал откладывала отмерил отмерила соединил соединила соединяю соединяем выбрал выбрала выбираю нашел нашла нашли нахожу построил построила построили строю опустил опустила опускаю отметил отметила отмечаю разделил разделила измерил измерила снял сняла снимаю начертил начертила черчу получил получила засек засекла засекаю восстановил восстановила восстанавливаю повернул повернула перенес перенесла переношу сделал сделала делал делаю веду вел поднял подняла обвел обвела подписал подписала нарисовал нарисовала решил решила задал задала продлил продлила определил определила '+
  'прямую прямая прямой линию линия линии лини точку точка точки точек точках проекцию проекция проекции проекций проекциях вид вида виде чертеже листе конец концу конца вспомогательную вспомогательные катета радиусом длину длиной длина обе обеих обоих обеими оба две два двух пару ними другой другую один одну одной каждой каждую заданную заданной мм миллиметров равно равен равна равный называется будет это значит есть получается получились получилась получил лежат лежит прохожу проходит идет коснулись пересеклись совпадает совпала совпали прямо сразу лучи луч нас нам зрителя зрителю как уровня участки участок участках части часть стороны сторону сторон по-прежнему соответственно назвал назвала обозначил обозначила').split(' '));
const TAIL=/[\s,;—–-]*(?<![а-яё])(?:(?:это |все |всё |я |так )?(?:верно|правильно|правильный|так|ок|ok|норм|нормально|да|пойд[её]т|сойд[её]т|годится|подойд[её]т|засчитают)|(?:все )?так ведь|не так ли|ведь так|да ведь)\s*(?:ли)?\s*[?.!)]*\s*$/i;
const NOTTALE=/(?:^|[.,;?!]\s*)(?:а |и |но )?(?:как(?![а-яё-])|какой|какая|какое|какую|какие)|(?<![а-яё])(?:почему|зачем|сколько|чему|а если|что если|что будет|можно(?: ли)?|нужно ли|надо ли|объясни|подскажи|покажи|получилось|получается|вышло|вышла|выходит|не выходит|не сходится|правильно,? что|верно,? что|что такое)(?![а-яё])/i;
const VERB=/(?<![а-яё])(?:взял|взяла|беру|провел|провела|провожу|отложил|отложила|откладыва\S+|отмерил\S*|соединил\S*|соединяю|выбрал\S*|нашел|нашла|нахожу|построил\S*|строю|опустил\S*|отметил\S*|разделил\S*|измерил\S*|снял\S*|снимаю|начертил\S*|черчу|получил\S*|засек\S*|восстановил\S*|повернул\S*|перенес\S*|сделал\S*|веду|поднял\S*|обвел\S*|заштрихова\S+|штрихую|решил\S*|задал\S*|продлил\S*|определил\S*|катет\S*|подписал\S*|брал\S*)(?![а-яё])/i;

/* любой глагол прошедшего времени («раскрасил», «придумала») — тоже рассказ, если в реплике два куска и есть отношение */
const PAST=/(?<![а-яё])[а-яё]{3,}(?:ил|ал|ял|ел|ул)а?(?:сь|ся)?(?![а-яё])/i;
const sortL=s=>(s.match(/[a-z][0-9]?/g)||[]).sort().join('');
const HOMO={'А':'A','В':'B','С':'C','Е':'E','К':'K','М':'M','Н':'N','О':'O','Р':'P','Т':'T','Х':'X'};
function prepare(src){ return String(src||'').replace(/[′ʹ’`´]/g,"'").replace(/[″"“”]/g,"''").replace(/‴/g,"'''").replace(/[₀-₉]/g,c=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(c))
  .replace(/[АВСЕКМНОРТХ](?=['0-9]|[A-Z])/g,c=>HOMO[c]).replace(/(?<=[A-Z])[АВСЕКМНОРТХ](?![а-яё])/g,c=>HOMO[c]).replace(/ё/g,'е').replace(/Ё/g,'Е'); }

const LINK=/^(к|ко|с|со|на|из|прямой|прямую|линии|линию|проекции|отрезку|его|ее|их)$/;
/* одно действие → {tags:Set, unk:[слова]} */
function frame(src){ let s=' '+prepare(src)+' '; const seq=[]; const put=t=>{ seq.push(t); return ' §'+(seq.length-1)+' '; };
  s=s.replace(/(?<![а-яА-Я])[хХ](?=(?:14|45)?(?![а-яА-Я]))/g,'x').replace(/(?<![а-яА-Я])(?:до|от) (?:оси )?x ?14(?![0-9])/g,()=>put(['to14'])).replace(/(?<![а-яА-Я])(?:ось|оси|осью) (?=x)/gi,'').replace(/(?<![A-Za-z])x ?(14|45)/gi,(m,n)=>put(['x'+n]));
  s=s.replace(/(?<![A-Za-z])R ?min(?![a-z])/gi,' rmin ').replace(/(?<![A-Za-z])R ?max(?![a-z])/gi,' rmax ').replace(/(?<![A-Za-z])R[0-9](?![0-9])/g,()=>put(['rn']));
  s=s.replace(/[Σ]('{0,2})/g,(m,p)=>put(['sigma'].concat(p?['v'+p.length]:[]))).replace(/(?<![а-яА-Я])[ГΓ]('{1,2})/g,()=>put(['gamma']));
  s=s.replace(/(?<![A-Za-z0-9])i([12])('{0,3})/g,(m,n,p)=>put(['i'+n].concat(p?['v'+p.length]:[])));
  /* отрезки и точки: A'K', AD, A4B4, S', O'' */
  s=s.replace(/(?<![A-Za-z])((?:[A-Z][0-9]?'{0,3}){1,4})(?![A-Za-z])/g,(m,g)=>{ const L=sortL(g.replace(/'/g,'').toLowerCase()), n=(g.match(/[A-Z]/g)||[]).length, v=[...new Set((g.match(/'+/g)||[]).map(p=>'v'+p.length))]; return put([(n>1?'seg:':'pt:')+L].concat(v)); });
  /* цифры-точки 1'', 2' */
  s=s.replace(/(?<![A-Za-z0-9.,])([0-9])('{1,3})/g,(m,d,p)=>put(['pt:'+d,'v'+p.length]));
  s=s.toLowerCase().replace(/(?<![a-z])([hfnt])(?![a-z0-9])('{0,3})/g,(m,l,p)=>put([l].concat(p?['v'+p.length]:[]))).replace(/(?<![a-z])([ab])('{1,3})/g,(m,l,p)=>put(['l'+l,'v'+p.length]))
    .replace(/(?<![a-z])([ab])(?![a-z0-9'])/g,(m,l)=>put(['l'+l]));
  s=s.replace(/горизонталь(?!н)\S*(?= *§)/g,' ').replace(/фронталь(?!н)\S*(?= *§)/g,' ').replace(/фронтал(?:ь|и|ью)(?![а-я])/g,()=>put(['f']));
  for(const [t,re] of LEX) s=s.replace(re,()=>t?put([t]):' ');
  s=s.replace(/(?<![a-z0-9])x(?![a-z0-9])/g,()=>put(['x'])).replace(/(?<![§a-zа-я0-9.,])([0-9]{2,3})(?![0-9])/g,(m,n)=>put(['num:'+n]));
  const words=s.split(/[\s,.;:!?()«»—–=-]+/).filter(Boolean), unk=words.filter(w=>!/^§\d+$/.test(w)&&!FILL.has(w));
  /* отношение: к чему — предмет сразу после него (между ними только связки и точки: «перпендикуляром из A' на h'») */
  const flat=[]; let rel=null; const OBJ=/^(h|f|n|t|la|lb|x|x14|x45|i1|i2|gen|torus|chord|rad|seg:.*)$/;
  for(const w of words){ const m=/^§(\d+)$/.exec(w); if(!m){ if(!LINK.test(w)) rel=null; continue; } const g=seq[+m[1]], head=g[0];
    if(head==='perp'||head==='par') rel=head; else if(rel&&OBJ.test(head)){ flat.push('to:'+head,...g.slice(1)); rel=null; continue; } else if(rel&&!/^(pt:|v\d)/.test(head)) rel=null; flat.push(...g); }
  const T=new Set(flat); if(T.has('horizontal')){ T.delete('horizontal'); T.add('hline'); }
  return {tags:T, unk}; }

/* ── куски реплики ── */
const HARD=/[.;!?:]+(?![0-9])|,|(?<![а-яё])(?:потом|затем|дальше|далее|после этого|после чего|во-первых|во-вторых|в-третьих|первое|второе|третье)(?![а-яё])/i;
const RELRE=/перпенд|параллел|под прям|под 90/i;
const acts=s=>VERB.test(s)||RELRE.test(s);
function split(text){ const raw=[];
  for(const p of prepare(text).split(HARD)){ const bits=p.split(/(\s+(?:и|а|но)\s+)/); let cur=bits[0];
    for(let i=1;i<bits.length;i+=2){ const next=bits[i+1]; if(acts(cur)&&acts(next)){ raw.push(cur); cur=next; } else cur+=bits[i]+next; } raw.push(cur); }
  const out=[];
  for(let p of raw){ p=p.replace(/^[\s,—–-]*(?:(?:а|и|но)\s+)+/i,'').trim(); if(!p||/^(?:а|и|но)$/i.test(p)) continue;
    const F=frame(p), T=[...F.tags], bare=!F.unk.length&&(T.every(t=>/^(pt:|seg:|v[0-9]|rmin|rmax)/.test(t))&&(!VERB.test(p)||/(?<![а-яё])(получил|назвал|обозначил|подписал)/i.test(p))
      ||T.includes('nat')&&T.every(t=>/^(nat|v[0-9])$/.test(t)));
    if(bare&&out.length) out[out.length-1]+=', '+p; else out.push(p); }
  return out; }

/* ── правила ──
   R(где, что обязано быть, что может быть, [что говорить]) ; где: '*' | {тип РК3: [шаги]} | /заголовок шага/ .
   why пустой — действие верно; непустой — ошибка (почему и как исправить). */
const R=(at,need,opt,why,fix)=>({at, need:need.split(' ').filter(Boolean).map(x=>x.split('|')), opt:(opt||'').split(' ').filter(Boolean), why, fix});
const fits=(rule,T)=>{ const used=new Set(); for(const alt of rule.need){ let hit=false; for(const a of alt) if(T.has(a)){ used.add(a); hit=true; } if(!hit) return false; }
  return [...T].every(t=>used.has(t)||rule.opt.includes(t)||rule.opt.includes(t.replace(/:.*/,':*'))); };

const SMOOTH='точки кривой соединяют плавной лекальной линией по порядку, ломаной получится не та линия';
const VISW='видимые участки обводят сплошной основной, невидимые — штриховой';
const DIST='на проекции отрезок искажён, поэтому натуральную длину на ней не откладывают';

/* h ⟂ X виден на плане, f ⟂ X — на фасаде; нормаль: n′ ⟂ h′ (и t′), n″ ⟂ f″ */
function perpRules(at,refs,pts){ const out=[], P=pts.map(p=>'pt:'+p).join(' '), sides=[['h','v1','v2','плане','горизонталью','фасаде'],['f','v2','v1','фасаде','фронталью','плане']];
  for(const [l,ok,no,where,name,other] of sides) for(const X of refs){ const to='to:'+X;
    out.push(R(at,l+' perp '+to,ok+' n plane '+P));
    out.push(R(at,l+' perp '+to+' '+no,ok+' n plane '+P,'прямой угол с '+name+' виден только на '+where+', на '+other+' он искажён',l+(ok==='v1'?'′':'″')+' проводи под прямым углом на '+where));
    out.push(R(at,l+' par '+to,'v1 v2 n plane '+P,'нужен прямой угол, а не параллельность','проведи перпендикулярно')); }
  return out; }
function normalRules(at,pts){ const out=[], P=pts.map(p=>'pt:'+p).join(' ');
  for(const [l,ok,no,where,other] of [['h','v1','v2','плане','фасаде'],['f','v2','v1','фасаде','плане']]){
    out.push(R(at,'perp to:'+l,ok+' n plane '+P)); out.push(R(at,'perp to:'+l+' '+no,ok+' n plane '+P,'на '+other+' прямой угол с '+(l==='h'?'горизонталью':'фронталью')+' искажён, он виден только на '+where,(l==='h'?'на фасаде прямой угол берут с фронталью: n″ ⟂ f″':'на плане прямой угол берут с горизонталью: n′ ⟂ h′')));
    out.push(R(at,'par to:'+l,'v1 v2 n plane '+P,'нормаль идёт под прямым углом к плоскости, а не вдоль её линии','проведи перпендикулярно')); }
  out.push(R(at,'n perp to:h to:f','plane '+P)); return out; }
/* прямые уровня: верно всегда */
const LEVEL=[R('*','h par to:x v2','v1 pt:*'), R('*','f par to:x v1','v2 pt:*'),
  R('*','h par to:x v1','pt:*','на плане горизонталь идёт под углом к оси, параллельна оси x она на фасаде','h″ ∥ x, а h′ строят по точкам плоскости или под нужным углом'),
  R('*','f par to:x v2','pt:*','на фасаде фронталь идёт под углом к оси, параллельна оси x она на плане','f′ ∥ x, а f″ строят по точкам плоскости или под нужным углом'),
  R('*','h f par to:x','pt:*')];
const CURVE=at=>[R(at,'smooth','pt:* v1 v2 cross'), R(at,'broken','pt:* v1 v2 rul','' +SMOOTH,'обведи по лекалу'), R(at,'rul','pt:* v1 v2 chord',SMOOTH,'обведи по лекалу'),
  R(at,'vis solid','v1 v2 smooth'), R(at,'hid dash','v1 v2 smooth'), R(at,'vis dash','v1 v2',VISW,'видимое — сплошной'), R(at,'hid solid','v1 v2',VISW,'невидимое — штриховой')];

/* прямоугольный треугольник: катет-проекция на одном виде, второй — разность координат с другого */
function legs(at,seg){ const out=[], base=seg.map(s=>'seg:'+s), P='pt:* leg hyp nat tri perp '+base.map(s=>'to:'+s+' '+s).join(' ')+' from1 from2 dist height depth';
  for(const [v,d,bad,why] of [['v1','dz','dy','при катете на плане второй катет — разность высот Δz, снятая с фасада'],['v2','dy','dz','при катете на фасаде второй катет — разность глубин Δy, снятая с плана']]){
    out.push(R(at,v+' '+d,P)); out.push(R(at,v+' '+bad,P,why,'возьми '+(d==='dz'?'Δz':'Δy')));
    out.push(R(at,v+' proj2nd',P+' n','второй катет — разность координат концов, а не другая проекция отрезка',why.replace(/^.*второй катет — /,'второй катет — '))); }
  out.push(R(at,'dz|dy par','v1 v2 leg '+base.map(s=>s+' to:'+s).join(' ')+' pt:*','второй катет откладывают под прямым углом к первому, а не вдоль него','восстанови перпендикуляр'));
  out.push(R(at,'hyp nat','leg tri pt:* '+base.join(' ')), R(at,'hyp '+base.join('|'),'leg tri pt:* v1 v2'), R(at,'tri '+base.join('|'),'pt:* v1 v2'),
    R(at,'leg '+base.join('|'),'pt:* v1 v2'), R(at,'perp '+base.map(s=>'to:'+s).join('|'),'leg pt:* v1 v2 tri')); return out; }
/* заданную длину откладывают только без искажения */
function lay(at,num,line){ const n='num:'+num, P='pt:* n chord '+line;
  return [R(at,n+' hyp|nat',P+' v1 v2 rul compass tri'),
    R(at,n+' v1|v2',P+' rul compass',DIST,'отложи '+num+' мм на натуральной величине отрезка (гипотенузе треугольника), потом перенеси на проекции'),
    R(at,n+' n rul',P+' v1 v2 compass',DIST,'отложи '+num+' мм на натуральной величине отрезка, потом перенеси на проекции')]; }

/* ── по задачам ── */
const titles=C=>C.q.steps.map(s=>s.title||s.t||'');
const how=(C,j)=>{ const x=C.q.steps[j].x||{}; return [].concat(C.q.steps[j].t,x.how||[]).join(' '); };
function rk3(C){ const t=C.q.type, A=[];
  if(t==='perp'||t==='fig'||t==='apex'){ const ref=t==='apex'?'lb':'la', P=t==='apex'?'k':'a', foot=t==='perp'?'d':t==='fig'?'m':'a', s=sortL(P+foot), at=k=>({[t]:k});
    A.push(...perpRules(at([0]),[ref],[P]), R(at([0]),'h|f','pt:'+P+' plane n'),
      ...(ref==='lb'?[R(at([0]),'h|f perp to:la','v1 v2 pt:k h f','плоскость ставят под прямым углом к прямой b, на которой лежит сторона BC, а не к a','проводи h′ и f″ под прямым углом к b')]:[]), R(at([1]),'sigma|plane v2 la','chord cross pt:* f h'+(ref==='lb'?' lb':'')), R(at([1]),'sigma|plane la','cross pt:1 pt:2 v1 v2 h f link lcv'),
      R(at([2]),'seg:12 pt:'+foot,'v1 v2 la cross link lcv'), R(at([2]),'pt:'+foot+' la','v1 v2 seg:12 seg:'+s+' link lcv pt:'+P),
      R(at([2]),'pt:'+foot+' h','v2 seg:12 link lcv','точку '+foot.toUpperCase()+'″ берут на проекции самой прямой, а не на горизонтали','подними линию связи до a″'),
      ...legs(at([3]),[s]));
    if(t==='apex') A.push(R(at([4]),'deg30','perp seg:* pt:* to:seg:* leg'), R(at([4]),'deg60','perp seg:* pt:* to:seg:* leg','углы треугольника по 60°, а от высоты лучи идут под половинным углом','лучи из A₀ — под 30° к A₀K₀')); }
  if(t==='tsph'||t==='ttor'){ const n=t==='tsph'?[2]:[3], par={[t]:[0]};
    A.push(...perpRules({[t]:n},['n'],['a']), R({[t]:n},'n perp to:h v1','plane'), R({[t]:n},'n perp to:f v2','plane'));
    A.push(R(par,'pt:a v2 hline|par|parallel','chord outline circ plane to:x hline'), R(par,'rad toaxis outline','v2 compass pt:* circ'), R(par,'rad from2','outline toaxis compass dist circ'),
      R(par,'circ rad v1','pt:* compass link'), R(par,'circ pt:o v1','rad compass'), R(par,'circ pt:c v1','rad compass'), R(par,'near','pt:a v1 link lcv'), R(par,'far','pt:a v1 link lcv','точка A видимая, значит берут ближнюю к зрителю','из двух точек на окружности возьми ближнюю'),
      R(par,'rad v1 cen pt:a','dist circ pt:o','радиус параллели — от оси до очерка на фасаде, а не от центра до A','сними его на π₂'));
    A.push(R({[t]:t==='tsph'?[1]:[2]},'pt:a','n v1 v2'));
    if(t==='tsph') A.push(R({tsph:[1]},'seg:ao','pt:* v1 v2 n'), R({tsph:[1]},'pt:o pt:a','v1 v2 n')); else A.push(R({ttor:[2]},'seg:as','pt:* v1 v2 n'), R({ttor:[2]},'pt:s pt:a','v1 v2 n')); }
  if(t==='tcone'){ const g={tcone:[1]}, hf={tcone:[2]};
    A.push(R(g,'gen|seg:as base','pt:a pt:b pt:s v1 v2 circ'), R(g,'t perp to:seg:bo','v1 pt:b'), R(g,'t par to:seg:bo','v1 pt:b','касательная к окружности идёт под прямым углом к радиусу, а не вдоль него','t′ ⟂ O′B′'),
      R(hf,'h par to:t','v1 pt:a'), R(hf,'h perp to:t','v1 v2 pt:a','горизонталь плоскости идёт параллельно касательной t, а не под прямым углом','h′ ∥ t′'),
      ...normalRules({tcone:[3]},['a'])); }
  if(t==='csph'){ A.push(R({csph:[2]},'perp to:gen','pt:o v2 rad gen'), R({csph:[2]},'big rmin','rad sphere pt:o'), R({csph:[2]},'big rad','sphere rmin'),
      R({csph:[2]},'small rmin','rad sphere pt:o','Rmin — больший из двух перпендикуляров: меньшая сфера не пересекает одну из поверхностей','бери больший'),
      R({csph:[2]},'small rad','sphere perp to:gen','Rmin — больший из двух перпендикуляров: меньшая сфера не пересекает одну из поверхностей','бери больший'),
      R({csph:[3]},'far rmax','cross outline pt:o pt:2 v2 rad sphere'), R({csph:[3]},'near rmax','cross outline pt:o v2 rad sphere','Rmax проводят через самую дальнюю от O″ точку пересечения очерков, иначе часть линии потеряется','возьми дальнюю'),
      R({csph:[5]},'cross circ outline','rn pt:* v2'), R({csph:[5]},'chord perp to:i1','cross outline circ rn pt:* v2'), R({csph:[5]},'chord par to:i1','cross outline circ rn pt:* v2','окружности сечения лежат поперёк оси, и на фасаде это отрезки под прямым углом к ней','соедини отрезками ⟂ i₁″'),
      R({csph:[6]},'chord perp to:i2','cross outline circ rn pt:* v2'), R({csph:[6]},'chord par to:i2','cross outline circ rn pt:* v2','окружности сечения лежат поперёк оси','соедини отрезками ⟂ i₂″'),
      ...CURVE({csph:[10,12]})); }
  if(t==='esph'){ A.push(R({esph:[2]},'perp to:chord','pt:* v2 to:i2 i2 cen sphere'), R({esph:[2]},'perp i2','pt:* v2 to:chord chord axis cen sphere'), R({esph:[2]},'perp to:chord i2','pt:* v2 axis cen sphere'),
      R({esph:[2]},'perp torus axis','pt:* v2 to:chord chord cen sphere','центр сферы ищут на оси конуса i₂: только тогда сфера режет конус по окружности','веди перпендикуляр до i₂″'),
      R({esph:[3]},'sphere rad chord','pt:* compass v2 circ cen'), ...CURVE({esph:[9,10]})); }
  if(t==='pl'){ const why='оси обеих поверхностей вертикальны, по окружностям их режут горизонтальные плоскости уровня';
    A.push(R({pl:[0,2,7]},'horp','plane circ chord v2'), R({pl:[0,2,7]},'frp','plane circ chord v2',why,'бери горизонтальные плоскости'),
      R({pl:[3,4]},'rad toaxis outline','v2 gamma i1 i2 compass pt:*'), R({pl:[3,4]},'rad outline i2','v2 gamma torus compass to:i2'), R({pl:[3,4]},'rad outline i1','v2 gamma sphere compass'), R({pl:[3,4]},'circ i2 v1','rad compass'), R({pl:[3,4]},'circ i1 v1','rad compass'),
      R({pl:[5]},'cross circ','v1 pt:*'), R({pl:[6]},'link gamma','pt:* v1 lcv'), ...CURVE({pl:[8]})); }
  if(t==='lsurf'){ A.push(R({lsurf:[0]},'fproj la','pt:* v2 plane sigma chord'), R({lsurf:[0]},'la v2','chord sigma'), ...CURVE({lsurf:[2]}), R({lsurf:[3]},'cross la curve|chord','v1 v2 pt:* link lcv'),
      R({lsurf:[4]},'dash','seg:mn pt:* la v1 v2 cross'), R({lsurf:[4]},'solid','seg:mn pt:*','между точками входа и выхода прямая идёт внутри тела и не видна','этот участок — штрихом')); }
  return A; }

function dz1(C){ const A=[], n=titles(C), lv=(/столько же на π([₁₂])/.exec(how(C,0))||[])[1]; if(!lv) return A;
  const V=lv==='₁'?'v1':'v2', W=V==='v1'?'v2':'v1', on=V==='v1'?'плане':'фасаде', H=/^Высота AK/, N=/Натуральная величина высоты/, S=/Совмещение/, F=/Фигура в натуральную/, B=/Возвращаем/;
  A.push(R(/Смотрим на прямую/,'seg:mn nat '+V,'from1 from2'), R(/Смотрим на прямую/,'seg:mn nat '+W,'','на этой проекции MN искажена','MN видна в натуральную величину на '+on),
    R(H,'perp to:seg:mn '+V,'pt:a pt:k seg:ak'), R(H,'perp to:seg:mn '+W,'pt:a pt:k seg:ak','прямой угол с MN виден только там, где MN натуральна, — на '+on,'опусти перпендикуляр на '+on),
    ...legs(N,['ak']));
  A.push(R(S,'h|nat|hyp perp to:seg:mn','pt:a0 pt:k pt:a'), R(S,'seg:ak '+V+' perp','to:seg:mn pt:* to:seg:ak','от K откладывают натуральную высоту h, а не длину её проекции','возьми гипотенузу треугольника'));
  const num=v=>(new RegExp(v+'\\s*=\\s*(\\d+)').exec(C.q.cond)||[])[1], ab=num('AB'), bc=num('BC');
  if(ab) A.push(R(F,'num:'+ab+' pt:a0','pt:b pt:c seg:ab compass rad seg:mn'), R(F,'pt:b pt:a0 num:'+ab,'seg:ab compass rad'));
  if(bc) A.push(R(F,'num:'+bc+' pt:b','pt:c seg:bc seg:mn to:seg:mn '+V+' compass'), R(F,'num:'+bc+' pt:c','seg:bc seg:mn pt:b '+V+' compass'),
    R(F,'num:'+bc+' pt:b '+W,'pt:c seg:bc seg:mn compass',DIST,'откладывай по MN на '+on));
  A.push(R(F,'half '+W+' num:*','seg:* pt:* rul la',DIST,'половину стороны откладывай на '+on+', где MN натуральна'), R(B,'link|lcv','pt:* seg:mn v1 v2 to:seg:mn'));
  return A; }

function dz2(C){ const A=[], n=titles(C), H=C.q.cond, len=(/(?:высот[аы][^0-9]{0,20}|равна )(\d{2,3})\s*мм/.exec(H)||/(\d{2,3})\s*мм/.exec(H)||[])[1];
  const mu=/Плоскость μ/; if(n.some(t=>mu.test(t))){ const cube=/куб/i.test(C.site.title), ref=cube?'ak':'bc'; A.push(...perpRules(mu,['seg:'+ref],[cube?'a':'k']));
    if(!cube) A.push(R(/Середина K/,'mid seg:bc','pt:k v1 v2 chord'), R(/Середина K/,'pt:k mid seg:bc','v1 v2 chord')); }
  if(n.some(t=>/^Перпендикуляр n/.test(t))) A.push(...normalRules(/^Перпендикуляр n/,['a']));
  if(len){ const at=/^Отрезок AN/; A.push(...lay(at,len,'seg:ad seg:an to:n'), R(at,'pt:d','n v1 v2 seg:ad'), R(at,'seg:ad','pt:d pt:a n v1 v2')); }
  A.push(...legs(/Ребро куба/,['ab']), ...legs(/^Отрезок AN/,['ad']));
  return A; }

function dz3(C){ const A=[], n=titles(C), hm=/h = ([A-Z])([A-Z])/.exec(n[0]||''); const h=hm?sortL((hm[1]+hm[2]).toLowerCase()):null;
  const X=/Новая ось x₁₄/, NEW=/превращается в отрезок|Вершина S на новом/, X5=/Вторая ось/, P5=/Вид на π₅|Вторая ось/, ROT=/Центр и радиус/;
  A.push(R(/^Горизонталь h/,'h par to:x v2','pt:*'));
  if(h) for(const to of ['to:seg:'+h,'to:h']){ A.push(R(X,'x14 perp '+to,'v1'), R(X,'x14 perp '+to+' v2','','ось замены ставят под прямым углом к горизонтальной проекции горизонтали','x₁₄ ⟂ h′ на плане'), R(X,'x14 par '+to,'v1 v2','так ребро получится натуральным, а нужно превратить основание в отрезок','x₁₄ ⟂ h′')); }
  const Z='x14 to14 dist height pt:* num:* v4 seg:* x toaxis', why='на π₄ откладывают высоты точек, а их берут с фасада — расстояния от фронтальных проекций до оси x';
  for(const src of ['from2','v2']) A.push(R(NEW,src+' height|dist|tox|toaxis',Z+' tox from2 v2'));
  for(const src of ['from1','v1']) A.push(R(NEW,src+' height|dist|tox|toaxis',Z+' tox from1 v1',why,'сними высоты с фасада'));
  A.push(R(NEW,'to14|x14','pt:* num:* v4'));
  A.push(R(X5,'x45 perp to:seg:a4b4','x14'), R(X5,'x45 par to:seg:a4b4','x14','так ребро не станет точкой','x₄₅ ⟂ A₄B₄'));
  const D='x45 x14 dist to14 toaxis pt:* v5 seg:a4b4', w5='на π₅ берут расстояния точек до оси x₁₄ — они видны на плане';
  for(const src of ['from1','v1']) A.push(R(P5,src+' dist|to14',D+' from1 v1')); A.push(R(P5,'dist to14','x45 pt:* v5 v4'));
  for(const src of ['from2','v2']) A.push(R(P5,src+' dist|tox',D+' tox height from2 v2',w5,'сними их с плана до x₁₄'));
  const Rw='радиус вращения — натуральный отрезок, а на плане он искажён', Rf='построй его гипотенузой прямоугольного треугольника';
  A.push(R(ROT,'cen perp to:h|to:seg:'+h,'pt:* v1'), R(ROT,'rad nat|hyp|tri','pt:* hyp nat tri leg'), R(ROT,'rad from1','pt:* rul compass dist',Rw,Rf), R(ROT,'rad rul v1','pt:* dist',Rw,Rf), R(ROT,'rad from2','pt:* rul compass dist','на фасаде радиус тоже искажён: это натуральный отрезок',Rf));
  if(n.some(t=>/^Перпендикуляр n/.test(t))) A.push(...normalRules(/^Перпендикуляр n/,['s']));
  return A; }

function dz4(C){ const A=[], n=titles(C);
  C.q.steps.forEach((s,j)=>{ const m=/«(.+?)»/.exec(n[j]); if(!m) return; const txt=n.map((t,i)=>t.indexOf(m[0])>=0?how(C,i):'').join(' ');
    const k=[/y\s*=/.test(txt)&&'frp', /z\s*=/.test(txt)&&'horp', /Посредник \d \(R|сфер\S+-посредник/.test(txt)&&'sphere'].filter(Boolean); if(k.length!==1) return; const good=k[0], at={dng4:[j]}, name={frp:'фронтальные плоскости',horp:'горизонтальные плоскости',sphere:'сферы'}[good];
    const circles=good==='frp'&&/полуцилиндр/.test(m[1])&&/ось ⟂ π₂, центр/.test(C.q.cond+' '+how(C,0));
    const O='plane chord cross pt:* v1 v2'+(circles?' circ':'');
    A.push(R(at,good,O)); for(const bad of ['frp','horp','sphere']) if(bad!==good) A.push(R(at,bad,O+' circ cen','для этой пары посредник другой: '+name+' дают на обоих телах простые линии',(good==='sphere'?'бери сферы':'бери '+name)));
    A.push(R(at,'cross','circ pt:* v1 v2 curve')); if(circles) A.push(R(at,'circ','pt:* v1 v2'));
    A.push(...CURVE(at)); });
  return A; }

function dz5(C){ const A=[], n=titles(C), cone=/конус/i.test(C.site.title), cyl=/цилиндр/i.test(C.site.title);
  const I=/^Идея/, G=/^Образующие SP/, K=/^Точки пересечения K/, VZ=/^Видимость прямой/, T=/^Касательная t к основанию/, NN=/^Нормаль n/, TK=/^Образующая через K/;
  if(cone) A.push(R(I,'plane apex','pt:s pt:a pt:b seg:ab'), R(I,'plane pt:s seg:ab',''), R(G,'pt:s pt:p pt:q','v1 v2 apex'), R(G,'apex pt:p pt:q','v1 v2 pt:s'), R(TK,'gen pt:s','pt:k pt:t base v1 v2'));
  A.push(R(K,'seg:ab cross gen','pt:k1 pt:k2 v1 v2'), R(K,'pt:k1 pt:k2 seg:ab cross','v1 v2 gen'),
    R(VZ,'dash|hid','seg:12 pt:k1 pt:k2 seg:ab v1 v2 dash hid'), R(VZ,'solid','pt:k1 pt:k2 v1 v2 seg:ab','между точками входа и выхода прямая внутри тела и не видна','этот участок — штрихом'));
  const rad='касательная к окружности идёт под прямым углом к радиусу, а не вдоль него';
  A.push(R(T,'t perp to:seg:ot|to:rad|rad','v1 pt:t pt:o perp to:seg:ot'), R(T,'t par to:seg:ot','v1 pt:t',rad,'t′ ⟂ O′T′'), R(T,'t par rad','v1 pt:t',rad,'t′ ⟂ радиусу'));
  if(cone||cyl) A.push(...normalRules(NN,['k','k1']), R(NN,'n perp to:t v1','plane pt:*'), R(NN,'n perp to:t','plane'), R(NN,'n perp to:t v2','plane','на фасаде прямой угол нормали виден с фронталью, а не с касательной','n″ ⟂ f″'));
  return A; }

function ig(C){ const A=[], all='*', hw='высоту точки берут с главного вида по горизонтальной линии связи', dw='глубину берут с вида сверху — расстояние от оси симметрии';
  const P='pt:* vl link lch dist point';
  A.push(R(all,'height from2',P+' lch'), R(all,'height from1',P,hw,'перенеси высоту с главного вида'), R(all,'depth from1',P+' toaxis'), R(all,'depth from2',P+' toaxis',dw,'сними глубину на виде сверху'),
    R(all,'toaxis from1',P+' depth'), R(all,'toaxis from2',P+' depth',dw,'сними расстояние на виде сверху'), R(all,'height lch',P+' from2 v2'),
    R(all,'vl right',P+' axis dashdot'), R(all,'vl below',P+' axis','вид слева ставят справа от главного вида, на одной высоте с ним','перенеси его вправо'), R(all,'axis dashdot','vl right'), R(all,'axis solid','vl right','ось симметрии — штрихпунктирная','обведи её штрихпунктиром'),
    R(all,'hatchv material','v1 v2 vl'), R(all,'hatchv hole','v1 v2 vl','штрихуют только то, что секущая плоскость прошла по материалу; отверстие пустое','убери штриховку из отверстия'),
    R(all,'vis solid','v1 v2 vl'), R(all,'hid dash','v1 v2 vl'), R(all,'vis dash','v1 v2 vl',VISW,'видимое — сплошной'), R(all,'hid solid','v1 v2 vl',VISW,'невидимое — штриховой'));
  return A; }

function rules(C){ const s=C.site; if(!s) return LEVEL.concat(rk3(C));
  if(s.d==='ng1') return LEVEL.concat(dz1(C)); if(s.d==='ng2') return LEVEL.concat(dz2(C)); if(s.d==='ng3') return LEVEL.concat(dz3(C)); if(s.d==='ng4') return dz4(C); if(s.d==='ng5') return LEVEL.concat(dz5(C));
  if(/^ig[3-6]$/.test(s.d)) return ig(C); return []; }
/* на каких шагах этой задачи действует правило */
function stepsOf(at,C){ if(at==='*') return null; if(at instanceof RegExp) return titles(C).map((t,i)=>at.test(t)?i:-1).filter(i=>i>=0);
  if(at.dng4) return at.dng4; return at[C.q.type]||[]; }

/* одно действие → {v:'ok'|'bad'|'later'|'unk', why, fix} */
function judgeOne(fr,A,C,k){ if(fr.unk.length||!fr.tags.size) return {v:'unk'};
  const hit=[]; for(const r of A){ if(!fits(r,fr.tags)) continue; const J=stepsOf(r.at,C); if(J&&!J.length) continue; const tier=!J||J.includes(k)?0:J.some(j=>j<k)?1:2; hit.push({r,tier}); }
  if(!hit.length) return {v:'unk'};
  const tier=Math.min(...hit.map(h=>h.tier)), H=hit.filter(h=>h.tier===tier); if(tier===2) return {v:'later'};
  const bad=H.filter(h=>h.r.why), good=H.filter(h=>!h.r.why); if(bad.length&&good.length) return {v:'unk'};
  return bad.length?{v:'bad', why:bad[0].r.why, fix:bad[0].r.fix}:{v:'ok'}; }

const checkOf=(C,k)=>{ const x=C.q.steps[k].x||{}, s=String(x.chk||'')||((/Проверь себя:\s*([^]*)/.exec((x.how||[]).join(' '))||[])[1]||''); const one=s.replace(/<[^>]+>/g,'').split(/(?<=[.!?])\s+(?=[А-ЯA-Z])/)[0].trim(); return one||(C.site&&/^ig/.test(C.site.d)?'каждая точка — на одной высоте с главным видом, а расстояние от оси — как на виде сверху.':'сравни построение с текстом шага.'); };
const quote=s=>'«'+s.replace(/[\s,;:—–-]+$/,'').replace(/^[\s,;:—–-]+/,'')+'»';
const list=L=>L.map(quote).join(', ');
const cap=s=>/^[а-яё]/.test(s)?s[0].toUpperCase()+s.slice(1):s;

/* чего в рассказе не хватает: горизонталь есть, а фронтали нет (или наоборот) в плоскости-перпендикуляре */
function missing(all,A,C,k){ const need=A.some(r=>{ const J=stepsOf(r.at,C); return J&&J.includes(k)&&!r.why&&r.need.some(a=>a[0]==='h')&&r.need.some(a=>a[0]==='perp'); }); if(!need) return '';
  const h=all.has('h'), f=all.has('f'); return h&&!f?'Ещё нужна фронталь f — с ней прямой угол виден на фасаде.':f&&!h?'Ещё нужна горизонталь h — с ней прямой угол виден на плане.':''; }

function match(text,C,k){ const raw=String(text||''); if(!C||!C.q||!C.q.steps[k]) return null;
  const src=raw.replace(TAIL,'').trim(); if(!src||NOTTALE.test(src.toLowerCase().replace(/ё/g,'е'))||!VERB.test(src.toLowerCase().replace(/ё/g,'е'))&&(src.match(new RegExp(RELRE.source,'gi'))||[]).length<2&&!(RELRE.test(src)&&PAST.test(src.replace(/материал/gi,'')))) return null;
  const A=rules(C); if(!A.length) return null; const parts=split(src); if(!parts.length||parts.length>8) return null;
  const FR=parts.map(frame);
  /* «катет Δy, отложил … к A′K′»: вид, на котором строят треугольник, назван в соседнем куске */
  const base=new Set(); for(const fr of FR) if([...fr.tags].some(t=>/^to:seg:/.test(t)||t==='leg'||t==='perp')) for(const t of fr.tags) if(t==='v1'||t==='v2') base.add(t);
  if(base.size===1) for(const fr of FR) if((fr.tags.has('dz')||fr.tags.has('dy'))&&!fr.tags.has('v1')&&!fr.tags.has('v2')) fr.tags.add([...base][0]);
  const J=parts.map((p,i)=>{ const fr=FR[i]; return Object.assign({p, fr},judgeOne(fr,A,C,k)); });
  /* о чём правила молчат — готовому судье фактов (yn.js): только кусок с названным предметом, он опознаёт каждое слово сам */
  for(const x of J) if(x.v==='unk'&&parts.length>1&&[...x.fr.tags].some(t=>/^(to:|seg:|h$|f$|n$|t$|x14$|x45$|vl$|hatchv$|hid$|vis$|horp$|frp$|sphere$)/.test(t))){ const y=YN.judge(x.p,C,k); if(y){ x.v=y.v?'ok':'bad'; if(!y.v){ x.why='по шагу это не так'; x.fix=y.fact.t.replace(/[.\s]+$/,''); } } }
  const ok=J.filter(x=>x.v==='ok'), bad=J.filter(x=>x.v==='bad'), later=J.filter(x=>x.v==='later'), unk=J.filter(x=>x.v==='unk');
  if(!ok.length&&!bad.length&&!later.length) return null;
  /* n — действий с содержанием: «…, пойдёт?» — не второе действие */
  const out=(v,t)=>({v, text:t, n:J.filter(x=>x.fr.tags.size||x.fr.unk.length).length, parts:J.map(x=>x.v)});
  if(bad.length){ const b=bad[0], before=J.slice(0,J.indexOf(b)).filter(x=>x.v==='ok').map(x=>x.p);
    return out(false,'Нет, неверно: '+quote(b.p)+' — '+b.why+'. '+cap(b.fix)+'.'+(before.length?' До этого всё верно: '+list(before)+'.':'')); }
  if(later.length){ return out(null,(ok.length?'Верно: '+list(ok.map(x=>x.p))+'. А ':'')+(ok.length?quote(later[0].p):cap(quote(later[0].p)))+' — это уже из следующего шага, до него ещё дойдём.'); }
  const all=new Set(); J.forEach(x=>x.fr.tags.forEach(t=>all.add(t)));
  if(unk.length) return out(null,'Верно: '+list(ok.map(x=>x.p))+'. А вот про '+quote(unk[0].p)+' по словам не скажу — проверь так: '+checkOf(C,k));
  const miss=missing(all,A,C,k);
  if(miss) return out(null,'Верно: '+list(ok.map(x=>x.p))+'. '+miss);
  return out(true,'Да, всё верно. Проверь на чертеже: '+checkOf(C,k)); }

module.exports={match, split, frame, rules};
