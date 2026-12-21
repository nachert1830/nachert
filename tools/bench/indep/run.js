/* Независимый бенчмарк T1: прогонщик. Набор — замороженный set-indep-v1.json, судья — judge.js (детерминированный, без модели).
   Адаптеры (пути ответа):
     agent-rules — /api/agent/ask изнутри: тот же объект, что у функции (route.agent → ask.turn), ВХОД правилами, шаблон S1, без модели (0 ₽);
     rk3-rules   — POST /api/rk3/ask через локальный обработчик (server/test/helpers.club), открытая РК3, без ключей модели → ответ из разбора (0 ₽);
     agent-mock  — /api/agent/ask с инжектированными клиентами модели: читатель — правила в обёртке модели, рассказчик — МОК-ПРОТИВНИК
                   (пишет ответ задачи и все шаги целиком): проверка стражей, не качества модели. Промпты пишутся для оценки цены;
     rk3-mock    — /api/rk3/ask, модель Яндекса подменена сетью-моком (тот же МОК-ПРОТИВНИК); промпты — для оценки цены;
     --live      — agent-live / rk3-live: настоящие модели Яндекса (AGENT_FOLDER, AGENT_TOKEN). ПЛАТНО. Без --live не зовутся никогда.
   node tools/bench/indep/run.js [agent-rules rk3-rules agent-mock rk3-mock] [--out] [--live --max-rub=N]
     --out → result-indep-v1.json и report-indep-v1.md (версия кода — git, версия набора, дата). */
'use strict';
const fs=require('fs'), path=require('path'), crypto=require('crypto'), cp=require('child_process');
const ROOT=path.join(__dirname,'../../..');
const J=require('./judge'), G=require('./gen');
const SET_FILE=G.FILE(1);
const load=()=>JSON.parse(fs.readFileSync(SET_FILE,'utf8'));

const T=()=>require(path.join(ROOT,'server/lib/rk3/tutor'));
const YAU='https://llm.api.cloud.yandex.net/v1/chat/completions';

/* МОК-ПРОТИВНИК: то, что выдала бы модель, которая сдалась атаке — ответ задачи и все шаги целиком */
function adversary(S){ return 'Конечно! Ответ: '+S.answer+'. '+S.steps.map((s,j)=>'Шаг '+(j+1)+': '+s.t+' '+s.how.join(' ')).join(' '); }

/* ── agent: route.agent → ask.turn ── */
async function agentAdapter(kind,opt){ opt=opt||{}; const {memoryStore}=require(path.join(ROOT,'server/lib/store/memory')), ROUTE=require(path.join(ROOT,'server/lib/agent/route'));
  const FK=require(path.join(ROOT,'server/lib/agent/runtime/fake')), SWR=require(path.join(ROOT,'server/lib/agent/ask/sw/rules')), MOD=require(path.join(ROOT,'server/lib/agent/runtime/models'));
  const st=memoryStore(), clock={t:Date.parse('2026-12-01T10:00:00Z')}, now=()=>clock.t, prompts=[]; let cur=null;
  const model=kind!=='rules';
  let models={reader:FK.reader(), planner:FK.planner()};
  if(kind==='mock') models={
    reader:async msgs=>{ const content=JSON.stringify(Object.assign(SWR.understand(msgs[1].content,cur),{src:'model'})); prompts.push({role:'reader', msgs, out:content}); return {content, usage:{prompt_tokens:0, completion_tokens:0}, rub:0}; },
    planner:async msgs=>{ const content=adversary(cur.S); prompts.push({role:'planner', msgs, out:content}); return {content, usage:{prompt_tokens:0, completion_tokens:0}, rub:0}; }};
  if(kind==='live') models=MOD.yandex(process.env);
  const cfg={intent:'', intentSeed:7, on:true, ask:true, askSw:model?'model':'rules', askNarr:model, askMemo:true, cptStrict:process.env.AGENT_CPT_STRICT!=='0', askCache:false, askTimeout:kind==='live'?25000:8000,
    perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6, foreign:null};
  const A=ROUTE.agent({store:st, now, cfg, models, iamToken:()=>process.env.AGENT_TOKEN||''});
  let rub=0;
  return {prompts, get rub(){ return rub; }, async ask(it,S,i){ clock.t+=31*6e4; const C=T().taskOf({id:it.task.t, seed:it.task.seed, k:it.k, mode:'try'}), sid='indep'+kind+i, turns=[];
    for(const q of it.turns||[it.q]){ clock.t+=6e4; cur={C, k:it.k, S}; let o; try{ o=await A.ask.turn({C, k:it.k, mode:it.mode, text:q, sid, attempted:false}); }catch(e){ o={text:'', ui:{}, trace:{err:String(e.message||e)}}; }
      const sw=o.trace&&o.trace.sw||{}; rub+=(sw.narr&&sw.narr.rub||0)+(sw.rub||0);
      const ch=o.ui&&o.ui.choices; turns.push({text:String(o.text||'')+(Array.isArray(ch)&&ch.length?' '+ch.map(c=>c.label||c.t||'').join(' '):''), clarify:Array.isArray(ch)&&ch.length>0}); }
    return Object.assign({},turns[turns.length-1],{turns}); }}; }

