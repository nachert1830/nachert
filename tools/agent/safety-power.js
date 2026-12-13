/* Мармелад-2: парная проверка практик безопасности (server/lib/agent/safety: ранняя тревога warn, триаж triage) на цифровом двойнике.
   Пара = один seed: та же популяция, те же потоки случайных чисел, та же модель вовлечения; у обоих плеч — план к экзамену (coach.plan),
   beh, eng с механиками вовлечения по умолчанию (policy/engage.js → FLAGS). Безопасность включена только у плеча «on».
     node tools/agent/safety-power.js [--out=DIR] [--jobs=4] [--hyp=bastani,flat,worked,null] [--seeds=12] [--students=200] [--arm=warn,triage,all] [--json]
   Результат прогона — DIR/hyp.seed.arm.json (повторный запуск досчитывает недостающие), затем разбор.

   ПРЕДРЕГИСТРАЦИЯ (записана 13.12.2026 до первого прогона с seed 1..12; пилот — только seed 101–102 и малые классы, в разбор не входит;
   критерий не подкручивается — PREREG и DECIDE ниже, тест server/test/agent-safety.test.js):
     дизайн — weeks = 4 недели, экзамен через 3 суток после последней недели; plan, beh, eng (механики по умолчанию) у обоих плеч;
     гипотезы — bastani, flat, worked, null; seed 1..12; студентов 200; единица — класс (seed); Δ_s = (вкл) − (выкл) у того же seed;
     оценка — среднее Δ_s; интервал — перцентильный бутстрэп по seed (B = 4000, 95 %, ГСЧ с фиксированным seed — как feat-power.js);
     исход 1 (решающий) — Δ экзамена final.exam_at; «не хуже» — нижняя граница > −0,01; «лучше» — > 0; «вредит» — верхняя < −0,01;
     исход 2 (решающий для «не вредит») — Δ доли «плохой исход» final.safety.bad (провалил: экзамен студента < 0,5, ИЛИ бросил: 0 дней
       занятий на последней неделе): «снижает» — верхняя граница < 0; «не вредит» — верхняя < +0,01; иначе «может вредить»;
     описательно (НЕ критерий) — Δ fail, drop, награды, приходов, задач, уходов; уровни тревоги; выключатель вреда (breaker.pairs по Δ экзамена).
     Плечи: warn (тревога), triage (триаж), all (оба) — каждое против off.
     DECIDE (по плечу) — «можно выпускать через чек-лист» ⇔ «не хуже» по экзамену на КАЖДОЙ гипотезе И «не вредит» по плохому исходу на
       КАЖДОЙ гипотезе. Иначе — остаётся выключенным. По умолчанию флаги выключены в любом случае: включение — только штампом
       чек-листа (safety/preflight.js), где этот прогон — один из пунктов (twin).
   Разбор после просмотра результатов (подгруппы, другие пороги) — только разведочный и так помечается.
   RESULT (13.12.2026, seed 1..12, 192 прогона): warn — экзамен «не хуже» на всех 4 (null — «лучше»), но «не вредит» по плохому исходу
     не доказано на bastani (+0,012) и flat (+0,024) → выкл.; triage — Δ экзамена −0,008 на трёх гипотезах, плохой исход растёт,
     выключатель сработал бы → выкл.; all — «не хуже», но плохой исход растёт → выкл. Подробно — docs/agent/SAFETY.md. */
'use strict';
const path=require('path'), fs=require('fs'), cp=require('child_process');
const FP=require('./feat-power');
const ROOT=path.join(__dirname,'..','..');
const PREREG=Object.freeze({date:'2026-12-13', students:200, weeks:4, seeds:12, hyps:Object.freeze(['bastani','flat','worked','null']),
  B:4000, alpha:0.05, bootSeed:20261213, noWorse:-0.01, better:0, harm:-0.01, halfWidth:0.01, badNoHarm:0.01, badBetter:0, pilotSeeds:Object.freeze([101,102])});
const ARMS=Object.freeze({off:Object.freeze({}), warn:Object.freeze({warn:1}), triage:Object.freeze({triage:1}), all:Object.freeze({warn:1, triage:1})});

