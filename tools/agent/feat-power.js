/* Мармелад-2: мощная парная проверка слоя признаков (server/lib/agent/features) на цифровом двойнике (server/lib/agent/sim).
   Пара = один seed: та же популяция, тот же поток случайных чисел, поведение (beh) у обоих плеч; признаки (feat) — только у одного.
     node tools/agent/feat-power.js [--out=DIR] [--jobs=4] [--hyp=bastani,flat] [--seeds=20] [--students=200] [--weeks=8] [--json]
   Результат каждого прогона — файл DIR/hyp.seed.on|off.json (повторный запуск досчитывает только недостающие), затем разбор.

   ПРЕДРЕГИСТРАЦИЯ (записана 12.12.2026 до первого прогона; критерий не подкручивается — PREREG ниже, тест server/test/agent-feat-power.test.js):
     единица — класс (seed); Δ_s = (с признаками) − (без) у того же seed; оценка — среднее Δ_s по seed;
     интервал — перцентильный бутстрэп по seed (B = 4000, 95 %, ГСЧ с фиксированным seed); гипотезы двойника — bastani, flat, worked, null;
     исход 1 — Δ экзамена: final.exam_at (шанс решить сам каждый шаг пройденных тем в дату экзамена, истинная модель студента);
     исход 2 — Δ честной награды: final.reward (поздняя самостоятельная попытка, проверенная ядром; признаки в неё не входят);
     «не хуже» — нижняя граница Δ экзамена > −0,01; «лучше» — нижняя граница > 0; «вредит» — верхняя граница < −0,01;
     иначе — «неясно» (мощности не хватает: сколько seed нужно, чтобы полуширина интервала стала ≤ 0,01 — needSeeds).
     Награда — описательно (тот же интервал), решение — только по экзамену. Если признаки вредят на гипотезе — искать признак/маску
     (опции sim.run featOff) и чинить или выключать флагом, НЕ меняя критерий и не выбирая seed. */
'use strict';
const path=require('path'), fs=require('fs'), cp=require('child_process');
const ROOT=path.join(__dirname,'..','..');
const PREREG=Object.freeze({date:'2026-12-12', students:200, weeks:8, seeds:20, hyps:Object.freeze(['bastani','flat','worked','null']),
  B:4000, alpha:0.05, bootSeed:20261212, noWorse:-0.01, better:0, harm:-0.01, halfWidth:0.01});

/* перцентильный бутстрэп среднего по единицам (seed) */
function rng(seed){ let s=seed>>>0||1; return ()=>{ s=(s+0x6D2B79F5)>>>0; let t=s; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; }; }
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const sdOf=a=>{ const m=mean(a); return Math.sqrt(a.reduce((s,x)=>s+(x-m)*(x-m),0)/Math.max(1,a.length-1)); };
const quant=(s,q)=>{ const i=(s.length-1)*q, lo=Math.floor(i); return s[lo]+(s[Math.min(s.length-1,lo+1)]-s[lo])*(i-lo); };
function boot(d,o){ o=Object.assign({},PREREG,o||{}); const R=rng(o.bootSeed), n=d.length, m=[];
  for(let b=0;b<o.B;b++){ let s=0; for(let j=0;j<n;j++) s+=d[Math.floor(R()*n)]; m.push(s/n); }
  m.sort((x,y)=>x-y); return {n, mean:mean(d), lo:quant(m,o.alpha/2), hi:quant(m,1-o.alpha/2), sd:sdOf(d)}; }

/* вердикт по Δ экзамена — ровно предрегистрированный критерий */
function verdict(ci,o){ o=Object.assign({},PREREG,o||{});
  const v=ci.lo>o.better?'лучше':ci.lo>o.noWorse?'не хуже':ci.hi<o.harm?'вредит':'неясно';
  /* сколько seed нужно, чтобы полуширина 95 % интервала стала ≤ halfWidth (нормальное приближение) */
  const needSeeds=ci.sd>0?Math.ceil(Math.pow(1.96*ci.sd/o.halfWidth,2)):ci.n;
  return {verdict:v, noWorse:ci.lo>o.noWorse, better:ci.lo>o.better, harm:ci.hi<o.harm, needSeeds}; }

/* пары → таблица по гипотезам */
function analyze(pairs,o){ const by={};
  for(const p of pairs){ (by[p.hyp]=by[p.hyp]||[]).push(p); }
  const out={};
  for(const [hyp,P] of Object.entries(by)){ P.sort((a,b)=>a.seed-b.seed);
    const dE=P.map(p=>p.on.exam_at-p.off.exam_at), dR=P.map(p=>p.on.reward-p.off.reward);
    const E=boot(dE,o), R=boot(dR,o);
    out[hyp]={seeds:P.length, exam_off:mean(P.map(p=>p.off.exam_at)), exam_on:mean(P.map(p=>p.on.exam_at)), dExam:E, dReward:R, verdict:verdict(E,o),
      weak:boot(P.map(p=>p.on.exam_at_weak-p.off.exam_at_weak),o), strong:boot(P.map(p=>p.on.exam_at_strong-p.off.exam_at_strong),o)}; }
  return out; }

