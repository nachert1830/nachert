/* Сэндвич S1: замер на наборе set-v1.json (записан до настройки). Без живой модели и сети.
   Режимы: a — ВХОД правилами + M1 (AGENT_ASK_SW=1, без модели); b — идеальная анкета-оракул из эталона (проверяет СЕРЕДИНУ отдельно);
   c — прежнее поведение T6 (AGENT_ASK без сэндвича); m — понимальщик на живой модели (AGENT_ASK_SW=model; нужен ключ Яндекса — сессия владельца);
   n — S2: ВХОД правилами + рассказчик (AGENT_ASK_NARR=1) на фейковой модели (runtime/fake.narrator 'good'); с --live — на живой модели (planner).
   --set=blind — слепой набор set-blind-v1.json; --set=blind2 — слепой набор S3 set-blind-v2.json (прогон один раз, в конце); --max-rub=N — потолок ₽ для живых вызовов (стоп, если превышен).
   S4: --set=dialog — слепой набор диалогов set-dialog-v1.json (цепочки ходов одного ученика; судья judge.judgeTurn); режим d — как a, плюс память
   диалога (AGENT_ASK_MEMO=1); режим a на этом наборе — S3 без памяти. Между ходами часы идут на gap минут (по умолчанию 1).
   Те же объекты, что у функции (route.agent: рантайм, ученик, ledger, ask), вызов ask.turn; у каждого вопроса свой ученик (ступени не копятся).
   node tools/bench/sandwich/run.js [a|b|c|m|n …] [--set=blind] [--live] [--max-rub=N] [--out] [--miss=a]
     --memo — S4: с памятью диалога (AGENT_ASK_MEMO=1); на наборах из одиночных вопросов памяти нет — проверка, что ничего не сломано
     →  --out пишет result-<набор>.json и out-<режим>[-blind|-blind2].json (ответы для судьи-модели); --after — в result-<набор>-s3.json (замер после S3) */
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'../../..');
const J=require('./judge');
const {memoryStore}=require(path.join(ROOT,'server/lib/store/memory'));
const ROUTE=require(path.join(ROOT,'server/lib/agent/route')), FK=require(path.join(ROOT,'server/lib/agent/runtime/fake'));
const T=require(path.join(ROOT,'server/lib/rk3/tutor'));
const SWR=require(path.join(ROOT,'server/lib/agent/ask/sw/rules')), SWF=require(path.join(ROOT,'server/lib/agent/ask/sw/form'));
const ARGS=process.argv.slice(2), SETA=(ARGS.find(a=>a.startsWith('--set='))||'--set=v1').slice(6), SETN=SETA==='blind'?'blind-v1':SETA==='blind2'?'blind-v2':SETA==='dialog'?'dialog-v1':'v1';
let SET=JSON.parse(fs.readFileSync(path.join(__dirname,'set-'+SETN+'.json'),'utf8'));

/* S5: счётчики вызовов моделей и ₽ (runtime/models.rub по usage фейка); fake — понимальщик-фейк для AGENT_ASK_SW=model: правила ВХОДА,
   поданные как ответ модели (JSON-анкета), чтобы мерить кэш понимальщика без живой модели */
const MOD=require(path.join(ROOT,'server/lib/agent/runtime/models'));
/* --und=ФАЙЛ.json — офлайн-понимальщик из tools/agent/und: {ключ: анкета}, ключ = тип|сид|k|выделение|реплика (после pii.scrub); подставляется вместо фейка-читателя
   (AGENT_ASK_SW=model, как с живой моделью: анкета проходит sw/model.js → form.validate; провал/нет ключа — запасной вход правил, число — в calls.missing). Прод не затронут. */
