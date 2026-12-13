/* Сэндвич (S1, S3), ВХОД: анкета вопроса — строгая схема без свободного текста. Её заполняет понимальщик на модели (sw/model.js) или запасной вход
   (правила + умный поиск M1, sw/rules.js); СЕРЕДИНА (sw/middle.js) работает только с анкетой и данными задачи.
   Анкета: {v:1, intent, parts, objs, step, conf, src, kw?, cpt?}
     intent — build (вопрос про шаг или объект чертежа) | concept (S3: «что такое X» — понятие курса) | answer (просит готовый ответ) |
              off (не по курсу) | other (прочее → T3);
     parts  — части вопроса по порядку (≤ 3): how (как построить) | why (почему) | what (что это за объект) | goal (S3: зачем этот шаг, что дальше) |
              chk (S3: как проверить) | err (S3: где ошибка, типичная ошибка) | concept (S3: что такое X — из графа знаний);
     objs   — объекты по порядку упоминания (≤ 4): {l — ключ подписи из закрытого списка задачи (без штрихов) | null, pr — проекция 1 (′) | 2 (″) | null,
              term — id из словаря TERMS | null, kind — pt | line | circ | plane | any, deix — «эта / вот эта» (без подписи), unk — названа подпись,
              которой на чертеже нет, arg? (S3) — обстоятельство, а не подлежащее: «плоскость через K» — K};
     step   — номер шага, названный словами («шаг 3», «этот шаг», «что дальше» — k + 1; с 0) | null; conf — 0…1; src — model | rules | oracle | pick;
     kw?    — (S3) ключевые слова вопроса из закрытого словаря LEX (≤ 8): по ним СЕРЕДИНА выбирает шаг, если подписи и словаря TERMS не хватило;
     cpt?   — (S3) id понятия графа знаний (server/lib/agent/kg: concept:… | method:…) | null — понятия в графе нет.
   Ключ подписи: без штрихов и «|», подстрочные цифры → обычные, кириллица-двойник → латиница (Д → D, К → K, АВ → AB …). */
