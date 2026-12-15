/* Сэндвич S2: живой замер одной командой (сессия владельца, ключ Яндекса). Потолок ₽ — в аргументе, общий на весь прогон: каждый этап
   получает остаток; потолок достигнут — этап останавливается, итог пишется по тому, что успели.
     AGENT_FOLDER=… AGENT_TOKEN=… node tools/bench/sandwich/live.js --max-rub=250
     node tools/bench/sandwich/live.js --dry          — оценка цены без ключа и без сети (токены ≈ знаки / 3, цены runtime/models.js)
   Этапы (на set-v1, слепом set-blind-v1 и слепом S3 set-blind-v2): 1) шаблон S1 (без модели, 0 ₽); 2) рассказчик на живой модели (AGENT_ASK_NARR, planner);
   3) судья-модель по ответам шаблона и рассказчика. Итог — live-report.json рядом (в git не идёт: out-*.json и live-report.json в .gitignore). */
'use strict';
const fs=require('fs'), path=require('path');
const R=require('./run'), J=require('./judge');
const args=process.argv.slice(2), dry=args.includes('--dry'), maxRub=+(args.find(a=>a.startsWith('--max-rub='))||'=0').split('=')[1]||0;
const jm=(args.find(a=>a.startsWith('--judge-model='))||'').slice(14);
const SETS=['v1','blind-v1','blind-v2'], load=s=>JSON.parse(fs.readFileSync(path.join(__dirname,'set-'+s+'.json'),'utf8'));
const file=(m,s)=>path.join(__dirname,'out-'+m+(s==='v1'?'':s==='blind-v1'?'-blind':'-blind2')+'.json');

/* ── H: Claude Haiku 5.5 (ProxyAPI) против qwen3.6-35b-a3b (Яндекс) на ОБЕИХ ролях сэндвича (понимальщик AGENT_ASK_SW=model + рассказчик AGENT_ASK_NARR) ──
   Наборы: слепой blind-v2 (184 вопроса) и диалоги set-dialog-v1 (273 хода, память S4). Плечи:
     q — qwen на обеих ролях (Яндекс; AGENT_READER = AGENT_PLANNER = qwen3.6-35b-a3b), как сейчас без H;
     h — Haiku первой ступенью обеих ролей (AGENT_FOREIGN), провал → тот же qwen → правила / шаблон.
   Итог по плечу и набору: судья по правилам (judge.js: верный шаг, все части, уверенные ошибки, утечки), ₽ за 1000 ходов (оба вызова хода, по usage),
   время хода p50 / p95, какая ступень ответила (who); судья-модель (Яндекс, judge.modelJudge) — по ответам blind-v2 обоих плеч.
     PROXYAPI_KEY=… AGENT_FOLDER=… AGENT_TOKEN=… node tools/bench/sandwich/live.js --haiku --max-rub=150   — живой прогон (общий потолок ₽ на всё)
     node tools/bench/sandwich/live.js --haiku --dry   — без ключей и сети: те же прогоны на фейках с ценой по usage (токены ≈ знаки / 3) → оценка ₽;
                                                         плюс плечо hx (Haiku всегда падает) — проверка, что ступени ничего не ломают (ответы = S5)
   Итог — live-report-h.json рядом (в git не идёт). */
