/* Замер T6: те же вопросы tools/bench/mm (questions.json — основной, blind.json — слепой) через агента Мармелад-2 (флаг AGENT_ASK):
   настоящий HTTP-сервер (lib/app.js, server/test/agent-e2e-harness.js), POST /api/agent/turn, без живой модели (AGENT_ASK_MODEL выкл.).
   Ответ агента → вид ответа run.js: explain/show/site с темой — ответ темой (unit = id темы базы); clarify — уточнение (кнопки — темы ui.choices);
   unknown/refuse — «не знаю»; hint/check (лестница, сверка) — ответ без темы. Метрики — score() из run.js (то же определение, что у старого чата).
   Задача и шаг — perp, seed 1001, шаг 0 (try); where вопроса — в /turn; между вопросами — 11 мин (одно уточнение на шаг за 10 мин не мешает).
   node tools/bench/mm/agent.js [--set=blind] [--miss] [--json]
   node tools/bench/mm/agent.js --all [--chat] — оба набора; --chat — ещё и старый чат в Chromium (флаг M1 выкл. и вкл.) и чат с перенаправлением
     вопроса агенту (как сайт при AGENT_ASK: действия сайта — в чате, остальное — агенту); итог — agent-ask.json */
'use strict';
const fs=require('fs'), path=require('path');
const B=require('./run');
const E=require(path.join(__dirname,'../../../server/test/agent-e2e-harness'));
const SM=require(path.join(__dirname,'../../../server/lib/agent/tools/smart'));

const KIND={explain:'answer', show:'answer', site:'answer', hint:'answer', check:'answer', clarify:'clarify', unknown:'unknown', refuse:'unknown'};
/* ответ /turn → запись для score() */
function gotOf(r,ms){ if(!r||r.status!==200||!r.data||!r.data.ui) return {kind:'error', via:'http '+(r&&r.status), len:0, ms:ms||0, text:''};
  const u=r.data.ui, a=u.ask||{}, kind=KIND[a.do]||'unknown', text=String(r.data.text||'');
  return {kind, via:a.do||'', unit:kind==='answer'&&a.topic&&/^(explain|show|site)$/.test(a.do)?a.topic.id:'', btn:kind==='clarify'?(u.choices||[]).map(x=>x.topic):[],
    len:text.length, text, ms:ms||0, sent:SM.sentences(text).filter(s=>s.trim()).length}; }

async function measure(items,o){ o=o||{}; const H=o.H||await E.serve({keep:false, cfg:{agent:Object.assign({on:true, ask:true, bridge:true, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6},o.agent||{})}, planner:o.planner});
  try{ const [s]=o.student?[o.student]:await H.enroll(1, o.from||9e6), got=[];
    for(const [q,exp,where] of items){ H.c.clock.t+=11*6e4;
      const b={task:{id:o.task||'perp', seed:o.seed||1001}, k:o.k||0, mode:o.mode||'try', text:q}; if(where) b.where=where;
      const r=await H.http(s,'POST','/api/agent/turn',b); got.push(gotOf(r,r.ms)); }
    return got; }
  finally{ if(!o.H) await H.close(); } }

/* перенаправление старого чата (new/mm/engine.js, AGQ): вопрос уходит агенту, если местный каскад ответил не действием сайта
   (тема / заготовка / уточнение / «не знаю»); камера, переход, тренажёр, сцена, построение, сравнение — остаются в чате */
const AGQ={talk:1,theory:1,term:1,lib:1,learned:1,method:1,followup:1,suggest:1,clarify:1,none:1};
const routed=c=>!c.via||!!AGQ[c.via]||c.kind==='unknown';
const combine=(chat,agent)=>chat.map((c,i)=>routed(c)?agent[i]:c);

