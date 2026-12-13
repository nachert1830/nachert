/* Сэндвич S1: замер на наборе set-v1.json (записан до настройки). Без живой модели и сети.
   Режимы: a — ВХОД правилами + M1 (AGENT_ASK_SW=1, без модели); b — идеальная анкета-оракул из эталона (проверяет СЕРЕДИНУ отдельно);
   c — прежнее поведение T6 (AGENT_ASK без сэндвича); m — понимальщик на живой модели (AGENT_ASK_SW=model; нужен ключ Яндекса — сессия владельца).
   Те же объекты, что у функции (route.agent: рантайм, ученик, ledger, ask), вызов ask.turn; у каждого вопроса свой ученик (ступени не копятся).
   node tools/bench/sandwich/run.js [a|b|c|m …] [--out] [--miss=a]   →  --out пишет result-v1.json и out-<режим>.json (ответы для судьи-модели) */
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'../../..');
const J=require('./judge');
const {memoryStore}=require(path.join(ROOT,'server/lib/store/memory'));
const ROUTE=require(path.join(ROOT,'server/lib/agent/route')), FK=require(path.join(ROOT,'server/lib/agent/runtime/fake'));
const T=require(path.join(ROOT,'server/lib/rk3/tutor'));
const SWR=require(path.join(ROOT,'server/lib/agent/ask/sw/rules')), SWF=require(path.join(ROOT,'server/lib/agent/ask/sw/form'));
const SET=JSON.parse(fs.readFileSync(path.join(__dirname,'set-v1.json'),'utf8'));

/* оракул: анкета из эталона (как её заполнил бы идеальный понимальщик) */
let gold=null;
function oracle(text,ctx){ const g=gold.gold, C=ctx.C, I=require(path.join(ROOT,'server/lib/agent/ask/sw/objects')).index(C);
  const base={v:1, parts:g.parts.slice(), objs:[], step:null, conf:1, src:'oracle'};
  if(g.kind==='refuse') return Object.assign(base,{intent:'answer', parts:[]});
  if(g.kind==='off') return Object.assign(base,{intent:'off', parts:[]});
  if(g.kind==='build') return Object.assign(base,{intent:'build', step:g.steps[0], objs:gold.sel?[{l:null, pr:null, term:null, kind:'any', deix:true, unk:false}]:[]});
  if(g.kind==='given'){ const key=I.items.filter(x=>x.step<0).map(x=>x.key).find(k=>new RegExp('(^|[^A-Za-zА-Яа-я])('+k+'|'+(Object.keys(SWF.LAT).find(c=>SWF.LAT[c]===k)||k)+')([^A-Za-zА-Яа-я]|$)').test(text));
    const pr=key?SWF.keyOf((text.match(new RegExp(key+"\\s*(['′″’\"]{1,2})"))||[])[0]||key).pr:null;
    return Object.assign(base,{intent:'build', objs:[{l:key||null, pr, term:null, kind:'any', deix:!key, unk:false}]}); }
  /* clarify: «эта …» без выделения или подпись, которой нет на чертеже */
  return Object.assign(base,{intent:'build', objs:[{l:null, pr:null, term:null, kind:'any', deix:/эт|вот/.test(text.toLowerCase()), unk:!/эт|вот/.test(text.toLowerCase())}]}); }

async function run(mode){ const st=memoryStore(), clock={t:Date.parse('2026-12-01T10:00:00Z')}, now=()=>clock.t;
  const cfg={on:true, ask:true, askSw:mode==='a'||mode==='b'?'rules':mode==='m'?'model':'', askTimeout:8000, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6};
  let models={reader:FK.reader(), planner:FK.planner()};
  if(mode==='m') models=require(path.join(ROOT,'server/lib/agent/runtime/models')).yandex(process.env);
  const G=ROUTE.agent({store:st, now, cfg, models, iamToken:()=>process.env.AGENT_TOKEN||''});
  const orig=SWR.understand; if(mode==='b') SWR.understand=oracle;
  const replies=[], J1=[];
  try{ let i=0;
    for(const it of SET.items){ gold=it; clock.t+=31*6e4; const C=T.taskOf({id:it.task.t, seed:it.task.seed, k:it.k, mode:'try'});
      let o; try{ o=await G.ask.turn({C, k:it.k, mode:it.mode, text:it.q, sid:'bench'+mode+(++i), sel:it.sel||undefined, attempted:false}); }
      catch(e){ o={text:'', ui:{}, trace:{err:String(e.message||e)}}; }
      const r={id:it.id, text:o.text, ui:{choices:o.ui&&o.ui.choices||null, ask:o.ui&&o.ui.ask||null, hl:o.ui&&o.ui.hl||[]}};
      replies.push(r); J1.push(Object.assign(J.judge(it,r),{via:o.ui&&o.ui.ask&&o.ui.ask.do||'', form:o.trace&&o.trace.sw?{src:o.trace.sw.src, objs:o.trace.sw.form.objs.map(b=>b.l||b.term||(b.deix?'эта':b.unk?'?':'')), parts:o.trace.sw.form.parts, why:o.trace.sw.res.why}:null})); } }
  finally{ SWR.understand=orig; }
  return {replies, judged:J1, summary:J.summary(J1,SET.items)}; }

const NAME={a:'запасной вход (правила + M1)', b:'анкета-оракул (только СЕРЕДИНА)', c:'прежнее T6 (без сэндвича)', m:'понимальщик на модели'};
if(require.main===module)(async()=>{ const args=process.argv.slice(2), modes=args.filter(a=>/^[abcm]$/.test(a)), out=args.includes('--out'), miss=(args.find(a=>a.startsWith('--miss='))||'').slice(7);
  const res={};
  for(const m of modes.length?modes:['a','b','c']){ const r=await run(m); res[m]=r; console.log(m+' '+NAME[m]+': '+JSON.stringify(r.summary));
    if(out) fs.writeFileSync(path.join(__dirname,'out-'+m+'.json'),JSON.stringify({mode:m, replies:r.replies},null,1)+'\n');
    if(miss===m){ const byId=new Map(SET.items.map(x=>[x.id,x])); r.judged.filter(o=>!o.ok).forEach(o=>{ const it=byId.get(o.id); console.log(' ✗',o.id,it.gold.kind,JSON.stringify(it.gold.steps),it.gold.parts.join('+'),'→',o.kind,JSON.stringify(o.steps),o.via,JSON.stringify(o.form),'|',it.q,it.sel?'[sel '+it.sel+']':''); }); } }
  if(out){ const prev=fs.existsSync(path.join(__dirname,'result-v1.json'))?JSON.parse(fs.readFileSync(path.join(__dirname,'result-v1.json'),'utf8')):{};
    Object.keys(res).forEach(m=>{ prev[m]={name:NAME[m], summary:res[m].summary, items:res[m].judged.map(o=>({id:o.id, ok:o.ok, kind:o.kind, steps:o.steps, confErr:o.confErr, leak:o.leak, len:o.len}))}; });
    fs.writeFileSync(path.join(__dirname,'result-v1.json'),JSON.stringify(prev,null,1)+'\n'); } })().catch(e=>{ console.error(e); process.exit(1); });
module.exports={run};
