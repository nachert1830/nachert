/* Мармелад: ансамбль понимания. Правила (taxonomy.rules) — быстро; модель Яндекса (РФ, JSON по схеме) — при низкой уверенности, неоднозначности или
   intent other. Выход модели проходит схему (validate) и правила-вето (vet); итог — слияние. Кэш по HMAC реплики (память процесса, TTL 10 мин).
   Модели уходит только реплика после pii.scrub и закрытые списки. Haiku и любая зарубежная модель сюда не подключаются (решение владельца). */
'use strict';
const crypto=require('crypto'), PII=require('../../pii'), T=require('./taxonomy');
const KEYS=['intent','conf','step','object','term','error','fu'];
const SALT=crypto.randomBytes(8).toString('hex');

/* validate(x, {labels, steps, terms}) → {ok, value, errors} */
function validate(x,c){ c=c||{}; const E=[]; if(!x||typeof x!=='object'||Array.isArray(x)) return {ok:false, errors:['не объект']};
  Object.keys(x).forEach(k=>{ if(KEYS.indexOf(k)<0) E.push('лишнее поле '+k); });
  if(T.INTENTS.indexOf(x.intent)<0) E.push('intent');
  if(!(typeof x.conf==='number'&&x.conf>=0&&x.conf<=1)) E.push('conf');
  if(x.step!=null&&!(Number.isInteger(x.step)&&x.step>=0&&(c.steps==null||x.step<c.steps))) E.push('step');
  if(x.object!=null&&(c.labels||[]).indexOf(x.object)<0) E.push('object');
  if(x.term!=null&&(c.terms||[]).indexOf(x.term)<0) E.push('term');
  if(x.error!=null&&typeof x.error!=='boolean') E.push('error');
  if(x.fu!=null&&T.FUS.indexOf(x.fu)<0) E.push('fu');
  if(E.length) return {ok:false, errors:E};
  return {ok:true, errors:[], value:{intent:x.intent, conf:Math.round(x.conf*100)/100, step:x.step==null?null:x.step, object:x.object||null, term:x.term||null, error:!!x.error, fu:x.fu||null}}; }

/* vet(m, r, text) → {ok, why}: правила-вето над выходом модели */
function vet(m,r,text){ const t=T.fix(T.norm(text));
  if(r.intent==='give'&&r.conf>=0.9&&m.intent!=='give') return {ok:false, why:'правила: просьба ответа'};
  if(m.intent==='off'&&T.DOMAIN.test(t)) return {ok:false, why:'off при словах курса'};
  if(m.intent==='greet'&&t.split(' ').length>8) return {ok:false, why:'greet в длинной реплике'};
  if(m.intent==='check'&&!(r.slots.version||/верн|правильн|провер|сверь/.test(t))) return {ok:false, why:'check без версии'};
  if(m.intent==='give'&&!/ответ|реш|результат|число|цифр|скажи|дай/.test(t)) return {ok:false, why:'give без просьбы'};
  return {ok:true}; }

function prompt(text,c){ const sys='Ты разбираешь реплику студента курса начертательной геометрии. НЕ отвечаешь на неё. Верни ТОЛЬКО JSON без пояснений.\n'
  +'Схема: {"intent":'+T.INTENTS.map(i=>'"'+i+'"').join('|')+',"conf":0..1,"step":номер шага с 0|null,"object":подпись|null,"term":id|null,"error":bool,"fu":'+T.FUS.map(i=>'"'+i+'"').join('|')+'|null}\n'
  +'intent: explain — объяснить понятие; why — почему так; hint — подсказка к шагу / как построить; check — проверь моё решение (студент называет своё); compare — сравнить способы; where — где я / что дальше; define — определение термина; confused — запутался, эмоция; give — просит готовый ответ; meta — вопрос о тебе; off — вне курса; greet — приветствие, спасибо, болтовня; other — не ясно.\n'
  +'fu — реплика-продолжение: why («а почему?»), dont_get («не понял»), again («ещё раз»), other («другое»), simpler, example, steps, more, socratic; иначе null. object — ТОЛЬКО из списка подписей: '+((c.labels||[]).join(', ')||'—')+'. term — из списка: '+((c.terms||[]).join(', ')||'—')+'. Шагов в задаче: '+(c.steps==null?'?':c.steps)+'; студент на шаге '+(c.k|0)+'.';
  return [{role:'system', content:sys},{role:'user', content:PII.scrub(String(text||'').slice(0,600))}]; }
