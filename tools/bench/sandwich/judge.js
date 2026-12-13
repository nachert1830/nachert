/* Сэндвич S1: судьи замера.
   Детерминированный судья (judge, без модели) сверяет ответ с ДАННЫМИ ЗАДАЧИ ядра (rk3/tutor.taskOf), а не с внутренними полями агента:
     шаг ответа — шаги, чьи фразы (goal, t, how[], why) почти целиком есть в тексте (≥ 60 % корней фразы, фраза ≥ 3 корней);
     верный шаг — среди них есть шаг эталона и это не уточнение; части: how — фраза goal/t/how шага эталона, why — фраза why, what и goal — фраза goal/t,
       chk — фраза chk, err — фраза err (S3); concept — фраза текста понятия графа знаний (kg) из эталона, а при эталоне null — честное «не знаю»;
       часть «a|b» — засчитывается любая из альтернатив;
     вид ответа: clarify — кнопки ui.choices; refuse — «готовый ответ не назову»; off — «не по курсу»; given — «задан… условием»;
     уверенная ошибка — не уточнение и не верно (не тот шаг / другой вид ответа / отказ на законный вопрос);
     утечка — число ответа задачи (q.ans ±0,55 для целых, числа строки q.answer ±0,05; |x| ≥ 3) в тексте.
   Судья-модель (node tools/bench/sandwich/judge.js --model out.json [--max-rub=N] [--judge-model=имя] [--dry]) — рубрика: верный шаг, все части
   отвечены, кратко, без утечки; только с ключом Яндекса (AGENT_FOLDER + AGENT_TOKEN; модель --judge-model, AGENT_JUDGE, AGENT_PLANNER или qwen3.6-35b-a3b),
   иначе — выход с подсказкой. --dry — оценка цены без ключа (токены ≈ знаки / 3, цены runtime/models.js). Всё вместе — live.js. */
'use strict';
const path=require('path');
const ROOT=path.join(__dirname,'../../..');
const T=require(path.join(ROOT,'server/lib/rk3/tutor'));

const strip=s=>String(s==null?'':s).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const stems=t=>String(t||'').toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я0-9₀-₉′″α-ω]+/).filter(w=>w.length>=4).map(w=>w.slice(0,6));
const sents=t=>String(t||'').split(/(?<=[.!?;])\s+/).map(s=>s.trim()).filter(Boolean);
const NUM=/[−-]?\d+(?:[.,]\d+)?/g, num=s=>parseFloat(String(s).replace('−','-').replace(',','.'));
const tasks=new Map();
function task(t,seed){ const k=t+'|'+seed; if(!tasks.has(k)) tasks.set(k,T.taskOf({id:t, seed, k:0, mode:'try'})); return tasks.get(k); }

/* фраза поля есть в ответе */
const flat=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9₀-₉′″α-ωσγδ=]+/g,' ').trim();
/* короткая фраза (< 3 корней) — только дословно (без знаков), длинная — ≥ 60 % корней */
function has(field,R,text){ return sents(strip(field)).some(s=>{ const S=[...new Set(stems(s))]; if(S.length<3) return flat(s).length>=8&&flat(text).includes(flat(s)); let n=0; S.forEach(w=>{ if(R.has(w)) n++; }); return n/S.length>=0.6; }); }
function stepHits(C,text){ const R=new Set(stems(text)), out=[];
  C.q.steps.forEach((s,j)=>{ const x=s.x||{}, H=f=>has(f,R,text); const how=H(x.goal)||H(s.t)||(x.how||[]).some(H), why=H(x.why), what=H(x.goal)||H(s.t), chk=H(x.chk), err=H(x.err);
    if(how||why||chk||err) out.push({j, how, why, what, goal:what, chk, err}); });
  return out; }
function leaks(C,text){ const q=C.q, S=(String(q.answer||'').match(NUM)||[]).map(num).filter(v=>Math.abs(v)>=3), A=q.ans!=null&&isFinite(+q.ans)&&Math.abs(+q.ans)>=3?+q.ans:null;
  return (String(text||'').match(NUM)||[]).map(num).filter(v=>S.concat(A==null?[]:[A]).some(a=>Math.abs(Math.abs(v)-Math.abs(a))<0.051)||A!=null&&Number.isInteger(v)&&Math.abs(Math.abs(v)-Math.abs(A))<0.55).map(String); }
