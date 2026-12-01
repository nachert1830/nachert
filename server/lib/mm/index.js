/* ═══ Мармелад — старшая модель и самообучение (docs/MARMALADE.md) ═══
   Браузер отвечает сам (new/mm/engine.js: сценарии, построения, карта знаний). Чего он не знает — сюда:
     POST /api/mm/ask   {q, where, ctx:[{id}], last, consent:true} — без входа, лимит по адресу и бюджет дня.
       1. Кэш выученного: тот же вопрос (корни слов) уже отвечен и не получил 👎 → ответ без модели.
       2. Поиск по базе знаний ядра (kb.json — теория, словарь, методички, построения, справка; собирает tools/mm/build-kb.js).
          Тексты из браузера не принимаются — только номера тем: модель видит то, что лежит на сервере.
       3. Claude Haiku: ответ ТОЛЬКО по найденным фрагментам, JSON {answer, topic, demo}; нет опоры → unknown.
       4. Фильтр честности ядра (../tutor/honesty.js): числа и подписи без опоры в фрагментах вырезаются,
          не осталось сверенного — «не знаю». Тема и построение — только из найденного и из каталога.
       5. Ответ ложится в кэш кандидатом. Продвигается (виден всем браузерам), когда его спросили ≥ 2 раз или дали 👍, и нет 👎.
     POST /api/mm/rate  {id, good} — 👍/👎 (👎 снимает с продвижения).
     GET  /api/mm/learned — продвинутые ответы и «формулировка → тема» для маршрутизатора браузера (дистилляция).
     GET  /api/admin/mm   — владельцу: сколько спрашивали, доля кэша, цена, вердикты, что не знаем.
   Таблицы: mmcache (выученное), mmlog (журнал, 90 дней). Ключ ProxyAPI — тот же, что у наставника. */
'use strict';
const crypto=require('crypto'), path=require('path'), fs=require('fs');
const LLM=require('../tutor/llm'), HON=require('../tutor/honesty'), PK=require('../tutor/pack'), TPR=require('../tutor/prompts');
const DAY=864e5, Q_MAX=400, LOG_DAYS=90;
const HAIKU='anthropic/claude-haiku-5-5', SONNET='anthropic/claude-sonnet-5-5';
function fromEnv(env){ env=env||process.env;
  return {on:env.MM!=='off'&&!!env.PROXYAPI_KEY,key:env.PROXYAPI_KEY||'',model:{model:LLM.pxModel(env.MM_MODEL||HAIKU),url:env.TUTOR_URL||LLM.PX_URL},
    dayRub:+env.MM_DAY_RUB||200,rate:+env.TUTOR_RATE||110,promoteHits:+env.MM_PROMOTE_HITS||2,
    /* тарифы (docs/PRO.md): ответов старшей модели в день — бесплатно / Pro; глаза для «Проверь мой лист» */
    freeDay:+env.MM_FREE_DAY||15,proDay:+env.MM_PRO_DAY||300,eyes:{model:LLM.pxModel(env.MM_EYES_MODEL||env.TUTOR_EYES_MODEL||SONNET),url:env.TUTOR_URL||LLM.PX_URL}}; }

/* ── база знаний ядра ── */
let KB=null;
function kb(){ if(KB) return KB; let j={units:[],cat:[]}; try{ j=JSON.parse(fs.readFileSync(path.join(__dirname,'kb.json'),'utf8')); }catch(e){}
  const df={}; j.units.forEach(u=>{ u.st=new Set(stems(u.title+' '+(u.kw||[]).join(' '))); u.tt=new Set(stems(u.text)); new Set([...u.st,...u.tt]).forEach(w=>{ df[w]=(df[w]||0)+1; }); });
  j.idf=w=>Math.log(1+j.units.length/((df[w]||0)+0.5)); j.byId=new Map(j.units.map(u=>[u.id,u])); j.catIds=new Set((j.cat||[]).map(c=>c.id)); KB=j; return KB; }
const stems=t=>String(t||'').toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я0-9π]+/).filter(w=>w.length>=3||/^(дз|рк|иг|нг|3d)$/.test(w)).map(w=>w.length>6?w.slice(0,6):w);
const STOPQ=new Set(['как','что','это','где','почем','зачем','такое','такой','какой','какая','мне','можно','нужно','есть','для','или','при','про']);
function retrieve(q,ids,max){ const K=kb(), qs=[...new Set(stems(q))].filter(w=>!STOPQ.has(w)); const sc=K.units.map(u=>{ let s=0; qs.forEach(w=>{ if(u.st.has(w)) s+=3*K.idf(w); else if(u.tt.has(w)) s+=K.idf(w); }); return {u,s}; });
  (ids||[]).forEach(id=>{ const x=sc.find(y=>y.u.id===id); if(x) x.s+=2; });   /* темы, которые браузер счёл близкими, — небольшой вес */
  return sc.filter(x=>x.s>0).sort((a,b)=>b.s-a.s).slice(0,max||5).map(x=>x.u); }

