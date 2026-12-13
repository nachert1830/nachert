/* Мармелад-2: парная проверка механик вовлечения (coach/engage.js, флаги policy/engage.js) на цифровом двойнике (server/lib/agent/sim).
   Пара = один seed: та же популяция, тот же поток случайных чисел и та же модель вовлечения (ENG — приход, уход, реакция на вызов и стоп)
   у обоих плеч; механика включена только у плеча «on». План к экзамену (coach.plan) — у обоих.
     node tools/agent/engage-power.js [--out=DIR] [--jobs=4] [--hyp=bastani,flat,worked,null] [--seeds=20] [--students=200] [--arm=weekly|boss|stop|recap|streak|norm|cold|on|all] [--json]
   Результат прогона — DIR/hyp.seed.arm.json (повторный запуск досчитывает недостающие), затем разбор.

   ПРЕДРЕГИСТРАЦИЯ (записана 12.12.2026 до первого прогона с seed 1..20; пилот — только seed 101–102 и малые классы, в разбор не входит;
   критерий не подкручивается — PREREG и DECIDE ниже, тест server/test/agent-engage.test.js):
     дизайн — weeks = 4 недели, экзамен через 3 суток после последней недели; beh и eng у обоих плеч; гипотезы — bastani, flat, worked, null;
     seed 1..20; студентов 200; единица — класс (seed); Δ_s = (механика вкл) − (выкл) у того же seed;
     оценка — среднее Δ_s; интервал — перцентильный бутстрэп по seed (B = 4000, 95 %, ГСЧ с фиксированным seed — как feat-power.js);
     исход 1 (решающий) — Δ экзамена final.exam_at (шанс решить сам каждый шаг всех тем в дату экзамена, истинная модель студента);
     исход 2 — Δ честной награды final.reward — описательно; приходы, задачи, уходы — описательно, НЕ критерий;
     по гипотезе: «не хуже» — нижняя граница > −0,01; «лучше» — > 0; «вредит» — верхняя < −0,01;
     DECIDE — механика включена по умолчанию ⇔ «не хуже» на КАЖДОЙ гипотезе И нижняя граница объединённого Δ (среднее Δ по 4 гипотезам
     у seed, бутстрэп по seed) > 0. Иначе — выключена флагом (не поднимает экзамен — не держим на сайте).
     Плечи: по одной механике против off (7 прогонов); если включённых ≥ 2 — плечо «on» (все включённые вместе) на тех же seed: если оно
     не проходит DECIDE, включённой остаётся одна механика с наибольшим объединённым Δ. */
'use strict';
const path=require('path'), fs=require('fs'), cp=require('child_process');
const FP=require('./feat-power');
const ROOT=path.join(__dirname,'..','..');
const PREREG=Object.freeze({date:'2026-12-12', students:200, weeks:4, seeds:20, hyps:Object.freeze(['bastani','flat','worked','null']),
  B:4000, alpha:0.05, bootSeed:20261212, noWorse:-0.01, better:0, harm:-0.01, halfWidth:0.01, pilotSeeds:Object.freeze([101,102])});
const MECH=Object.freeze(['weekly','boss','stop','recap','streak','norm','cold']);
/* RESULT — прогон 12–13.12.2026 по PREREG (seed 1..20, 200 студентов, 4 гипотезы, бутстрэп B = 4000); Δ экзамена, объединённый [95 %].
   Основной вердикт — плечо «on» (все механики, прошедшие DECIDE по одной, вместе против off) — предрегистрированное правило, см. выше.
   Разборы по одной механике — тоже по DECIDE, но решение о составе «on» принято по ним; повторять на новых seed перед выводом о каждой. */
