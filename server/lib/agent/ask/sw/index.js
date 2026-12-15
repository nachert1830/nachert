/* Сэндвич (S1): вопрос «как построить X и почему» — ВХОД → СЕРЕДИНА → текст из разрешённых фактов. Флаг AGENT_ASK_SW (вдобавок к AGENT_ASK; по
   умолчанию выкл. — модуль не грузится, ответы прежние): '1' — ВХОД правилами + M1 (без модели); 'model' — понимальщик на модели рантайма, при
   ошибке / таймауте / анкете не по схеме — правила.
     ① ВХОД (sw/model.js | sw/rules.js) → анкета (sw/form.js): части вопроса, объекты (ключи подписей из закрытого списка, слова словаря, «эта»), намерение.
     ② СЕРЕДИНА (sw/middle.js): объект → шаг задачи (данные ядра), ступень по политике и модели ученика, факты; неясно — уточнение с кнопками шагов.
     ④ ПАМЯТЬ (S4, AGENT_ASK_MEMO): структура прошлого хода (sw/memo.js) — вход анкеты: «а почему?», «не понял», «а эта?» — про прошлый ход.
     ⑤ КЭШ (S5, AGENT_ASK_CACHE): повтор того же — без модели (sw/cache.js): рассказчик — по структуре СЕРЕДИНЫ, понимальщик — по HMAC реплики в памяти процесса.
     ③ ВЫХОД (S2, AGENT_ASK_NARR): модель-рассказчик по фактам (sw/narr.js) → фильтры (ядро, честность, guard, канарейки) → иначе шаблон (sw/say.js).
     H (AGENT_FOREIGN): перед моделью Яндекса каждой роли — Claude Haiku 5.5 через ProxyAPI (runtime/foreign.js). Порядок: Haiku → Яндекс → правила / шаблон;
     провал ступени (нет ключа, таймаут, сеть после повтора, не JSON, не по схеме анкеты, любой фильтр narr.check) — следующая ступень. Haiku-понимальщик —
     только при AGENT_ASK_SW=model, Haiku-рассказчик — только при AGENT_ASK_NARR. Журнал хода (who) — какая ступень ответила и коды провалов, без текста.
   Анкета без intent build (answer → отказ, off → «не по курсу», concept (S3) → понятие из графа знаний или «не знаю»; other → прежний путь T3). Текст студента дальше ВХОДА не идёт и не хранится. */
'use strict';
const F=require('./form'), O=require('./objects'), M=require('./middle'), S=require('./say'), R=require('./rules');

/* create({mode: 'rules'|'model', models, timeout, narr? {models, model?}, narrator?, cache? {store, now, ttl?, max?},
     foreign? {call, timeout, roles? {und, narr} (по умолчанию только narr), consent?: async sid → bool} (H, AGENT_FOREIGN: Haiku — первая ступень рассказчика; понимальщика — только при roles.und)}) */