const SETS={main:B.SET, blind:B.BLIND};
const load=k=>JSON.parse(fs.readFileSync(SETS[k],'utf8')).items;
/* сводка без построчного списка; refuse — доля отказов «дай ответ» (вопросы бенчмарка ответа задачи не просят — должно быть 0) */
function sum(r,got){ const x=Object.assign({},r,{items:undefined}); x.refuse=Math.round(got.filter(g=>g.via==='refuse').length/got.length*1000)/10;
  x.over3=got.filter(g=>g.sent>3).length; x.errors=got.filter(g=>g.kind==='error').length; return x; }

module.exports={measure, gotOf, sum, load, KIND, AGQ, routed, combine};

if(require.main===module) (async()=>{ const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k)); return a?(a.split('=').slice(1).join('=')||true):null; };
  if(arg('all')){ const out={about:'T6: старый чат (new/mm/engine.js в Chromium: флаг умного поиска M1 выкл. = «до», вкл.) и агент Мармелад-2 с AGENT_ASK '+
      '(HTTP /api/agent/turn, без живой модели) на одних и тех же вопросах. Основной набор (questions.json) и слепой (blind.json) — отдельно. '+
      'acc/accTopic — верная тема, falseConf — уверенная ошибка, honestOff — «не знаю» вне курса, clarifyAmb — уточнение на неясных, '+
      'chat_to_agent — чат с перенаправлением вопроса агенту (как сайт при AGENT_ASK; routed — сколько ушло агенту). clarifyShare — доля уточнений, sentAvg — предложений в ответе-теме, long3 — доля ответов длиннее 3 предложений. Прогон: node tools/bench/mm/agent.js --all --chat', at:new Date().toISOString().slice(0,10)};
    for(const k of ['main','blind']){ const items=load(k), got=await measure(items), r=B.score(items,got); out[k]={agent:sum(r,got)};
      if(arg('chat')){ const {withSite}=require('../../mm/site');
        for(const [name,on] of [['chat_before',false],['chat_smart',true]]){ const g=await withSite(page=>B.measure(page,items,on)); out[k][name]=Object.assign({},B.score(items,g),{items:undefined});
          /* чат с флагом M1 (как на сайте) → вопрос по задаче агенту: так работает сайт при AGENT_ASK */
          if(on){ const cg=combine(g,got); out[k].chat_to_agent=Object.assign(sum(B.score(items,cg),cg),{routed:g.filter(routed).length}); } } } }
    const f=path.join(__dirname,'agent-ask.json'); fs.writeFileSync(f,JSON.stringify(out,null,1)+'\n'); console.log('записано '+path.relative(process.cwd(),f));
    for(const k of ['main','blind']) for(const [n,r] of Object.entries(out[k])) console.log(k.padEnd(6)+n.padEnd(12)+' тема '+r.accTopic+' % (всего '+r.acc+' %), уверенных ошибок '+r.falseConf+' %, «не знаю» вне курса '+r.honestOff+' %, уточнение на неясных '+r.clarifyAmb+' %, уточнений '+r.clarifyShare+' %, предл. '+r.sentAvg+', >3 предл. '+r.long3+' %');
    return; }
  const k=arg('set')==='blind'?'blind':'main', items=load(k), got=await measure(items), r=B.score(items,got);
  if(arg('json')) return console.log(JSON.stringify(sum(r,got)));
  console.log('Агент (AGENT_ASK), '+r.n+' вопросов: верная тема '+r.accTopic+' % из '+r.nTopic+' (всего '+r.acc+' %), уверенных ошибок '+r.falseConf+' %, «не знаю» вне курса '+r.honestOff+' %, уточнение на неясных '+r.clarifyAmb+' %, уточнений '+r.clarifyShare+' %, предл. '+r.sentAvg+', >3 предл. '+r.long3+' %');
  if(arg('miss')) r.items.filter(x=>!x.ok).forEach(x=>console.log('  ✗ «'+x.q+'»'+(x.where?' ['+x.where+']':'')+' → ждали '+x.exp+', ответил '+x.got+(x.falseConf?' ⚠':'')));
})().catch(e=>{ console.error(e); process.exit(1); });
