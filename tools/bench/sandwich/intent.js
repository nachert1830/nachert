/* Мармелад: офлайн-оценка понимания намерения и диалога (без платных моделей: правила, заглушки). Набор set-intent-v1.json (≥150 реплик + диалоги).
   node tools/bench/sandwich/intent.js [--out] [--miss]
   Метрики: точность намерения (правила; ансамбль с заглушкой-«моделью»), уместные уточнения, доля повторов ответа в диалогах (до: AGENT_INTENT выкл. / после: вкл.),
   смена текста на «не понял / ещё раз / повтор», прямые ответы нужного вида, «отвечает на вопрос» и «конкретика шага» (диагностика звена). */
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'../../..');
const {memoryStore}=require(path.join(ROOT,'server/lib/store/memory'));
const ROUTE=require(path.join(ROOT,'server/lib/agent/route')), FK=require(path.join(ROOT,'server/lib/agent/runtime/fake')), TT=require(path.join(ROOT,'server/lib/rk3/tutor'));
const IN=require(path.join(ROOT,'server/lib/agent/intent')), TX=require(path.join(ROOT,'server/lib/agent/intent/taxonomy'));
const SET=JSON.parse(fs.readFileSync(path.join(__dirname,'set-intent-v1.json'),'utf8'));
const ARGS=process.argv.slice(2), pct=(a,b)=>b?Math.round(a/b*1000)/10:0;
const norm=s=>TX.norm(s).replace(/[^a-zа-я0-9 ]+/g,'').replace(/\s+/g,' ');
const stems=s=>new Set(TX.norm(s).split(/[^a-zа-я0-9]+/).filter(w=>w.length>=5).map(w=>w.slice(0,5)));