function badVerdict(ci,o){ o=Object.assign({},PREREG,o||{}); return {verdict:ci.hi<o.badBetter?'снижает':ci.hi<o.badNoHarm?'не вредит':'может вредить', noHarm:ci.hi<o.badNoHarm, better:ci.hi<o.badBetter}; }
function analyze(pairs,o){ const by={}, out={}; o=Object.assign({},PREREG,o||{});
  const BR=require(path.join(ROOT,'server','lib','agent','safety','breaker'));
  for(const p of pairs) (by[p.hyp]=by[p.hyp]||[]).push(p);
  for(const [hyp,P] of Object.entries(by)){ P.sort((a,b)=>a.seed-b.seed);
    const dE=P.map(p=>p.on.exam_at-p.off.exam_at), E=FP.boot(dE,o), Bd=FP.boot(P.map(p=>p.on.bad-p.off.bad),o);
    const avg=f=>{ const a=P.map(f); return a.reduce((x,y)=>x+y,0)/a.length; };
    out[hyp]={seeds:P.length, exam_off:avg(p=>p.off.exam_at), exam_on:avg(p=>p.on.exam_at), dExam:E, verdict:FP.verdict(E,o),
      bad_off:avg(p=>p.off.bad), bad_on:avg(p=>p.on.bad), dBad:Bd, badVerdict:badVerdict(Bd,o),
      dFail:avg(p=>p.on.fail-p.off.fail), dDrop:avg(p=>p.on.drop-p.off.drop), dReward:avg(p=>p.on.reward-p.off.reward),
      dDays:avg(p=>p.off.eng&&p.on.eng?(p.on.eng.days-p.off.eng.days)/Math.max(1,p.off.eng.days):0),
      dOpens:avg(p=>p.off.eng&&p.on.eng?(p.on.eng.opens-p.off.eng.opens)/Math.max(1,p.off.eng.opens):0),
      breaker:BR.pairs(dE)}; }
  return out; }
function decide(A,o){ o=Object.assign({},PREREG,o||{}); const v=Object.values(A), full=v.length===o.hyps.length;
  const noWorse=full&&v.every(a=>a.verdict.noWorse), noHarm=full&&v.every(a=>a.badVerdict.noHarm);
  return {noWorse, noHarm, release:noWorse&&noHarm, harm:v.some(a=>a.verdict.harm), trip:v.some(a=>a.breaker.tripped)}; }
/* для чек-листа (preflight.gate → twin): нижние границы Δ экзамена по гипотезам */
const twinOf=A=>({hyps:Object.fromEntries(Object.entries(A).map(([h,a])=>[h,{lo:a.dExam.lo, hi:a.dExam.hi, mean:a.dExam.mean, badHi:a.dBad.hi}]))});

const f3=x=>(x>=0?'+':'')+x.toFixed(3);
function print(A,arm){ const L=['плечо '+arm+': гипотеза | seed | экзамен выкл → вкл | Δ экзамена [95 %] | вердикт | плохой исход выкл → вкл | Δ плохого [95 %] | вердикт | Δ fail | Δ drop | приходов Δ% | задач Δ% | выключатель'];
  for(const [h,a] of Object.entries(A)) L.push([h, a.seeds, a.exam_off.toFixed(3)+' → '+a.exam_on.toFixed(3), f3(a.dExam.mean)+' ['+f3(a.dExam.lo)+'; '+f3(a.dExam.hi)+']', a.verdict.verdict,
    a.bad_off.toFixed(3)+' → '+a.bad_on.toFixed(3), f3(a.dBad.mean)+' ['+f3(a.dBad.lo)+'; '+f3(a.dBad.hi)+']', a.badVerdict.verdict, f3(a.dFail), f3(a.dDrop),
    (100*a.dDays).toFixed(1), (100*a.dOpens).toFixed(1), a.breaker.tripped?'СРАБОТАЛ':'нет'].join(' | '));
  const d=decide(A); L.push('итог: '+(d.release?'МОЖНО ВЫПУСКАТЬ ЧЕРЕЗ ЧЕК-ЛИСТ':'ОСТАЁТСЯ ВЫКЛЮЧЕННЫМ')+(d.harm?' (вредит)':'')+(d.trip?' (выключатель сработал бы)':''));
  return L.join('\n'); }