/* ── ключ вопроса: корни слов без порядка — «как найти н.в. отрезка» и «отрезок: как найти н.в.» совпадут ── */
const keyOf=q=>crypto.createHash('sha256').update([...new Set(stems(q).filter(w=>!STOPQ.has(w)))].sort().join(' ')).digest('hex').slice(0,24);
const scrub=s=>String(s||'').replace(/\u0000/g,'').replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g,'[почта]').replace(/\+?\d[\d\s()-]{8,}\d/g,'[номер]').replace(/\s+/g,' ').trim().slice(0,Q_MAX);
const mskDay=t=>new Date(t+3*3600e3).toISOString().slice(0,10);

const SYSTEM=`Ты — Мармелад, ИИ-агент учебного сайта по начертательной геометрии и инженерной графике (МГТУ им. Баумана).
Отвечай студенту на «ты», по-русски, коротко: 2–5 предложений, без воды и без наводящих вопросов.
Правило честности: отвечай ТОЛЬКО по фрагментам из блока БАЗА. Не придумывай числа, размеры, номера ГОСТ, точки и шаги, которых нет в БАЗЕ.
Если в БАЗЕ нет ответа или вопрос не про курс — верни "answer": "" (сайт честно скажет «не знаю»).
Ответ — строго JSON без пояснений: {"answer": "текст", "topic": "id фрагмента, на который опирается ответ, или null", "demo": "id построения из списка ПОСТРОЕНИЯ, если его полезно показать в 3D и на эпюре, иначе null"}.`;
function prompt(q,units,cat,where){ return 'БАЗА:\n'+units.map(u=>'['+u.id+'] '+u.title+'\n'+String(u.text).slice(0,1200)).join('\n\n')+
  '\n\nПОСТРОЕНИЯ: '+cat.map(c=>c.id+' — '+c.l).join('; ')+'\n\nГде студент на сайте: '+String(where||'главная').slice(0,48)+'\nВопрос студента: '+q; }
function parseJson(t){ t=String(t||'').replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,''); try{ return JSON.parse(t); }catch(e){}
  const a=t.indexOf('{'), b=t.lastIndexOf('}'); if(a>=0&&b>a){ try{ return JSON.parse(t.slice(a,b+1)); }catch(e){} } return null; }
/* фильтр честности: опора — найденные фрагменты; числа допускаются, только если есть в их тексте */
function vet(answer,units){ const F=HON.facts({points:[],steps:0,texts:units.map(u=>u.title+'. '+u.text),src:units.map(u=>u.title),numbersFromTexts:true}); return HON.reviewSync(String(answer||''),F); }
const promoted=(x,cfg)=>(x.verdict==='verified'||x.verdict==='general')&&!(x.down>0)&&((x.n||0)>=(cfg.promoteHits||2)||(x.up||0)>=1);

