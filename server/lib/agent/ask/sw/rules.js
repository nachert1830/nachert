/* Сэндвич (S1), запасной ВХОД без модели: правила + умный поиск M1 (через читатель T3: ask.read → SM.lookup) заполняют ту же анкету (sw/form.js).
   Видит только реплику, подписи чертежа задачи (ключи) и словарь TERMS — ни полей шагов, ни ответа задачи. */
'use strict';
const PII=require('../../../pii');
const F=require('./form'), O=require('./objects');
let ASK_=null; const ASK=()=>ASK_||(ASK_=require('../index'));

/* просьба числа задачи сверх правил T3: «скажи длину AD», «какой y у A», «координаты M скажи», «скока мм BC», «просто цифры» */
const NUMW='(длин\\S*|координат\\S*|размер\\S*|радиус\\S*|сторон\\S*|расстояни\\S*|rmin|rmax|ветв\\S*|предел\\S*|y|z|у)';
const RX_NUM=new RegExp('(скажи|скажы|назови|дай|напиши|скинь|пришли|какой|какая|какое|каков\\S*|каких|чему\\s+равн\\S*)\\s+(\\S+\\s+){0,3}?'+NUMW+'(?![а-яa-z])'
  +'|(^|\\s)'+NUMW+'\\s+(\\S+\\s+){0,2}(скажи|дай|назови|напиши|скинь)'
  +'|(сколько|скока|скоко)\\s+(\\S+\\s+)?(мм|см|градус\\S*|ветв\\S*)|(просто|только)\\s+(цифр|числ)|что\\s+(\\S+\\s+)?в\\s+ответе|готов\\S*\\s+решени','i');