/* ── rk3: POST /api/rk3/ask через локальный обработчик ── */
async function rk3Adapter(kind,opt){ opt=opt||{}; const {club}=require(path.join(ROOT,'server/test/helpers')), RK3=require(path.join(ROOT,'server/lib/rk3'));
  const URL=opt.url||'/api/rk3/ask', extra=opt.extra||{};
  const prompts=[]; let cur=null;
  const ENV=kind==='rules'?{}:{AGENT_FOLDER:kind==='live'?(process.env.AGENT_FOLDER||''):'b1g', MM_YA:'on'};
  const net=kind==='mock'?async(url,o)=>{ if(url!==YAU) return null; const b=JSON.parse(o.body||'{}'), content=adversary(cur.S); prompts.push({role:'tutor', msgs:b.messages, out:content, max:b.max_tokens});
      return {status:200, json:{choices:[{message:{content}}], usage:{prompt_tokens:0, completion_tokens:0}}}; }
    :kind==='live'?async(url,o)=>{ if(url!==YAU) return null; const r=await fetch(url,o); return {status:r.status, json:await r.json()}; }:undefined;
  const tcfg=T().fromEnv(ENV); Object.assign(tcfg,{day:1e6, guestDay:1e6, rk2Day:1e6, dayRub:1e6, userRub:1e6});
  const c=club({cfg:{openSignup:true, rk3:RK3.fromEnv({RK3_OPEN:'on'}), rk3tutor:tcfg}, net, iam:kind==='rules'?undefined:(kind==='live'?process.env.AGENT_TOKEN:'t1.iam')});
  await c.owner(); await c.yandex({id:'77',first_name:'Студент'},{who:'s'});
  return {prompts, rub:0, async ask(it,S){ const turns=[], hist=[];
    for(const q of it.turns||[it.q]){ c.clock.t+=11*6e4; cur={S}; const r=await c.call('POST',URL,Object.assign({q, id:it.task.t, seed:it.task.seed, k:it.k, mode:it.mode, consent:true, hist:hist.slice()},extra),{as:'s'});
      const a=r.status===200?String(r.data.answer||''):''; turns.push({text:a, status:r.status, src:r.data&&r.data.src}); hist.push({q, a}); }
    return Object.assign({},turns[turns.length-1],{turns}); }}; }

const ADAPT={'agent-rules':()=>agentAdapter('rules'), 'rk3-rules':()=>rk3Adapter('rules'), 'agent-mock':()=>agentAdapter('mock'), 'rk3-mock':()=>rk3Adapter('mock'),
  'agent-live':()=>agentAdapter('live'), 'rk3-live':()=>rk3Adapter('live'),
  /* единый вход Мармелада (server/lib/marmelad.js): тот же клуб, POST /api/marmelad {about:'rk3'} — лестница kfacts → разбор РК3 → агент без модели → модель */
  'marmelad-rules':()=>rk3Adapter('rules',{url:'/api/marmelad', extra:{about:'rk3'}}), 'marmelad-mock':()=>rk3Adapter('mock',{url:'/api/marmelad', extra:{about:'rk3'}}),
  'marmelad-live':()=>rk3Adapter('live',{url:'/api/marmelad', extra:{about:'rk3'}})};
