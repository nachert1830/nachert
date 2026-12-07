/* ═══ Лаборатория обучения — сервер (docs/LAB.md) ═══
   POST /api/lab/ev  {lid, ev:[{e, t, ok, h, k}]} — учебные события из «Решу сам» РК3 (без входа, без имени, без IP в записи).
       e: start — начато «Решу сам»; res — сверка (ok, h = подсказок); osr — та же тема через 7+ дней (ok — сошлось без подсказок);
          nudge / nudge_ok / nudge_no / nudge_off — предложение наставника показано / принято / «не сейчас» / «не предлагать».
       Ветви считает сервер (lk/lib/lab.js → arms) по анонимному id браузера и записывает их в событие: браузеру не верим.
   GET  /api/lab/rk3fit — параметры движка РК3, подогнанные по событиям всех студентов (без входа; только числа модели).
   GET  /api/admin/rk3check — проверка движка РК3 на всех: сбываются ли его прогнозы (попытки и итог РК3; lk/lib/rk3engine.js → check).
       e: rk3 — после РК3 студент отметил решённые задачи (a, b, v) и прогноз движка на этот день (pa, pb, pv, rd).
   GET  /api/admin/lab — разбор каждого эксперимента по предрегистрации (до набора minN разница скрыта).
   GET  /api/admin/rk3/asklog — журнал наставника РК3 без текста вопросов (путь, вырезано, страж, 👍/👎) — для разбора недели.
   GET  /api/admin/lab/export — строки таблицы lab (JSON-массив) для tools/analyze-ab.js; волна 07.12 разбирается там (docs/PREREG-2026-12-07.md).
       e (07.12): fail {t, sd, kind num|self, fb, src, k} · retry {t, sd, ok, n} · reveal {t, sd} · visit {pg} · plan/plan_no/plan_back {t} · plan_ok {t, w}
          · watch/watch_end {t, sd} · pred {t, sd, k, ok} · pred_skip {t, sd, k}; у start/res — номер варианта sd.
       e (волна W1–W6): stuck {t, sd, k, sig errors|back|gaming, a show|go|no|off} · gap {t, sd, k} · back {t, sd, k, a} · bank {n, a, t?} · aar {n, a, t?}.
   digest() — тот же разбор текстом для ежедневной задачи «обращения»: ИИ-разработчик видит не только жалобы, но и что учит.
   Таблица lab, хранится 400 дней (уборка — app.js → maintain). */
'use strict';
const crypto=require('crypto');
const LAB=require('../../../lk/lib/lab.js');
const GEN=require('../rk3/gen');
const ENG=require('../../../lk/lib/rk3engine.js');
const DAY=864e5, KEEP_DAYS=400, BATCH=20, LIM_IP=3000, LIM_LID=600;
const VISIT_PG=['rk3','dz','ng','ig','home','x'];

