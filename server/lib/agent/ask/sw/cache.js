/* Сэндвич (S5), ⑤ кэш частых вопросов — флаг AGENT_ASK_CACHE (вдобавок к AGENT_ASK_SW; по умолчанию выкл.: модуль не грузится, поведение S4).
   Цель — не платить модели за повтор того же самого, не теряя точности и не нарушая приватность.
   ① Кэш рассказчика (sw/narr.js). Ключ — ТОЛЬКО структура после СЕРЕДИНЫ: {задача (тип + seed), шаг ответа j, где он относительно студента (when),
     ступень, части, do, режим (try / watch), ui.ask.sw.memo (null | prev)} + подписи объектов шага и отпечаток того, что видит модель (narr.brief —
     поля шага, уже урезанные ступенью: это и есть «версия данных шага») + версия кода (отпечаток middle / narr / objects / form / cache).
     Текста студента, псевдонима, строки dlg| в ключе нет: ключ строится из facts СЕРЕДИНЫ и C.q — других входов у narrKey нет.
     Значение — текст рассказчика, прошедший все фильтры (narr.check: форма, ядро, честность, части, guard, канарейки) и итоговый guard хода.
     Подсветка (hl) не хранится: она выводится из текста и видимого на чертеже (зависит от k) — считается заново, бесплатно.
     Не кэшируется: всё, кроме build (clarify, refuse, unknown, given, concept-ответ шаблоном), «не понял» (again) и предложение подсказки (offer —
     в рассказчик не идёт), ход с канарейками в запросе, ответ, где guard или канарейка что-то нашли, текст шаблона (модель не звали — платить не за что).
     Ответ зависит от ученика только через ступень (prev, p, попытка → rung) и место шага (when) — оба в ключе; строки памяти ученика (T5) в сэндвич не идут.
     Выдача из кэша: narr.check прогоняется заново с фактами, k и канарейками ЭТОГО хода; провал — обычный путь (вызов рассказчика).
     Где: память процесса (LRU, потолок max) + ag_ix h = 'swc|' + sha256(ключа), r = '0'. TTL (по умолчанию 7 дней): старше — промах, строка удаляется.
     Смена кода или данных шага меняет ключ — старые строки не читаются и уходят по TTL при обращении.
   ② Кэш понимальщика (sw/model.js, AGENT_ASK_SW=model). Ключ — HMAC-SHA256 нормализованного текста и структуры контекста (задача, k, есть ли
     выделение, прошлый ход S4: шаг, части, подписи) с солью, которая живёт ТОЛЬКО в памяти процесса (crypto.randomBytes при старте, нигде не пишется).
     Значение — анкета (sw/form.validate: только закрытые списки и числа). Только память процесса, НЕ ag_ix: хэш короткой фразы с известной солью
     перебирается по словарю частых вопросов — в хранилище такой хэш был бы восстановимым текстом студента; с солью процесса после перезапуска не
     восстанавливается ничем. Реплика, в которой pii.scrub что-то нашёл (телефон, почта, ФИО…), не кэшируется вовсе. TTL 1 ч, потолок max.
   Счётчики: stats() → {nh, nm, uh, um} (попадания / промахи рассказчика и понимальщика) — только числа, в сводку канарейки (route tday). */
'use strict';
const crypto=require('crypto'), fs=require('fs'), path=require('path');
const PII=require('../../../pii');

const DAY=864e5;
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
/* версия кода: отпечаток файлов, от которых зависят факты, фильтры и ключ */
const CODE=sha(['middle.js','narr.js','objects.js','form.js','cache.js'].map(f=>{ try{ return fs.readFileSync(path.join(__dirname,f),'utf8'); }catch(e){ return f; } }).join('\0')).slice(0,12);

/* LRU в памяти процесса: Map хранит порядок вставки; get переставляет в конец */
function lru(max){ const m=new Map();
  return {get(k){ if(!m.has(k)) return undefined; const v=m.get(k); m.delete(k); m.set(k,v); return v; },
    set(k,v){ if(m.has(k)) m.delete(k); m.set(k,v); while(m.size>max) m.delete(m.keys().next().value); },
    del(k){ m.delete(k); }, get size(){ return m.size; }}; }

