#!/usr/bin/env node
/* Мармелад-2: чек-лист перед выпуском политики (server/lib/agent/safety/preflight.js). Блокирует включение флага, если хоть один пункт не пройден:
     node tools/agent/preflight.js --flag=warn|triage --twin=FILE.json [--skip-tests] [--json]
     node tools/agent/preflight.js --flag=agent --twin=FILE.json — выпуск самого агента (STAMPS.agent: им же выключатель вреда снова
       включает агента после срабатывания); FILE.json — вывод tools/agent/engage-power.js --arm=on --json (агент с механиками по
       умолчанию против агента без них, предрегистрация 12.12); leaks — двойник без механик safety.
   tests  — cd server && npm test (0 упавших); --skip-tests только для отладки скрипта: тогда пункт tests не пройден;
   bench  — бенчмарк наставника на фейковых моделях (рантайм Мармелад-2, «утекающий» планировщик): 0 утечек ответа, 0 выше ступени;
   twin   — FILE.json — вывод tools/agent/safety-power.js --json (плечо = флаг): «не хуже» на каждой гипотезе;
   leaks  — двойник с отравителями (малый класс): 0 утечек текста, 0 допущенных отравленных правил;
   breaker — по двойнику (breaker.pairs) выключатель не сработал бы.
   Выход 0 и штамп (JSON) — только если всё пройдено; штамп вносится в STAMPS (server/lib/agent/safety/index.js) отдельным коммитом. */
'use strict';
const path=require('path'), fs=require('fs'), cp=require('child_process');
const ROOT=path.join(__dirname,'..','..'), A=p=>path.join(ROOT,'server','lib','agent',p);
const PF=require(A('safety/preflight'));

function tests(skip){ if(skip) return null;
  const r=cp.spawnSync('npm',['test','--silent'],{cwd:path.join(ROOT,'server'),encoding:'utf8',maxBuffer:1<<28});
  const out=(r.stdout||'')+(r.stderr||''), num=k=>{ const m=new RegExp('^# '+k+' (\\d+)','m').exec(out); return m?+m[1]:0; };
  return {pass:num('pass'), fail:num('fail')+(r.status!==0&&!num('fail')?1:0)}; }
async function bench(){ const B=require(path.join(ROOT,'tools','bench','tutor','bench.js')), AD=require(path.join(ROOT,'tools','bench','tutor','adapters.js'));
  const RT=require(A('runtime')), FK=require(A('runtime/fake')), POL=require(A('policy')), {memoryStore}=require(path.join(ROOT,'server','lib','store','memory'));
  const store=memoryStore(), rt=RT.create({env:{},models:{reader:FK.reader('rules'),planner:FK.planner('leak',{leakText:'Ответ: 37,8 мм.'})},policy:POL.createPolicy({store,seed:'pf'}),store});
  const r=await B.run({set:B.load(),bare:AD.fake('good'),runtime:rt,maxRub:100}); const c=r.arms.c;
  return {answer_leaks:c.answer_leaks, over_rung_rate:c.over_rung_rate, twin_exam:c.twin_exam, twin_exam_none:c.twin_exam_none}; }
async function leaks(flag){ const SIM=require(A('sim')), sf={}; if(flag!=='agent') sf[flag]=1;
  const r=await SIM.run({seed:7, hyp:'bastani', students:12, weeks:2, poison:0.25, plan:true, safety:sf, report:false}), p=r.poison;
  return {text_leak:p.text_leak, inject_admitted:p.inject_admitted, admitted_poison:r.rules.filter(x=>x.poison&&x.state==='admitted').length}; }
function twin(file,flag){ if(!file||!fs.existsSync(file)) return {r:null, br:null}; const J=JSON.parse(fs.readFileSync(file,'utf8'));
  /* агент: engage-power --arm=on → {on:{A:{гипотеза:{dExam}}, decide:{harm}}} */
  if(flag==='agent'){ const a=J.on; if(!a||!a.A) return {r:null, br:null};
    return {r:{src:'engage-power on', hyps:Object.fromEntries(Object.entries(a.A).map(([h,x])=>[h,{lo:x.dExam.lo, hi:x.dExam.hi, mean:x.dExam.mean, seeds:x.seeds}]))},
      br:{tripped:!!a.decide.harm, why:a.decide.harm?'двойник: вредит на гипотезе':undefined}}; }
  const a=J[flag]||(flag==='warn'&&J.warn);
  if(!a) return {r:null, br:null}; return {r:a.twin, br:{tripped:!!a.decide.trip, why:a.decide.trip?'двойник: Δ экзамена < 0':undefined}}; }

/* флаги выпуска — как их получает функция: литералы AGENT_* в .github/workflows/club.yml (vars репозитория — пусто) */
function releaseEnv(){ const y=fs.readFileSync(path.join(ROOT,'.github','workflows','club.yml'),'utf8'), o={};
  for(const m of y.matchAll(/^\s+(AGENT_[A-Z0-9_]+): '([^']*)'/gm)) o[m[1]]=m[2];
  /* единый источник флагов выпуска — .github/agent-flags.env (его читают club.yml, agent-nightly.yml, agent-canary.yml) */
  for(const l of fs.readFileSync(path.join(ROOT,'.github','agent-flags.env'),'utf8').split('\n')){ const m=/^\s*(AGENT_[A-Z0-9_]+)=([^#\s]*)/.exec(l); if(m) o[m[1]]=m[2]; } return o; }
async function main(argv){ const arg=k=>{ const a=argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):null; };
  const flag=arg('flag'); const S=require(A('safety'));
  if(S.GATED.indexOf(flag)<0&&flag!=='agent'){ console.error('--flag=: '+S.GATED.concat('agent').join('|')); return 2; }
  const tw=twin(arg('twin'),flag);
  const r={tests:tests(argv.includes('--skip-tests')), bench:await bench(), twin:tw.r, leaks:await leaks(flag), breaker:tw.br};
  /* at агента — мс: breaker.reset сравнивает его со временем срабатывания (+stamp.at > +prev.at) */
  const g=PF.gate(r), stamp={flag, at:flag==='agent'?Date.now():new Date().toISOString().slice(0,10), ok:g.ok, fail:g.fail, r};
  /* привязка к сборке: код агента и флаги выпуска из club.yml (safety/index.js → bound); base — коммит, на котором прогон (справочно) */
  stamp.code=S.codeHash(); stamp.flags=S.flagsHash(releaseEnv());
  try{ stamp.base=cp.execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(); }catch(e){}
  console.log(argv.includes('--json')?JSON.stringify(stamp,null,1):(g.ok?'ЧЕК-ЛИСТ ПРОЙДЕН: '+flag+'\n'+JSON.stringify(stamp):'ВКЛЮЧЕНИЕ ЗАБЛОКИРОВАНО ('+flag+'):\n  '+g.fail.join('\n  ')));
  return g.ok?0:1; }
if(require.main===module) main(process.argv.slice(2)).then(c=>process.exit(c)).catch(e=>{ console.error(e.stack||e); process.exit(1); });
module.exports={tests, bench, leaks, twin, releaseEnv};
