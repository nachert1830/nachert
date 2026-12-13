/* Мармелад-2: парная проверка навигации к РК (coach/nav.js: навигатор + регулятор сложности + периодизация + чередование) против текущего
   coach.plan на цифровом двойнике (server/lib/agent/sim). Пара = один seed: та же популяция и тот же поток случайных чисел; план к экзамену
   (plan) у обоих; навигация (nav: periodize, interleave, target 0,85, route) — только у плеча «on».
     node tools/agent/nav-power.js [--out=DIR] [--jobs=3] [--hyp=bastani,flat,worked,null] [--seeds=20] [--students=200] [--arm=all|per|il|reg] [--json]
   Результат прогона — DIR/hyp.seed.arm.json (повторный запуск досчитывает недостающие), затем разбор.

   ПРЕДРЕГИСТРАЦИЯ (записана 12.12.2026 до первого прогона с seed 1..20; пилот — только seed 101–102, в разбор не входит; критерий не
   подкручивается — PREREG ниже, тест server/test/agent-nav.test.js):
     дизайн — weeks = 4 недели (уменьшено с 6 ради времени прогона; seed не уменьшаются), экзамен через 3 суток после последней недели;
     гипотезы двойника — bastani, flat, worked, null; seed 1..20; студентов 200; единица — класс (seed); Δ_s = (с навигацией) − (без) у того же seed;
     оценка — среднее Δ_s; интервал — перцентильный бутстрэп по seed (B = 4000, 95 %, ГСЧ с фиксированным seed — как feat-power.js);
     исход 1 (решающий) — Δ экзамена: final.exam_at (шанс решить сам каждый шаг всех тем в дату экзамена, истинная модель студента);
     исход 2 — Δ честной награды final.reward — описательно;
     «не хуже» — нижняя граница Δ экзамена > −0,01 на КАЖДОЙ гипотезе; «лучше» — > 0; «вредит» — верхняя < −0,01; иначе «неясно».
     Если вредит — по частям (--arm=per | il | reg против off, те же seed) найти вредную и выключить её флагом, критерий не меняя и seed не выбирая. */
'use strict';
const path=require('path'), fs=require('fs'), cp=require('child_process');
const FP=require('./feat-power');
const ROOT=path.join(__dirname,'..','..');
const PREREG=Object.freeze({date:'2026-12-12', students:200, weeks:4, seeds:20, hyps:Object.freeze(['bastani','flat','worked','null']), target:0.85,
  B:4000, alpha:0.05, bootSeed:20261212, noWorse:-0.01, better:0, harm:-0.01, halfWidth:0.01, pilotSeeds:Object.freeze([101,102])});
/* плечи: off — текущий coach.plan; all — вся навигация; per / il / reg — по одной части (поиск вредной) */
const ARMS=Object.freeze({off:null, all:{periodize:1, interleave:1, target:PREREG.target, route:1}, per:{periodize:1}, il:{interleave:1}, reg:{target:PREREG.target}});

function analyze(pairs,o){ const by={}, out={}; o=Object.assign({},PREREG,o||{});
  for(const p of pairs) (by[p.hyp]=by[p.hyp]||[]).push(p);
  for(const [hyp,P] of Object.entries(by)){ P.sort((a,b)=>a.seed-b.seed);
    const E=FP.boot(P.map(p=>p.on.exam_at-p.off.exam_at),o), R=FP.boot(P.map(p=>p.on.reward-p.off.reward),o);
    out[hyp]={seeds:P.length, exam_off:FP.boot(P.map(p=>p.off.exam_at),o).mean, exam_on:FP.boot(P.map(p=>p.on.exam_at),o).mean, dExam:E, dReward:R,
      verdict:FP.verdict(E,o), onTrack:P.reduce((s,p)=>s+(p.on.nav&&p.on.nav.routes?p.on.nav.onTrack/p.on.nav.routes:0),0)/P.length}; }
  return out; }
const decide=A=>{ const v=Object.values(A); return {noWorse:v.length>0&&v.every(a=>a.verdict.noWorse), better:v.length>0&&v.every(a=>a.verdict.better), harm:v.some(a=>a.verdict.harm)}; };