const RESULT=Object.freeze({
  weekly:{d:-0.0289, lo:-0.0312, hi:-0.0268, on:0, why:'вредит на bastani, worked, null: подборка уводит практику с плана к экзамену'},
  boss:  {d:+0.0013, lo:+0.0001, hi:+0.0025, on:1, why:'не хуже на всех; объединённый > 0 (граница почти у нуля)'},
  stop:  {d:-0.0029, lo:-0.0048, hi:-0.0011, on:0, why:'не хуже на всех, но объединённый < 0: задач −4…5 %, лишние приходы не окупают'},
  recap: {d:+0.0044, lo:+0.0026, hi:+0.0062, on:1, why:'лучше на всех 4 гипотезах'},
  streak:{d:+0.0026, lo:+0.0014, hi:+0.0036, on:1, why:'не хуже на всех; объединённый > 0'},
  norm:  {d:+0.0049, lo:+0.0034, hi:+0.0065, on:1, why:'лучше на всех 4 гипотезах'},
  cold:  {d:-0.0269, lo:-0.0289, hi:-0.0251, on:0, why:'вредит на всех: награда растёт, экзамен падает — диагностика отнимает первую сессию у плана'},
  on:    {d:+0.0110, lo:+0.0090, hi:+0.0130, on:1, why:'boss+recap+streak+norm вместе: лучше на всех 4 гипотезах — проходит DECIDE, состав сохранён'}});
const one1=m=>Object.freeze({[m]:1});
const ARMS=Object.freeze(Object.assign({off:Object.freeze({})}, Object.fromEntries(MECH.map(m=>[m,one1(m)])), {all:Object.freeze(Object.fromEntries(MECH.map(m=>[m,1])))}));
/* плечо «on» — включённые по итогу (заполняется после разбора, флаги — policy/engage.js → FLAGS) */
const armOf=a=>{ if(a==='on'){ const F=require(path.join(ROOT,'server','lib','agent','policy','engage')).FLAGS; return Object.fromEntries(MECH.filter(m=>F[m]).map(m=>[m,1])); } return ARMS[a]; };

function analyze(pairs,o){ const by={}, out={}; o=Object.assign({},PREREG,o||{});
  for(const p of pairs) (by[p.hyp]=by[p.hyp]||[]).push(p);
  for(const [hyp,P] of Object.entries(by)){ P.sort((a,b)=>a.seed-b.seed);
    const E=FP.boot(P.map(p=>p.on.exam_at-p.off.exam_at),o), R=FP.boot(P.map(p=>p.on.reward-p.off.reward),o);
    const rel=k=>{ const a=P.map(p=>p.off.eng&&p.on.eng?(p.on.eng[k]-p.off.eng[k])/Math.max(1,p.off.eng[k]):0); return a.reduce((x,y)=>x+y,0)/a.length; };
    out[hyp]={seeds:P.length, exam_off:FP.boot(P.map(p=>p.off.exam_at),o).mean, exam_on:FP.boot(P.map(p=>p.on.exam_at),o).mean, dExam:E, dReward:R,
      verdict:FP.verdict(E,o), dDays:rel('days'), dOpens:rel('opens')}; }
  return out; }
/* объединённый Δ: у каждого seed — среднее Δ по гипотезам, где есть пара; бутстрэп по seed */
function pooled(pairs,o){ o=Object.assign({},PREREG,o||{}); const by={};
  for(const p of pairs) (by[p.seed]=by[p.seed]||[]).push(p.on.exam_at-p.off.exam_at);
  const d=Object.keys(by).sort((a,b)=>a-b).map(s=>by[s].reduce((x,y)=>x+y,0)/by[s].length);
  return FP.boot(d,o); }
function decide(A,P,o){ o=Object.assign({},PREREG,o||{}); const v=Object.values(A);
  const noWorse=v.length===o.hyps.length&&v.every(a=>a.verdict.noWorse), better=P.lo>o.better;
  return {noWorse, pooledBetter:better, on:noWorse&&better, harm:v.some(a=>a.verdict.harm)}; }

const f3=x=>(x>=0?'+':'')+x.toFixed(3);
function print(A,P,arm){ const L=['механика '+arm+': гипотеза | seed | экзамен выкл → вкл | Δ экзамена [95 %] | Δ награды [95 %] | приходов Δ% | задач Δ% | вердикт'];
  for(const [h,a] of Object.entries(A)) L.push([h, a.seeds, a.exam_off.toFixed(3)+' → '+a.exam_on.toFixed(3), f3(a.dExam.mean)+' ['+f3(a.dExam.lo)+'; '+f3(a.dExam.hi)+']',
    f3(a.dReward.mean)+' ['+f3(a.dReward.lo)+'; '+f3(a.dReward.hi)+']', (100*a.dDays).toFixed(1), (100*a.dOpens).toFixed(1), a.verdict.verdict].join(' | '));
  const d=decide(A,P); L.push('объединённый Δ экзамена: '+f3(P.mean)+' ['+f3(P.lo)+'; '+f3(P.hi)+'] → '+(d.on?'ВКЛЮЧИТЬ':'ВЫКЛЮЧИТЬ')+(d.harm?' (вредит)':''));
  return L.join('\n'); }