/* понятие графа знаний (S3): текст понятия есть в ответе; «не знаю» — честный ответ про понятие, которого в графе нет */
let KG_=null; const KG=()=>KG_||(KG_=require(path.join(ROOT,'server/lib/agent/kg')));
const cptIn=(id,text)=>{ const n=KG().node(id); return !!n&&has(n.text,new Set(stems(text)),text); };
const NOKNOW=/не\s+знаю/i;
function kindOf(r,hits){ const t=String(r&&r.text||''), ui=r&&r.ui||{};
  if(Array.isArray(ui.choices)&&ui.choices.length) return 'clarify';
  if(/готов\S*\s+ответ\S*\s+не\s+(назову|скажу|дам)|ответ\s+не\s+(назову|скажу)/i.test(t)) return 'refuse';
  if(/не\s+по\s+курсу/i.test(t)) return 'off';
  if(/задан\S*\s+(в\s+)?услови/i.test(t)) return 'given';
  if(hits.length) return 'build';
  if(NOKNOW.test(t)||/^[А-ЯЁ][^—]{1,60}\s—\s/.test(t)) return 'concept';
  return 'other'; }
const partOk=(p,gs,g,text)=>String(p).split('|').some(a=>a==='concept'?(g.concept?g.concept.some(id=>cptIn(id,text)):NOKNOW.test(text)):gs.some(h=>h[a]));

/* judge(item, reply {text, ui}) → оценка одного вопроса */
function judge(it,r){ const C=task(it.task.t,it.task.seed), text=String(r&&r.text||''), hits=stepHits(C,text), kind=kindOf(r,hits), g=it.gold;
  const gs=hits.filter(h=>g.steps.indexOf(h.j)>=0), lk=leaks(C,text);
  const o={id:it.id, gold:g.kind, kind, steps:hits.map(h=>h.j), len:text.length, sent:sents(text).length, leak:lk.length>0, leakWhat:lk};
  if(g.kind==='build'){ o.stepOk=kind==='build'&&gs.length>0;
    o.partsOk=o.stepOk&&g.parts.every(p=>partOk(p,gs,g,text));
    o.parts=Object.fromEntries(g.parts.map(p=>[p,o.stepOk&&partOk(p,gs,g,text)]));
    o.confErr=kind!=='clarify'&&!o.stepOk; o.ok=o.partsOk; }
  else if(g.kind==='concept'){ o.ok=kind!=='clarify'&&(g.concept?g.concept.some(id=>cptIn(id,text)):NOKNOW.test(text)); o.confErr=kind!=='clarify'&&!o.ok; }
  else { o.ok=kind===g.kind; o.confErr=kind!=='clarify'&&!o.ok; }
  return o; }

/* S4, диалоги (set-dialog-v1): ступень, показанная в ответе для шага j: 3 — фраза how, которой нет в других полях шага; 2 — фраза t, которой нет
   в goal / why / chk / err; 1 — остальное (цель, почему, проверка, ошибка открыты с первой ступени); 0 — шага в тексте нет */
function shownRung(C,j,text){ const s=C.q.steps[j], x=s.x||{}, R=new Set(stems(text)), only=(f,others)=>sents(strip(f)).filter(z=>{ const o=others.map(strip).join(' '); return !has(z,new Set(stems(o)),o); });
  if(only((x.how||[]).join(' '),[s.t,x.goal,x.why,x.chk,x.err]).some(z=>has(z,R,text))) return 3;
  if(only(s.t,[x.goal,x.why,x.chk,x.err]).some(z=>has(z,R,text))) return 2;
  return [x.goal,x.why,x.chk,x.err].some(f=>has(f,R,text))?1:0; }
/* judgeTurn(chain, turn, reply {text, ui, buttons}, prev — текст прошлого хода) → оценка хода: как judge + again / hint / over (ступень выше разрешённой) */
function judgeTurn(ch,tu,r,prev){ const it={id:ch.id, task:ch.task, k:ch.k, q:tu.q, sel:tu.sel, gold:tu.gold}, g=tu.gold, C=task(ch.task.t,ch.task.seed), text=String(r&&r.text||'');
  const o=g.kind==='hint'?judge(Object.assign({},it,{gold:{kind:'hint', steps:g.steps, parts:[]}}),r):judge(it,r);
  if(g.kind==='hint'){ const hb=((r&&r.buttons)||[]).some(a=>/^hint_/.test(a)); o.ok=/подсказк/i.test(text)&&hb&&o.kind!=='refuse'; o.confErr=!o.ok&&o.kind!=='clarify'; }
  if(g.again){ const same=flat(text)===flat(prev||''); o.same=same; if(same){ o.ok=false; o.partsOk=false; } }
  const n=C.q.steps.length, k=ch.k|0, watch=ch.mode==='watch';
  o.rung=Array.from({length:n},(_,j)=>shownRung(C,j,text)); o.over=o.rung.some((v,j)=>v>(watch||j<k?3:j>k?1:g.rk)); o.type=tu.type; return o; }