function register(R,D,deps){ const {store,now,fail,body,json,limit,http}=deps, cfg=()=>deps.cfg||{on:false};
  const who=async req=>{ let S=null; try{ S=deps.session?await deps.session(req):null; }catch(e){} return {S,pro:!!(S&&deps.isPro&&deps.isPro(S.user)),key:S?'u:'+S.user.id:'ip:'+String(req.ip||'?')}; };
  const kopKey=t=>'mmkop:all:'+mskDay(t);
  async function logIt(o){ try{ const t=now(); await store.put('mmlog',Object.assign({id:new Date(t).toISOString()+'#'+crypto.randomBytes(3).toString('hex'),ts:t},o)); }catch(e){} }

  R['POST /api/mm/ask']=async req=>{ const c=cfg(), b=body(req)||{}, q=scrub(b.q);
    if(q.length<2) fail(400,'Пустой вопрос.');
    if(b.consent!==true) fail(403,'Нужно согласие: вопрос уйдёт старшей модели без имени.',{needConsent:true});
    await limit('mmask',String(req.ip||'?'),40,3600); await limit('mmaskd',String(req.ip||'?'),150,86400);
    const id=keyOf(q), t=now(), hit=await store.get('mmcache',id);
    /* 1. выученное: тот же вопрос уже отвечен и не отвергнут */
    if(hit&&hit.answer&&!(hit.down>hit.up)){ await store.update('mmcache',id,{n:(hit.n||0)+1,last:t}); await logIt({q,verdict:hit.verdict,cached:1,kop:0,topic:hit.topic||null});
      return json(200,{id,answer:hit.answer,topic:hit.topic||null,demo:hit.demo||null,verdict:hit.verdict,sources:hit.sources||[],cached:true}); }
    if(!c.on) fail(503,'Старшая модель пока не подключена. Спроси иначе или передай вопрос автору.');
    /* тариф: сколько ответов старшей модели в день (выученное выше — бесплатно всегда) */
    { const W=await who(req), cap=W.pro?(c.proDay||300):(c.freeDay||15), dk='mmday:'+W.key+':'+mskDay(t), used=(await store.get('ratelimit',dk)||{}).n||0;
      if(used>=cap) fail(402,W.pro?'На сегодня лимит ответов старшей модели исчерпан — продолжим завтра.':'Бесплатные ответы старшей модели на сегодня закончились ('+cap+'). В Мармелад Pro — '+(c.proDay||300)+' в день и проверка листа по фото.',{pro:!W.pro,limit:cap});
      await store.incr('ratelimit',dk,'n',1,{exp:t+2*DAY}); }
    const spent=(await store.get('ratelimit',kopKey(t))||{}).n||0;
    if(spent>=c.dayRub*100) fail(503,'Старшая модель отдыхает до завтра — сегодня было много вопросов. Спроси автора.',{budget:true});
    /* 2. база ядра: номера тем из браузера — только как подсказка, тексты — свои */
    const ids=(Array.isArray(b.ctx)?b.ctx:[]).map(x=>String(x&&x.id||'')).filter(x=>/^[\w:.\- ()а-яё]{1,80}$/i.test(x)).slice(0,6).concat(b.last?[String(b.last).slice(0,80)]:[]);
    const units=retrieve(q,ids,5), K=kb();
    if(!units.length){ await logIt({q,verdict:'unknown',kop:0,why:'нет опоры'}); return json(200,{id,answer:'',verdict:'unknown',sources:[]}); }
    /* 3. модель */
    let r; try{ r=await LLM.chat({http,key:c.key},c.model,{messages:[{role:'system',content:SYSTEM},{role:'user',content:prompt(q,units,K.cat||[],b.where)}],max:600,temperature:0.2,timeout:20000}); }
    catch(e){ await logIt({q,error:String(e.message).slice(0,160)}); fail(502,'Старшая модель сейчас не отвечает. Попробуй позже или спроси автора.'); }
    const kop=LLM.kopecks(c.model.model,r.usage,c.rate); await store.incr('ratelimit',kopKey(t),'n',kop,{exp:t+2*DAY});
    const j=parseJson(r.message.content)||{answer:''};
    /* 4. фильтр честности ядра */
    const v=vet(j.answer,units), ok=v.verdict!=='unknown'&&String(v.text||'').trim().length>0;
    const topic=ok&&units.some(u=>u.id===j.topic)?j.topic:null, demo=ok&&K.catIds.has(j.demo)?j.demo:null;
    const sources=ok?[...new Set((v.sources&&v.sources.length?v.sources:[]).concat(topic?[K.byId.get(topic).title]:[]))].slice(0,3):[];
    const out={id,answer:ok?v.text:'',topic,demo,verdict:ok?v.verdict:'unknown',sources};
    /* 5. кандидат в выученное */
    if(ok) await store.put('mmcache',{id,q,answer:out.answer,topic,demo,verdict:out.verdict,sources,n:1,up:0,down:0,ts:t,last:t,model:r.model});
    await logIt({q,verdict:out.verdict,kop,model:r.model,topic,cut:v.verdict==='cut'?1:0});
    return json(200,out); };

  R['POST /api/mm/rate']=async req=>{ const b=body(req)||{}, id=String(b.id||''); if(!/^[a-f0-9]{24}$/.test(id)) fail(400,'Нет такого ответа.');
    await limit('mmrate',String(req.ip||'?'),120,3600); const x=await store.get('mmcache',id); if(!x) fail(404,'Нет такого ответа.');
    await store.update('mmcache',id,b.good===true?{up:(x.up||0)+1}:{down:(x.down||0)+1}); return json(200,{ok:true}); };

  /* продвинутое — всем браузерам: ответы и «формулировка → тема» (маршрутизатор учится на метках модели) */
  R['GET /api/mm/learned']=async()=>{ const all=await store.scan('mmcache',x=>promoted(x,cfg())), top=all.sort((a,b)=>(b.n||0)-(a.n||0)).slice(0,500);
    return json(200,{items:top.map(x=>({id:x.id,q:x.q,a:x.answer,demo:x.demo||null,topic:x.topic||null})),alias:top.filter(x=>x.topic).map(x=>({q:x.q,to:x.topic}))},{'Cache-Control':'public, max-age=900'}); };

  /* «Проверь мой лист»: фото листа + эталон варианта (рисует сайт) → модель зрения → замечания по точкам эталона.
     Только вошедшим, с согласием на зарубежную модель; Pro — без ограничений (лимит в сутки), без Pro — одна пробная проверка.
     Точки замечаний фильтруются реестром варианта из пакета ядра: несуществующих точек студент не увидит. */
  const IMG_RE=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/]+=*$/, IMG_MAX=1600*1024;
  if(deps.A) deps.A['POST /api/mm/sheet']=async(req,S)=>{ const c=cfg(), b=body(req,3.6*1024*1024)||{}, t=now(), dz=String(b.dz||''), n=parseInt(b.n,10);
    if(!c.on) fail(503,'Проверка листа пока не подключена.');
    if(!(S.user.consent&&S.user.consent.ai)) fail(403,'Фото листа смотрит зарубежная модель — нужна отметка согласия в кабинете.',{needAiConsent:true});
    if(!PK.dzList.includes(dz)||!PK.variant(dz,n)) fail(400,'Проверка листа работает в ДЗ №1–5 по начерту и ДЗ №3–6 по ИГ — открой свой вариант.');
    const photo=String(b.photo||''), ref=String(b.ref||'');
    if(!IMG_RE.test(photo)||photo.length>IMG_MAX) fail(400,'Нужно фото листа JPEG до 1,2 МБ (сайт сжимает сам).'); if(!IMG_RE.test(ref)||ref.length>IMG_MAX) fail(400,'Эталон не подошёл — обнови страницу.');
    const pro=!!(deps.isPro&&deps.isPro(S.user));
    if(!pro&&S.user.sheetTrial) fail(402,'Пробная проверка листа уже использована. В Мармелад Pro — проверка листа без ограничений.',{pro:true});
    await limit('mmsheet',S.user.id,pro?30:3,86400);
    const spent=(await store.get('ratelimit','mmkop:all:'+mskDay(t))||{}).n||0; if(spent>=c.dayRub*100) fail(503,'Проверка отдыхает до завтра — сегодня было много листов.');
    let r; try{ r=await LLM.chat({http,key:c.key},c.eyes,{messages:[{role:'system',content:PK.isNg(dz)?TPR.EYES_NG:TPR.EYES},{role:'user',content:[{type:'text',text:'Вариант '+n+'.'},{type:'image_url',image_url:{url:photo}},{type:'image_url',image_url:{url:ref}}]}],max:2500,temperature:0,timeout:40000}); }
    catch(e){ fail(502,'Модель зрения сейчас не отвечает. Попробуй через минуту.'); }
    const kop=LLM.kopecks(c.eyes.model,r.usage,c.rate); await store.incr('ratelimit','mmkop:all:'+mskDay(t),'n',kop,{exp:t+2*DAY});
    const j=parseJson(r.message.content)||{readable:false,findings:[]}, reg=new Set([...PK.registry(dz,n).keys()].map(String));
    const base=x=>String(x==null?'':x).replace(/\^IV|\^iv/g,'₄').replace(/[″′‴'"]+/g,'').trim();
    const findings=(Array.isArray(j.findings)?j.findings:[]).filter(f=>f&&f.problem).map(f=>({point:f.point==null?null:base(f.point),view:String(f.view||'other').slice(0,12),problem:String(f.problem).slice(0,240)}))
      .filter(f=>f.point==null||reg.has(f.point)).slice(0,6);
    if(!pro) await store.update('users',S.user.id,{sheetTrial:t});
    await logIt({q:'[лист] '+dz+'/'+n,verdict:j.readable===false?'unreadable':findings.length?'findings':'clean',kop,model:r.model,sheet:1});
    return json(200,{readable:j.readable!==false,findings,overall:String(j.overall||'').slice(0,240),pro,trialUsed:!pro}); };

  D['GET /api/admin/mm']=async()=>{ const t=now(), L=await store.scan('mmlog',x=>x.ts>t-7*DAY), C=await store.scan('mmcache'), td=mskDay(t), T=L.filter(x=>mskDay(x.ts)===td);
    const st=A=>({asks:A.length,cached:A.filter(x=>x.cached).length,rub:Math.round(A.reduce((s,x)=>s+(x.kop||0),0))/100,unknown:A.filter(x=>x.verdict==='unknown').length,cut:A.filter(x=>x.cut).length,errors:A.filter(x=>x.error).length});
    return json(200,{config:{on:!!cfg().on,model:String(cfg().model&&cfg().model.model||''),dayRub:cfg().dayRub},today:st(T),week:st(L),
      learned:{total:C.length,promoted:C.filter(x=>promoted(x,cfg())).length,rejected:C.filter(x=>x.down>0).length},
      unknown:L.filter(x=>x.verdict==='unknown').slice(-40).map(x=>x.q)}); };
}
module.exports={register,fromEnv,retrieve,keyOf,stems,vet,parseJson,promoted,SYSTEM,LOG_DAYS,_reset:()=>{ KB=null; }};
