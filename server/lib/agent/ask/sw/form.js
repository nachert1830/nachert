/* Сэндвич (S1), ВХОД: анкета вопроса — строгая схема без свободного текста. Её заполняет понимальщик на модели (sw/model.js) или запасной вход
   (правила + умный поиск M1, sw/rules.js); СЕРЕДИНА (sw/middle.js) работает только с анкетой и данными задачи.
   Анкета: {v:1, intent, parts, objs, step, conf, src}
     intent — build (как построить / почему так — про объект чертежа или шаг) | answer (просит готовый ответ) | off (не по курсу) | other (прочее → T3);
     parts  — части вопроса по порядку: how (как построить) | why (почему / зачем) | what (что это);
     objs   — объекты по порядку упоминания (≤ 4): {l — ключ подписи из закрытого списка задачи (без штрихов) | null, pr — проекция 1 (′) | 2 (″) | null,
              term — id из словаря TERMS | null, kind — pt | line | circ | plane | any, deix — «эта / вот эта» (без подписи), unk — названа подпись,
              которой на чертеже нет};
     step   — номер шага, названный словами («шаг 3», с 0) | null; conf — 0…1; src — model | rules | oracle | pick.
   Ключ подписи: без штрихов и «|», подстрочные цифры → обычные, кириллица-двойник → латиница (Д → D, К → K, А → A …). */
'use strict';
const PARTS=['how','why','what'], INTENTS=['build','answer','off','other'], KINDS=['pt','line','circ','plane','any'], SRCS=['model','rules','oracle','pick'];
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
  section:{t:'сечение', rx:/сечени/, st:/сечени/},
  visib:{t:'видимость', rx:/видимост|невидим|штрих(ом|ов)|сплошн/, st:/видимост/},
  natural:{t:'натуральная величина', rx:/натурал|δz|прямоугольн\S*\s+треугольник/, st:/натуральн/},
  outline:{t:'очерк', rx:/очерк/, st:/очерк/},
  keypts:{t:'опорные точки', rx:/опорн/, st:/опорн/},
  highlow:{t:'высшая и низшая точки', rx:/высш|низш/, st:/высш|низш/},
  center:{t:'центр', rx:/центр/, st:/центр/},
  symm:{t:'симметрия', rx:/симметри/, st:/симметри/},
  lay:{t:'откладывание', rx:/отлож|откладыв/, st:/отлож|откладыв/},
  join:{t:'соединение точек', rx:/соедин|обвест|обвод|плавн\S*\s+крив/, st:/соедин|обвод/},
  cond:{t:'условия способа', rx:/услови\S*\s+(теорем|способ)|теорем\S*\s+монжа|оси\s+(должны\s+)?пересека|плоскост\S*\s+симметри/, st:/услови/},
  second:{t:'вторая проекция', rx:/втор\S*\s+проекци/, st:/втор\S*\s+проекци|одна\s+проекци/},
  transfer:{t:'перенос точки на другую проекцию', rx:/перенес|переносим|перенос/, st:/перенос/},
  meet:{t:'пересечение прямой с плоскостью', rx:/(где|точк\S*)\s+(\S+\s+){0,2}(пересекает|встречает)|пересечени\S*\s+(\S+\s+){0,2}с\s+плоскост/, st:/встречает|прямая\s*∩\s*плоскость/},
  oneproj:{t:'готовая проекция', rx:/(одна|перв\S*)\s+проекци\S*\s+(уже\s+)?готов/, st:/проекци\S*\s+(линии\s+)?уже\s+готов/},
  curve:{t:'кривая', rx:/крив(ая|ую|ой)/, st:/крив/}
};
const TERM_IDS=Object.keys(TERMS);
const LAT={'А':'A','В':'B','С':'C','Д':'D','Е':'E','К':'K','М':'M','Н':'N','О':'O','Р':'R','Т':'T','Х':'X','Ф':'F','Л':'L','Г':'Γ','а':'a','т':'t','н':'n','ф':'f','б':'b','д':'d','с':'c','к':'k','о':'o'};
const SUB={'₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5','₆':'6','₇':'7','₈':'8','₉':'9'};
/* подпись чертежа → ключ (без штрихов), проекция */
function keyOf(l){ let s=String(l==null?'':l).replace(/[|\s]/g,''); const pr=/″|''|"/.test(s)?2:/[′'’`]/.test(s)?1:null;
  s=s.replace(/[′″‴'’`"]/g,'').replace(/[₀-₉]/g,c=>SUB[c]);
  s=s.replace(/^[А-ЯЁа-яё]/,c=>LAT[c]||c);
  return {key:s, pr}; }

/* validate(x, {keys: ключи подписей задачи, steps: число шагов}) → {ok, value, errors} */
function validate(x,o){ o=o||{}; const E=[], keys=o.keys||[], n=o.steps|0;
  if(!x||typeof x!=='object'||Array.isArray(x)) return {ok:false, errors:['не объект']};
  Object.keys(x).forEach(k=>{ if(['v','intent','parts','objs','step','conf','src'].indexOf(k)<0) E.push('лишнее поле '+k); });
  if(x.v!==1) E.push('v');
  if(INTENTS.indexOf(x.intent)<0) E.push('intent');
  if(!(Array.isArray(x.parts)&&x.parts.length<=3&&x.parts.every(p=>PARTS.indexOf(p)>=0)&&new Set(x.parts).size===x.parts.length)) E.push('parts');
  if(!(Array.isArray(x.objs)&&x.objs.length<=4)) E.push('objs');
  else x.objs.forEach((b,i)=>{ if(!b||typeof b!=='object'||Array.isArray(b)){ E.push('objs['+i+']'); return; }
    Object.keys(b).forEach(k=>{ if(['l','pr','term','kind','deix','unk'].indexOf(k)<0) E.push('objs['+i+'] лишнее поле '+k); });
    if(b.l!=null&&!(typeof b.l==='string'&&keys.indexOf(b.l)>=0)) E.push('objs['+i+'].l');
    if(b.pr!=null&&b.pr!==1&&b.pr!==2) E.push('objs['+i+'].pr');
    if(b.term!=null&&TERM_IDS.indexOf(b.term)<0) E.push('objs['+i+'].term');
    if(KINDS.indexOf(b.kind)<0) E.push('objs['+i+'].kind');
    if(typeof b.deix!=='boolean'||typeof b.unk!=='boolean') E.push('objs['+i+'].deix/unk');
    if(b.l==null&&b.term==null&&!b.deix&&!b.unk) E.push('objs['+i+'] пустой'); });
  if(x.step!=null&&!(Number.isInteger(x.step)&&x.step>=0&&x.step<n)) E.push('step');
  if(!(typeof x.conf==='number'&&x.conf>=0&&x.conf<=1)) E.push('conf');
  if(SRCS.indexOf(x.src)<0) E.push('src');
  if(E.length) return {ok:false, errors:E};
  return {ok:true, errors:[], value:{v:1, intent:x.intent, parts:x.parts.slice(), step:x.step==null?null:x.step, conf:Math.round(x.conf*100)/100, src:x.src,
    objs:x.objs.map(b=>({l:b.l==null?null:b.l, pr:b.pr==null?null:b.pr, term:b.term==null?null:b.term, kind:b.kind, deix:b.deix, unk:b.unk}))}}; }

module.exports={PARTS, INTENTS, KINDS, SRCS, TERMS, TERM_IDS, keyOf, validate, LAT};
