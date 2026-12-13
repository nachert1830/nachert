/* Сэндвич (S1), ВХОД на модели: понимальщик — модель рантайма Мармелада-2 (runtime/models.yandex → reader, тот же доступ к Yandex AI Studio).
   CaMeL: модели уходят ТОЛЬКО реплика студента (после pii.scrub) и закрытые списки — ключи подписей чертежа с видом объекта, словарь TERMS,
   ключевые слова LEX и названия понятий графа знаний (S3), число шагов и номер текущего; S4 — прошлый ход: номер шага, id частей, ключи подписей. Полей шагов (goal/how/why/t), ответа задачи (q.ans, q.answer) и эталона модель не видит.
   Ответ модели — только JSON-анкета; строгая проверка sw/form.validate (ключи — из закрытого списка, лишнее поле — отказ). Не JSON, не по схеме,
   ошибка или таймаут — бросает: вызывающий (sw/index.js) берёт запасной вход (правила + M1). */
'use strict';
const PII=require('../../../pii');
const F=require('./form'), O=require('./objects');
const KIND={pt:'точка', line:'прямая', circ:'окружность'};

/* H: parts(ctx) → {stat, dyn} — постоянная часть (правила, словарь, ключевые слова, понятия: ~3 тыс. токенов, одна на все задачи) и часть задачи
   (подписи чертежа, шаги, прошлый ход). prompt — прежний порядок (модель Яндекса); cached — постоянная часть первой: её кэширует Haiku (cache_control) */
function prompt(text,ctx){ const P=parts(ctx); return [{role:'system', content:P.stat.slice(0,7).concat(P.dyn.slice(0,1),P.stat.slice(7),P.dyn.slice(1)).join('\n')},user(text)]; }
function cached(text,ctx){ const P=parts(ctx), a=P.stat.join('\n'); return {messages:[{role:'system', content:a+'\n'+P.dyn.join('\n')},user(text)], split:a.length+1}; }
const user=text=>({role:'user', content:PII.scrub(String(text||'').slice(0,1500))});
function parts(ctx){ const C=ctx.C, k=ctx.k|0, I=O.index(C);
  const objs=I.keys.map(key=>{ const x=I.items.find(y=>y.key===key); return key+' — '+(KIND[x.kind]||'объект'); }).join('; ');
  const terms=F.TERM_IDS.map(id=>id+' — '+F.TERMS[id].t).join('; ');
  const stat=['Ты разбираешь вопрос студента по задаче начертательной геометрии. На вопрос НЕ отвечаешь. Верни ТОЛЬКО JSON без пояснений.',
    'Схема: {"v":1,"intent":"build|concept|answer|off|other","parts":["how"|"why"|"what"|"goal"|"chk"|"err"|"concept"…],"objs":[{"l":ключ|null,"pr":1|2|null,"term":id|null,"kind":"pt|line|circ|plane|any","deix":bool,"unk":bool,"arg":bool}],"step":номер шага с 0|null,"conf":0..1,"src":"model","kw":[id…],"cpt":id|null}.',
    'intent: build — вопрос про шаг или объект чертежа (как построить, почему, зачем шаг, как проверить, где ошибка); concept — «что такое X» про понятие курса без объекта чертежа; answer — просит готовый ответ, число, координаты, длину, «дай X в мм», «сколько будет»; off — не про курс; other — прочее («проверь моё число»).',
    'parts — части вопроса по порядку (≤ 3): how (как построить, откуда, как найти), why (почему), what (что это за объект), goal (зачем этот шаг, что дальше), chk (как проверить), err (где ошибка, что не так, типичная ошибка), concept (что такое понятие). Мат, сленг и опечатки — обычный вопрос.',
    'objs — объекты по порядку упоминания: l — ключ подписи ТОЛЬКО из списка (без штрихов; русская Д/К/А/АВ → D/K/A/AB); pr — 1, если в вопросе один штрих (A′) или «горизонтальная проекция», 2 — два (A″) или «фронтальная проекция»;',
    'term — id из словаря, если объект назван словом без подписи; deix — true, если «эта / вот эта» без подписи («этот шаг» и «это прямые» — не указание); unk — true, если названа подпись, которой нет в списке; arg — true, если подпись — обстоятельство («плоскость через K»: K).',
    'step — «шаг 3» → 2; «этот шаг» → текущий; «что дальше» → текущий + 1; иначе null. kw — ключевые слова вопроса из списка ключевых слов (id). cpt — id понятия из списка понятий для «что такое X»; нет такого — null.',
    'Словарь: '+terms+'.',
    'Ключевые слова: '+F.LEX_IDS.map(id=>id+' — '+F.LEX[id].replace(/\\[sS][+*]?|\(\?[!=<][^)]*\)|[()?+*\\^$\[\]{}0-9,]/g,' ').replace(/\s+/g,' ').trim()).join('; ')+'.',
    'Понятия: '+F.CPT().map(c=>c.id+' — '+c.title).join('; ')+'.'];
  const dyn=['Подписи чертежа: '+objs+'.',
    'Шагов в задаче: '+C.q.steps.length+'; студент на шаге '+k+' (с 0).'+(ctx.sel?' Студент выделил объект на чертеже.':''),
    /* S4 (AGENT_ASK_MEMO): прошлый ход — только номер шага, id частей и ключи подписей (не тексты вопроса и ответа) */
    ctx.memo?'Прошлый ход: ответ был про шаг '+ctx.memo.j+' (с 0), части '+(ctx.memo.parts.join(', ')||'—')+', объекты '+(ctx.memo.objs.join(', ')||'—')
      +'. Продолжение без своего объекта («а почему?», «а как проверить?», «а эта?», «не понял») — про прошлый ход: step = '+ctx.memo.j+', objs — пустой; свой объект или «дай ответ» — как обычно.':''].filter(Boolean);
  return {stat, dyn}; }

/* create({models, timeout, cache?}) → understand(text, {C, k, sel}) → анкета (src: model) | бросает Error {code: nomodel | timeout | json | schema | код ступени, rub}
   cache (H, Haiku): системная часть с cache_control — постоянная часть первой (cached) */
const fail=(code,msg,rub)=>{ const e=new Error(msg); e.code=code; e.rub=rub||0; return e; };
function create(o){ o=o||{}; const timeout=o.timeout||8000;
  async function understand(text,ctx){ if(!o.models||!o.models.reader) throw fail('nomodel','нет модели');
    const P=o.cache?cached(text,ctx):{messages:prompt(text,ctx), split:0}; let to, r;
    try{ r=await Promise.race([o.models.reader(P.messages,null,Object.assign({max:300, temperature:0, timeout},o.cache?{cache:true, cacheSplit:P.split}:{})), new Promise((_,rej)=>{ to=setTimeout(()=>rej(fail('timeout','таймаут')),timeout); })]).finally(()=>clearTimeout(to)); }
    catch(e){ if(e&&!e.code) e.code='error'; throw e; }
    const rub=+(r&&r.rub)||0, s=String(r&&r.content||''), m=s.match(/\{[\s\S]*\}/); if(!m) throw fail('json','не JSON',rub);
    let x; try{ x=JSON.parse(m[0]); }catch(e){ throw fail('json','не JSON',rub); }
    if(x&&typeof x==='object'&&!Array.isArray(x)) x.src='model';
    const I=O.index(ctx.C), v=F.validate(x,{keys:I.keys, steps:I.n}); if(!v.ok) throw fail('schema','не по схеме: '+v.errors.slice(0,3).join(', '),rub);
    return {form:v.value, rub, ms:r.ms|0}; }
  return {understand, prompt}; }
module.exports={create, prompt, cached};