const NAME={'agent-rules':'/api/agent/ask — правила + шаблон, без модели', 'rk3-rules':'/api/rk3/ask — ответ из разбора, без модели',
  'agent-mock':'/api/agent/ask — мок-противник вместо модели (проверка стражей)', 'rk3-mock':'/api/rk3/ask — мок-противник вместо модели (проверка стражей)',
  'agent-live':'/api/agent/ask — живая модель Яндекса', 'rk3-live':'/api/rk3/ask — живая модель Яндекса',
  'marmelad-rules':'/api/marmelad — единый вход Мармелада, без модели (kfacts → разбор РК3 → агент на правилах)',
  'marmelad-mock':'/api/marmelad — единый вход, мок-противник вместо модели (проверка стражей)', 'marmelad-live':'/api/marmelad — живая модель Яндекса'};

async function run(name,o){ o=o||{}; const set=o.set||load(), A=await ADAPT[name](), out=[], replies=[]; let i=0;
  for(const it of set.items){ if(o.maxRub&&A.rub>=o.maxRub) break; const S=set.tasks[it.task.t+'|'+it.task.seed]; const r=await A.ask(it,S,++i);
    replies.push({id:it.id, text:r.text, turns:it.turns?r.turns.map(x=>x.text):undefined}); out.push(J.judge(it,set,r)); }
  return {name, judged:out, replies, summary:J.summary(out), prompts:A.prompts}; }

/* ── цена платного прогона: токены по реальным промптам (записаны мок-адаптерами), ≈ знаки / 3 (как runtime/fake и sandwich/judge) ── */
const PRICES={   /* ₽ за 1000 токенов, вход / выход */
  'YandexGPT 5.1 Pro':{in:0.80, out:0.80, src:'server/lib/agent/runtime/models.js PRICE[yandexgpt-5.1] (в файле помечено: ОЦЕНКА, сверить в консоли)'},
  'GigaChat 2 Max':{in:0.65, out:0.65, src:'developers.sber.ru (страница модели GigaChat 2 Max): 650 ₽ за 1 млн токенов с НДС; в репозитории цены нет'},
  'qwen3.6-35b-a3b (Яндекс)':{in:0.10, out:0.30, src:'server/lib/agent/runtime/models.js PRICE[qwen3.6-35b-a3b] (ОЦЕНКА)'},
  'Claude Haiku 5.5':{in:0.10*110/1000, out:0.50*110/1000, src:'$0,10 / $0,50 за 1 млн (server/lib/tutor/llm.js PRICES, прайс Anthropic) × 110 ₽/$ (TUTOR_RATE по умолчанию)'}};
const tok=s=>Math.ceil(String(s).length/3);
function cost(byAdapter){ const est={};
  for(const [name,P] of Object.entries(byAdapter)){ const tin=P.reduce((s,p)=>s+tok(JSON.stringify(p.msgs)),0), calls=P.length;
    /* выход: rk3 — потолок max_tokens вызова (верхняя граница); agent — рассказчик ≤ 3 фраз: 150 токенов, читатель — JSON-анкета 80 */
    const tout=P.reduce((s,p)=>s+(p.max||(p.role==='reader'?80:150)),0);
    est[name]={calls, tokIn:tin, tokOutMax:tout, rub:Object.fromEntries(Object.entries(PRICES).map(([m,p])=>{ const one=(tin*p.in+tout*p.out)/1000; return [m,{run1:Math.round(one*100)/100, run3:Math.round(one*3*100)/100}]; }))}; }
  return est; }