const f3=x=>(x>=0?'+':'')+x.toFixed(3);
function print(A,arm){ const L=['гипотеза | seed | экзамен coach → навигация | Δ экзамена [95 %] | Δ награды [95 %] | вердикт'];
  for(const [h,a] of Object.entries(A)) L.push([h, a.seeds, a.exam_off.toFixed(3)+' → '+a.exam_on.toFixed(3), f3(a.dExam.mean)+' ['+f3(a.dExam.lo)+'; '+f3(a.dExam.hi)+']',
    f3(a.dReward.mean)+' ['+f3(a.dReward.lo)+'; '+f3(a.dReward.hi)+']', a.verdict.verdict].join(' | '));
  const d=decide(A); L.push('Итог ('+(arm||'all')+'): '+(d.better?'ЛУЧШЕ на всех гипотезах':d.noWorse?'НЕ ХУЖЕ (нижняя граница Δ экзамена > −0,01 на всех гипотезах)':d.harm?'ВРЕДИТ':'— критерий не выполнен'));
  return L.join('\n'); }

async function one(hyp,seed,arm,o){ const SIM=require(path.join(ROOT,'server','lib','agent','sim'));
  if(!(arm in ARMS)) throw new Error('плечо: '+arm);
  const r=await SIM.run({seed, hyp, students:o.students, weeks:PREREG.weeks, plan:true, nav:ARMS[arm]||undefined, report:false});
  const F=r.final; return {hyp, seed, arm, exam_at:F.exam_at, exam_at_weak:F.exam_at_weak, exam_at_strong:F.exam_at_strong, reward:F.reward, rewarded:F.rewarded, decisions:F.decisions, nav:F.nav||null}; }

function load(dir,arm){ const by={};
  for(const f of fs.existsSync(dir)?fs.readdirSync(dir):[]){ const m=/^(\w+)\.(\d+)\.(\w+)\.json$/.exec(f); if(!m||(m[3]!=='off'&&m[3]!==arm)) continue;
    const k=m[1]+'.'+m[2]; (by[k]=by[k]||{hyp:m[1], seed:+m[2]})[m[3]==='off'?'off':'on']=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')); }
  return Object.values(by).filter(p=>p.on&&p.off); }

async function main(argv){ const arg=(k,d)=>{ const a=argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; };
  if(argv[0]==='--worker'){ const [, hyp, seed, arm, file, students]=argv; const r=await one(hyp,+seed,arm,{students:+students});
    fs.writeFileSync(file+'.tmp',JSON.stringify(r)); fs.renameSync(file+'.tmp',file); return; }
  const dir=path.resolve(arg('out',path.join(require('os').tmpdir(),'nav-power'))), jobs=+arg('jobs',3), seeds=+arg('seeds',PREREG.seeds), arm=arg('arm','all');
  const hyps=arg('hyp',PREREG.hyps.join(',')).split(','), students=+arg('students',PREREG.students);
  fs.mkdirSync(dir,{recursive:true});
  const todo=[]; for(let s=1;s<=seeds;s++) for(const h of hyps) for(const a of ['off',arm]){ const f=path.join(dir,h+'.'+s+'.'+a+'.json'); if(!fs.existsSync(f)) todo.push([h,s,a,f]); }
  let done=0; const t0=Date.now();
  await Promise.all(Array.from({length:Math.max(1,jobs)},async()=>{ while(todo.length){ const [h,s,a,f]=todo.shift();
    await new Promise((ok,no)=>cp.execFile(process.execPath,[__filename,'--worker',h,String(s),a,f,String(students)],{maxBuffer:1<<24},(e,so,se)=>e?no(new Error(h+'.'+s+'.'+a+': '+(se||e.message))):ok()));
    done++; if(!argv.includes('--quiet')) process.stderr.write('  '+done+' готово ('+h+'.'+s+'.'+a+', '+Math.round((Date.now()-t0)/1000)+' с)\n'); } }));
  const A=analyze(load(dir,arm).filter(p=>hyps.includes(p.hyp)&&p.seed<=seeds));
  console.log(argv.includes('--json')?JSON.stringify(A,null,1):print(A,arm)); }

if(require.main===module) main(process.argv.slice(2)).catch(e=>{ console.error(e.stack||e); process.exit(1); });
module.exports={PREREG, ARMS, analyze, decide, print, load, one};