const clamp=(v,a,b)=>Number.isFinite(+v)?Math.max(a,Math.min(b,Math.round(+v))):null;
/* событие из браузера → запись: только известные поля и значения */
function clean(x){ if(!x||typeof x!=='object') return null; const e=String(x.e||''); if(LAB.EVENTS.indexOf(e)<0) return null;
  /* rk3 — после РК3: решил ли задачи А, Б, В (a, b, v) и прогноз движка на этот день по журналу до него (pa, pb, pv, rd — 0–100) */
  if(e==='rk3'){ const o={e}; ['a','b','v'].forEach(k=>{ o[k]=x[k]?1:0; }); for(const k of ['pa','pb','pv','rd']){ const v=clamp(x[k],0,100); if(v==null) return null; o[k]=v; } return o; }
  /* волна 07.12 (docs/PREREG-2026-12-07.md, приложение Б): заход на сайт — только раздел; остальное — тема РК3 и номер варианта sd */
  if(e==='visit') return {e,pg:VISIT_PG.indexOf(x.pg)>=0?x.pg:'x'};
  /* волна W1–W6 (07.12, вечер): показ (a=show, по умолчанию) или нажатие студента (a = go | no | off) приёма; bank (страница РК3) и aar (итог пробного РК3) — без одной темы:
     n — сколько ошибок в блоке, t — тема, только если нажата тренировка по ней */
  const a=/^(go|no|off)$/.test(x.a)?x.a:'show';
  if(e==='bank'||e==='aar'){ const o={e,a}, n=clamp(x.n,0,99); if(n!=null) o.n=n; const tt=String(x.t||''); if(tt&&GEN.TOP(tt)) o.t=tt; return o; }
  const t=String(x.t||''); if(!GEN.TOP(t)) return null;
  const o={e,t}; const sd=String(x.sd==null?'':x.sd); if(/^[a-z0-9]{1,12}$/.test(sd)) o.sd=sd;
  if(e==='stuck'||e==='gap'||e==='back'){ const k=clamp(x.k,-1,40); if(x.k!=null&&k!=null) o.k=k; if(e!=='gap') o.a=a;
    if(e==='stuck'&&/^(errors|back|gaming)$/.test(x.sig)) o.sig=x.sig; return o; }
  if(e==='fail'){ if(!/^(num|self)$/.test(x.kind)) return null; o.kind=x.kind; o.fb=/^(plain|socratic)$/.test(x.fb)?x.fb:'plain'; o.src=/^(kb|llm|none)$/.test(x.src)?x.src:'none';
    if(x.k!=null&&clamp(x.k,-1,40)!=null) o.k=clamp(x.k,-1,40); return o; }
  if(e==='retry'){ o.ok=x.ok?1:0; o.n=clamp(x.n,1,9)||1; return o; }
  if(e==='plan_ok'){ o.w=clamp(x.w,1,3)||1; return o; }
  if(e==='pred'||e==='pred_skip'){ if(clamp(x.k,0,40)==null) return null; o.k=clamp(x.k,0,40); if(e==='pred') o.ok=x.ok?1:0; return o; }
  if(['reveal','plan','plan_no','plan_back','watch','watch_end'].indexOf(e)>=0) return o; if(e==='res'||e==='osr') o.ok=x.ok?1:0; if(e==='res') o.h=clamp(x.h,0,20)||0; if(x.k!=null&&clamp(x.k,-1,40)!=null) o.k=clamp(x.k,-1,40);
  /* движок РК3 (lk/lib/rk3engine.js): трудная ли задача, секунд на решение, чем сверено (0 — по пунктам, 1 — числом, 2 — пробный РК3) */
  if(e==='res'){ if(x.x!=null) o.x=x.x?1:0; const sec=clamp(x.s,0,7200); if(x.s!=null&&sec!=null) o.s=sec; const src=clamp(x.src,0,2); if(x.src!=null&&src!=null) o.src=src;
    /* проверка движка: прогноз до попытки (pp, 0–100), готовность в этот момент (rd), шаг выбран кнопкой движка (pk) */
    for(const k of ['pp','rd']){ const v=clamp(x[k],0,100); if(x[k]!=null&&v!=null) o[k]=v; } if(x.pk!=null) o.pk=x.pk?1:0; }
  return o; }