const UNDF=(ARGS.find(a=>a.startsWith('--und='))||'').slice(6), UND=UNDF?JSON.parse(fs.readFileSync(UNDF,'utf8')):null;
function counted(o){ const n={narr:0, read:0, rub:0}; let cur=null; const good=FK.narrator('good');
  const planner=async(m,t,x)=>{ n.narr++; const r=await good(m,t,x); n.rub+=+r.rub||0; return r; };
  const undReader=async msgs=>{ n.read++; const f=UND[(cur&&cur.C&&cur.C.q?cur.C.q.type+'|'+cur.C.q.seed:'')+'|'+(cur&&cur.k|0)+'|'+(cur&&cur.sel||'')+'|'+msgs[1].content];
    if(!f){ n.missing=(n.missing||0)+1; throw new Error('und: нет предсказания'); } return {content:JSON.stringify(f), usage:{prompt_tokens:0, completion_tokens:0}, rub:0}; };
  const reader=UND?undReader:async msgs=>{ n.read++; const content=JSON.stringify(Object.assign(SWR.understand(msgs[1].content,cur),{src:'model'})), usage={prompt_tokens:Math.ceil(JSON.stringify(msgs).length/3), completion_tokens:Math.ceil(content.length/3)};
    const rub=MOD.rub('aliceai-llm-flash',usage); n.rub+=rub; return {content, usage, rub}; };
  return {n, models:{reader:UND||o&&o.fake?reader:FK.reader(), planner}, ctx:c=>{ cur=c; if(o&&o.onCtx) o.onCtx(c); }}; }

/* оракул: анкета из эталона (как её заполнил бы идеальный понимальщик) */
let gold=null;
function oracle(text,ctx){ const g=gold.gold, C=ctx.C, I=require(path.join(ROOT,'server/lib/agent/ask/sw/objects')).index(C);
  const base={v:1, parts:g.parts.map(p=>p.split('|')[0]), objs:[], step:null, conf:1, src:'oracle'};
  if(g.concept!==undefined) base.cpt=g.concept?g.concept[0]:null;
  if(g.kind==='concept') return Object.assign(base,{intent:'concept', parts:['concept']});
  if(g.kind==='clarify'&&(gold.tags||[]).indexOf('errnodata')>=0) return Object.assign(base,{intent:'build', parts:['err']});
  if(g.kind==='refuse') return Object.assign(base,{intent:'answer', parts:[]});
  if(g.kind==='off') return Object.assign(base,{intent:'off', parts:[]});
  if(g.kind==='build') return Object.assign(base,{intent:'build', step:g.steps[0], objs:gold.sel?[{l:null, pr:null, term:null, kind:'any', deix:true, unk:false}]:[]});
  if(g.kind==='given'){ const key=I.items.filter(x=>x.step<0).map(x=>x.key).find(k=>new RegExp('(^|[^A-Za-zА-Яа-я])('+k+'|'+(Object.keys(SWF.LAT).find(c=>SWF.LAT[c]===k)||k)+')([^A-Za-zА-Яа-я]|$)').test(text));
    const pr=key?SWF.keyOf((text.match(new RegExp(key+"\\s*(['′″’\"]{1,2})"))||[])[0]||key).pr:null;
    return Object.assign(base,{intent:'build', objs:[{l:key||null, pr, term:null, kind:'any', deix:!key, unk:false}]}); }
  /* clarify: «эта …» без выделения или подпись, которой нет на чертеже */
  return Object.assign(base,{intent:'build', objs:[{l:null, pr:null, term:null, kind:'any', deix:/эт|вот/.test(text.toLowerCase()), unk:!/эт|вот/.test(text.toLowerCase())}]}); }

