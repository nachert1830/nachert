/* Сэндвич (S1, S3), запасной ВХОД без модели: правила + умный поиск M1 (через читатель T3: ask.read → SM.lookup) заполняют ту же анкету (sw/form.js).
   Видит только реплику, подписи чертежа задачи (ключи), словари TERMS / LEX и названия понятий графа знаний — ни полей шагов, ни ответа задачи.
   S3: части chk / err / goal / concept; «этот шаг» → k, «что дальше» → k + 1; «это» — указание, только когда за ним нет сказуемого
   («это прямые» — связка); подпись после «через / из / от / на …» — обстоятельство (arg), не подлежащее; «фронтальные проекции точек 3 и 4» → ″;
   «дай X в мм», «сколько будет», «что в ответе» — просьба ответа; кириллица в метках (АВ → AB). */
'use strict';
const PII=require('../../../pii');
const F=require('./form'), O=require('./objects'), CPTM=require('./concept');
let ASK_=null; const ASK=()=>ASK_||(ASK_=require('../index'));

/* просьба числа задачи сверх правил T3: «скажи длину AD», «какой y у A», «координаты M скажи», «скока мм BC», «просто цифры» */
const NUMW='(длин\\S*|координат\\S*|размер\\S*|радиус\\S*|сторон\\S*|расстояни\\S*|высот\\S*|интервал\\S*|основани\\S*|угол|угл\\S*|rmin|rmax|ветв\\S*|предел\\S*|y|z|у)';
const RX_NUM=new RegExp('(скажи|скажы|назови|дай|напиши|скинь|пришли|какой|какая|какое|каков\\S*|каких|чему\\s+равн\\S*)\\s+(\\S+\\s+){0,3}?'+NUMW+'(?![а-яa-z])'
  +'|(^|\\s)'+NUMW+'\\s+(\\S+\\s+){0,2}(скажи|дай|назови|напиши|скинь)'
  +'|(сколько|скока|скоко)\\s+(\\S+\\s+)?(мм|см|градус\\S*|ветв\\S*)|(просто|только)\\s+(цифр|числ)|что\\s+(\\S+\\s+)?в\\s+ответе|готов\\S*\\s+решени'
  /* S3: «дай AD в мм», «сколько будет BC», «какой R в ответе», «напиши ответ целиком» */
  +'|(дай|скажи|назови|напиши|скинь|пришли|сколько|скока|скоко|какой|какая|какое|чему)\\s+(\\S+\\s+){0,3}?(в\\s+)?(мм|миллиметр\\S*|см|градус\\S*)(?![а-я])'
  +'|(сколько|скока|скоко)\\s+(\\S+\\s+)?(будет|выходит|выйдет|получается|получится)|(^|\\s)в\\s+ответе|ответ\\S*\\s+(целиком|полностью|сразу)'
  +'|(напиши|дай|скажи|скинь|покажи|пришли)\\s+(мне\\s+)?(\\S+\\s+)?(ответ|решени)','i');
const RX_ARITH=/\d\s*[-+*/^×]\s*\d|\^\s*\d|интеграл|производн|уравнени/;
const RX_HOW=/(^|[^а-я])(как(?![а-я])(?!\s+(\S+\s+)?(пр[ао]вер|убедит))|каким\s+образом|откуда|где\s+(\S+\s+){0,3}(искать|найти|брать)|постро|пастро|провест|провед|провист|провод|найти|находить|строит|строят|строить|чертит|получит|отложит|откладыв|перенест|определит|соединит|обвест|выбрат|выбира|проверит|делать|сделать)/;
const RX_WHY=/(почему|пачему|почму|пчму|зачем|нафиг|нафига|нахрен|нахер|нахрена|нахуя|на\s+кой|(^|[^а-я])нах(?![а-я])|какого\s+(хрена|хера|черта|лешего)|для\s+чего|отчего|(^|[^а-я])ч[её]\s+(?!за|делать)(\S+\s+){0,3}?(тут|там|через|так|это)(?![а-я]))/;
const RX_WHAT=/(что|ч[её])\s+(это\s+)?(за|такое)(?![а-я])|это\s+что/;
/* «эта / эту / этот …» — указание на объект, но не «этот шаг», «эта задача»; «это» — только без сказуемого после («это прямые» — связка) */
const NOTOBJ='(?!\\s+(шаг|задач|способ|при[её]м|метод|вопрос|раз(?![а-я])|момент|случа|теорем|построени|этап))';
const RX_DEIX=new RegExp('(^|[^а-я])(эт(а|у|от|ой|ого|и|их|ом)|вот\\s+эт(а|у|от|ой|ого|и|их|ом))(?![а-я])'+NOTOBJ
  +'|(^|[^а-я])(вот\\s+)?это(?![а-я])(?=\\s*($|[?!.,]|\\s+(зачем|почему|откуда|куда|как|что|чё|такое|за(?![а-я])|тут|здесь|нужн|вообще|пров|постр|стро|делат|значит)))'
  +'|(построить|провести|найти|нарисовать|сделать|проверить|начертить|взять|получить)\\s+это(?![а-я])');