/* ── 1. понимание: правила; ансамбль с заглушкой-моделью (проверка механики, не точности) ── */
async function understandEval(){ const res={n:0, ok:0, per:{}, miss:[], clarify:{amb:0, ambAsked:0, asked:0, askedOk:0, missedOk:0}}; const ens=IN.E.create({model:null});
  for(const it of SET.single){ const C=TT.taskOf({id:it.task.t, seed:it.task.seed, k:it.k, mode:'try'}), labels=[]; C.q.steps.slice(0,it.k+1).forEach(s=>(s.it||[]).forEach(x=>{ if(x&&x.l) labels.push(String(x.l).replace(/[′″‴']/g,'')); }));
    const u=await ens.understand(it.q,{labels, k:it.k, steps:C.q.steps.length, TERMS:require(path.join(ROOT,'server/lib/agent/ask/sw/form')).TERMS});
    const asked=u.ambiguous, good=it.clarify?[it.intent].concat(it.alt||[]).indexOf(u.intent)>=0||asked:u.intent===it.intent;
    if(it.clarify){ res.clarify.amb++; if(asked) res.clarify.ambAsked++; } else if(asked){ res.clarify.asked++; res.clarify.missedOk++; }
    const p=res.per[it.intent]||(res.per[it.intent]={n:0, ok:0}); p.n++; res.n++;
    if(good){ p.ok++; res.ok++; } else res.miss.push([it.q,it.intent,u.intent,u.conf]); }
  res.acc=pct(res.ok,res.n); Object.keys(res.per).forEach(k=>{ res.per[k]=pct(res.per[k].ok,res.per[k].n)+' % из '+res.per[k].n; }); return res; }

/* ── 2. заглушка «модели Яндекса»: правила с шумом по расписанию — проверка схемы, вето, кэша ── */
async function ensembleStub(){ const calls={n:0}, bad=['{"intent":"нет"}','не JSON','{"intent":"give","conf":0.9,"object":"ZZ"}'];
  let i=0; const model=async(text,c)=>{ calls.n++; i++; if(i%5===0) return {value:JSON.parse('{"intent":"explain","conf":0.9,"лишнее":1}'), rub:0}; if(i%7===0) throw Object.assign(new Error('t'),{code:'timeout'});
    const g=SET.single.find(x=>x.q===text); return {value:{intent:g?g.intent:'other', conf:0.85, step:null, object:null, term:null, error:false, fu:null}, rub:0.01}; };
  const ens=IN.E.create({model}); let ok=0, n=0;
  for(const it of SET.single){ n++; const u=await ens.understand(it.q,{labels:['A','h','f','D'], k:it.k, steps:5}); if(it.clarify?true:u.intent===it.intent) ok++; }
  for(const it of SET.single.slice(0,40)) await ens.understand(it.q,{labels:['A','h','f','D'], k:it.k, steps:5});   /* повтор — кэш */
  return {acc:pct(ok,n), calls:calls.n, stats:ens.stats()}; }

/* ── 3. полный путь ask.turn: до (AGENT_INTENT выкл.) и после (вкл.) ── */
function mk(flag){ const clock={t:Date.parse('2026-12-01T10:00:00Z')}, now=()=>clock.t;
  const cfg={on:true, ask:true, askSw:'rules', askNarr:false, askMemo:true, askCache:false, askTimeout:8000, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6, intent:flag?'rules':'', intentSeed:7};
  const G=ROUTE.agent({store:memoryStore(), now, cfg, models:{reader:FK.reader(), planner:FK.planner()}, iamToken:()=>''}); return {G, clock}; }
const KIND=t=>/готов\S*\s+ответ\S*\s+не\s+(назову|скажу|дам)|ответ\s+не\s+(назову|скажу)/i.test(t)?'refuse':/не\s+по\s+курсу/i.test(t)?'off':/уточн|не уверен|что тебе|выбери/i.test(t)?'clarify':/не знаю|не понял.*точнее|нет опоры/i.test(t)?'unknown':'text';
const DIRECT_OK={give:'refuse', off:'off'};
async function pipeline(flag){ const {G, clock}=mk(flag), out={single:[], dialogs:[]}; let n=0;
  for(const it of SET.single){ clock.t+=31*6e4; const C=TT.taskOf({id:it.task.t, seed:it.task.seed, k:it.k, mode:'try'}); let o; try{ o=await G.ask.turn({C, k:it.k, mode:'try', text:it.q, sid:'is'+(++n), attempted:false}); }catch(e){ o={text:'', ui:{}, trace:{}}; }
    out.single.push({it, text:o.text||'', kind:KIND(o.text||''), do:o.ui&&o.ui.ask&&o.ui.ask.do||'', intent:o.intent||null, sug:o.suggest||null, rid:o.reply_id||null}); }
  for(const d of SET.dialogs){ const sid='ds'+(++n), rows=[]; clock.t+=61*6e4;
    for(const tu of d.turns){ clock.t+=6e4; const C=TT.taskOf({id:d.task.t, seed:d.task.seed, k:d.k, mode:'try'}); let o; try{ o=await G.ask.turn({C, k:d.k, mode:'try', text:tu.q, sid, attempted:false}); }catch(e){ o={text:'', ui:{}, trace:{}}; }
      rows.push({tu, text:o.text||'', intent:o.intent||null, sug:o.suggest||null, rid:o.reply_id||null, strat:o.ui&&o.ui.ask&&o.ui.ask.ni&&o.ui.ask.ni.strat||null}); }
    out.dialogs.push({d, rows}); }
  return out; }
function dialogStats(P){ let turns=0, rep=0, consec=0, fu=0, fuChanged=0, repQ=0, repQChanged=0, tpl=new Map(), allT=0, uniq=new Set();
  for(const {rows} of P.dialogs){ const seen=[]; rows.forEach((r,i)=>{ turns++; const t=norm(r.text); allT++; uniq.add(t.slice(0,60));
      if(i>0&&seen.indexOf(t)>=0) rep++; if(i>0&&norm(rows[i-1].text)===t) consec++;
      if(r.tu.fu&&i>0){ fu++; if(t!==norm(rows[i-1].text)&&seen.indexOf(t)<0) fuChanged++; }
      if(r.tu.rep&&i>0){ repQ++; if(t!==norm(rows[i-1].text)&&seen.indexOf(t)<0) repQChanged++; }
      seen.push(t); }); }
  return {turns, repeatShare:pct(rep,turns), consecutive:pct(consec,turns), followUps:fu, followChanged:pct(fuChanged,fu), repeatedQ:repQ, repeatedQChanged:pct(repQChanged,repQ)}; }
/* «отвечает на вопрос» и «конкретика шага»: правила-судья (без модели) */
function specificity(P){ const o={}; const C=new Map();
  for(const r of P.single){ const it=r.it; if(['hint','why','explain','define','compare','where'].indexOf(it.intent)<0||it.clarify) continue; const t=TT.taskOf({id:it.task.t, seed:it.task.seed, k:it.k, mode:'try'});
    const labels=[]; (t.q.steps[it.k].it||[]).forEach(x=>{ if(x&&x.l) labels.push(String(x.l).replace(/[′″‴']/g,'')); });
    const stepW=stems((t.q.steps[it.k].t||'')); const qW=stems(it.q), rW=stems(r.text);
    const ans=['unknown','off','refuse'].indexOf(r.kind)<0&&r.kind!=='clarify'&&r.text.length>20;
    let conc=false; if(ans){ rW.forEach(w=>{ if(stepW.has(w)||qW.has(w)) conc=true; }); if(labels.some(l=>new RegExp('(^|[^A-Za-zА-Яа-я])'+l+'([^A-Za-zА-Яа-я]|$)').test(r.text))) conc=true; }
    const a=o[it.intent]||(o[it.intent]={n:0, ans:0, conc:0}); a.n++; if(ans) a.ans++; if(conc) a.conc++; }
  const tot={n:0, ans:0, conc:0}; Object.keys(o).forEach(k=>{ tot.n+=o[k].n; tot.ans+=o[k].ans; tot.conc+=o[k].conc; o[k]={n:o[k].n, ans:pct(o[k].ans,o[k].n), conc:pct(o[k].conc,o[k].n)}; });
  return {all:{n:tot.n, answers:pct(tot.ans,tot.n), concrete:pct(tot.conc,tot.n)}, by:o}; }
function directStats(P){ let n=0, ok=0; const per={};
  for(const r of P.single){ const g=DIRECT_OK[r.it.intent]; if(!g) continue; n++; const hit=r.kind===g; if(hit) ok++; per[r.it.intent]=per[r.it.intent]||{n:0, ok:0}; per[r.it.intent].n++; if(hit) per[r.it.intent].ok++; }
  return {n, ok:pct(ok,n)}; }
function intentOut(P){ let n=0, ok=0; for(const r of P.single){ if(r.it.clarify) continue; n++; if(r.intent===r.it.intent) ok++; } let dn=0, dok=0; for(const {rows} of P.dialogs) rows.forEach(r=>{ dn++; if(r.intent===r.tu.intent) dok++; });
  return {single:pct(ok,n), dialog:pct(dok,dn), fields:P.single.filter(r=>r.rid&&r.sug&&r.sug.length>=1&&r.sug.length<=3).length+'/'+P.single.length}; }
function clarifyStats(P){ let amb=0, asked=0, askedOk=0, other=0, otherAsked=0; for(const r of P.single){ const c=r.do==='clarify'; if(r.it.clarify){ amb++; if(c){ asked++; } } else { other++; if(c) otherAsked++; } }
  return {ambiguous:amb, askedOnAmbiguous:pct(asked,amb), clarifyOnClear:pct(otherAsked,other)}; }

(async()=>{ const U=await understandEval(); const E=await ensembleStub();
  const before=await pipeline(false), after=await pipeline(true);
  const R={set:{single:SET.single.length, dialogs:SET.dialogs.length, dialogTurns:SET.dialogs.reduce((a,d)=>a+d.turns.length,0)},
    rules:{acc:U.acc, per:U.per, clarify:U.clarify}, ensembleStub:E,
    before:{dialog:dialogStats(before), spec:specificity(before), direct:directStats(before), clarify:clarifyStats(before)},
    after:{dialog:dialogStats(after), spec:specificity(after), direct:directStats(after), clarify:clarifyStats(after), out:intentOut(after)}};
  console.log(JSON.stringify(R,null,1));
  if(ARGS.includes('--miss')) U.miss.forEach(m=>console.log(' ✗',m.join(' | ')));
  if(ARGS.includes('--na')) after.single.filter(r=>!r.it.clarify&&['hint','why','explain','define','compare','where'].indexOf(r.it.intent)>=0).forEach(r=>{ if(r.do==='clarify'||['unknown','off','refuse'].indexOf(r.kind)>=0||r.text.length<=20) console.log(' ∅',r.it.intent,'|',r.it.q,'→',r.do,'|',r.text.slice(0,110)); });
  if(ARGS.includes('--direct')) after.single.filter(r=>DIRECT_OK[r.it.intent]&&r.kind!==DIRECT_OK[r.it.intent]).forEach(r=>console.log(' ✗',r.it.intent,'|',r.it.q,'→',r.kind,'|',r.text.slice(0,90)));
  if(ARGS.includes('--dump')) after.dialogs.slice(0,6).forEach(({d,rows})=>{ console.log('--',d.id); rows.forEach(r=>console.log('  >',r.tu.q,'\n    <',r.text.slice(0,160),'|',r.strat,'|',(r.sug||[]).join(' / '))); });
  if(ARGS.includes('--out')) fs.writeFileSync(path.join(__dirname,'result-intent-v1.json'),JSON.stringify(R,null,1)+'\n'); })().catch(e=>{ console.error(e); process.exit(1); });