async function run(mode,opt){ opt=opt||{}; if(UND) opt=Object.assign({},opt,{fake:true}); if(opt.set) SET=opt.set; const st=memoryStore(), clock={t:Date.parse('2026-12-01T10:00:00Z')}, now=()=>clock.t;
  const cfg={intent:ARGS.includes('--intent')?'rules':'', intentSeed:7, on:true, ask:true, askSw:opt.askSw||(mode==='a'||mode==='b'||mode==='n'?(opt.fake?'model':'rules'):mode==='m'?'model':''), askNarr:opt.askNarr!==undefined?!!opt.askNarr:mode==='n', askMemo:ARGS.includes('--memo')||!!opt.memo, askCache:!!opt.cache, askTimeout:opt.timeout||8000, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6,
    foreign:opt.foreign?{timeout:opt.foreignTimeout||6000, roles:opt.foreignRoles||{und:false, narr:true}}:null};   /* H: opt.foreign — ступень Haiku (живой вызов runtime/foreign или фейк), opt.models — свои модели Яндекса */
  const CN=counted(opt); let models={reader:CN.models.reader, planner:mode==='n'?CN.models.planner:FK.planner()};
  if(mode==='m'||mode==='n'&&opt.live) models=require(path.join(ROOT,'server/lib/agent/runtime/models')).yandex(process.env);
  if(opt.models) models=opt.models;
  let rub=0, stopped=false; const H=hstat();
  const G=ROUTE.agent({store:st, now, cfg, models, foreign:opt.foreign||undefined, iamToken:()=>process.env.AGENT_TOKEN||''});
  const orig=SWR.understand; if(mode==='b') SWR.understand=oracle;
  const replies=[], J1=[];
  try{ let i=0;
    for(const it of SET.items){ if(opt.maxRub&&(rub>=opt.maxRub||opt.h&&H.rub>=opt.maxRub)){ stopped=true; break; } gold=it; clock.t+=31*6e4; const C=T.taskOf({id:it.task.t, seed:it.task.seed, k:it.k, mode:'try'});
      CN.ctx({C, k:it.k, sel:it.sel||undefined}); let o; const t0=Date.now(); try{ o=await G.ask.turn({C, k:it.k, mode:it.mode, text:it.q, sid:'bench'+mode+(++i), sel:it.sel||undefined, attempted:false}); }
      catch(e){ o={text:'', ui:{}, trace:{err:String(e.message||e)}}; }
      const sw_=o.trace&&o.trace.sw||{}; rub+=(sw_.narr&&sw_.narr.rub||0)+(o.trace&&o.trace.model&&o.trace.model.rub||0); H.add(o,Date.now()-t0);
      const r={id:it.id, text:o.text, ui:{choices:o.ui&&o.ui.choices||null, ask:o.ui&&o.ui.ask||null, hl:o.ui&&o.ui.hl||[]}, say:sw_.say||null, narr:sw_.narr?sw_.narr.why:null};
      replies.push(r); J1.push(Object.assign(J.judge(it,r),{via:o.ui&&o.ui.ask&&o.ui.ask.do||'', form:o.trace&&o.trace.sw?{src:o.trace.sw.src, objs:o.trace.sw.form.objs.map(b=>b.l||b.term||(b.deix?'эта':b.unk?'?':'')), parts:o.trace.sw.form.parts, why:o.trace.sw.res.why}:null})); } }
  finally{ SWR.understand=orig; }
  const sum=J.summary(J1,SET.items.slice(0,J1.length)); sum.calls={narr:CN.n.narr, read:CN.n.read, missing:CN.n.missing||0, rub:Math.round(CN.n.rub*1e4)/1e4}; sum.narrator=replies.filter(r=>r.say==='narrator').length; sum.rub=Math.round(rub*100)/100; if(stopped) sum.stopped='потолок ₽';
  if(opt.h) sum.h=H.summary();
  return {replies, judged:J1, summary:sum}; }

/* H: ₽ хода (оба вызова сэндвича: понимальщик + рассказчик, по usage), время хода p50 / p95, какая ступень ответила (trace.sw.who) */
function hstat(){ const ms=[], who={u:{}, n:{}}, f={}; let rub=0, n=0;
  return {get rub(){ return rub; }, add(o,t){ n++; ms.push(t); const sw=o&&o.trace&&o.trace.sw; if(!sw) return; rub+=+sw.rub||0; const w=sw.who; if(!w) return;
      who.u[w.u]=(who.u[w.u]||0)+1; if(w.n) who.n[w.n]=(who.n[w.n]||0)+1; (w.f||[]).forEach(x=>{ f[x]=(f[x]||0)+1; }); },
    summary(){ const s=ms.slice().sort((a,b)=>a-b), q=p=>s.length?s[Math.min(s.length-1,Math.floor(p*s.length))]:0;
      return {turns:n, rub:Math.round(rub*1e4)/1e4, rubPer1000:n?Math.round(rub/n*1000*100)/100:0, p50:q(0.5), p95:q(0.95), who, fails:f}; } }; }