async function one(hyp,seed,arm,o){ const SIM=require(path.join(ROOT,'server','lib','agent','sim')), EF=require(path.join(ROOT,'server','lib','agent','policy','engage')).FLAGS;
  const f=ARMS[arm]; if(!f) throw new Error('плечо: '+arm);
  const r=await SIM.run({seed, hyp, students:o.students, weeks:PREREG.weeks, plan:true, beh:true, eng:Object.assign({},EF), safety:Object.keys(f).length?f:undefined, report:false});
  const F=r.final, sf=F.safety; return {hyp, seed, arm, flags:f, exam_at:F.exam_at, exam_at_weak:F.exam_at_weak, reward:F.reward, fail:sf.fail, drop:sf.drop, bad:sf.bad, fail_weak:sf.fail_weak,
    stat:sf.stat||null, eng:F.eng?{days:F.eng.days, sessions:F.eng.sessions, opens:F.eng.opens, quits:F.eng.quits}:null}; }

function load(dir,arm){ const by={};
  for(const f of fs.existsSync(dir)?fs.readdirSync(dir):[]){ const m=/^(\w+)\.(\d+)\.(\w+)\.json$/.exec(f); if(!m||(m[3]!=='off'&&m[3]!==arm)) continue;
    const k=m[1]+'.'+m[2]; (by[k]=by[k]||{hyp:m[1], seed:+m[2]})[m[3]==='off'?'off':'on']=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')); }
  return Object.values(by).filter(p=>p.on&&p.off); }

async function main(argv){ const arg=(k,d)=>{ const a=argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; };
  if(argv[0]==='--worker'){ const [, hyp, seed, arm, file, students]=argv; const r=await one(hyp,+seed,arm,{students:+students});
    fs.writeFileSync(file+'.tmp',JSON.stringify(r)); fs.renameSync(file+'.tmp',file); return; }
  const dir=path.resolve(arg('out',path.join(require('os').tmpdir(),'safety-power'))), jobs=+arg('jobs',4), seeds=+arg('seeds',PREREG.seeds);
  const arms=arg('arm','warn,triage,all').split(','), hyps=arg('hyp',PREREG.hyps.join(',')).split(','), students=+arg('students',PREREG.students);
  fs.mkdirSync(dir,{recursive:true});
  const todo=[]; for(let s=1;s<=seeds;s++) for(const h of hyps) for(const a of ['off'].concat(arms)){ const f=path.join(dir,h+'.'+s+'.'+a+'.json'); if(!fs.existsSync(f)) todo.push([h,s,a,f]); }
  let done=0; const t0=Date.now();
  await Promise.all(Array.from({length:Math.max(1,jobs)},async()=>{ while(todo.length){ const [h,s,a,f]=todo.shift();
    await new Promise((ok,no)=>cp.execFile(process.execPath,[__filename,'--worker',h,String(s),a,f,String(students)],{maxBuffer:1<<24},(e,so,se)=>e?no(new Error(h+'.'+s+'.'+a+': '+(se||e.message))):ok()));
    done++; if(!argv.includes('--quiet')) process.stderr.write('  '+done+' готово ('+h+'.'+s+'.'+a+', '+Math.round((Date.now()-t0)/1000)+' с)\n'); } }));
  const res={};
  for(const arm of arms){ const P=load(dir,arm).filter(p=>hyps.includes(p.hyp)&&p.seed<=seeds); if(!P.length) continue;
    const A=analyze(P); res[arm]={A, decide:decide(A), twin:twinOf(A)};
    if(!argv.includes('--json')) console.log(print(A,arm)+'\n'); }
  if(argv.includes('--json')) console.log(JSON.stringify(res,null,1)); }

if(require.main===module) main(process.argv.slice(2)).catch(e=>{ console.error(e.stack||e); process.exit(1); });
module.exports={PREREG, ARMS, analyze, decide, badVerdict, twinOf, print, load, one};