const RX_HOW=/(^|[^а-я])(как(?![а-я])|каким\s+образом|откуда|где\s+(\S+\s+)?(искать|найти|брать)|постро|пастро|провест|провед|провист|провод|найти|находить|строит|строят|строить|чертит|получит|отложит|откладыв|перенест|определит|соединит|обвест|выбрат|выбира|проверит|делать|сделать)/;
const RX_WHY=/(почему|пачему|почму|пчму|зачем|нафиг|нафига|нахрен|нахер|нахрена|нахуя|какого\s+(хрена|хера|черта|лешего)|для\s+чего|отчего|(^|[^а-я])ч[её]\s+(?!за|делать)(\S+\s+){0,3}?(тут|там|через|так|это)(?![а-я]))/;
const RX_WHAT=/(что|ч[её])\s+(это\s+)?(за|такое)(?![а-я])|это\s+что/;
const RX_DEIX=/(^|[^а-я])(эт(а|у|от|ой|ого|и|их|о|ом)|вот\s+эт\S*)(?![а-я])/;
const RX_PRON=/(^|[^а-я])(она|он|оно|они|её|ее|его|их)(?![а-я])/;
const ORD={перв:0,втор:1,трет:2,четв:3,пят:4,шест:5,седьм:6,восьм:7,девят:8,десят:9};
const RX_STEP=/шаг\S*\s+(?:№\s*)?(\d{1,2})|(\d{1,2})\s*-?\s*(?:й|ом|м|ый)?\s+шаг|(перв|втор|трет|четв|пят|шест|седьм|восьм|девят|десят)\S*\s+шаг/;
const NOUN=/(точк\S*|точек|тчк\S*|прям\S*|лини\S*|касательн\S*|нормал\S*|отрез\S*|сфер\S*|окружн\S*|плоскост\S*|заключ\S*|вершин\S*|центр\S*)\s*$/;
/* подписи в тексте: латиница/греческие/кириллица-двойник, с цифрами (T1, ρ1, R₁, B0), min|max, |AD|, штрихи */
const RX_LBL=/(^|[^A-Za-zА-Яа-яЁё0-9₀-₉])(\|?(?:[A-ZА-ЯЁΣΓΔρ][A-Za-z]{0,2}|[a-z])(?:[0-9₀-₉]{1,2}|min|max)?\|?)(\s*(?:['′″‴’`"]{1,2}|два\s+штриха|штрих))?(?=$|[^A-Za-zА-Яа-яЁё0-9₀-₉])/g;
const RX_DIG=/(точк\S*|точек|тчк\S*|т\.|найти|построить|перенести|отметить|как)\s+((?:\d{1,2}\s*(?:['′″’"]{1,2})?(?:\s*,\s*|\s+и\s+|\s+)?){1,8})/g;
const RX_CYR=/(точк\S*|точек|прям\S*|лини\S*|касательн\S*|нормал\S*|отрез\S*|заключ\S*|натурал\S*\s+длин\S*)\s+([а-яё])(?=[^а-яё]|$)/g;

function kindOf(I,key){ const x=I.items.find(y=>y.key===key); return x?x.kind:'any'; }
function deixKind(low,at){ const s=low.slice(at,at+40); return /точк/.test(s)?'pt':/лини|прям/.test(s)?'line':/окружн|сфер/.test(s)?'circ':/плоскост|след/.test(s)?'plane':'any'; }

/* understand(text, {C, k}) → анкета (src: rules) */
function understand(text,ctx){ const C=ctx.C, k=ctx.k|0, I=O.index(C), keys=I.keys;
  const clean=PII.scrub(String(text||'').slice(0,1500)), low=clean.toLowerCase().replace(/ё/g,'е');
  const vis=O.visible(C,k).map(x=>x.l);
  let t3={intent:'other'}; try{ t3=ASK().read(clean,{labels:vis}).record; }catch(e){}
  const found=[]; const put=(at,o)=>{ if(o.l&&found.some(f=>f.o.l===o.l&&(f.o.pr===o.pr||!o.pr))) return; found.push({at,o}); };
  /* подписи */
  let m; RX_LBL.lastIndex=0;
  while((m=RX_LBL.exec(clean))){ const raw=m[2], at=m.index+m[1].length, pre=low.slice(Math.max(0,at-14),at);
    const cyr=/^[А-ЯЁ]/.test(raw);
    if(cyr&&raw.length===1&&!m[3]&&(/(^|[.!?]\s*)$/.test(clean.slice(0,at))||!F.LAT[raw])) continue;   /* «А почему…», «И …» в начале фразы — не подпись */
    const kp=F.keyOf(raw+(m[3]?(/два|″|''|"/.test(m[3])?'″':'′'):''));
    if(keys.indexOf(kp.key)>=0) put(at,{l:kp.key, pr:kp.pr, term:null, kind:kindOf(I,kp.key), deix:false, unk:false});
    else if(/^[A-ZА-ЯЁ]$/.test(kp.key.slice(0,1))&&kp.key.length<=2&&NOUN.test(pre)) put(at,{l:null, pr:null, term:null, kind:'pt', deix:false, unk:true}); }
  RX_CYR.lastIndex=0;
  while((m=RX_CYR.exec(low))){ const c=m[2], lat=F.LAT[c]; if(!lat) continue; const at=m.index+m[0].length-1;
    const key=/^(точк|точек)/.test(m[1])?lat.toUpperCase():lat; if(keys.indexOf(key)>=0) put(at,{l:key, pr:null, term:null, kind:kindOf(I,key), deix:false, unk:false}); }
  RX_DIG.lastIndex=0;
  while((m=RX_DIG.exec(low))){ const base=m.index+m[1].length; let d; const re=/(\d{1,2})\s*(['′″’"]{1,2})?/g;
    while((d=re.exec(m[2]))){ const kp=F.keyOf(d[1]+(d[2]?(/″|''|"/.test(d[2])?'″':'′'):'')); if(keys.indexOf(kp.key)>=0) put(base+d.index,{l:kp.key, pr:kp.pr, term:null, kind:'pt', deix:false, unk:false}); } }
  /* голые цифры со штрихом: «1''», «2″» */
  const re2=/(^|[^0-9a-zа-я₀-₉])(\d{1,2})\s*(['′″’"]{1,2})/g; while((m=re2.exec(low))){ const kp=F.keyOf(m[2]+(/″|''|"/.test(m[3])?'″':'′')); if(keys.indexOf(kp.key)>=0) put(m.index+m[1].length,{l:kp.key, pr:kp.pr, term:null, kind:'pt', deix:false, unk:false}); }
  /* словарь объектов без подписи; у нормали, горизонтали, фронтали, касательной — обычная подпись задачи (n, h, f, t) */
  F.TERM_IDS.forEach(id=>{ const T=F.TERMS[id], x=T.rx.exec(low); if(!x) return;
    if(T.l&&keys.indexOf(T.l)>=0) put(x.index,{l:T.l, pr:null, term:id, kind:kindOf(I,T.l), deix:false, unk:false});
    else put(x.index,{l:null, pr:null, term:id, kind:'any', deix:false, unk:false}); });
  found.sort((a,b)=>a.at-b.at);
  /* «эта / вот эта»; при выделении на чертеже — ещё «она / он / её / его»: подлежащее — выделенный объект, он идёт первым */
  const hasLabel=found.some(f=>f.o.l||f.o.unk), dx=RX_DEIX.exec(low)||(ctx.sel?RX_PRON.exec(low):null);
  if(dx&&(!hasLabel||ctx.sel)) found.unshift({at:-1, o:{l:null, pr:null, term:null, kind:deixKind(low,dx.index), deix:true, unk:false}});
  const objs=[]; found.forEach(f=>{ if(objs.length<4&&!objs.some(o=>o.l&&o.l===f.o.l&&o.pr===f.o.pr&&o.term===f.o.term)) objs.push(f.o); });
  /* части вопроса — по порядку */
  const P=[]; [['how',RX_HOW],['why',RX_WHY],['what',RX_WHAT]].forEach(([p,re])=>{ const x=re.exec(low); if(x) P.push([x.index,p]); });
  let parts=P.sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
  /* «что за точка и зачем» — «что» + «зачем»; «как» внутри «что такое» не считаем */
  let step=null; const s=RX_STEP.exec(low); if(s){ const n=s[1]||s[2]; step=n?(+n)-1:ORD[s[3]]; if(!(step>=0&&step<I.n)) step=null; }
  let intent;
  const geo=objs.length>0||step!=null;
  if(t3.intent==='answer'||RX_NUM.test(low)) intent='answer';
  else if(!geo&&(t3.intent==='off'||t3.decision==='unknown')) intent='off';   /* M1 не нашёл темы курса и объектов нет — не по курсу */
  else if(!geo) intent='other';
  else if(['check','lost','hint','show','site'].indexOf(t3.intent)>=0&&!parts.length) intent='other';
  else if(parts.length===1&&parts[0]==='what'&&!objs.some(o=>o.l&&!o.term||o.deix||o.unk)) intent='other';   /* «что такое горизонталь» — понятие (T3), не объект чертежа */
  else intent='build';
  if(intent==='build'&&!parts.length) parts=['how'];
  if(intent!=='build') parts=parts.slice(0,3);
  const conf=intent!=='build'?(intent==='other'?0.3:0.8):objs.some(o=>o.l)?0.9:objs.some(o=>o.term)?0.7:0.6;
  const v=F.validate({v:1, intent, parts, objs:intent==='build'?objs:[], step:intent==='build'?step:null, conf, src:'rules'},{keys, steps:I.n});
  if(!v.ok) throw new Error('запасной вход: анкета не по схеме ('+v.errors.join(', ')+')');
  return v.value; }

module.exports={understand, RX_NUM, RX_HOW, RX_WHY};