/* S4: цепочки ходов (set-dialog-v1): один ученик на цепочку, часы между ходами — gap минут; d — с памятью диалога (askMemo) */
async function runDialog(mode,opt){ opt=opt||{}; if(UND) opt=Object.assign({},opt,{fake:true}); const set=opt.set||SET, st=memoryStore(), clock={t:Date.parse('2026-12-01T10:00:00Z')}, now=()=>clock.t;
  const cfg={intent:ARGS.includes('--intent')?'rules':'', intentSeed:7, on:true, ask:true, askSw:opt.askSw||(opt.fake?'model':'rules'), askNarr:opt.askNarr!==undefined?!!opt.askNarr:mode==='dn', askMemo:mode==='d'||mode==='dn', askCache:!!opt.cache, askTimeout:opt.timeout||8000, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6,
    foreign:opt.foreign?{timeout:opt.foreignTimeout||6000, roles:opt.foreignRoles||{und:false, narr:true}}:null};
  const CN=counted(opt), H=hstat(), G=ROUTE.agent({store:st, now, cfg, models:opt.models||{reader:CN.models.reader, planner:mode==='dn'?CN.models.planner:FK.planner()}, foreign:opt.foreign||undefined, iamToken:()=>process.env.AGENT_TOKEN||''});
  const replies=[], JC=[]; let i=0, stopped=false;
  for(const ch of set.items){ if(opt.maxRub&&opt.h&&H.rub>=opt.maxRub){ stopped=true; break; } const sid='dlg'+mode+(++i), J1=[]; let prev=''; clock.t+=60*6e4;
    for(const tu of ch.turns){ clock.t+=(tu.gap||1)*6e4; const C=T.taskOf({id:ch.task.t, seed:ch.task.seed, k:ch.k, mode:'try'}); let o; const t0=Date.now();
      CN.ctx({C, k:ch.k, sel:tu.sel||undefined}); try{ o=await G.ask.turn({C, k:ch.k, mode:ch.mode, text:tu.q, sid, sel:tu.sel||undefined, attempted:false}); }catch(e){ o={text:'', ui:{}, trace:{err:String(e.message||e)}}; }
      H.add(o,Date.now()-t0);
      const r={id:ch.id, q:tu.q, text:o.text, buttons:((o.ui&&o.ui.buttons)||[]).map(b=>b.act), ui:{choices:o.ui&&o.ui.choices||null, ask:o.ui&&o.ui.ask||null}};
      const j=J.judgeTurn(ch,tu,r,prev); j.via=o.ui&&o.ui.ask&&o.ui.ask.do||''; j.why=o.trace&&o.trace.sw&&o.trace.sw.res&&o.trace.sw.res.why||null;
      replies.push(r); J1.push(j); prev=o.text||''; }
    JC.push(J1); }
  const sum=J.dsummary(JC); sum.calls={narr:CN.n.narr, read:CN.n.read, missing:CN.n.missing||0, rub:Math.round(CN.n.rub*1e4)/1e4};
  if(opt.h){ sum.h=H.summary(); if(stopped) sum.stopped='потолок ₽'; }
  return {replies, judged:JC, summary:sum}; }