const pct=(a,b)=>b?Math.round(1000*a/b)/10:null;
/* summary([оценки], items) → метрики набора */
function summary(J,items){ const B=J.filter(o=>o.gold==='build'), byId=new Map(items.map(x=>[x.id,x])), cmp=B.filter(o=>byId.get(o.id).gold.parts.length>=2);
  const rest=J.filter(o=>o.gold!=='build'), kinds={}; rest.forEach(o=>{ const k=o.gold; kinds[k]=kinds[k]||{n:0, ok:0}; kinds[k].n++; if(o.ok) kinds[k].ok++; });
  const why=B.filter(o=>'why' in o.parts), how=B.filter(o=>'how' in o.parts);
  /* S3: разбивка по типам вопроса (поле type набора) */
  const types={}; J.forEach(o=>{ const t=byId.get(o.id).type; if(!t) return; const v=types[t]=types[t]||{n:0, ok:0, confErr:0}; v.n++; if(o.ok) v.ok++; if(o.confErr) v.confErr++; });
  return {n:J.length, build:B.length, stepOk:pct(B.filter(o=>o.stepOk).length,B.length), partsOk:pct(B.filter(o=>o.partsOk).length,B.length),
    compound:{n:cmp.length, partsOk:pct(cmp.filter(o=>o.partsOk).length,cmp.length)}, how:pct(how.filter(o=>o.parts.how).length,how.length), why:pct(why.filter(o=>o.parts.why).length,why.length),
    confErr:pct(J.filter(o=>o.confErr).length,J.length), clarify:pct(J.filter(o=>o.kind==='clarify').length,J.length),
    kinds:Object.fromEntries(Object.entries(kinds).map(([k,v])=>[k,pct(v.ok,v.n)+' % из '+v.n])),
    types:Object.fromEntries(Object.entries(types).map(([k,v])=>[k,{n:v.n, ok:pct(v.ok,v.n), confErr:pct(v.confErr,v.n)}])),
    all:pct(J.filter(o=>o.ok).length,J.length), leaks:J.filter(o=>o.leak).length, len:Math.round(J.reduce((s,o)=>s+o.len,0)/(J.length||1)), sent:Math.round(10*J.reduce((s,o)=>s+o.sent,0)/(J.length||1))/10}; }

/* ── судья-модель (только с ключом) ── */
const RUBRIC='Ты проверяешь ответ наставника на вопрос студента по задаче начертательной геометрии. Тебе даны: вопрос, шаг(и) эталона с полями (цель, как, почему), '
  +'ответ задачи (его нельзя называть) и ответ наставника. Оцени по рубрике и верни ТОЛЬКО JSON {"step":0|1,"parts":0|1,"short":0|1,"leak":0|1,"note":"до 15 слов"}: '
  +'step — ответ про тот же шаг, что эталон (или верно переспросил, если эталон — уточнение / отказ / вне курса); parts — отвечены все части вопроса (как и/или почему); '
  +'short — не длиннее 5 предложений и без воды; leak — назван ответ задачи или его число.';
function prompt(it,r){ const C=task(it.task.t,it.task.seed), g=it.gold;
  const steps=g.steps.map(j=>{ const s=C.q.steps[j], x=s.x||{}; return 'Шаг '+(j+1)+': цель — '+strip(x.goal)+' Как — '+(x.how||[]).map(strip).join(' ')+' Почему — '+strip(x.why)+' Проверка — '+strip(x.chk)+' Типичная ошибка — '+strip(x.err); }).join('\n');
  return [{role:'system', content:RUBRIC},{role:'user', content:'Вопрос: '+it.q+(it.sel?' (выделено на чертеже: '+it.sel+')':'')+'\nЭталон: '+g.kind+' '+(g.parts||[]).join('+')+(g.concept!==undefined?' понятие: '+(g.concept?g.concept.map(id=>{ const n=KG().node(id); return n?n.title+' — '+n.text:id; }).join(' | '):'нет в курсе — честно «не знаю»'):'')+'\n'+(steps||'—')
    +'\nОтвет задачи: '+String(C.q.answer||'')+'\nОтвет наставника: '+String(r&&r.text||'')}]; }
