/* Мармелад-2: парная проверка разминки в начале семестра (coach.plan → warmup) на цифровом двойнике (server/lib/agent/sim).
   Пара = один seed: та же популяция, тот же поток случайных чисел, первый семестр, пауза, второй семестр; план к экзамену (plan) у обоих;
   разминка (warmup) — только у одного плеча («on»), у другого coach.plan без неё («off»).
     node tools/agent/semester-power.js [--out=DIR] [--jobs=3] [--hyp=bastani,flat] [--seeds=20] [--students=60] [--json]
   Результат прогона — DIR/hyp.seed.on|off.json (повторный запуск досчитывает недостающие), затем разбор.

   ПРЕДРЕГИСТРАЦИЯ (записана 12.12.2026 до первого прогона; критерий не подкручивается — PREREG ниже, тест server/test/agent-memory.test.js):
     дизайн — первый семестр weeks1 = 6 недель (все темы), пауза между семестрами pause(seed) = 90 + (53·seed mod 91) суток (3–6 месяцев),
     второй семестр weeks2 = 4 недели, экзамен через 3 суток после него; гипотезы двойника — bastani, flat; seed 1..20; студентов 60;
     единица — класс (seed); Δ_s = (с разминкой) − (без) у того же seed; оценка — среднее Δ_s;
     интервал — перцентильный бутстрэп по seed (B = 4000, 95 %, ГСЧ с фиксированным seed — как tools/agent/feat-power.js);
     исход 1 (решающий) — Δ экзамена: final.exam_at (шанс решить сам каждый шаг всех тем в дату экзамена, истинная модель студента);
     исход 2 — Δ честной награды final.reward (поздняя самостоятельная попытка, проверенная ядром) — описательно;
     «разминка не хуже» — нижняя граница Δ экзамена > −0,01 на КАЖДОЙ гипотезе; «лучше» — > 0; «вредит» — верхняя < −0,01; иначе «неясно».
     Если вредит — чинить разминку (длина, отбор шагов), не меняя критерий и не выбирая seed. */
'use strict';
const path=require('path'), fs=require('fs'), cp=require('child_process');
const FP=require('./feat-power');
const ROOT=path.join(__dirname,'..','..');
const PREREG=Object.freeze({date:'2026-12-12', students:60, weeks1:6, weeks2:4, seeds:20, hyps:Object.freeze(['bastani','flat']),
  pauseMin:90, pauseSpan:91, pauseMul:53, B:4000, alpha:0.05, bootSeed:20261212, noWorse:-0.01, better:0, harm:-0.01, halfWidth:0.01});
const pauseOf=seed=>PREREG.pauseMin+((PREREG.pauseMul*seed)%PREREG.pauseSpan);

/* пары → по гипотезам: Δ экзамена (решение) и Δ награды (описательно) */
function analyze(pairs,o){ const by={}, out={}; o=Object.assign({},PREREG,o||{});
  for(const p of pairs) (by[p.hyp]=by[p.hyp]||[]).push(p);
  for(const [hyp,P] of Object.entries(by)){ P.sort((a,b)=>a.seed-b.seed);
    const E=FP.boot(P.map(p=>p.on.exam_at-p.off.exam_at),o), R=FP.boot(P.map(p=>p.on.reward-p.off.reward),o);
    out[hyp]={seeds:P.length, exam_off:FP.boot(P.map(p=>p.off.exam_at),o).mean, exam_on:FP.boot(P.map(p=>p.on.exam_at),o).mean, dExam:E, dReward:R,
      verdict:FP.verdict(E,o), warmup:P.reduce((s,p)=>s+(p.on.warmup|0),0)/P.length, warmupOff:P.reduce((s,p)=>s+(p.off.warmup|0),0)}; }
  return out; }
/* итог по предрегистрации: «не хуже» — на каждой гипотезе */
const decide=A=>{ const v=Object.values(A); return {noWorse:v.length>0&&v.every(a=>a.verdict.noWorse), harm:v.some(a=>a.verdict.harm)}; };