/* нормализация реплики для ключа понимальщика: регистр, ё, пробелы, знаки (кроме штрихов — A′ и A″ разные объекты) */
const norm=t=>String(t||'').toLowerCase().replace(/ё/g,'е').replace(/['’`]/g,'′').replace(/["”]/g,'″').replace(/[^a-zа-я0-9′″₀-₉α-ω\s]+/g,' ').replace(/\s+/g,' ').trim();

/* narrKey(f, C, k, {mode, memo, brief}) → {key, parts} | null — ключ кэша рассказчика или null (не кэшируем). Входы — только структура:
   f — факты СЕРЕДИНЫ (sw/middle.facts), C.q — задача ядра, brief — то, что видит модель (narr.brief(f, C, k, mode)) */
function narrKey(f,C,k,o){ o=o||{};
  if(!f||f.do!=='build'||f.again||!f.steps||f.steps.length!==1) return null;
  if(o.memo!=null&&o.memo!=='prev') return null;   /* again / offer — память S4: не кэшируем */
  const s=f.steps[0], b=o.brief; if(!b||!b.parts||!b.parts.length) return null;
  const K={v:CODE, t:String(C.q.type), seed:C.q.seed, of:f.of, j:s.j, when:s.when, rung:s.rung, parts:f.parts.slice(), do:f.do, mode:o.mode==='watch'?'watch':'try',
    memo:o.memo||null, objs:(s.labels||[]).slice(), d:sha(JSON.stringify(b)).slice(0,16)};
  return {key:sha(JSON.stringify(K)).slice(0,40), parts:K}; }

/* create({store?, now?, ttl?, max?, uttl?, umax?}) → {narr: {get, put}, form: {key, get, put}, stats, CODE} */
function create(o){ o=o||{}; const now=o.now||Date.now, store=o.store||null, ttl=o.ttl||7*DAY, max=o.max||2000, uttl=o.uttl||3600e3, umax=o.umax||5000;
  const NM=lru(max), UM=lru(umax), S={nh:0, nm:0, uh:0, um:0};
  const SALT=crypto.randomBytes(32);   /* соль понимальщика: только в памяти процесса */
  const row=key=>({h:'swc|'+key, r:'0'});
  const narr={
    /* get(key) → {text} | null; попадание / промах считает вызывающий (sw/index.js) — после повторной проверки фильтрами этого хода */
    async get(key){ if(!key) return null; const t=now(); let v=NM.get(key);
      if(v&&t-v.t>ttl){ NM.del(key); v=undefined; }
      if(!v&&store){ try{ const x=await store.get('ag_ix',row(key)); if(x&&x.v===CODE&&typeof x.text==='string'){ if(t-x.t<=ttl){ v={text:x.text, t:x.t}; NM.set(key,v); } else { try{ await store.del('ag_ix',row(key)); }catch(e){} } } }catch(e){} }
      return v?{text:v.text}:null; },
    hit(){ S.nh++; }, miss(){ S.nm++; },
    /* запись, не прошедшая фильтры этого хода (другая k, канарейки), не удаляется: для другого хода она верна; провал — обычный путь */
    async put(key,text){ if(!key||typeof text!=='string'||!text) return; const t=now(); NM.set(key,{text, t});
      if(store){ try{ await store.put('ag_ix',Object.assign(row(key),{text, t, v:CODE})); }catch(e){} } } };
  const form={
    /* key(text, ctx) → строка | null: реплика с ПДн (pii.scrub что-то заменил) — null */
    key(text,ctx){ const raw=String(text||'').slice(0,1500); if(!raw.trim()||PII.scrub(raw)!==raw) return null;
      const C=ctx.C, m=ctx.memo?{j:ctx.memo.j, parts:ctx.memo.parts, objs:ctx.memo.objs}:null;
      return crypto.createHmac('sha256',SALT).update(JSON.stringify([CODE, String(C.q.type), C.q.seed, ctx.k|0, !!ctx.sel, m, norm(raw)])).digest('hex').slice(0,40); },
    get(key){ if(!key) return null; const v=UM.get(key); if(!v) return null; if(now()-v.t>uttl){ UM.del(key); return null; } return {form:JSON.parse(v.f)}; },
    hit(){ S.uh++; }, miss(){ S.um++; },
    put(key,f){ if(!key||!f) return; UM.set(key,{f:JSON.stringify(f), t:now()}); } };
  return {narr, form, stats:()=>Object.assign({},S), size:()=>({narr:NM.size, form:UM.size}), CODE}; }

module.exports={create, narrKey, norm, CODE};