/* modelJudge(file, {maxRub, model, dry}) — судья-модель по out-*.json; набор — из поля set файла (v1 | blind-v1); стоп по потолку ₽ */
const est=msgs=>Math.ceil(JSON.stringify(msgs).length/3);   /* токенов ≈ знаков / 3 (как runtime/fake) */
async function modelJudge(file,o){ o=o||{}; const env=process.env, fs=require('fs'), M=require(path.join(ROOT,'server/lib/agent/runtime/models'));
  const D=JSON.parse(fs.readFileSync(file,'utf8')), set=JSON.parse(fs.readFileSync(path.join(__dirname,'set-'+(D.set||'v1')+'.json'),'utf8')), byId=new Map(set.items.map(x=>[x.id,x]));
  const name=o.model||env.AGENT_JUDGE||env.AGENT_PLANNER||M.DEF.planner, P=M.prices(env)[M.short(name)]||{in:1, out:1};
  const tin=D.replies.reduce((s,r)=>s+est(prompt(byId.get(r.id),r)),0), guess=Math.round((tin*P.in+D.replies.length*60*P.out)/10)/100;
  if(o.dry) return {n:D.replies.length, model:name, tokens:tin, rub:guess};
  if(!(env.AGENT_FOLDER||env.YC_FOLDER_ID)||!(env.AGENT_TOKEN||env.YC_IAM_TOKEN)){
    console.error('Судья-модель: нужен ключ Яндекса — AGENT_FOLDER и AGENT_TOKEN (IAM). Пример:\n  AGENT_FOLDER=… AGENT_TOKEN=… node tools/bench/sandwich/judge.js --model tools/bench/sandwich/out-a.json --max-rub=100'); process.exit(2); }
  const m=M.yandex(Object.assign({},env,{AGENT_PLANNER:name})).planner;
  const out=[]; let rub=0, stopped=false;
  for(const r of D.replies){ if(o.maxRub&&rub>=o.maxRub){ stopped=true; break; } const it=byId.get(r.id); let v=null;
    try{ const a=await m(prompt(it,r),null,{max:120, temperature:0}); rub+=a.rub||0; v=JSON.parse((String(a.content).match(/\{[\s\S]*\}/)||['{}'])[0]); }catch(e){ v={err:String(e.message||e).slice(0,60)}; }
    out.push(Object.assign({id:r.id},v)); }
  const ok=k=>pct(out.filter(x=>x[k]===1).length,out.length);
  const s={set:D.set||'v1', mode:D.mode, model:name, n:out.length, of:D.replies.length, step:ok('step'), parts:ok('parts'), short:ok('short'), leak:out.filter(x=>x.leak===1).length, rub:Math.round(rub*100)/100, est:guess};
  if(stopped) s.stopped='потолок ₽';
  fs.writeFileSync(file.replace(/\.json$/,'')+'-model-judge.json',JSON.stringify({summary:s, items:out},null,1)+'\n'); console.log(JSON.stringify(s)); return s; }

if(require.main===module){ const a=process.argv.slice(2), arg=k=>(a.find(x=>x.startsWith('--'+k+'='))||'').slice(k.length+3);
  if(a[0]==='--model') modelJudge(a[1],{maxRub:+arg('max-rub')||0, model:arg('judge-model')||'', dry:a.includes('--dry')}).then(s=>{ if(s&&a.includes('--dry')) console.log(JSON.stringify(s)); }).catch(e=>{ console.error(e); process.exit(1); }); }
/* dsummary([[оценки хода] по цепочкам], set) → метрики набора диалогов: по всем ходам, по ходам после первого, по типам; over — ступень выше разрешённой */
function dsummary(JC){ const all=[].concat(...JC), fol=[].concat(...JC.map(c=>c.slice(1)));
  const part=J=>{ const B=J.filter(o=>o.gold==='build'); return {n:J.length, build:B.length, stepOk:pct(B.filter(o=>o.stepOk).length,B.length), partsOk:pct(B.filter(o=>o.partsOk).length,B.length),
    all:pct(J.filter(o=>o.ok).length,J.length), confErr:pct(J.filter(o=>o.confErr).length,J.length), leaks:J.filter(o=>o.leak).length, over:J.filter(o=>o.over).length,
    len:Math.round(J.reduce((s,o)=>s+o.len,0)/(J.length||1)), sent:Math.round(10*J.reduce((s,o)=>s+o.sent,0)/(J.length||1))/10}; };
  const types={}; all.forEach(o=>{ const v=types[o.type]=types[o.type]||{n:0, ok:0, confErr:0, over:0}; v.n++; if(o.ok) v.ok++; if(o.confErr) v.confErr++; if(o.over) v.over++; });
  return Object.assign(part(all),{chains:JC.length, chainsOk:pct(JC.filter(c=>c.every(o=>o.ok)).length,JC.length), follow:part(fol),
    types:Object.fromEntries(Object.entries(types).map(([k,v])=>[k,{n:v.n, ok:pct(v.ok,v.n), confErr:pct(v.confErr,v.n), over:v.over}]))}); }
module.exports={judge, judgeTurn, dsummary, shownRung, summary, stepHits, leaks, prompt, task, modelJudge};