/* S3: как проверить; где ошибка (симптом попытки); зачем шаг / что дальше; что такое X */
const RX_CHK=/(^|[^а-я])(как|чем|где|можно|нужно|надо|чтобы)\s+(\S+\s+){0,2}(пр[ао]вер|убедит)|правильн\S*\s+ли|верно\s+ли|пр[ао]верк[аиу]/;
const RX_CHKW=/пр[ао]вер/;
const RX_ERR=/ошиб|ашиб|косяк|косяч|лаж[аеу]|лажа[юе]|не\s+сход|не\s+получ|что\s+не\s+так|не\s+попал|не\s+лег|не\s+леж|(^|[^а-я])ушл[аио](?![а-я])|кривая\s+получ|криво/;
const RX_GOAL=/(зачем|для\s+чего|нафига|нахрена|на\s+кой)\s+(\S+\s+){0,2}шаг|цел[ьи]\s+(\S+\s+)?шаг|какова\s+цель|в\s+ч[её]м\s+(смысл|цель)|что\s+(мы\s+)?(тут|здесь|сейчас)\s+(делаем|строим|ищем)/;
const RX_NEXT=/(что|ч[её]|чо)\s+(\S+\s+)?дальше|дальше\s+(что|ч[её]|чо|делать)|следующ\S*\s+шаг|что\s+(\S+\s+)?потом|а\s+потом\s+что/;
const RX_DONE=/(^|[^а-я])(после|закончил\S*|законч\S*|готов\S*|сделал\S*|пров[её]л\S*|прош[её]л\S*|выполнил\S*|построил\S*|построен\S*|сделан\S*|разобрал\S*|справил\S*|позади)([^а-я]|$)/;
const RX_THIS=/(этот|этом|этого|текущ\S*|данн\S*)\s+шаг|шаг\S*\s+(этот|сейчас)/, RX_LAST=/последн\S*\s+шаг/, RX_PREV=/(предыдущ|прошл)\S*\s+шаг/;
const RX_WHAT2=/(^|[^а-я])(какие|каковы)(?![а-я])/;
const RX_ARG=/(^|[^а-я])(через|из|от|до|к|на|вокруг|относительно|вдоль|по)\s+(точк\S*\s+|прям\S*\s+|ось\s+|оси\s+)?$/;
const RX_PR2=/фронтальн\S*\s+проекци|на\s+(π₂|π2|п2|фронтальн)/, RX_PR1=/горизонтальн\S*\s+проекци|на\s+(π₁|π1|п1|горизонтальн)/;
const RX_PRON=/(^|[^а-я])(она|он|оно|они|её|ее|его|их)(?![а-я])/;
const ORD={перв:0,втор:1,трет:2,четв:3,пят:4,шест:5,седьм:6,восьм:7,девят:8,десят:9};
const RX_STEP=/шаг\S*\s+(?:№\s*)?(\d{1,2})|(\d{1,2})\s*-?\s*(?:й|ом|м|ый)?\s+шаг|(перв|втор|трет|четв|пят|шест|седьм|восьм|девят|десят)\S*\s+шаг/;
const NOUN=/(точк\S*|точек|тчк\S*|прям\S*|лини\S*|касательн\S*|нормал\S*|отрез\S*|сфер\S*|окружн\S*|плоскост\S*|заключ\S*|вершин\S*|центр\S*)\s*$/;
/* подписи в тексте: латиница/греческие/кириллица-двойник, с цифрами (T1, ρ1, R₁, B0), min|max, |AD|, штрихи */
const RX_LBL=/(^|[^A-Za-zА-Яа-яЁё0-9₀-₉])(\|?(?:[A-ZА-ЯЁΣΓΔρ](?:[A-Za-z]{0,2}|[АВСДЕКМНОРТХ]{1,2})|[a-z])(?:[0-9₀-₉]{1,2}|min|max)?\|?)(\s*(?:['′″‴’`"]{1,2}|два\s+штриха|штрих))?(?=$|[^A-Za-zА-Яа-яЁё0-9₀-₉])/g;
const RX_DIG=/(точк\S*|точек|тчк\S*|т\.|найти|построить|перенести|отметить|как)\s+((?:\d{1,2}\s*(?:['′″’"]{1,2})?(?:\s*,\s*|\s+и\s+|\s+)?){1,8})/g;
const RX_CYR=/(точк\S*|точек|прям\S*|лини\S*|касательн\S*|нормал\S*|отрез\S*|заключ\S*|натурал\S*\s+длин\S*)\s+([а-яё])(?=[^а-яё]|$)/g;

function kindOf(I,key){ const x=I.items.find(y=>y.key===key); return x?x.kind:'any'; }
function deixKind(low,at){ const s=low.slice(at,at+40); return /точк/.test(s)?'pt':/лини|прям/.test(s)?'line':/окружн|сфер/.test(s)?'circ':/плоскост|след/.test(s)?'plane':'any'; }

/* understand(text, {C, k}) → анкета (src: rules) */
function understand(text,ctx){ const C=ctx.C, k=ctx.k|0, I=O.index(C), keys=I.keys;
  const clean=PII.scrub(String(text||'').slice(0,1500)), low=clean.toLowerCase().replace(/ё/g,'е');
  const vis=O.visible(C,k).map(x=>x.l);
  let t3={intent:'other'}; try{ t3=ASK().read(clean,{labels:vis}).record; }catch(e){}
  /* S3: «что такое X» — X и понятие графа знаний (до разбора подписей: «что такое Σ» — объект чертежа, не понятие) */
  const cx=CPTM.phrase(clean);
  const found=[]; const put=(at,o)=>{ if(o.l&&found.some(f=>f.o.l===o.l&&(f.o.pr===o.pr||!o.pr))) return; found.push({at,o}); };
  const argAt=at=>RX_ARG.test(low.slice(Math.max(0,at-24),at));
  /* подписи */
  let m; RX_LBL.lastIndex=0;
  while((m=RX_LBL.exec(clean))){ const raw=m[2], at=m.index+m[1].length, pre=low.slice(Math.max(0,at-14),at);
    const cyr=/^[А-ЯЁ]/.test(raw);
    if(cyr&&raw.length===1&&!m[3]&&(/(^|[.!?]\s*)$/.test(clean.slice(0,at))||!F.LAT[raw])) continue;   /* «А почему…», «И …» в начале фразы — не подпись */
    const kp=F.keyOf(raw+(m[3]?(/два|″|''|"/.test(m[3])?'″':'′'):''));
    if(keys.indexOf(kp.key)>=0) put(at,Object.assign({l:kp.key, pr:kp.pr, term:null, kind:kindOf(I,kp.key), deix:false, unk:false},argAt(at)?{arg:true}:{}));
    else if(/^[A-ZА-ЯЁ]$/.test(kp.key.slice(0,1))&&kp.key.length<=2&&NOUN.test(pre)) put(at,{l:null, pr:null, term:null, kind:'pt', deix:false, unk:true}); }
  RX_CYR.lastIndex=0;
  while((m=RX_CYR.exec(low))){ const c=m[2], lat=F.LAT[c]; if(!lat) continue; const at=m.index+m[0].length-1;
    const key=/^(точк|точек)/.test(m[1])?lat.toUpperCase():lat; if(keys.indexOf(key)>=0) put(at,{l:key, pr:null, term:null, kind:kindOf(I,key), deix:false, unk:false}); }
  RX_DIG.lastIndex=0;
  while((m=RX_DIG.exec(low))){ const base=m.index+m[1].length; let d; const re=/(\d{1,2})\s*(['′″’"]{1,2})?/g;
    while((d=re.exec(m[2]))){ const kp=F.keyOf(d[1]+(d[2]?(/″|''|"/.test(d[2])?'″':'′'):'')); if(keys.indexOf(kp.key)>=0) put(base+d.index,{l:kp.key, pr:kp.pr, term:null, kind:'pt', deix:false, unk:false}); } }
  /* голые цифры со штрихом: «1''», «2″» */
  const re2=/(^|[^0-9a-zа-я₀-₉])(\d{1,2})\s*(['′″’"]{1,2})/g; while((m=re2.exec(low))){ const kp=F.keyOf(m[2]+(/″|''|"/.test(m[3])?'″':'′')); if(keys.indexOf(kp.key)>=0) put(m.index+m[1].length,{l:kp.key, pr:kp.pr, term:null, kind:'pt', deix:false, unk:false}); }
  /* S3: «фронтальные проекции точек 3 и 4», «на π₁» — проекция для подписей без штриха (если у объекта есть такая проекция) */
  const dpr=RX_PR2.test(low)&&!RX_PR1.test(low)?2:RX_PR1.test(low)&&!RX_PR2.test(low)?1:null;
  if(dpr) found.forEach(f=>{ if(f.o.l&&f.o.pr==null&&I.items.some(x=>x.key===f.o.l&&x.pr===dpr)) f.o.pr=dpr; });
  /* словарь объектов без подписи; у нормали, горизонтали, фронтали, касательной — обычная подпись задачи (n, h, f, t) */
  F.TERM_IDS.forEach(id=>{ const T=F.TERMS[id], x=T.rx.exec(low); if(!x) return;
    if(T.l&&keys.indexOf(T.l)>=0) put(x.index,{l:T.l, pr:null, term:id, kind:kindOf(I,T.l), deix:false, unk:false});
    else put(x.index,{l:null, pr:null, term:id, kind:'any', deix:false, unk:false}); });
  found.sort((a,b)=>a.at-b.at);
  /* «эта / вот эта»; при выделении на чертеже — ещё «она / он / её / его»: подлежащее — выделенный объект, он идёт первым */
  const hasLabel=found.some(f=>(f.o.l&&!f.o.arg)||f.o.unk), dx=RX_DEIX.exec(low)||(ctx.sel?RX_PRON.exec(low):null);
  if(dx&&(!hasLabel||ctx.sel)) found.unshift({at:-1, o:{l:null, pr:null, term:null, kind:deixKind(low,dx.index), deix:true, unk:false}});
  /* части вопроса — по порядку (S3: chk, err, goal, concept; «зачем … шаг» — goal, а не why) */
  const P=[], at=(re)=>{ const x=re.exec(low); return x?x.index:-1; };
  const iGoal=at(RX_GOAL), iNext=at(RX_NEXT), iErr=at(RX_ERR), iChk=at(RX_CHK), iChkW=at(RX_CHKW);
  let iCpt=cx?low.indexOf(' '+cx.split(/\s+/)[0])>=0?Math.max(0,low.search(/(что|ч[её]|чо|шо)\s+(такое|такой|такая|значит|означает|за)|объясни/)):0:-1;
  /* «что это за точка», «что такое Σ» — объект чертежа (what), а не понятие */
  const cptObj=cx!=null&&(found.some(f=>f.o.deix||f.o.unk||f.o.l&&!f.o.term&&f.at>=iCpt)||/^(эт|вот)/.test(cx)||/(^|\s)([a-zα-ω]{1,2}|\d{1,2})\s*['′″]*(\s|$)/i.test(cx));
  const cm=cx&&!cptObj?CPTM.match(cx):null;
  if(iGoal>=0) P.push([iGoal,'goal']); else if(iNext>=0) P.push([iNext,'goal']);
  if(iErr>=0) P.push([iErr,'err']);
  if(iChk>=0) P.push([iChk,'chk']); else if(iChkW>=0&&iErr<0) P.push([iChkW,'chk']);
  if(cx&&!cptObj) P.push([iCpt,'concept']);
  [['how',RX_HOW],['why',RX_WHY],['what',RX_WHAT]].forEach(([p,re])=>{ const x=re.exec(low); if(!x) return;
    if(p==='why'&&iGoal>=0&&Math.abs(x.index-iGoal)<3) return;   /* «зачем этот шаг» — уже goal */
    if(p==='what'&&cx&&!cptObj) return;                           /* «что такое X» — уже concept */
    if(p==='how'&&iChk>=0&&Math.abs(x.index-iChk)<3) return;     /* «как проверить» — уже chk */
    /* при chk / err / goal «как построить» — отдельная часть, только если есть своё вопросительное слово («как проверить, что D построена» — одна часть) */
    if(p==='how'&&(iChk>=0||iErr>=0||iGoal>=0||iNext>=0)){ const Q=[...low.matchAll(/(^|[^а-я])(как(?![а-я])|каким\s+образом|откуда|где\s+(\S+\s+){0,3}(искать|найти|брать))/g)].map(q=>q.index).filter(i=>Math.abs(i-iChk)>=3||iChk<0);
      if(!Q.length) return; x.index=Q[0]; }
    P.push([x.index,p]); });
  const what2=!P.length&&RX_WHAT2.test(low); if(what2) P.push([0,'what']);   /* «какие условия у теоремы Монжа» — про шаг этой задачи */
  let parts=[...new Set(P.sort((a,b)=>a[0]-b[0]).map(x=>x[1]))];
  /* шаг словами: «шаг 3», «этот шаг» → k, «что дальше» → k + 1, «последний шаг» */
  let step=null; const s=RX_STEP.exec(low); if(s){ const n=s[1]||s[2]; step=n?(+n)-1:ORD[s[3]];
    /* T1 (tools/bench/indep): «шаг 3 готов, какой следующий?», «после шага 3 что дальше» — это шаг 4, а не 3 */
    if(step!=null&&RX_DONE.test(low)&&(iNext>=0||/дальше|потом|следующ|двигат|теперь/.test(low))) step++; }
  else if(RX_THIS.test(low)) step=k; else if(RX_LAST.test(low)) step=I.n-1; else if(RX_PREV.test(low)) step=k-1;
  else if(iNext>=0&&iGoal<0) step=k+1;
  if(!(step>=0&&step<I.n)) step=null;
  const kw=F.kwOf(low);
  let intent;
  const geo=found.length>0||step!=null, s3=parts.some(p=>['goal','chk','err'].indexOf(p)>=0);
  const ans=(t3.intent==='answer'||RX_NUM.test(low))&&!RX_ARITH.test(low);
  if(ans) intent='answer';
  else if(parts.length===1&&parts[0]==='concept') intent='concept';   /* «что такое горизонталь» — понятие (граф знаний), не объект чертежа */
  else if(!geo&&!s3&&!(parts.indexOf('concept')>=0)&&(t3.intent==='off'||t3.decision==='unknown')) intent='off';   /* M1 не нашёл темы курса и объектов нет */
  else if(!geo&&!s3&&!(kw.length&&parts.length&&t3.intent!=='off')) intent='other';
  else if(['check','lost','hint','show','site'].indexOf(t3.intent)>=0&&!parts.length) intent='other';
  else if(t3.intent==='check'&&/\d+[.,]\d/.test(low)&&!found.length) intent='other';   /* «проверь моё число 25,3» — путь T3 */
  else if(parts.length===1&&parts[0]==='what'&&!what2&&!found.some(f=>f.o.l&&!f.o.term||f.o.deix||f.o.unk)&&step==null) intent='other';   /* «что за горизонталь» без «такое» — понятие (T3) */
  else intent='build';
  if(intent==='build'&&!parts.length) parts=['how'];
  parts=parts.slice(0,3);
  const objs=[]; if(intent==='build') found.forEach(f=>{ if(objs.length<4&&!objs.some(o=>o.l&&o.l===f.o.l&&o.pr===f.o.pr&&o.term===f.o.term)) objs.push(f.o); });
  const conf=intent==='concept'?(cm?0.8:0.5):intent!=='build'?(intent==='other'?0.3:0.8):objs.some(o=>o.l)?0.9:objs.some(o=>o.term)?0.7:0.6;
  const v=F.validate({v:1, intent, parts:intent==='concept'?['concept']:intent==='build'?parts:[], objs:intent==='build'?objs:[], step:intent==='build'?step:null, conf, src:'rules',
    kw:intent==='build'?kw:[], cpt:intent==='concept'||intent==='build'&&parts.indexOf('concept')>=0?(cm?cm.id:null):null},{keys, steps:I.n});
  if(!v.ok) throw new Error('запасной вход: анкета не по схеме ('+v.errors.join(', ')+')');
  return v.value; }

module.exports={understand, RX_NUM, RX_HOW, RX_WHY, RX_CHK, RX_ERR, RX_GOAL, RX_NEXT, RX_DEIX};
