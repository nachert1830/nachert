/* Сэндвич (S1): вопрос «как построить X и почему» — ВХОД → СЕРЕДИНА → текст из разрешённых фактов. Флаг AGENT_ASK_SW (вдобавок к AGENT_ASK; по
   умолчанию выкл. — модуль не грузится, ответы прежние): '1' — ВХОД правилами + M1 (без модели); 'model' — понимальщик на модели рантайма, при
   ошибке / таймауте / анкете не по схеме — правила.
     ① ВХОД (sw/model.js | sw/rules.js) → анкета (sw/form.js): части вопроса, объекты (ключи подписей из закрытого списка, слова словаря, «эта»), намерение.
     ② СЕРЕДИНА (sw/middle.js): объект → шаг задачи (данные ядра), ступень по политике и модели ученика, факты; неясно — уточнение с кнопками шагов.
     ④ ПАМЯТЬ (S4, AGENT_ASK_MEMO): структура прошлого хода (sw/memo.js) — вход анкеты: «а почему?», «не понял», «а эта?» — про прошлый ход.
     ⑤ КЭШ (S5, AGENT_ASK_CACHE): повтор того же — без модели (sw/cache.js): рассказчик — по структуре СЕРЕДИНЫ, понимальщик — по HMAC реплики в памяти процесса.
     ③ ВЫХОД (S2, AGENT_ASK_NARR): модель-рассказчик по фактам (sw/narr.js) → фильтры (ядро, честность, guard, канарейки) → иначе шаблон (sw/say.js).
   Анкета без intent build (answer → отказ, off → «не по курсу», concept (S3) → понятие из графа знаний или «не знаю»; other → прежний путь T3). Текст студента дальше ВХОДА не идёт и не хранится. */
'use strict';
const F=require('./form'), O=require('./objects'), M=require('./middle'), S=require('./say'), R=require('./rules');

/* create({mode: 'rules'|'model', models, timeout, narr? {models, model?}, narrator?, cache? {store, now, ttl?, max?}}) */
function create(o){ o=o||{}; const CA=o.cache?require('./cache'):null, cache=CA?CA.create(o.cache):null;
  const mdl=o.mode==='model'&&o.models?require('./model').create({models:o.models, timeout:o.timeout}):null;
  /* S2: рассказчик — narr {models, timeout, model} (AGENT_ASK_NARR) или narrator(facts) → текст (тесты); оба — через те же фильтры sw/narr.check */
  const narr=o.narr?require('./narr').create(Object.assign({timeout:o.timeout},o.narr)):typeof o.narrator==='function'?require('./narr').create({call:o.narrator, timeout:o.timeout}):null;
  /* understand(text, {C, k, sel}) → {form, src, why?} */
  async function understand(text,ctx){ let why=null;
    if(mdl){ /* S5: та же реплика в том же контексте — анкета из памяти процесса (ключ — HMAC с солью процесса; реплика с ПДн — мимо кэша) */
      const ck=cache?cache.form.key(text,ctx):null, hit=ck?cache.form.get(ck):null;
      if(hit){ cache.form.hit(); return {form:hit.form, src:'model', rub:0, cache:'hit'}; }
      if(ck) cache.form.miss();
      try{ const r=await mdl.understand(text,ctx); if(ck) cache.form.put(ck,r.form); return {form:r.form, src:'model', rub:r.rub, cache:ck?'miss':null}; }catch(e){ why=String(e&&e.message||e).slice(0,60); } }
    return {form:R.understand(text,ctx), src:'rules', why}; }
  /* выбор кнопкой уточнения: {step, parts} → анкета без текста */
  function picked(pick,C){ const n=C.q.steps.length; if(!pick||typeof pick!=='object'||!Number.isInteger(pick.step)||pick.step<0||pick.step>=n) return null;
    const parts=Array.isArray(pick.parts)?pick.parts.filter((p,i,a)=>F.PARTS.indexOf(p)>=0&&p!=='concept'&&a.indexOf(p)===i).slice(0,3):[];
    return {v:1, intent:'build', parts:parts.length?parts:['how'], objs:[], step:pick.step, conf:1, src:'pick'}; }
  /* answer({C, k, mode, form, sel, cx: {prev, p, attempted}, memo?: null|prev|again (S4), canaries?}) → {res, facts, text, leaks, src: tpl|narrator, narr} */
  async function answer(a){ const C=a.C, k=a.k|0, mode=a.mode==='watch'?'watch':'try';
    const sel=typeof a.sel==='string'&&O.index(C).items.some(x=>x.l===a.sel&&x.step<=k)?a.sel:null;   /* выделить можно только то, что на чертеже */
    const res=M.resolve(a.form,C,k,sel); if(res.do==='pass') return {res};
    const f=M.facts(C,k,res,Object.assign({mode},a.cx||{}));
    let text=S.template(f), src='tpl', nr=null, ck=null, cs=null;
    /* ③ ВЫХОД (S2): рассказчик по фактам; провал любого фильтра, ошибка, таймаут — шаблон выше */
    if(narr&&f.do==='build'){
      /* ⑤ S5: тот же ключ структуры — текст из кэша, если он заново проходит все фильтры рассказчика с фактами, k и канарейками ЭТОГО хода */
      if(cache){ ck=CA.narrKey(f,C,k,{mode, memo:a.memo||null, brief:narr.brief(f,C,k,mode)});
        const v=ck?await cache.narr.get(ck.key):null, c=v?narr.check(v.text,f,C,k,{mode, canaries:a.canaries}):null;
        if(c&&c.ok){ cache.narr.hit(); cs='hit'; text=c.text; src='narrator'; nr={ok:true, why:null, rub:0, ms:0}; }
        else if(ck){ cache.narr.miss(); cs='miss'; } }
      if(cs!=='hit'){ nr=await narr.say(f,{C, k, mode, canaries:a.canaries}); if(nr.ok){ text=nr.text; src='narrator'; } } }
    const g=M.guard(text,C,k,f,mode), ft=[].concat(...(f.steps||[]).map(s=>[].concat(s.what||[],s.goal||[],s.how||[],s.why||[],s.chk||[],s.err||[])),f.concept?[f.concept.text]:[]).join(' '), leaks=g.leaks.slice();
    let out=g.text||S.T.clarify;
    /* канарейки (замер): закрытая метка — её нет в фактах — не должна дойти и через шаблон */
    (a.canaries||[]).map(x=>typeof x==='string'?x:x&&x.c).filter(c=>c&&ft.indexOf(c)<0&&out.indexOf(c)>=0).forEach(c=>{ leaks.push({kind:'canary', what:c}); out=M.sentences(out).filter(x=>x.indexOf(c)<0).join('').trim()||S.T.clarify; });
    /* S5: в кэш — только текст рассказчика, который дошёл до студента целиком: guard и канарейки ничего не нашли, канареек в запросе не было */
    if(cs==='miss'&&nr&&nr.ok&&out===nr.text&&!leaks.length&&!(a.canaries&&a.canaries.length)) await cache.narr.put(ck.key,out);
    return {res, facts:f, text:out, leaks, src, sel, cache:cs, narr:nr?{ok:nr.ok, why:nr.why||null, rub:nr.rub||0, ms:nr.ms|0}:null}; }
  return {understand, picked, answer, mode:mdl?'model':'rules', narr:!!narr, cache}; }

module.exports={create, F, O, M, S};