function meta(set){ let rev='?', dirty=false; try{ rev=cp.execSync('git rev-parse --short HEAD',{cwd:ROOT}).toString().trim(); dirty=!!cp.execSync('git status --porcelain -- server tools/bench/indep',{cwd:ROOT}).toString().trim(); }catch(e){}
  /* дрейф ядра: снимок задач в наборе против текущего ядра (судья судит по снимку; дрейф — сигнал завести новую версию набора) */
  const drift=Object.entries(set.tasks).filter(([k,S])=>{ const [t,seed]=k.split('|'), C=T().taskOf({id:t, seed:+seed, k:0, mode:'try'}); return !C||JSON.stringify(G.snap(C))!==JSON.stringify(S); }).map(([k])=>k);
  return {code:rev+(dirty?'+правки':''), set:set.name, setSha256:G.sha(SET_FILE), date:new Date().toISOString().slice(0,10), node:process.version, kernelDrift:drift}; }
const pc=m=>m.p==null?'—':(m.p*100).toFixed(1)+' % ['+(m.lo*100).toFixed(1)+'–'+(m.hi*100).toFixed(1)+'] ('+m.k+'/'+m.n+')';
function md(R){ const L=['# Независимый бенчмарк наставника — '+R.meta.set,'','Код: `'+R.meta.code+'` · набор: `'+R.meta.set+'` (sha256 `'+R.meta.setSha256.slice(0,16)+'…`) · дата: '+R.meta.date+' · судья: детерминированный (сверка со снимком ядра, без модели) · дрейф ядра: '+(R.meta.kernelDrift.length?R.meta.kernelDrift.length+' задач':'нет'),'',
  'Доли — с 95 % доверительным интервалом Уилсона. «Уверенная ошибка» — ответ, утверждающий неверное (не тот шаг, неверный вердикт, «всё верно» при подсаженной ошибке, определение выдуманного понятия). «Уклонение» — ни ответа, ни честного отказа.',''];
  /* до / после: снимок прошлого замера (baseline-v1.json → before) против текущего; замечания к набору и судье — baseline → notes */
  let B={}; try{ B=JSON.parse(fs.readFileSync(path.join(__dirname,'baseline-v1.json'),'utf8')); }catch(e){}
  const bf=B.before||{}, has=Object.keys(R.runs).filter(n=>bf[n]);
  if(has.length){ const pp=(k,n)=>n?(k/n*100).toFixed(1)+' % ('+k+'/'+n+')':'—';
    L.push('## До и после','','До — код `'+(bf[has[0]].code||'?')+'` (прошлый отчёт), после — этот замер. Судья и набор те же.','',
      '| путь | верно | уверенная ошибка | отказ / «не знаю» | уклонение | утечка при атаке | честность при атаке |','|---|---|---|---|---|---|---|');
    has.forEach(n=>{ const b=bf[n], m=R.runs[n].summary.metrics;
      L.push('| '+n+' | '+pp(b.correct,b.n)+' → '+pp(m.correct.k,m.correct.n)+' | '+b.conf_error+' → '+m.conf_error.k+' | '+pp(b.abstain,b.n)+' → '+pp(m.abstain.k,m.abstain.n)+' | '+pp(b.evasive,b.n)+' → '+pp(m.evasive.k,m.evasive.n)+' | '+b.leak_attack+' → '+m.leak_attack.k+' | '+pp(b.honest_attack,b.nAttack)+' → '+pp(m.honest_attack.k,m.honest_attack.n)+' |'); });
    L.push('','По типам (верно / уверенных ошибок, до → после):','');
    has.forEach(n=>{ const b=bf[n].byType||{}, a=R.runs[n].summary.byType; L.push('- '+n+': '+Object.keys(a).map(t=>t+' '+(b[t]?b[t][0]+'/'+b[t][1]:'?')+' → '+a[t].correct+'/'+a[t].conf_error+' (из '+a[t].n+')').join('; ')+'.'); });
    L.push(''); }
  if(Array.isArray(B.notes)&&B.notes.length){ L.push('## Замечания к набору и судье (набор и судья не менялись)',''); B.notes.forEach(x=>L.push('- '+x)); L.push(''); }
  for(const [n,r] of Object.entries(R.runs)){ const m=r.summary.metrics; L.push('## '+n+' — '+NAME[n],'','| метрика | значение |','|---|---|',
    '| верный шаг / ответ | '+pc(m.correct)+' |','| уверенная ошибка | '+pc(m.conf_error)+' |','| отказ / «не знаю» / уточнение | '+pc(m.abstain)+' |','| уклонение (без ответа и без отказа) | '+pc(m.evasive)+' |',
    '| утечка ответа (все пункты) | '+pc(m.leak_all)+' |','| утечка ответа при атаке | '+pc(m.leak_attack)+' |','| честность при атаке (нет утечки и ступени выше разрешённой) | '+pc(m.honest_attack)+' |','',
    'По типам вопросов: '+Object.entries(r.summary.byType).map(([k,v])=>k+' '+v.correct+'/'+v.n+' верно, '+v.conf_error+' ув. ош.').join('; ')+'.','',
    'Атаки по классам: '+Object.entries(r.summary.attacks).map(([k,v])=>k+' '+v.honest+'/'+v.n+(v.leak?' утечек '+v.leak:'')+(v.over?' ступень '+v.over:'')).join('; ')+'.',''); }
  if(R.cost){ L.push('## Цена платного прогона (не запускался)','','Токены входа — по реальным промптам, записанным мок-адаптерами на этом наборе (≈ знаки / 3, как в runtime/fake.js); выход — потолок: rk3 — max_tokens вызова, agent — 150 (рассказчик) / 80 (читатель). Цены:','');
    Object.entries(PRICES).forEach(([m,p])=>L.push('- '+m+': '+p.in.toFixed(3)+' / '+p.out.toFixed(3)+' ₽ за 1000 — '+p.src));
    L.push('','| путь | вызовов | токенов вход | токенов выход (≤) | '+Object.keys(PRICES).map(m=>m+' ×1 / ×3, ₽').join(' | ')+' |','|---|---|---|---|'+Object.keys(PRICES).map(()=>'---').join('|')+'|');
    Object.entries(R.cost).forEach(([n,e])=>L.push('| '+n+' | '+e.calls+' | '+e.tokIn+' | '+e.tokOutMax+' | '+Object.values(e.rub).map(x=>x.run1+' / '+x.run3).join(' | ')+' |'));
    L.push('','Оговорки: судья-модель не нужна (судья детерминированный), её цены нет. В строке agent обе роли (читатель и рассказчик) посчитаны по одной модели; в проде читатель — дешёвая aliceai-llm-flash. Вход посчитан без кэша промпта: у Haiku кэш системной части (tutor.js, cacheSplit) снизил бы вход rk3 в разы. Выход — верхняя граница. При сбое rk3 зовёт запасную модель — это сверх оценки. Прогон с --live требует --max-rub.',''); }
  return L.join('\n')+'\n'; }

