/* Мармелад-2: мост «лаборатория / сайт → ученик агента». Только за флагом AGENT_BRIDGE (route.js; по умолчанию выкл.: маршрутов нет).
   Лаборатория собирает поведение по анонимному id браузера (lid), агент живёт по ученику (sid = id аккаунта). Мост связывает их
   ТОЛЬКО с согласия ученика и ТОЛЬКО вперёд: события lid раньше согласия не связываются никогда.
     CONSENT = {ver, scope:'behavior', text} — текст согласия технической строкой (экран согласия — владелец);
     create({store, now?, stepOf?}) →
       consent(sid, {ver, scope, lid?}) → запись {sid, ver, at, scope} (повтор при действующем согласии — та же запись);
         ver ≠ CONSENT.ver или scope ≠ 'behavior' → ошибка code 'consent_ver' | 'consent_scope'; lid уже связан с другим учеником → 'lid_taken';
       status(sid) → {on, ver, at, scope, cur, stale} — stale: согласие на прежний текст (нужно согласиться заново);
       link(sid, lid) → {lid, from} — связать браузер (только при действующем согласии; from = сейчас, не раньше согласия);
       ingest(sid, {lid, bid, ev:[строки формата lab]}) → {ok, consent, n, dup, skip} — живой приём; ключ повтора = lid|bid|номер;
       sync(sid, rows) → то же из строк таблицы lab ({id, lid, ts, e, ...}: время и поля уже серверные); ключ повтора = id строки,
         строки с ts раньше связи (from) — пропуск («только вперёд»);
       revoke(sid) → {deleted} — отзыв: удалить все поведенческие записи ученика (ui|sid: события моста и шторки, ходы агента), связи lid и ключи повтора; запись согласия — с revoked_at;
       list(sid) → события моста ученика.
     map(row, last) → [событие ученика] — чистая функция (строка лаборатории после lab.clean → события шторки, как ui/contract).
   Без согласия мост ничего не пишет (ни событий, ни ключей, ни связи). Браузеру не верим: каждая строка проходит серверную проверку
   лаборатории (server/lib/lab → clean: только известные поля и значения), время — серверное, поля ученика — только из отображения.
   Исходы ядра (/api/agent/ev → learner, prov browser-kernel) идут в модель ученика как раньше, без согласия: они нужны для обучения
   ученика и пишутся агентом самим; мост их НЕ дублирует (исход лаборатории — только контекстом ag_core, по согласию) и при отзыве их не трогает.
   Отображение (что видит features/):
     stp {t, sd, k, m, s} — ag_vis leave (s сек на ПРЕДЫДУЩЕМ шаге того же варианта, видимая вкладка) и ag_step {from} (назад, если k < from);
     stp без m (V5 «Сверить») — ag_rul check; dzout — ag_vis hide (ушёл со страницы);
     gs {ms, ok} — ag_vis try (мс до ответа) и ag_core {ok}; res {ok, h} · retry {ok} · pred {ok} — ag_core (Δ ядра: исход и подсказок hn);
     stuck {sig, a} — показ: sig idle → ag_idle 150 с, sig back → ag_step назад; ag_offer {mo:'stuck', a show|go|no} (off → no);
     dzstk {sig, a sig|show} — то же без ag_offer; a = go | no у dzstk, gap, back, fade, dzq, dzpl, bank, aar, expl, conf → ag_act {act:'lab_'+e, a};
       a = show у них — ag_act {a:'show'} (показ сайтом, не действие студента; отклик его не считает).
   Хранилище — ag_ix:
     'cons|'+sid  r '0'          — согласие {sid, ver, at, scope, lid?, revoked_at?}; 'consl|'+sid r время36|n — журнал (согласие / отзыв, без текста);
     'blid|'+lid  r '0'          — связь {sid, from}; 'bsid|'+sid r lid — обратная связь (для отзыва);
     'bkey|'+sid  r ключ         — ключ повтора (идемпотентность);  'bpos|'+sid r тема:вариант — последний шаг варианта (для from);
     'ui|'+sid    r время36|…    — события моста рядом с событиями шторки (features/), с prov 'bridge' и src 'lab' | 'site'. */