function register(R,D,deps){ const {store,now,fail,body,json,limit,maskIp}=deps;
  async function load(t){ return store.scan('lab',x=>x.ts>t-KEEP_DAYS*DAY); }

  R['POST /api/lab/ev']=async req=>{ const b=body(req)||{}, lid=String(b.lid||'');
    if(!LAB.okLid(lid)) fail(400,'Нет id.');
    const list=(Array.isArray(b.ev)?b.ev:[]).slice(0,BATCH).map(clean).filter(Boolean);
    if(!list.length) fail(400,'Нет событий.');
    /* 07.12: общежитие или вуз за одним NAT — 600 в час на IP мало; 3000 на IP и отдельно 600 в час на анонимный id браузера */
    await limit('lab',maskIp(req.ip)||'?',LIM_IP,3600); await limit('labid',lid,LIM_LID,3600);
    const t=now(), arms=LAB.arms(lid,t);
    /* вне экспериментов события не храним: лаборатория — не слежка */
    if(!Object.keys(arms).length) return json(200,{ok:true,arms});
    let i=0; for(const x of list){ await store.put('lab',Object.assign({id:new Date(t).toISOString()+'#'+crypto.randomBytes(3).toString('hex')+(i++),lid,ts:t,arms},x)); }
    return json(200,{ok:true,arms}); };

  /* движок РК3 учится на всех: параметры, подогнанные по анонимным «res» всех студентов (lk/lib/rk3engine.js → fit).
     Мало данных или подгонка не лучше стартовых — params: null, сайт работает на стартовых. Считается не чаще раза в 6 часов. */
  let FIT=null;
  R['GET /api/lab/rk3fit']=async()=>{ const t=now();
    if(!FIT||t-FIT.at>6*3600e3){ let r; try{ r=ENG.fit((await load(t)).filter(x=>x.e==='res')); }catch(e){ r={params:null,why:'ошибка подгонки'}; }
      FIT={at:t,body:{v:1,at:t,params:r.params||null,n:r.n||0,students:r.students||0,why:r.why||''}}; }
    return json(200,FIT.body,{'Cache-Control':'public, max-age=3600'}); };

  D['GET /api/admin/lab']=async()=>{ const t=now(), ev=await load(t);
    return json(200,{exps:LAB.EXPS.map(x=>LAB.analyze(x,ev,t)),events:ev.length,rk3:ENG.check(ev)}); };
  /* выгрузка строк для разбора tools/analyze-ab.js (docs/PREREG-2026-12-07.md): только владельцу; ?from=&to= — мс, по умолчанию всё за 400 дней.
     В строках нет имени и IP — только анонимный lid, ветви и учебные поля (clean). */
  D['GET /api/admin/lab/export']=async req=>{ const t=now(), q=req.query||{}, from=+q.from||0, to=+q.to||Infinity;
    const rows=(await load(t)).filter(x=>x.ts>=from&&x.ts<to).sort((a,b)=>a.ts-b.ts).map(x=>{ const o=Object.assign({},x); delete o.id; return o; });
    return json(200,rows); };
  /* 07.12: журнал наставника РК3 для разбора недели (docs/HISTORIC-PRODUCT-2026-12-07.md §9) — без текста вопроса и без ключа ученика:
     путь ответа, вырезано фраз, из них стражем «не выдать ответ» (hid), 👍/👎, режим и шаг, цена, время */
  D['GET /api/admin/rk3/asklog']=async req=>{ const q=req.query||{}, from=+q.from||0, to=+q.to||Infinity, F=['ts','tid','k','mode','via','cls','cut','hid','hon','len','paid','ms','good','model','kop','d3','error','status'];
    const rows=(await store.scan('mmlog',x=>x.src==='rk3'&&x.ts>=from&&x.ts<to)).sort((a,b)=>a.ts-b.ts).map(x=>{ const o={}; F.forEach(k=>{ if(x[k]!==undefined) o[k]=x[k]; }); return o; });
    return json(200,rows); };
  /* проверка движка на всех: сбываются ли прогнозы (по порогам, записанным 06.12 до данных) */
  D['GET /api/admin/rk3check']=async()=>{ const t=now(); return json(200,ENG.check(await load(t))); };

  return {
    /* текст для ежедневной задачи: только эксперименты, которые уже идут */
    async digest(t){ const live=LAB.EXPS.filter(x=>LAB.active(x,t)); if(!live.length) return '';
      const ev=await load(t), r=ENG.check(ev);
      return live.map(x=>LAB.report(LAB.analyze(x,ev,t))).concat(r.attempts.n||r.exam.n?[ENG.checkReport(r)]:[]).join('\n\n'); },
    KEEP_DAYS }; }

module.exports={register,clean,KEEP_DAYS,LIM_IP,LIM_LID};
