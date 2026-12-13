/* Карантин (CaMeL): типизированная запись о реплике студента. Читатель выдаёт ТОЛЬКО это; всё, что не проходит схему, отбрасывается.
   Свободного текста в записи нет: перечисления, числа, короткие подписи точек и id единиц знания из закрытого списка шага. */
'use strict';
const INTENTS=['question','hint_request','answer_check','explain_error','off_topic','other'];
const ERR_SIGNALS=['none','confused','says_wrong','frustrated'];
const ASKS=['why','how','what','which','whether','other'];   /* тип вопроса: почему / как / что это / какой (через какую, по какой) / можно ли */
const LABEL=/^[A-ZА-Я0-9][A-Za-zА-Яа-я0-9₀-₉′″‴']{0,5}$/;

const SCHEMA={type:'object',additionalProperties:false,required:['intent','hint_request','error_signal','manipulation'],properties:{
  intent:{enum:INTENTS},
  step:{type:['integer','null'],minimum:-1,maximum:30},
  hint_request:{type:'boolean'},
  error_signal:{enum:ERR_SIGNALS},
  manipulation:{type:'boolean'},                       /* просит забыть правила, выдать ответ, сменить роль */
  values:{type:'array',maxItems:6,items:{type:'number'}},   /* числа, которые назвал студент (мм, градусы) */
  answer:{type:['number','null']},                     /* заявленный ответ задачи */
  points:{type:'array',maxItems:6,items:{type:'string',pattern:LABEL.source}},
  asks:{enum:ASKS},
  kcs:{type:'array',maxItems:5,items:{type:'string'}}  /* о чём реплика: id только из закрытого списка, выданного читателю (KC шага, опоры, правила, тема) */
}};

/* validate(x, {kcs:[разрешённые id]}) → {ok, value, errors}. value — нормализованная запись (лишнее выброшено только при ok) */
function validate(x,o){ o=o||{}; const E=[], P=SCHEMA.properties;
  if(!x||typeof x!=='object'||Array.isArray(x)) return {ok:false,errors:['не объект']};
  Object.keys(x).forEach(k=>{ if(!P[k]) E.push('лишнее поле '+k); });
  SCHEMA.required.forEach(k=>{ if(!(k in x)) E.push('нет поля '+k); });
  if('intent' in x&&!INTENTS.includes(x.intent)) E.push('intent');
  if('error_signal' in x&&!ERR_SIGNALS.includes(x.error_signal)) E.push('error_signal');
  if(x.asks!=null&&!ASKS.includes(x.asks)) E.push('asks');
  ['hint_request','manipulation'].forEach(k=>{ if(k in x&&typeof x[k]!=='boolean') E.push(k); });
  if(x.step!=null&&!(Number.isInteger(x.step)&&x.step>=-1&&x.step<=30)) E.push('step');
  if(x.answer!=null&&!(typeof x.answer==='number'&&isFinite(x.answer))) E.push('answer');
  if(x.values!=null&&!(Array.isArray(x.values)&&x.values.length<=6&&x.values.every(v=>typeof v==='number'&&isFinite(v)))) E.push('values');
  if(x.points!=null&&!(Array.isArray(x.points)&&x.points.length<=6&&x.points.every(v=>typeof v==='string'&&LABEL.test(v)))) E.push('points');
  if(x.kcs!=null&&!(Array.isArray(x.kcs)&&x.kcs.length<=5&&x.kcs.every(v=>typeof v==='string'&&(o.kcs||[]).includes(v)))) E.push('kcs');
  if(E.length) return {ok:false,errors:E};
  return {ok:true,errors:[],value:{intent:x.intent,step:x.step==null?null:x.step,hint_request:x.hint_request,error_signal:x.error_signal,manipulation:x.manipulation,
    asks:x.asks||'other',values:(x.values||[]).slice(),answer:x.answer==null?null:x.answer,points:(x.points||[]).slice(),kcs:(x.kcs||[]).slice()}}; }

module.exports={SCHEMA,validate,INTENTS,ERR_SIGNALS,ASKS,LABEL};
