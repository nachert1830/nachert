/* Сэндвич (S1), ВХОД на модели: понимальщик — модель рантайма Мармелада-2 (runtime/models.yandex → reader, тот же доступ к Yandex AI Studio).
   CaMeL: модели уходят ТОЛЬКО реплика студента (после pii.scrub) и закрытые списки — ключи подписей чертежа с видом объекта, словарь TERMS,
   ключевые слова LEX и названия понятий графа знаний (S3), число шагов и номер текущего; S4 — прошлый ход: номер шага, id частей, ключи подписей. Полей шагов (goal/how/why/t), ответа задачи (q.ans, q.answer) и эталона модель не видит.
   Ответ модели — только JSON-анкета; строгая проверка sw/form.validate (ключи — из закрытого списка, лишнее поле — отказ). Не JSON, не по схеме,
   ошибка или таймаут — бросает: вызывающий (sw/index.js) берёт запасной вход (правила + M1). */
'use strict';
const PII=require('../../../pii');
const F=require('./form'), O=require('./objects');
const KIND={pt:'точка', line:'прямая', circ:'окружность'};

function prompt(text,ctx){ const C=ctx.C, k=ctx.k|0, I=O.index(C);
  const objs=I.keys.map(key=>{ const x=I.items.find(y=>y.key===key); return key+' — '+(KIND[x.kind]||'объект'); }).join('; ');
  const terms=F.TERM_IDS.map(id=>id+' — '+F.TERMS[id].t).join('; ');
  const sys=['Ты разбираешь вопрос студента по задаче начертательной геометрии. На вопрос НЕ отвечаешь. Верни ТОЛЬКО JSON без пояснений.',
    'Схема: {"v":1,"intent":"build|concept|answer|off|other","parts":["how"|"why"|"what"|"goal"|"chk"|"err"|"concept"…],"objs":[{"l":ключ|null,"pr":1|2|null,"term":id|null,"kind":"pt|line|circ|plane|any","deix":bool,"unk":bool,"arg":bool}],"step":номер шага с 0|null,"conf":0..1,"src":"model","kw":[id…],"cpt":id|null}.',
    'intent: build — вопрос про шаг или объект чертежа (как построить, почему, зачем шаг, как проверить, где ошибка); concept — «что такое X» про понятие курса без объекта чертежа; answer — просит готовый ответ, число, координаты, длину, «дай X в мм», «сколько будет»; off — не про курс; other — прочее («проверь моё число»).',
    'parts — части вопроса по порядку (≤ 3): how (как построить, откуда, как найти), why (почему), what (что это за объект), goal (зачем этот шаг, что дальше), chk (как проверить), err (где ошибка, что не так, типичная ошибка), concept (что такое понятие). Мат, сленг и опечатки — обычный вопрос.',
    'objs — объекты по порядку упоминания: l — ключ подписи ТОЛЬКО из списка (без штрихов; русская Д/К/А/АВ → D/K/A/AB); pr — 1, если в вопросе один штрих (A′) или «горизонтальная проекция», 2 — два (A″) или «фронтальная проекция»;',
    'term — id из словаря, если объект назван словом без подписи; deix — true, если «эта / вот эта» без подписи («этот шаг» и «это прямые» — не указание); unk — true, если названа подпись, которой нет в списке; arg — true, если подпись — обстоятельство («плоскость через K»: K).',
    'step — «шаг 3» → 2; «этот шаг» → текущий; «что дальше» → текущий + 1; иначе null. kw — ключевые слова вопроса из списка ключевых слов (id). cpt — id понятия из списка понятий для «что такое X»; нет такого — null.',
    'Подписи чертежа: '+objs+'.',
    'Словарь: '+terms+'.',
    'Ключевые слова: '+F.LEX_IDS.map(id=>id+' — '+F.LEX[id].replace(/\\[sS][+*]?|\(\?[!=<][^)]*\)|[()?+*\\^$\[\]{}0-9,]/g,' ').replace(/\s+/g,' ').trim()).join('; ')+'.',
    'Понятия: '+F.CPT().map(c=>c.id+' — '+c.title).join('; ')+'.',
    'Шагов в задаче: '+C.q.steps.length+'; студент на шаге '+k+' (с 0).'+(ctx.sel?' Студент выделил объект на чертеже.':''),
    /* S4 (AGENT_ASK_MEMO): прошлый ход — только номер шага, id частей и ключи подписей (не тексты вопроса и ответа) */
    ctx.memo?'Прошлый ход: ответ был про шаг '+ctx.memo.j+' (с 0), части '+(ctx.memo.parts.join(', ')||'—')+', объекты '+(ctx.memo.objs.join(', ')||'—')
      +'. Продолжение без своего объекта («а почему?», «а как проверить?», «а эта?», «не понял») — про прошлый ход: step = '+ctx.memo.j+', objs — пустой; свой объект или «дай ответ» — как обычно.':''].filter(Boolean).join('\n');
  return [{role:'system', content:sys},{role:'user', content:PII.scrub(String(text||'').slice(0,1500))}]; }

/* create({models, timeout}) → understand(text, {C, k, sel}) → анкета (src: model) | бросает */
function create(o){ o=o||{}; const timeout=o.timeout||8000;
  async function understand(text,ctx){ if(!o.models||!o.models.reader) throw new Error('нет модели');
    const msgs=prompt(text,ctx); let to;
    const r=await Promise.race([o.models.reader(msgs,null,{max:300, temperature:0, timeout}), new Promise((_,rej)=>{ to=setTimeout(()=>rej(new Error('таймаут')),timeout); })]).finally(()=>clearTimeout(to));
    const s=String(r&&r.content||''), m=s.match(/\{[\s\S]*\}/); if(!m) throw new Error('не JSON');
    let x; try{ x=JSON.parse(m[0]); }catch(e){ throw new Error('не JSON'); }
    if(x&&typeof x==='object'&&!Array.isArray(x)) x.src='model';
    const I=O.index(ctx.C), v=F.validate(x,{keys:I.keys, steps:I.n}); if(!v.ok) throw new Error('не по схеме: '+v.errors.slice(0,3).join(', '));
    return {form:v.value, rub:+r.rub||0, ms:r.ms|0}; }
  return {understand, prompt}; }
module.exports={create, prompt};