'use strict';
const crypto=require('crypto');
const {IX,t36}=require('../store');
const SEC=1e3;
const CONSENT=Object.freeze({ver:'b1-2026-12-12', scope:'behavior',
  text:'Разрешаю связать моё поведение на сайте (время на шаге в видимой вкладке, скрытие вкладки, возвраты по шагам, нажатия на подсказки и предложения) '+
    'с моим аккаунтом, чтобы Мармелад подстраивался под меня. Связь действует только с этого момента — прошлые анонимные записи не связываются. '+
    'Согласие можно отозвать в любой момент: связанные записи о поведении удаляются. Результаты проверки решений собираются для обучения и без этого согласия.'});
const ID=/^[A-Za-z0-9_.:\/#@-]{1,100}$/, LID=/^[a-z0-9]{16}$/, BID=/^[A-Za-z0-9_-]{6,40}$/, BATCH=20;
const ASKS=['dzstk','gap','back','fade','dzq','dzpl','bank','aar','expl','conf','stuck'];
const CORE=['gs','res','retry','pred'];
const bad=(code,msg)=>{ const e=new Error(msg||code); e.code=code; throw e; };
const h12=s=>crypto.createHash('sha256').update(String(s)).digest('hex').slice(0,24);
/* вариант лаборатории → seed шторки: число — как у сайта; иначе строка (позиция всё равно своя у варианта) */
const seedOf=sd=>/^\d{1,10}$/.test(String(sd))&&+sd<=2147483647?+sd:String(sd==null?'0':sd);

/* одна проверенная строка → события ученика. last(key) → прошлый шаг варианта или null; возвращает {ev, pos?} — pos: новый шаг варианта */
function map(x,last){ if(!x||typeof x!=='object') return {ev:[]}; const e=x.e, out=[];
  const at=(o)=>Object.assign({t:String(x.t==null?'-':x.t), seed:seedOf(x.sd), k:x.k==null?0:x.k},o);
  const ask=a=>a==='go'||a==='no'?a:a==='off'?'no':a==='show'||a==='sig'||a==null?'show':null;
  if(e==='stp'&&x.m){ const key=x.t+'|'+x.sd, pk=last?last(key):null;
    if(x.s!=null&&pk!=null) out.push(at({e:'ag_vis', why:'leave', ms:Math.max(0,x.s)*SEC, k:pk}));
    out.push(at({e:'ag_step', from:pk==null?x.k:pk}));
    return {ev:out, pos:{key, k:x.k}}; }
  if(e==='stp') return {ev:[at({e:'ag_rul', w:'check'})]};
  if(e==='dzout') return {ev:[at({e:'ag_vis', why:'hide', ms:0})]};
  if(e==='gs'){ const g=o=>Object.assign({t:String(x.sec), seed:String(x.id), k:x.k},o);
    if(x.ms!=null) out.push(g({e:'ag_vis', why:'try', ms:x.ms})); out.push(g({e:'ag_core', kind:'gs', ok:x.ok?1:0})); return {ev:out}; }
  if(CORE.indexOf(e)>=0){ const o={e:'ag_core', kind:e, ok:x.ok?1:0}; if(e==='res') o.hn=x.h|0;   /* hn: h занято ключом хранилища */ return {ev:[at(o)]}; }
  if(ASKS.indexOf(e)>=0){ const a=ask(x.a); if(!a) return {ev:[]};
    if((e==='stuck'||e==='dzstk')&&a==='show'){ if(x.sig==='idle') out.push(at({e:'ag_idle', ms:150*SEC}));
      if(x.sig==='back') out.push(at({e:'ag_step', k:Math.max(0,(x.k|0)-1), from:x.k|0})); }
    if(e==='stuck') out.push(at({e:'ag_offer', mo:'stuck', a, src:'lab'}));
    else if(!(e==='dzstk'&&a==='show')) out.push(at({e:'ag_act', act:'lab_'+e, a}));
    return {ev:out}; }
  return {ev:[]}; }

function create(o){ o=o||{}; const store=o.store; if(!store) throw new Error('bridge: store'); const now=o.now||Date.now, stepOf=o.stepOf||null;
  const labClean=o.clean||(x=>require('../../lab').clean(x));
  const CK=sid=>({h:'cons|'+sid, r:'0'}), LK=lid=>({h:'blid|'+lid, r:'0'});
  const okSid=sid=>{ if(!ID.test(String(sid==null?'':sid))) bad('sid'); return String(sid); };
  async function journal(sid,what,ver){ const n=await store.incr('ag_cfg','bridge|seq','v',1);
    await store.put(IX,{h:'consl|'+sid, r:t36(now())+'|'+n, what, ver, at:now()}); }
  async function cur(sid){ const c=await store.get(IX,CK(sid)); return c&&!c.revoked_at?c:null; }
  async function status(sid){ sid=okSid(sid); const c=await cur(sid);
    return c?{on:c.ver===CONSENT.ver, ver:c.ver, at:c.at, scope:c.scope, cur:CONSENT.ver, stale:c.ver!==CONSENT.ver}:{on:false, cur:CONSENT.ver}; }
  async function link(sid,lid){ sid=okSid(sid); if(!LID.test(String(lid||''))) bad('lid');
    const c=await cur(sid); if(!c||c.ver!==CONSENT.ver) bad('no_consent','нет согласия');
    const L=await store.get(IX,LK(lid)); if(L&&L.sid!==sid) bad('lid_taken','браузер уже связан с другим учеником');
    if(L) return {lid, from:L.from};
    const from=Math.max(now(),c.at); await store.put(IX,Object.assign(LK(lid),{sid, from}),{ifNotExists:true});
    const L2=await store.get(IX,LK(lid)); if(!L2||L2.sid!==sid) bad('lid_taken','браузер уже связан с другим учеником');
    await store.put(IX,{h:'bsid|'+sid, r:lid, lid, from:L2.from}); return {lid, from:L2.from}; }
  async function consent(sid,b){ sid=okSid(sid); b=b||{};
    if(b.scope!==CONSENT.scope) bad('consent_scope','согласие только на scope behavior');
    if(b.ver!==CONSENT.ver) bad('consent_ver','текст согласия изменился — обнови страницу');
    if(b.lid!=null&&!LID.test(String(b.lid))) bad('lid');
    let c=await cur(sid);
    if(!c||c.ver!==CONSENT.ver){ c={sid, ver:CONSENT.ver, at:now(), scope:CONSENT.scope}; await store.put(IX,Object.assign(CK(sid),c)); await journal(sid,'consent',c.ver); }
    if(b.lid!=null) await link(sid,b.lid);
    return {sid:c.sid, ver:c.ver, at:c.at, scope:c.scope}; }
  async function list(sid){ sid=okSid(sid); return (await store.query(IX,'ui|'+sid)).filter(u=>u.prov==='bridge'); }
  /* отзыв: удаляются ВСЕ поведенческие записи ученика (события моста и шторки, ходы агента — ui|sid; решение владельца: поведение
     хранится только при согласии), связи, ключи повтора; исходы ядра (ag_ev) остаются — они пишутся и без согласия.
     o.onRevoke(sid) — сбросить память процесса (features.drop) */
  async function revoke(sid){ sid=okSid(sid); let n=0;
    for(const u of await store.query(IX,'ui|'+sid)){ await store.del(IX,{h:u.h, r:u.r}); n++; }
    if(typeof o.onRevoke==='function') try{ await o.onRevoke(sid); }catch(e){}
    for(const k of await store.query(IX,'bkey|'+sid)) await store.del(IX,{h:k.h, r:k.r});
    for(const p of await store.query(IX,'bpos|'+sid)) await store.del(IX,{h:p.h, r:p.r});
    for(const l of await store.query(IX,'bsid|'+sid)){ const L=await store.get(IX,LK(l.lid)); if(L&&L.sid===sid) await store.del(IX,LK(l.lid)); await store.del(IX,{h:l.h, r:l.r}); }
    if(await store.get(IX,{h:'card|'+sid, r:'0'})) await store.del(IX,{h:'card|'+sid, r:'0'});   /* медкарта наставника (ask/lead.js) */
    const c=await store.get(IX,CK(sid)); if(c&&!c.revoked_at){ await store.update(IX,CK(sid),{revoked_at:now()}); await journal(sid,'revoke',c.ver); }
    return {deleted:n}; }

  /* общая часть ingest и sync: строки уже с ключом повтора; at — серверное время события */
  async function put(sid,items,src){ let n=0, dup=0, skip=0; const pos=new Map();
    const last=async key=>{ if(pos.has(key)) return pos.get(key); const p=await store.get(IX,{h:'bpos|'+sid, r:key}); const k=p?p.k:null; pos.set(key,k); return k; };
    for(const [i,{row,key,at}] of items.entries()){ const x=labClean(row); if(!x){ skip++; continue; }
      const pk=x.e==='stp'&&x.m?await last(x.t+'|'+x.sd):null;
      const m=map(x,()=>pk); if(!m.ev.length){ skip++; continue; }
      /* ключ повтора — до записи: повтор того же события не удваивает */
      if(!await store.put(IX,{h:'bkey|'+sid, r:h12(key), at},{ifNotExists:true})){ dup++; continue; }
      for(const [j,v] of m.ev.entries()){ const Q=stepOf&&typeof v.seed==='number'?stepOf(v.t,v.seed,v.k):null;
        await store.put(IX,Object.assign({},v,{h:'ui|'+sid, r:t36(at)+'|b'+String(i).padStart(3,'0')+h12(key).slice(0,10)+j, at, pos:v.t+':'+v.seed+':'+v.k, prov:'bridge', src},Q&&Q.ref?{ref:Q.ref}:{})); }
      if(m.pos){ pos.set(m.pos.key,m.pos.k); await store.put(IX,{h:'bpos|'+sid, r:m.pos.key, k:m.pos.k}); }
      n++; }
    return {n, dup, skip}; }

  async function ingest(sid,b){ sid=okSid(sid); b=b||{}; const st=await status(sid);
    if(!st.on) return {ok:true, consent:false, n:0, dup:0, skip:0};
    const lid=String(b.lid||''); if(!LID.test(lid)) bad('lid'); if(!BID.test(String(b.bid||''))) bad('bid');
    const L=await store.get(IX,LK(lid)); if(!L||L.sid!==sid) bad('not_linked','браузер не связан с учеником');
    const ev=Array.isArray(b.ev)?b.ev.slice(0,BATCH):[]; const t=Math.max(now(),L.from);
    const r=await put(sid,ev.map((row,i)=>({row, key:'site|'+lid+'|'+b.bid+'|'+i, at:t})),'site');
    return Object.assign({ok:true, consent:true},r); }
  async function sync(sid,rows){ sid=okSid(sid); const st=await status(sid);
    if(!st.on) return {ok:true, consent:false, n:0, dup:0, skip:0, old:0};
    const links=new Map((await store.query(IX,'bsid|'+sid)).map(l=>[l.lid,l])); let old=0; const items=[];
    for(const row of (rows||[]).slice().sort((a,b)=>(+a.ts)-(+b.ts))){ const l=row&&links.get(row.lid); if(!l||!Number.isFinite(+row.ts)||row.id==null) continue;
      const L=await store.get(IX,LK(row.lid)); if(!L||L.sid!==sid) continue;
      if(+row.ts<L.from){ old++; continue; }   /* только вперёд */
      /* строка таблицы: id — ключ строки; id задачи (B0, gs) — в tid (до 11.12 — в id без «#») */
      const task=row.tid!=null?row.tid:String(row.id).indexOf('#')<0?row.id:undefined;
      items.push({row:Object.assign({},row,{id:task}), key:'lab|'+row.id, at:+row.ts}); }
    return Object.assign({ok:true, consent:true, old},await put(sid,items,'lab')); }

  return {consent, status, link, revoke, ingest, sync, list}; }

/* действующее согласие на поведение (текущий текст, scope behavior, не отозвано) — без экземпляра моста (features/ → consent) */
async function consented(store,sid){ const c=await store.get(IX,{h:'cons|'+String(sid), r:'0'}); return !!(c&&!c.revoked_at&&c.ver===CONSENT.ver&&c.scope===CONSENT.scope); }

module.exports={CONSENT, create, map, seedOf, consented};