async function haiku(){ const ROOT=path.join(__dirname,'../../..'), MOD=require(path.join(ROOT,'server/lib/agent/runtime/models')), FR=require(path.join(ROOT,'server/lib/agent/runtime/foreign'));
  const FK=require(path.join(ROOT,'server/lib/agent/runtime/fake')), RU=require(path.join(ROOT,'server/lib/agent/ask/sw/rules'));
  const env=process.env, QWEN='qwen3.6-35b-a3b';
  if(!dry&&!maxRub){ console.error('Нужен потолок: --max-rub=N (₽), например --max-rub=150. Оценка цены: --haiku --dry'); process.exit(2); }
  if(!dry&&(!env.PROXYAPI_KEY||!(env.AGENT_FOLDER||env.YC_FOLDER_ID)||!(env.AGENT_TOKEN||env.YC_IAM_TOKEN))){
    console.error('Нужны ключи: PROXYAPI_KEY=… AGENT_FOLDER=… AGENT_TOKEN=… node tools/bench/sandwich/live.js --haiku --max-rub=150'); process.exit(2); }
  /* фейки для --dry: понимальщик — правила ВХОДА, поданные как JSON модели; рассказчик — FK.narrator('good'); usage ≈ знаки / 3 */
  let cur=null; const est=x=>Math.ceil((typeof x==='string'?x:JSON.stringify(x)).length/3);
  const sysOf=m=>typeof m.content==='string'?m.content:m.content.map(x=>x.text).join('');
  const answer=async msgs=>/^Ты разбираешь/.test(sysOf(msgs[0]))?JSON.stringify(Object.assign(RU.understand(msgs[1].content,cur),{src:'model'})):(await FK.narrator('good')(msgs)).content;
  const fakeQ=async msgs=>{ const content=await answer(msgs), usage={prompt_tokens:est(msgs), completion_tokens:est(content)}; return {content, usage, ms:0, model:QWEN, rub:MOD.rub(QWEN,usage,env)}; };
  /* Haiku-фейк: постоянная часть промпта понимальщика — из кэша промпта со второго вызова (запись — ×1,25 в первый раз) */
  let warm=false, noCache=0; const fakeH=async(msgs,tools,q)=>{ const content=await answer(msgs), pt=est(msgs), usage={prompt_tokens:pt, completion_tokens:est(content)};
    noCache+=FR.rub(FR.MODEL,usage,+env.TUTOR_RATE||110);   /* та же цена, если ProxyAPI кэш промпта не примет */
    if(q&&q.cache&&q.cacheSplit){ const c=Math.ceil(q.cacheSplit/3); if(warm) usage.prompt_tokens_details={cached_tokens:c}; else usage.cache_creation_input_tokens=c; warm=true; }
    return {content, usage, ms:0, model:FR.MODEL, rub:FR.rub(FR.MODEL,usage,+env.TUTOR_RATE||110)}; };
  const failH=async()=>{ const e=new Error('Haiku: http5xx'); e.code='http5xx'; e.rub=0; throw e; };
  const yaModels=()=>dry?{reader:fakeQ, planner:fakeQ}:MOD.yandex(Object.assign({},env,{AGENT_READER:env.AGENT_READER||QWEN, AGENT_PLANNER:env.AGENT_PLANNER||QWEN}));
  const hCall=()=>dry?fakeH:FR.create(FR.cfgOf(Object.assign({},env,{AGENT_FOREIGN:'1'})));
  const arms=dry?{q:null, h:hCall(), hx:failH}:{q:null, h:hCall()};
  let spent=0; const rep={at:new Date().toISOString(), maxRub, dry, sets:{}}, texts={};
  for(const s of ['blind-v2','dialog-v1']){ const set=load(s), out={};
    for(const [arm,foreign] of Object.entries(arms)){ const left=dry?0:Math.max(0,maxRub-spent); if(!dry&&left<=0){ out[arm]={stopped:'потолок ₽'}; continue; }
      const o={set, fake:true, h:true, models:yaModels(), foreign:foreign||null, maxRub:left, timeout:8000, onCtx:c=>{ cur=c; }};
      const r=s==='dialog-v1'?await R.runDialog('dn',o):await R.run('n',o); spent+=dry?0:r.summary.h.rub; texts[s+'/'+arm]=r.replies.map(x=>x.text);
      out[arm]=r.summary; if(dry&&arm==='h'){ out[arm].h.rubPer1000NoCache=Math.round(noCache/r.summary.h.turns*1000*100)/100; noCache=0; warm=false; }
      const f=path.join(__dirname,'out-h'+arm+(s==='dialog-v1'?'-dialog':'-blind2')+'.json');
      fs.writeFileSync(f,JSON.stringify({mode:'n', set:s, replies:r.replies},null,1)+'\n');
      /* судья-модель (Яндекс) — по ответам blind-v2 (одиночные вопросы; для диалогов — судья по правилам) */
      if(s==='blind-v2'&&arm!=='hx'){ const jo={maxRub:dry?0:Math.max(0,maxRub-spent), model:jm, dry};
        if(!dry&&jo.maxRub<=0) out['judge-'+arm]={stopped:'потолок ₽'}; else { const j=await J.modelJudge(f,jo); out['judge-'+arm]=j; if(!dry) spent+=j.rub||0; } } }
    if(dry) out.same={haiku:texts[s+'/h'].filter((t,i)=>t===texts[s+'/q'][i]).length, fail:texts[s+'/hx'].filter((t,i)=>t===texts[s+'/q'][i]).length, n:texts[s+'/q'].length};
    rep.sets[s]=out; }
  rep.spent=Math.round(spent*100)/100;
  if(dry){ let e=0; for(const s of Object.keys(rep.sets)){ const o=rep.sets[s]; e+=o.q.h.rub+o.h.h.rub+(o['judge-q']?o['judge-q'].rub+o['judge-h'].rub:0); } rep.estimate=Math.round(e*100)/100; }
  fs.writeFileSync(path.join(__dirname,'live-report-h.json'),JSON.stringify(rep,null,1)+'\n');
  for(const s of Object.keys(rep.sets)){ const o=rep.sets[s]; console.log(s+':');
    for(const k of Object.keys(o)){ const x=o[k]; if(!x||typeof x!=='object') continue;
      console.log('  '+k+': '+JSON.stringify(x.h?{stepOk:x.stepOk, partsOk:x.partsOk, all:x.all, confErr:x.confErr, leaks:x.leaks, rubPer1000:x.h.rubPer1000, noCache:x.h.rubPer1000NoCache, p50:x.h.p50, p95:x.h.p95, who:x.h.who, stopped:x.stopped}:x)); } }
  console.log(dry?'оценка живого прогона, ₽: '+rep.estimate+' (обе роли × 2 плеча × 2 набора + судья-модель blind-v2; без повторов и запасных ступеней)':'потрачено, ₽: '+rep.spent+' из '+maxRub); }