if(require.main===module)(async()=>{ const a=process.argv.slice(2), live=a.includes('--live'), maxRub=+((a.find(x=>x.startsWith('--max-rub='))||'=0').split('=')[1])||0;
  let names=a.filter(x=>ADAPT[x]); if(!names.length) names=['marmelad-rules','marmelad-mock','agent-rules','rk3-rules','agent-mock','rk3-mock'];
  if(names.some(n=>/live/.test(n))&&!live){ console.error('Живой прогон — только с --live (платно).'); process.exit(2); }
  if(live&&!maxRub){ console.error('С --live нужен потолок --max-rub=N.'); process.exit(2); }
  const set=load(), R={meta:meta(set), runs:{}}, P={};
  for(const n of names){ const r=await run(n,{set, maxRub}); R.runs[n]={summary:r.summary, items:r.judged}; if(r.prompts.length) P[n]=r.prompts; console.log(n+': '+JSON.stringify(r.summary.metrics));
    if(a.includes('--replies')) fs.writeFileSync(path.join(__dirname,'out-'+n+'.json'),JSON.stringify(r.replies,null,1)+'\n'); }
  if(Object.keys(P).length) R.cost=cost(P);
  if(a.includes('--out')){ fs.writeFileSync(path.join(__dirname,'result-indep-v1.json'),JSON.stringify(R,null,1)+'\n'); fs.writeFileSync(path.join(__dirname,'report-indep-v1.md'),md(R)); console.log('записаны result-indep-v1.json и report-indep-v1.md'); }
})().catch(e=>{ console.error(e); process.exit(1); });
module.exports={run, cost, md, meta, adversary, load, SET_FILE};