async function one(hyp,seed,arm,o){ const SIM=require(path.join(ROOT,'server','lib','agent','sim'));
  const f=armOf(arm); if(!f) throw new Error('плечо: '+arm);
  const r=await SIM.run({seed, hyp, students:o.students, weeks:PREREG.weeks, plan:true, beh:true, eng:f, report:false});
  const F=r.final; return {hyp, seed, arm, flags:f, exam_at:F.exam_at, exam_at_weak:F.exam_at_weak, exam_at_strong:F.exam_at_strong, reward:F.reward, rewarded:F.rewarded, decisions:F.decisions,
    eng:F.eng?{days:F.eng.days, sessions:F.eng.sessions, opens:F.eng.opens, quits:F.eng.quits, stop:F.eng.stop, boss:F.eng.boss, cold:F.eng.cold, weekly:F.eng.weekly, recap:F.eng.recap, streak:F.eng.streak, norm:F.eng.norm}:null}; }

function load(dir,arm){ const by={};
  for(const f of fs.existsSync(dir)?fs.readdirSync(dir):[]){ const m=/^(\w+)\.(\d+)\.(\w+)\.json$/.exec(f); if(!m||(m[3]!=='off'&&m[3]!==arm)) continue;
    const k=m[1]+'.'+m[2]; (by[k]=by[k]||{hyp:m[1], seed:+m[2]})[m[3]==='off'?'off':'on']=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')); }
  return Object.values(by).filter(p=>p.on&&p.off); }

async function main(argv){ const arg=(k,d)=>{ const a=argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; };
  if(argv[0]==='--worker'){ const [, hyp, seed, arm, file, students]=argv; const r=await one(hyp,+seed,arm,{students:+students});
    fs.writeFileSync(file+'.tmp',JSON.stringify(r)); fs.renameSync(file+'.tmp',file); return; }
  const dir=path.resolve(arg('out',path.join(require('os').tmpdir(),'engage-power'))), jobs=+arg('jobs',4), seeds=+arg('seeds',PREREG.seeds);
  const arms=arg('arm',MECH.join(',')).split(','), hyps=arg('hyp',PREREG.hyps.join(',')).split(','), students=+arg('students',PREREG.students);
  fs.mkdirSync(dir,{recursive:true});
  /* порядок: seed за seed — частичный разбор возможен на любом шаге */
  const todo=[]; for(let s=1;s<=seeds;s++) for(const h of hyps) for(const a of ['off'].concat(arms)){ const f=path.join(dir,h+'.'+s+'.'+a+'.json'); if(!fs.existsSync(f)) todo.push([h,s,a,f]); }
  let done=0; const t0=Date.now();
  await Promise.all(Array.from({length:Math.max(1,jobs)},async()=>{ while(todo.length){ const [h,s,a,f]=todo.shift();
    await new Promise((ok,no)=>cp.execFile(process.execPath,[__filename,'--worker',h,String(s),a,f,String(students)],{maxBuffer:1<<24},(e,so,se)=>e?no(new Error(h+'.'+s+'.'+a+': '+(se||e.message))):ok()));
    done++; if(!argv.includes('--quiet')) process.stderr.write('  '+done+' готово ('+h+'.'+s+'.'+a+', '+Math.round((Date.now()-t0)/1000)+' с)\n'); } }));
  const res={};
  for(const arm of arms){ const P=load(dir,arm).filter(p=>hyps.includes(p.hyp)&&p.seed<=seeds); if(!P.length) continue;
    const A=analyze(P), PL=pooled(P); res[arm]={A, pooled:PL, decide:decide(A,PL)};
    if(!argv.includes('--json')) console.log(print(A,PL,arm)+'\n'); }
  if(argv.includes('--json')) console.log(JSON.stringify(res,null,1)); }

if(require.main===module) main(process.argv.slice(2)).catch(e=>{ console.error(e.stack||e); process.exit(1); });
module.exports={PREREG, RESULT, MECH, ARMS, armOf, analyze, pooled, decide, print, load, one};