/* ── H2: Haiku — ТОЛЬКО рассказчик (AGENT_FOREIGN_ROLES=narr). Плечи (оба — ВХОД гибрид, как в club.yml: правила, при неуверенности — qwen3.6 Яндекса):
     t — ВЫХОД шаблон (как сейчас, AGENT_ASK_NARR=0);
     n — ВЫХОД Haiku-рассказчик: Haiku → qwen → шаблон (AGENT_ASK_NARR=1, AGENT_FOREIGN=1, роли narr). За рубеж — только факты шага; вызовов понимальщика Haiku — считаются (должно быть 0).
   Наборы blind-v2 и dialog-v1; судья по правилам (judge.js); судья-модель не зовётся.
     PROXYAPI_KEY=… AGENT_FOLDER=… AGENT_TOKEN=… node tools/bench/sandwich/live.js --narr --max-rub=250   /   --narr --dry — оценка без ключей и сети
   Итог — live-report-narr.json рядом (в git не идёт). */
async function narrArm(){ const ROOT=path.join(__dirname,'../../..'), MOD=require(path.join(ROOT,'server/lib/agent/runtime/models')), FR=require(path.join(ROOT,'server/lib/agent/runtime/foreign'));
  const FK=require(path.join(ROOT,'server/lib/agent/runtime/fake')), RU=require(path.join(ROOT,'server/lib/agent/ask/sw/rules'));
  const env=process.env, QWEN='qwen3.6-35b-a3b';
  if(!dry&&!maxRub){ console.error('Нужен потолок: --max-rub=N (₽). Оценка цены: --narr --dry'); process.exit(2); }
  if(!dry&&(!env.PROXYAPI_KEY||!(env.AGENT_FOLDER||env.YC_FOLDER_ID)||!(env.AGENT_TOKEN||env.YC_IAM_TOKEN))){ console.error('Нужны ключи: PROXYAPI_KEY, AGENT_FOLDER, AGENT_TOKEN'); process.exit(2); }
  let cur=null; const est=x=>Math.ceil((typeof x==='string'?x:JSON.stringify(x)).length/3), sysOf=m=>typeof m.content==='string'?m.content:m.content.map(x=>x.text).join('');
  const isU=msgs=>/^Ты разбираешь/.test(sysOf(msgs[0])), seen={und:0, narr:0};
  const answer=async msgs=>isU(msgs)?JSON.stringify(Object.assign(RU.understand(msgs[1].content,cur),{src:'model'})):(await FK.narrator('good')(msgs)).content;
  const fake=model=>async msgs=>{ const content=await answer(msgs), usage={prompt_tokens:est(msgs), completion_tokens:est(content)}; return {content, usage, ms:0, model, rub:model===FR.MODEL?FR.rub(model,usage,+env.TUTOR_RATE||110):MOD.rub(model,usage,env)}; };
  const fq=fake(QWEN), yaModels=()=>dry?{reader:fq, planner:fq, mk:()=>fq}:MOD.yandex(Object.assign({},env,{AGENT_READER:env.AGENT_READER||QWEN, AGENT_PLANNER:env.AGENT_PLANNER||QWEN}));
  /* Haiku: счётчик вызовов по ролям и «плотина» — вызов понимальщика к Haiku считается нарушением */
  const hRaw=dry?fake(FR.MODEL):FR.create(FR.cfgOf(Object.assign({},env,{AGENT_FOREIGN:'1'}))), hCall=async(msgs,tools,q)=>{ if(isU(msgs)) seen.und++; else seen.narr++; return hRaw(msgs,tools,q); };
  let spent=0; const rep={at:new Date().toISOString(), maxRub, dry, sets:{}};
  for(const s of ['blind-v2','dialog-v1']){ const set=load(s), out={};
    for(const [arm,narrOn] of [['t',false],['n',true]]){ const left=dry?0:Math.max(0,maxRub-spent); if(!dry&&left<=0){ out[arm]={stopped:'потолок ₽'}; continue; }
      seen.und=0; seen.narr=0; const o={set, fake:true, h:true, models:yaModels(), askSw:'hybrid', askNarr:narrOn, foreign:narrOn?hCall:null, foreignRoles:{und:false, narr:true}, maxRub:left, timeout:8000, onCtx:c=>{ cur=c; }};
      const r=s==='dialog-v1'?await R.runDialog('dn',o):await R.run('n',o); spent+=dry?0:r.summary.h.rub; out[arm]=r.summary; out[arm].haikuCalls={und:seen.und, narr:seen.narr}; } 
    rep.sets[s]=out; }
  rep.spent=Math.round(spent*100)/100;
  if(dry){ let e=0; for(const s of Object.keys(rep.sets)){ const o=rep.sets[s]; e+=o.t.h.rub+o.n.h.rub; } rep.estimate=Math.round(e*100/1)/100; }
  fs.writeFileSync(path.join(__dirname,'live-report-narr.json'),JSON.stringify(rep,null,1)+'\n');
  for(const s of Object.keys(rep.sets)){ console.log(s+':'); for(const k of Object.keys(rep.sets[s])){ const x=rep.sets[s][k]; console.log('  '+k+': '+JSON.stringify(x.h?{stepOk:x.stepOk, partsOk:x.partsOk, all:x.all, confErr:x.confErr, leaks:x.leaks, rubPer1000:x.h.rubPer1000, p50:x.h.p50, p95:x.h.p95, who:x.h.who, fails:x.h.fails, haikuCalls:x.haikuCalls, stopped:x.stopped}:x)); } }
  console.log(dry?'оценка, ₽: '+rep.estimate:'потрачено, ₽: '+rep.spent+' из '+maxRub); }