const f3=x=>(x>=0?'+':'')+x.toFixed(3);
function print(A){ const L=['гипотеза | seed | экзамен без → с разминкой | Δ экзамена [95 %] | Δ награды [95 %] | вердикт | шагов разминки на класс'];
  for(const [h,a] of Object.entries(A)) L.push([h, a.seeds, a.exam_off.toFixed(3)+' → '+a.exam_on.toFixed(3), f3(a.dExam.mean)+' ['+f3(a.dExam.lo)+'; '+f3(a.dExam.hi)+']',
    f3(a.dReward.mean)+' ['+f3(a.dReward.lo)+'; '+f3(a.dReward.hi)+']', a.verdict.verdict, Math.round(a.warmup)].join(' | '));
  const d=decide(A); L.push('Итог: разминка '+(d.noWorse?'НЕ ХУЖЕ (нижняя граница Δ экзамена > −0,01 на всех гипотезах)':d.harm?'ВРЕДИТ':'— критерий не выполнен'));
  return L.join('\n'); }

async function one(hyp,seed,arm,o){ const SIM=require(path.join(ROOT,'server','lib','agent','sim'));
  const r=await SIM.run({seed, hyp, students:o.students, weeks:PREREG.weeks1, weeks2:PREREG.weeks2, pause:pauseOf(seed), plan:true, warmup:arm==='on', report:false});
  const F=r.final; return {hyp, seed, arm, pause:pauseOf(seed), exam_at:F.exam_at, exam_at_weak:F.exam_at_weak, exam_at_strong:F.exam_at_strong, reward:F.reward, rewarded:F.rewarded, decisions:F.decisions, warmup:F.warmup}; }

function load(dir){ const by={};
  for(const f of fs.existsSync(dir)?fs.readdirSync(dir):[]){ const m=/^(\w+)\.(\d+)\.(on|off)\.json$/.exec(f); if(!m) continue;
    const k=m[1]+'.'+m[2]; (by[k]=by[k]||{hyp:m[1], seed:+m[2]})[m[3]]=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')); }
  return Object.values(by).filter(p=>p.on&&p.off); }

async function main(argv){ const arg=(k,d)=>{ const a=argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; };
  if(argv[0]==='--worker'){ const [, hyp, seed, arm, file, students]=argv; const r=await one(hyp,+seed,arm,{students:+students});
    fs.writeFileSync(file+'.tmp',JSON.stringify(r)); fs.renameSync(file+'.tmp',file); return; }
  const dir=path.resolve(arg('out',path.join(require('os').tmpdir(),'semester-power'))), jobs=+arg('jobs',3), seeds=+arg('seeds',PREREG.seeds);
  const hyps=arg('hyp',PREREG.hyps.join(',')).split(','), students=+arg('students',PREREG.students);
  fs.mkdirSync(dir,{recursive:true});
  const todo=[]; for(let s=1;s<=seeds;s++) for(const h of hyps) for(const a of ['off','on']){ const f=path.join(dir,h+'.'+s+'.'+a+'.json'); if(!fs.existsSync(f)) todo.push([h,s,a,f]); }
  let done=0; const t0=Date.now();
  await Promise.all(Array.from({length:Math.max(1,jobs)},async()=>{ while(todo.length){ const [h,s,a,f]=todo.shift();
    await new Promise((ok,no)=>cp.execFile(process.execPath,[__filename,'--worker',h,String(s),a,f,String(students)],{maxBuffer:1<<24},(e,so,se)=>e?no(new Error(h+'.'+s+'.'+a+': '+(se||e.message))):ok()));
    done++; if(!argv.includes('--quiet')) process.stderr.write('  '+done+' готово ('+h+'.'+s+'.'+a+', '+Math.round((Date.now()-t0)/1000)+' с)\n'); } }));
  const A=analyze(load(dir).filter(p=>hyps.includes(p.hyp)&&p.seed<=seeds));
  console.log(argv.includes('--json')?JSON.stringify(A,null,1):print(A)); }

if(require.main===module) main(process.argv.slice(2)).catch(e=>{ console.error(e.stack||e); process.exit(1); });
module.exports={PREREG, pauseOf, analyze, decide, print, load, one};