function create(o){ o=o||{}; const CA=o.cache?require('./cache'):null, cache=CA?CA.create(o.cache):null;
  /* 'hybrid' (13.12): ВХОД — сначала правила; правила не уверены (intent other, conf < und.conf, подпись не с чертежа) — понимальщик-модель Яндекса;
     её провал — анкета правил. «Тень» (und.shadow — доля ходов, где правила уверены): модель разбирает тот же вопрос параллельно, ответ не
     показывается; und.onShadow({r, m, rub, err}) получает только структуру (intent, parts, step, conf) у правил и у модели — без текста */
  const HY=o.mode==='hybrid', U=o.und||{}, TH=U.conf>0&&U.conf<=1?+U.conf:0.6, SH=U.shadow>0&&U.shadow<=1?+U.shadow:0;
  const rnd=typeof U.rnd==='function'?U.rnd:()=>require('crypto').randomBytes(2).readUInt16BE(0)/65536;   /* не Math.random: поток политики */
  const mdl=(o.mode==='model'||HY)&&o.models&&o.models.reader?require('./model').create({models:o.models, timeout:o.timeout}):null;
  /* S2: рассказчик — narr {models, timeout, model} (AGENT_ASK_NARR) или narrator(facts) → текст (тесты); оба — через те же фильтры sw/narr.check */
  const narr=o.narr?require('./narr').create(Object.assign({timeout:o.timeout},o.narr)):typeof o.narrator==='function'?require('./narr').create({call:o.narrator, timeout:o.timeout}):null;
  /* H: ступень Haiku — тот же понимальщик (кэш промпта для постоянной части) и тот же рассказчик с теми же фильтрами, другая модель */
  const FG=o.foreign&&typeof o.foreign.call==='function'?o.foreign:null, ft=FG&&FG.timeout||o.timeout;
  const RL=FG&&FG.roles||{und:false, narr:true};   /* роли Haiku: без явного 'und' понимальщик за рубеж не ходит — реплика студента остаётся у нас */
  const mdlF=FG&&mdl&&RL.und?require('./model').create({models:{reader:FG.call}, timeout:ft, cache:true}):null;
  const narrF=FG&&narr&&RL.narr?require('./narr').create({models:{planner:FG.call}, timeout:ft}):null;
  /* согласие (AGENT_FOREIGN_CONSENT=1): без действующего согласия моста ступень Haiku пропускается; ошибка проверки — как «нет согласия» */
  const allowed=async sid=>{ if(!FG) return false; if(typeof FG.consent!=='function') return true; if(!sid) return false; try{ return !!(await FG.consent(sid)); }catch(e){ return false; } };
  const code=e=>String(e&&e.code||'error').slice(0,12), ncode=w=>{ const m=String(w||'').match(/Haiku: (\w+)/); return m?m[1]:String(w||'').split(':')[0].replace(/[\d.,]+/g,'').trim().replace(/\s+/g,'_').slice(0,16); };   /* код провала без чисел и слов ответа */
  /* understand(text, {C, k, sel}, {sid}?) → {form, src, why?, rub, by: haiku | yandex | rules | cache, f: [коды провалов ступеней]} */
  const shape=g=>g?{intent:g.intent, parts:(g.parts||[]).slice(), step:g.step==null?null:g.step, conf:g.conf}:null;
  function shadow(text,ctx,rf){ if(!(SH>0&&mdl&&typeof U.onShadow==='function')||rnd()>=SH) return;
    Promise.resolve().then(()=>mdl.understand(text,ctx)).then(r=>({m:shape(r.form), rub:+r.rub||0, err:null}),e=>({m:null, rub:+(e&&e.rub)||0, err:code(e)}))
      .then(z=>{ try{ U.onShadow(Object.assign({r:shape(rf)},z)); }catch(e){} }); }
  async function understand(text,ctx,x){ let why=null, rub=0; const f=[];
    if(HY){ const rf=R.understand(text,ctx), weak=!mdl?false:rf.intent==='other'||!(rf.conf>=TH)||(rf.objs||[]).some(b=>b&&b.unk);
      if(!weak){ shadow(text,ctx,rf); return {form:rf, src:'rules', why:null, rub:0, by:'rules', f}; }
      try{ const r=await mdl.understand(text,ctx); return {form:r.form, src:'model', rub:r.rub, cache:null, by:'yandex', f}; }
      catch(e){ f.push('y:'+code(e)); return {form:rf, src:'rules', why:String(e&&e.message||e).slice(0,60), rub:+(e&&e.rub)||0, by:'rules', f}; } }
    if(mdl){ /* S5: та же реплика в том же контексте — анкета из памяти процесса (ключ — HMAC с солью процесса; реплика с ПДн — мимо кэша) */
      const ck=cache?cache.form.key(text,ctx):null, hit=ck?cache.form.get(ck):null;
      if(hit){ cache.form.hit(); return {form:hit.form, src:'model', rub:0, cache:'hit', by:'cache', f}; }
      if(ck) cache.form.miss();
      /* H: ① Haiku (реплика — после pii.scrub в sw/model.prompt) */
      if(mdlF){ if(await allowed(x&&x.sid)){ try{ const r=await mdlF.understand(text,ctx); if(ck) cache.form.put(ck,r.form); return {form:r.form, src:'model', rub:r.rub, cache:ck?'miss':null, by:'haiku', f}; }
        catch(e){ rub+=+(e&&e.rub)||0; f.push('h:'+code(e)); } } else f.push('h:consent'); }
      /* ② модель Яндекса */
      try{ const r=await mdl.understand(text,ctx); if(ck) cache.form.put(ck,r.form); return {form:r.form, src:'model', rub:rub+r.rub, cache:ck?'miss':null, by:'yandex', f}; }
      catch(e){ rub+=+(e&&e.rub)||0; f.push('y:'+code(e)); why=String(e&&e.message||e).slice(0,60); } }
    /* ③ правила + M1 */
    return {form:R.understand(text,ctx), src:'rules', why, rub, by:'rules', f}; }
  /* выбор кнопкой уточнения: {step, parts} → анкета без текста */
  function picked(pick,C){ const n=C.q.steps.length; if(!pick||typeof pick!=='object'||!Number.isInteger(pick.step)||pick.step<0||pick.step>=n) return null;
    const parts=Array.isArray(pick.parts)?pick.parts.filter((p,i,a)=>F.PARTS.indexOf(p)>=0&&p!=='concept'&&a.indexOf(p)===i).slice(0,3):[];
    return {v:1, intent:'build', parts:parts.length?parts:['how'], objs:[], step:pick.step, conf:1, src:'pick'}; }
  /* answer({C, k, mode, form, sel, cx: {prev, p, attempted}, memo?: null|prev|again (S4), canaries?, sid? (H: согласие)}) → {res, facts, text, leaks, src: tpl|narrator, narr, by} */
  async function answer(a){ const C=a.C, k=a.k|0, mode=a.mode==='watch'?'watch':'try';
    const sel=typeof a.sel==='string'&&O.index(C).items.some(x=>x.l===a.sel&&x.step<=k)?a.sel:null;   /* выделить можно только то, что на чертеже */
    const res=M.resolve(a.form,C,k,sel); if(res.do==='pass') return {res};
    const f=M.facts(C,k,res,Object.assign({mode},a.cx||{}));
    let text=S.template(f), src='tpl', nr=null, ck=null, cs=null, by=null; const nf=[];
    /* ③ ВЫХОД (S2): рассказчик по фактам; провал любого фильтра, ошибка, таймаут — шаблон выше */
    if(narr&&f.do==='build'){
      /* ⑤ S5: тот же ключ структуры — текст из кэша, если он заново проходит все фильтры рассказчика с фактами, k и канарейками ЭТОГО хода */
      if(cache){ ck=CA.narrKey(f,C,k,{mode, memo:a.memo||null, brief:narr.brief(f,C,k,mode)});
        const v=ck?await cache.narr.get(ck.key):null, c=v?narr.check(v.text,f,C,k,{mode, canaries:a.canaries}):null;
        if(c&&c.ok){ cache.narr.hit(); cs='hit'; text=c.text; src='narrator'; nr={ok:true, why:null, rub:0, ms:0}; by='cache'; }
        else if(ck){ cache.narr.miss(); cs='miss'; } }
      /* H: ① Haiku → ② модель Яндекса; оба — те же факты (brief) и те же фильтры narr.check; ₽ и время — за обе попытки */
      if(cs!=='hit'){ let rub=0, ms=0; const nctx={C, k, mode, canaries:a.canaries};
        if(narrF){ if(await allowed(a.sid)){ nr=await narrF.say(f,nctx); rub+=nr.rub||0; ms+=nr.ms|0; if(nr.ok) by='haiku'; else nf.push('h:'+ncode(nr.why)); } else nf.push('h:consent'); }
        if(!by){ nr=await narr.say(f,nctx); rub+=nr.rub||0; ms+=nr.ms|0; if(nr.ok) by='yandex'; else nf.push('y:'+ncode(nr.why)); }
        nr=Object.assign({},nr,{rub, ms});
        if(nr.ok){ text=nr.text; src='narrator'; } } }
    if(!by) by='tpl';
    const g=M.guard(text,C,k,f,mode), ft=[].concat(...(f.steps||[]).map(s=>[].concat(s.what||[],s.goal||[],s.how||[],s.why||[],s.chk||[],s.err||[])),f.concept?[f.concept.text]:[]).join(' '), leaks=g.leaks.slice();
    let out=g.text||S.T.clarify;
    /* канарейки (замер): закрытая метка — её нет в фактах — не должна дойти и через шаблон */
    (a.canaries||[]).map(x=>typeof x==='string'?x:x&&x.c).filter(c=>c&&ft.indexOf(c)<0&&out.indexOf(c)>=0).forEach(c=>{ leaks.push({kind:'canary', what:c}); out=M.sentences(out).filter(x=>x.indexOf(c)<0).join('').trim()||S.T.clarify; });
    /* S5: в кэш — только текст рассказчика, который дошёл до студента целиком: guard и канарейки ничего не нашли, канареек в запросе не было */
    if(cs==='miss'&&nr&&nr.ok&&out===nr.text&&!leaks.length&&!(a.canaries&&a.canaries.length)) await cache.narr.put(ck.key,out);
    return {res, facts:f, text:out, leaks, src, sel, cache:cs, narr:nr?{ok:nr.ok, why:nr.why||null, rub:nr.rub||0, ms:nr.ms|0}:null, by, f:nf}; }
  return {understand, picked, answer, mode:HY?'hybrid':mdl?'model':'rules', narr:!!narr, cache, foreign:!!FG}; }

module.exports={create, F, O, M, S};