/* ── Мармелад: живой замер нового понимания намерений (server/lib/agent/intent) — AGENT_INTENT=model ──
   Набор set-intent-v1.json (≥150 реплик). Плечи: r — правила (0 ₽); e — ансамбль: правила + модель Яндекса (JSON по схеме, AGENT_UND_MODEL, по умолчанию qwen3.6-35b-a3b)
   при низкой уверенности / неоднозначности / intent other. Итог: точность намерения у обоих плеч, доля реплик, ушедших к модели, провалы (схема / вето / таймаут), ₽ и ₽ за 1000 ходов.
     AGENT_FOLDER=… AGENT_TOKEN=… node tools/bench/sandwich/live.js --intent --max-rub=20
     node tools/bench/sandwich/live.js --intent --dry   — без ключа и сети: модель — заглушка (правила, поданные как JSON), цена по usage (токены ≈ знаки / 3) → оценка ₽
   Итог — live-report-intent.json рядом (в git не идёт). Затем: AGENT_INTENT=model в club.yml — только если точность ансамбля не ниже правил, а провалов схемы < 10 %. */
async function intentArm(){ const ROOT=path.join(__dirname,'../../..'), MOD=require(path.join(ROOT,'server/lib/agent/runtime/models')), IN=require(path.join(ROOT,'server/lib/agent/intent'));
  const TX=require(path.join(ROOT,'server/lib/agent/intent/taxonomy')), T=require(path.join(ROOT,'server/lib/rk3/tutor')), env=process.env, UND=env.AGENT_UND_MODEL||'qwen3.6-35b-a3b';
  if(!dry&&!maxRub){ console.error('Нужен потолок: --max-rub=N (₽), например --max-rub=20. Оценка цены: --intent --dry'); process.exit(2); }
  if(!dry&&(!(env.AGENT_FOLDER||env.YC_FOLDER_ID)||!(env.AGENT_TOKEN||env.YC_IAM_TOKEN))){ console.error('Нужен ключ Яндекса: AGENT_FOLDER=… AGENT_TOKEN=… node tools/bench/sandwich/live.js --intent --max-rub=20'); process.exit(2); }
  const S=load('intent-v1'); let rub=0, stopped=false;
  const reader=dry?(async msgs=>{ const q=msgs[1].content, g=S.single.find(x=>x.q===q), r=TX.rules(q,{}), content=JSON.stringify({intent:g?g.intent:r.intent, conf:0.85, step:null, object:null, term:null, error:false, fu:null}),
      usage={prompt_tokens:Math.ceil(JSON.stringify(msgs).length/3), completion_tokens:Math.ceil(content.length/3)}; return {content, usage, rub:MOD.rub(UND,usage)}; })
    :(()=>{ const ms=MOD.yandex(env); return ms.mk?ms.mk(UND):ms.reader; })();
  const model=IN.E.fromReader(async(m,t,x)=>{ if(maxRub&&rub>=maxRub){ stopped=true; const e=new Error('потолок ₽'); e.code='cap'; throw e; } const r=await reader(m,t,x); rub+=+r.rub||0; return r; },{timeout:8000});
  const rules=IN.E.create({model:null}), ens=IN.E.create({model}); const acc={r:{n:0, ok:0}, e:{n:0, ok:0}}; let weak=0; const miss=[];
  for(const it of S.single){ const C=T.taskOf({id:it.task.t, seed:it.task.seed, k:it.k, mode:'try'}), labels=[]; C.q.steps.slice(0,it.k+1).forEach(s=>(s.it||[]).forEach(x=>{ if(x&&x.l) labels.push(String(x.l).replace(/[′″‴']/g,'')); }));
    const cx={labels, k:it.k, steps:C.q.steps.length}, good=u=>it.clarify?[it.intent].concat(it.alt||[]).indexOf(u.intent)>=0||u.ambiguous:u.intent===it.intent;
    const a=await rules.understand(it.q,cx), b=await ens.understand(it.q,cx); acc.r.n++; acc.e.n++; if(good(a)) acc.r.ok++; if(good(b)) acc.e.ok++; else miss.push([it.q,it.intent,b.intent,b.by]); if(b.by!=='rules') weak++; if(stopped) break; }
  const st=ens.stats(), n=acc.e.n, rep={dry, model:UND, n, rules:Math.round(acc.r.ok/acc.r.n*1000)/10, ensemble:Math.round(acc.e.ok/acc.e.n*1000)/10, toModel:Math.round(weak/n*1000)/10, stats:st, rub:Math.round(rub*10000)/10000, rubPer1000:Math.round(rub/n*1e3*100)/100, stopped:stopped||undefined, miss:miss.slice(0,25)};
  fs.writeFileSync(path.join(__dirname,'live-report-intent.json'),JSON.stringify(rep,null,1)+'\n'); console.log(JSON.stringify(Object.assign({},rep,{miss:rep.miss.length})));
  console.log(dry?'dry: модель — заглушка-оракул, точность не засчитывается; смотри только механику и ₽':rep.ensemble>=rep.rules&&st.fails/Math.max(1,st.calls)<0.1?'ВЕРДИКТ: ансамбль не хуже правил — можно AGENT_INTENT=model':'ВЕРДИКТ: ансамбль хуже правил или много провалов схемы — оставить AGENT_INTENT=1 (правила)'); }

(async()=>{ if(args.includes('--intent')) return intentArm();
  if(args.includes('--haiku')) return haiku();
  if(args.includes('--narr')) return narrArm();
  if(!dry&&!maxRub){ console.error('Нужен потолок: --max-rub=N (₽), например --max-rub=250. Оценка цены: --dry'); process.exit(2); }
  if(!dry&&(!(process.env.AGENT_FOLDER||process.env.YC_FOLDER_ID)||!(process.env.AGENT_TOKEN||process.env.YC_IAM_TOKEN))){
    console.error('Нужен ключ Яндекса: AGENT_FOLDER=… AGENT_TOKEN=… node tools/bench/sandwich/live.js --max-rub=250'); process.exit(2); }
  let spent=0; const rep={at:new Date().toISOString(), maxRub, dry, sets:{}};
  for(const s of SETS){ const set=load(s), out={};
    const a=await R.run('a',{set}); fs.writeFileSync(file('a',s),JSON.stringify({mode:'a', set:s, replies:a.replies},null,1)+'\n'); out.a=a.summary;
    /* рассказчик: в --dry — фейковая модель (цена по её usage и ценам модели), иначе — живая */
    const left=maxRub?maxRub-spent:0;
    const n=await R.run('n',{set, live:!dry, maxRub:dry?0:left}); spent+=dry?0:n.summary.rub; const mn=dry?'n':'nl';
    fs.writeFileSync(file(mn,s),JSON.stringify({mode:mn, set:s, replies:n.replies},null,1)+'\n'); out[mn]=n.summary;
    if(dry) out.narratorRub=n.summary.rub;
    for(const m of ['a',mn]){ const o={maxRub:dry?0:Math.max(0,maxRub-spent), model:jm, dry};
      if(!dry&&o.maxRub<=0){ out['judge-'+m]={stopped:'потолок ₽'}; continue; }
      const j=await J.modelJudge(file(m,s),o); out['judge-'+m]=j; if(!dry) spent+=j.rub||0; }
    rep.sets[s]=out; }
  rep.spent=Math.round(spent*100)/100;
  if(dry){ let est=0; for(const s of SETS){ const o=rep.sets[s]; est+=o.narratorRub+o['judge-a'].rub+o['judge-n'].rub; } rep.estimate=Math.round(est*100)/100; }
  fs.writeFileSync(path.join(__dirname,'live-report.json'),JSON.stringify(rep,null,1)+'\n');
  for(const s of SETS){ const o=rep.sets[s]; console.log(s+':');
    Object.keys(o).forEach(k=>{ const x=o[k]; if(x&&typeof x==='object') console.log('  '+k+': '+JSON.stringify(x.stepOk!=null?{stepOk:x.stepOk, partsOk:x.partsOk, confErr:x.confErr, leaks:x.leaks, len:x.len, sent:x.sent, narrator:x.narrator, rub:x.rub}:x)); }); }
  console.log(dry?'оценка, ₽: '+rep.estimate+' (рассказчик + судья-модель, оба набора)':'потрачено, ₽: '+rep.spent+' из '+maxRub); })().catch(e=>{ console.error(e); process.exit(1); });