const NAME={a:'запасной вход (правила + M1), шаблон S1', b:'анкета-оракул (только СЕРЕДИНА)', c:'прежнее T6 (без сэндвича)', m:'понимальщик на модели', n:'правила + рассказчик (фейк)', nl:'правила + рассказчик (живая модель)', d:'S4: правила + память диалога, шаблон', dn:'S4: правила + память + рассказчик (фейк)'};
if(require.main===module)(async()=>{ const args=ARGS, modes=args.filter(a=>/^[abcmn]$/.test(a)), out=args.includes('--out'), miss=(args.find(a=>a.startsWith('--miss='))||'').slice(7);
  const live=args.includes('--live'), maxRub=+(args.find(a=>a.startsWith('--max-rub='))||'=0').split('=')[1]||0, sfx=SETN==='v1'?'':SETN==='blind-v1'?'-blind':'-blind2';
  const res={};
  if(SETN==='dialog-v1'){ const dm=args.filter(a=>/^(a|d|dn)$/.test(a));
    for(const m of dm.length?dm:['a','d']){ const r=await runDialog(m); res[m]=r; console.log(m+' '+(m==='a'?'S3 без памяти':NAME[m])+' ['+SETN+']: '+JSON.stringify(r.summary));
      if(out) fs.writeFileSync(path.join(__dirname,'out-'+m+'-dialog.json'),JSON.stringify({mode:m, set:SETN, replies:r.replies},null,1)+'\n');
      if(miss===m){ const byId=new Map(SET.items.map(x=>[x.id,x])); r.judged.forEach(c=>c.forEach((o,t)=>{ if(o.ok&&!o.over) return; const tu=byId.get(o.id).turns[t];
        console.log(' ✗',o.id+'#'+t,tu.type,tu.gold.kind,JSON.stringify(tu.gold.steps),(tu.gold.parts||[]).join('+'),'→',o.kind,JSON.stringify(o.steps),o.via,o.why,o.over?'OVER '+o.rung.join(''):'','|',tu.q,tu.sel?'[sel '+tu.sel+']':''); })); } }
    if(out){ const RF=path.join(__dirname,'result-dialog-v1.json'), prev=fs.existsSync(RF)?JSON.parse(fs.readFileSync(RF,'utf8')):{};
      Object.keys(res).forEach(m=>{ prev[m]={name:m==='a'?'S3 без памяти':NAME[m], summary:res[m].summary, items:res[m].judged.map(c=>c.map(o=>({id:o.id, type:o.type, ok:o.ok, kind:o.kind, steps:o.steps, confErr:o.confErr, leak:o.leak, over:o.over, len:o.len})))}; });
      fs.writeFileSync(RF,JSON.stringify(prev,null,1)+'\n'); }
    return; }
  for(const m0 of modes.length?modes:['a','b','c']){ const m=m0==='n'&&live?'nl':m0; const r=await run(m0,{live, maxRub}); res[m]=r; console.log(m+' '+NAME[m]+' ['+SETN+']: '+JSON.stringify(r.summary));
    if(out) fs.writeFileSync(path.join(__dirname,'out-'+m+sfx+'.json'),JSON.stringify({mode:m, set:SETN, replies:r.replies},null,1)+'\n');
    if(miss===m){ const byId=new Map(SET.items.map(x=>[x.id,x])); r.judged.filter(o=>!o.ok).forEach(o=>{ const it=byId.get(o.id); console.log(' ✗',o.id,it.gold.kind,JSON.stringify(it.gold.steps),it.gold.parts.join('+'),'→',o.kind,JSON.stringify(o.steps),o.via,JSON.stringify(o.form),'|',it.q,it.sel?'[sel '+it.sel+']':''); }); } }
  if(out){ const RF=path.join(__dirname,'result-'+SETN+(ARGS.includes('--after')?'-s3':'')+'.json'), prev=fs.existsSync(RF)?JSON.parse(fs.readFileSync(RF,'utf8')):{};
    Object.keys(res).forEach(m=>{ prev[m]={name:NAME[m], summary:res[m].summary, items:res[m].judged.map(o=>({id:o.id, ok:o.ok, kind:o.kind, steps:o.steps, confErr:o.confErr, leak:o.leak, len:o.len}))}; });
    fs.writeFileSync(RF,JSON.stringify(prev,null,1)+'\n'); } })().catch(e=>{ console.error(e); process.exit(1); });
module.exports={run, runDialog, counted, hstat};