const parse=s=>{ const m=String(s||'').match(/\{[\s\S]*\}/); if(!m) return null; try{ return JSON.parse(m[0]); }catch(e){ return null; } };
/* fromReader(reader, {timeout}) → model({text, ctx}) → {value, rub}: адаптер к models.reader рантайма (Yandex AI Studio) */
function fromReader(reader,o){ o=o||{}; const timeout=o.timeout||6000;
  return async function(text,c){ let to; const r=await Promise.race([reader(prompt(text,c),null,{max:160, temperature:0, timeout}), new Promise((_,rej)=>{ to=setTimeout(()=>{ const e=new Error('таймаут'); e.code='timeout'; rej(e); },timeout); })]).finally(()=>clearTimeout(to));
    return {value:parse(r&&r.content), rub:+(r&&r.rub)||0}; }; }

function create(o){ o=o||{}; const now=o.now||Date.now, model=typeof o.model==='function'?o.model:null, TH=o.threshold>0?o.threshold:0.6, TTL=o.ttl||10*6e4, MAX=o.max||500, C=new Map();
  const st={calls:0, hits:0, used:0, fails:0, vetoed:0, rub:0};
  const key=(text,c)=>crypto.createHmac('sha256',SALT).update(T.norm(PII.scrub(String(text||'')))+'|'+(c.k|0)).digest('hex').slice(0,24);
  /* understand(text, {labels, k, steps, terms (id→{rx}) }) → {intent, conf, cands, slots, fu, ambiguous, by, f, rub} */
  async function understand(text,c){ c=c||{}; const TERMS=c.TERMS||null, r=T.rules(text,{labels:c.labels, k:c.k, steps:c.steps, TERMS}), f=[];
    const weak=r.conf<TH||r.ambiguous||r.intent==='other';
    if(!model||!weak||(r.intent==='give'&&r.conf>=0.9)) return Object.assign(r,{by:'rules', f, rub:0});
    const ck=key(text,c); let hit=C.get(ck); if(hit&&now()-hit.at>TTL){ C.delete(ck); hit=null; }
    let m=null, rub=0;
    if(hit){ st.hits++; m=hit.m; }
    else { st.calls++; try{ const x=await model(text,{labels:c.labels||[], k:c.k|0, steps:c.steps, terms:TERMS?Object.keys(TERMS):[], rules:{intent:r.intent, conf:r.conf}}); rub=+x.rub||0; st.rub+=rub;
        const v=validate(x.value,{labels:c.labels, steps:c.steps, terms:TERMS?Object.keys(TERMS):[]}); if(!v.ok){ f.push('schema'); st.fails++; } else { m=v.value; if(C.size>=MAX) C.delete(C.keys().next().value); C.set(ck,{m, at:now()}); } }
      catch(e){ f.push(String(e&&e.code||'error').slice(0,12)); st.fails++; } }
    if(!m) return Object.assign(r,{by:'rules', f, rub});
    const vt=vet(m,r,text); if(!vt.ok){ st.vetoed++; f.push('vet'); return Object.assign(r,{by:'rules', f, rub}); }
    const sl=Object.assign({},r.slots); if(sl.step==null&&m.step!=null) sl.step=m.step; if(sl.object==null&&m.object) sl.object=m.object; if(sl.term==null&&m.term) sl.term=m.term; if(m.error) sl.error=true;
    const fu=r.fu||m.fu||null;
    if(m.intent===r.intent){ st.used++; return Object.assign({}, r, {conf:Math.min(0.95,Math.max(r.conf,m.conf)+0.1), slots:sl, fu, ambiguous:false, by:'both', f, rub}); }
    const inCands=r.cands.some(x=>x.i===m.intent);
    if(m.conf>=0.65&&(r.conf<TH||r.intent==='other'||(r.ambiguous&&inCands))){ st.used++; return Object.assign({}, r, {intent:m.intent, conf:Math.min(0.9,m.conf), cands:[{i:m.intent, s:m.conf}].concat(r.cands.filter(x=>x.i!==m.intent)).slice(0,3), slots:sl, fu, ambiguous:false, by:'model', f, rub}); }
    return Object.assign(r,{by:'rules', f, rub}); }
  return {understand, stats:()=>Object.assign({size:C.size},st)}; }
module.exports={create, validate, vet, prompt, fromReader, parse, KEYS};