'use strict';
const PARTS=['how','why','what','goal','chk','err','concept'], INTENTS=['build','concept','answer','off','other'], KINDS=['pt','line','circ','plane','any'], SRCS=['model','rules','oracle','pick'];
/* словарь объектов без подписи: id → {t: название, rx: в вопросе, st: в тексте шага (goal/t), l: подпись, которой объект обычно назван в задаче} */
const TERMS={
  normal:{t:'нормаль', rx:/н[ао]рмал/, st:/нормал/, l:'n'},
  horiz:{t:'горизонталь', rx:/горизонтал(?!ьн)/, st:/горизонтал(?!ьн)/, l:'h'},
  front:{t:'фронталь', rx:/фронтал(ь|и|ью|ей)(?![а-я])/, st:/фронтал(ь|и|ью|ей)(?![а-я])/, l:'f'},
  tplane:{t:'касательная плоскость', rx:/касательн\S*\s+плоскост/, st:/касательн\S*\s+плоскост/},
  tangent:{t:'касательная прямая', rx:/касательн(?!\S*\s+плоскост)/, st:/касательн\S*\s+(t|к\s)/, l:'t'},
  gen:{t:'образующая', rx:/образующ/, st:/образующ/},
  parallel:{t:'параллель', rx:/пар+ал+ел(ь|и|ью|ей|ям|ях)(?![а-я])/, st:/параллел(ь|и|ью|ей|ям|ях)(?![а-я])/},
  conn:{t:'линия связи', rx:/лини\S*\s+связи/, st:/лини\S*\s+связи/},
  mplane:{t:'плоскость-посредник', rx:/п[ао]средник|вспомогательн\S*\s+плоскост|проецирующ|плоскаст|плоскост\S*\s+(уровн|σ|γ)/, st:/посредник|вспомогательн\S*\s+плоскост|проецирующ/},
  level:{t:'уровень', rx:/уровн|уровен/, st:/уровн|уровен/},
  msphere:{t:'вспомогательная сфера', rx:/(вспомогательн|промежуточн|минимальн|наименьш|наибольш|максимальн)\S*\s+сфер|сфер\S*\s+(r|с\s+(постоянн|переменн))/, st:/сфер/},
  inscr:{t:'вписанная сфера', rx:/вписан/, st:/вписан/},
  section:{t:'сечение', rx:/(^|[^а-яё])сечени/, st:/(^|[^а-яё])сечени/},
  visib:{t:'видимость', rx:/видимост|невидим|штрих(ом|ов)|сплошн/, st:/видимост/},
  natural:{t:'натуральная величина', rx:/натурал|δz|прямоугольн\S*\s+треугольник/, st:/натуральн/},
  outline:{t:'очерк', rx:/очерк/, st:/очерк/},
  keypts:{t:'опорные точки', rx:/опорн/, st:/опорн/},
  highlow:{t:'высшая и низшая точки', rx:/высш|низш/, st:/высш|низш/},
  center:{t:'центр', rx:/(^|[^а-я])центр/, st:/центр/},
  symm:{t:'симметрия', rx:/симметри/, st:/симметри/},
  lay:{t:'откладывание', rx:/отлож|откладыв/, st:/отлож|откладыв/},
  join:{t:'соединение точек', rx:/соедин|обвест|обвод|плавн\S*\s+крив/, st:/соедин|обвод/},
  cond:{t:'условия способа', rx:/услови\S*\s+(у\s+)?(теорем|способ)|теорем\S*\s+монжа|оси\s+(должны\s+)?пересека|плоскост\S*\s+симметри|(экс|кон)центрическ|почему\s+(вообще\s+)?(тут\s+|здесь\s+)?можно/, st:/услови/},
  second:{t:'вторая проекция', rx:/втор\S*\s+проекци/, st:/втор\S*\s+проекци|одна\s+проекци/},
  transfer:{t:'перенос точки на другую проекцию', rx:/перенес|переносим|перенос/, st:/перенос/},
  meet:{t:'пересечение прямой с плоскостью', rx:/(где|точк\S*)\s+(\S+\s+){0,2}(пересекает|встречает)|пересечени\S*\s+(\S+\s+){0,2}с\s+(плоскост|[γσδ](?![а-яa-z]))/, st:/встречает|прямая\s*∩\s*плоскость/},
  oneproj:{t:'готовая проекция', rx:/(одна|перв\S*)\s+проекци\S*\s+(\S+\s+){0,2}(уже\s+)?(готов|есть)/, st:/проекци\S*\s+(линии\s+)?уже\s+готов/},
  curve:{t:'кривая', rx:/крив(ая|ую|ой)/, st:/крив/},
  rest:{t:'остальные точки (тем же приёмом)', rx:/остальн|(^|[^а-я])ещ[её]\s+(\S+\s+)?(сфер|точк|уровн|окружн|плоскост|параллел)|други\S*\s+(точк|уровн|сфер)/, st:/остальн|(^|[^а-я])ещ[её]\s|тем\s+же\s+при[её]мом/}
};
const TERM_IDS=Object.keys(TERMS);
/* S3: закрытый словарь ключевых слов LEX (id → начало слова): СЕРЕДИНА сравнивает их с текстами шагов (goal ×2, t, how), если подписи и TERMS
   не нашли шаг («как построить окружность, по которой сфера режет цилиндр»); тексты шагов ВХОДУ не нужны — CaMeL сохранён */