const f3=x=>(x>=0?'+':'')+x.toFixed(3);
function print(A){ const L=['гипотеза | seed | экзамен без → с | Δ экзамена [95 %] | Δ награды [95 %] | Δ слабые | вердикт (нужно seed для ±0,01)'];
  for(const [h,a] of Object.entries(A)) L.push([h, a.seeds, a.exam_off.toFixed(3)+' → '+a.exam_on.toFixed(3),
    f3(a.dExam.mean)+' ['+f3(a.dExam.lo)+'; '+f3(a.dExam.hi)+']', f3(a.dReward.mean)+' ['+f3(a.dReward.lo)+'; '+f3(a.dReward.hi)+']',
    f3(a.weak.mean)+' ['+f3(a.weak.lo)+'; '+f3(a.weak.hi)+']', a.verdict.verdict+' ('+a.verdict.needSeeds+')'].join(' | '));
  return L.join('\n'); }

/* один прогон двойника → только нужные числа */
async function one(hyp,seed,arm,o){ const SIM=require(path.join(ROOT,'server','lib','agent','sim'));
  const r=await SIM.run(Object.assign({seed, hyp, students:o.students, weeks:o.weeks, beh:true, feat:arm==='on', report:false},o.featOff?{featOff:o.featOff}:{}));
  const F=r.final; return {hyp, seed, arm, exam_at:F.exam_at, exam_at_weak:F.exam_at_weak, exam_at_strong:F.exam_at_strong, reward:F.reward, rewarded:F.rewarded,
    decisions:F.decisions, actions:F.actions, beh:F.beh&&{abandoned:F.beh.abandoned, tired:F.beh.tired, gamers:F.beh.gamers, recall:F.beh.recall, offers:F.beh.offers, struggle:F.beh.struggle}}; }

function load(dir){ const by={};
  for(const f of fs.existsSync(dir)?fs.readdirSync(dir):[]){ const m=/^(\w+)\.(\d+)\.(on|off)\.json$/.exec(f); if(!m) continue;
    const k=m[1]+'.'+m[2]; (by[k]=by[k]||{hyp:m[1], seed:+m[2]})[m[3]]=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')); }
  return Object.values(by).filter(p=>p.on&&p.off); }

async function main(argv){ const arg=(k,d)=>{ const a=argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; };
  if(argv[0]==='--worker'){ const [, hyp, seed, arm, file, students, weeks, featOff]=argv;
    const r=await one(hyp,+seed,arm,{students:+students, weeks:+weeks, featOff:featOff&&featOff!=='-'?featOff.split(','):null});
    fs.writeFileSync(file+'.tmp',JSON.stringify(r)); fs.renameSync(file+'.tmp',file); return; }
  const dir=path.resolve(arg('out',path.join(require('os').tmpdir(),'feat-power'))), jobs=+arg('jobs',4), seeds=+arg('seeds',PREREG.seeds);
  const hyps=arg('hyp',PREREG.hyps.join(',')).split(','), students=+arg('students',PREREG.students), weeks=+arg('weeks',PREREG.weeks), featOff=arg('featoff','-');
  fs.mkdirSync(dir,{recursive:true});
  const todo=[]; for(let s=1;s<=seeds;s++) for(const h of hyps) for(const a of ['off','on']){ const f=path.join(dir,h+'.'+s+'.'+a+'.json'); if(!fs.existsSync(f)) todo.push([h,s,a,f]); }
  let done=0; const t0=Date.now();
  await Promise.all(Array.from({length:Math.max(1,jobs)},async()=>{ while(todo.length){ const [h,s,a,f]=todo.shift();
    await new Promise((ok,no)=>cp.execFile(process.execPath,[__filename,'--worker',h,String(s),a,f,String(students),String(weeks),featOff],{maxBuffer:1<<24},(e,so,se)=>e?no(new Error(h+'.'+s+'.'+a+': '+(se||e.message))):ok()));
    done++; if(!argv.includes('--quiet')) process.stderr.write('  '+done+' готово ('+h+'.'+s+'.'+a+', '+Math.round((Date.now()-t0)/1000)+' с)\n'); } }));
  const A=analyze(load(dir).filter(p=>hyps.includes(p.hyp)&&p.seed<=seeds));
  console.log(argv.includes('--json')?JSON.stringify(A,null,1):print(A)); }

if(require.main===module) main(process.argv.slice(2)).catch(e=>{ console.error(e.stack||e); process.exit(1); });
module.exports={PREREG, boot, verdict, analyze, print, load, one};