const LEX={hproj:'горизонтальн\\S*\\s+проекци', fproj:'фронтальн\\S*\\s+проекци', two:'(две|два|двумя|двух|2)\\s+(\\S+\\s+)?(сфер|точк|тчк|окружн|плоскост|прям|образующ|уровн|ветв|отрез|пар+ал+ел)', sph:'сфер', cyl:'цилиндр', cone:'конус', torus:'тор(?![цо])', circ:'окружн', gen:'образующ', proj:'проекци', fr:'фронтальн', hor:'горизонтальн',
  axis:'(ось|оси|осей|осью)(?![а-я])', par:'пар+ал+ел', plane:'плоскост', lvl:'уровн|уровен', sec:'сечени', curve:'крив', line:'прям(?!о)|лини', pt:'точк|точек',
  perp:'перпендикул', rad:'радиус', ctr:'центр', inscr:'вписан', outl:'очерк', vis:'видим', trace:'след(?!ующ)', base:'основани', apex:'вершин', norm:'нормал',
  tan:'касательн', tri:'треугольн', nat:'натуральн', leg:'катет', hyp:'гипотенуз', seg:'отрез', lay:'отлож|откладыв', sq:'квадрат', rect:'прямоугольник',
  side:'сторон', ht:'высот', mer:'меридиан', arc:'дуг[аиеу]', br:'ветв', key:'опорн', hi:'высш', lo:'низш', mid:'промежуточн', rest:'остальн',
  ready:'готов', mproj:'проецирующ', med:'посредник', aux:'вспомогательн', conn:'связ', cross:'пересеч|пересека|режет|резать', common:'общ', move:'перенос|перенест|переносим',
  join:'соедин|обвод|обвест', smooth:'плавн', sym:'симметри', in:'вход', out:'выход', monge:'монж', cond:'услови', rmin:'rmin|наименьш|минимальн', rmax:'rmax|наибольш|максимальн',
  meet:'встреча', dz:'δz|разност\\S*\\s+высот', hf:'горизонтал(?!ьн)|фронтал(?!ьн)', front:'π₂|π2|п2', top:'π₁|π1|п1', dist:'расстояни', third:'четв[её]рт',
  any:'люб[оа]'};
const LEX_IDS=Object.keys(LEX), LEXRX=Object.fromEntries(LEX_IDS.map(id=>[id,new RegExp('(^|[^а-яa-zёπ0-9])('+LEX[id]+')','i')]));
/* kwOf(text) → [id LEX] по порядку словаря (≤ 8) */
function kwOf(t){ const s=String(t||'').toLowerCase().replace(/ё/g,'е'); return LEX_IDS.filter(id=>LEXRX[id].test(s)).slice(0,8); }
/* S3: закрытый список понятий графа знаний (concept:… и method:…); граф грузится лениво — без S3-вопросов он не нужен */
let CPT_=null; function CPT(){ if(CPT_) return CPT_; try{ const K=require('../../kg'); CPT_=K.graph().nodes.filter(n=>(n.type==='concept'||n.type==='method')&&n.title).map(n=>({id:n.id, title:String(n.title), text:String(n.text||''), key:String(n.key||'')})); }catch(e){ CPT_=[]; } return CPT_; }
const LAT={'А':'A','В':'B','С':'C','Д':'D','Е':'E','К':'K','М':'M','Н':'N','О':'O','Р':'R','Т':'T','Х':'X','Ф':'F','Л':'L','Г':'Γ','а':'a','т':'t','н':'n','ф':'f','б':'b','д':'d','с':'c','к':'k','о':'o'};
const SUB={'₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5','₆':'6','₇':'7','₈':'8','₉':'9'};
/* подпись чертежа → ключ (без штрихов), проекция */
function keyOf(l){ let s=String(l==null?'':l).replace(/[|\s]/g,''); const pr=/″|''|"/.test(s)?2:/[′'’`]/.test(s)?1:null;
  s=s.replace(/[′″‴'’`"]/g,'').replace(/[₀-₉]/g,c=>SUB[c]);
  s=/^[А-ЯЁ][А-ЯЁ]?$/.test(s.replace(/[0-9]/g,''))?s.replace(/[А-ЯЁ]/g,c=>LAT[c]||c):s.replace(/^[А-ЯЁа-яё]/,c=>LAT[c]||c);   /* АВ → AB (S3) */
  return {key:s, pr}; }

/* validate(x, {keys: ключи подписей задачи, steps: число шагов}) → {ok, value, errors} */
function validate(x,o){ o=o||{}; const E=[], keys=o.keys||[], n=o.steps|0;
  if(!x||typeof x!=='object'||Array.isArray(x)) return {ok:false, errors:['не объект']};
  Object.keys(x).forEach(k=>{ if(['v','intent','parts','objs','step','conf','src','kw','cpt'].indexOf(k)<0) E.push('лишнее поле '+k); });
  if(x.v!==1) E.push('v');
  if(INTENTS.indexOf(x.intent)<0) E.push('intent');
  if(!(Array.isArray(x.parts)&&x.parts.length<=3&&x.parts.every(p=>PARTS.indexOf(p)>=0)&&new Set(x.parts).size===x.parts.length)) E.push('parts');
  if(!(Array.isArray(x.objs)&&x.objs.length<=4)) E.push('objs');
  else x.objs.forEach((b,i)=>{ if(!b||typeof b!=='object'||Array.isArray(b)){ E.push('objs['+i+']'); return; }
    Object.keys(b).forEach(k=>{ if(['l','pr','term','kind','deix','unk','arg'].indexOf(k)<0) E.push('objs['+i+'] лишнее поле '+k); });
    if(b.arg!=null&&typeof b.arg!=='boolean') E.push('objs['+i+'].arg');
    if(b.l!=null&&!(typeof b.l==='string'&&keys.indexOf(b.l)>=0)) E.push('objs['+i+'].l');
    if(b.pr!=null&&b.pr!==1&&b.pr!==2) E.push('objs['+i+'].pr');
    if(b.term!=null&&TERM_IDS.indexOf(b.term)<0) E.push('objs['+i+'].term');
    if(KINDS.indexOf(b.kind)<0) E.push('objs['+i+'].kind');
    if(typeof b.deix!=='boolean'||typeof b.unk!=='boolean') E.push('objs['+i+'].deix/unk');
    if(b.l==null&&b.term==null&&!b.deix&&!b.unk) E.push('objs['+i+'] пустой'); });
  if(x.step!=null&&!(Number.isInteger(x.step)&&x.step>=0&&x.step<n)) E.push('step');
  if(!(typeof x.conf==='number'&&x.conf>=0&&x.conf<=1)) E.push('conf');
  if(SRCS.indexOf(x.src)<0) E.push('src');
  if(x.kw!=null&&!(Array.isArray(x.kw)&&x.kw.length<=8&&x.kw.every(w=>LEX_IDS.indexOf(w)>=0)&&new Set(x.kw).size===x.kw.length)) E.push('kw');
  if(x.cpt!=null&&!(typeof x.cpt==='string'&&CPT().some(c=>c.id===x.cpt))) E.push('cpt');
  if(x.intent==='concept'&&!(Array.isArray(x.parts)&&x.parts.indexOf('concept')>=0)) E.push('intent concept без части concept');
  if(E.length) return {ok:false, errors:E};
  return {ok:true, errors:[], value:{v:1, intent:x.intent, parts:x.parts.slice(), step:x.step==null?null:x.step, conf:Math.round(x.conf*100)/100, src:x.src,
    objs:x.objs.map(b=>Object.assign({l:b.l==null?null:b.l, pr:b.pr==null?null:b.pr, term:b.term==null?null:b.term, kind:b.kind, deix:b.deix, unk:b.unk},b.arg?{arg:true}:{})),
    kw:Array.isArray(x.kw)?x.kw.slice():[], cpt:x.cpt==null?null:x.cpt}}; }

module.exports={PARTS, INTENTS, KINDS, SRCS, TERMS, TERM_IDS, keyOf, validate, LAT, LEX, LEX_IDS, LEXRX, kwOf, CPT};
