/* Системная оценка агента «Мармелад-2» на цифровом двойнике (server/lib/agent/sim). Платных вызовов нет — всё офлайн, по seed воспроизводимо.
     node tools/agent/eval/run.js --out=DIR [--quick] [--seeds=20] [--jobs=4] [--no-plots] [--groups=main,abl.nosafety,curve,poison]
   Прогоны кладёт в DIR/runs/*.json (повторный запуск досчитывает недостающие), затем analyze.js → DIR/results.json, DIR/report.md, plots.py → DIR/fig/*.png.
   В git — только код; DIR (out/) в .gitignore. Ни одного платного вызова: политика/читатель/планировщик — фейки двойника. */
'use strict';
const fs=require('fs'), path=require('path'), cp=require('child_process'), os=require('os');
const ROOT=path.join(__dirname,'..','..','..');
const D=require('./design');

/* один прогон в отдельном процессе: CPU-время — process.cpuUsage */
async function worker(file){ const job=JSON.parse(fs.readFileSync(file+'.job','utf8')), SIM=require(path.join(ROOT,'server','lib','agent','sim'));
  const c0=process.cpuUsage(), t0=Date.now(), r=await SIM.run(job.cfg), c=process.cpuUsage(c0);
  const rules={}; r.rules.forEach(x=>{ rules[x.state]=(rules[x.state]||0)+1; });
  const out={id:job.id, group:job.group, arm:job.arm, seed:job.seed, cfg:job.cfg, cpu_s:+((c.user+c.system)/1e6).toFixed(2), wall_s:+((Date.now()-t0)/1000).toFixed(2),
    result:{cfg:r.cfg, weeks:r.weeks, final:{exam_at:r.final.exam_at, exam_at_weak:r.final.exam_at_weak, exam_at_strong:r.final.exam_at_strong, exam:r.final.exam, reward:r.final.reward, rewarded:r.final.rewarded,
      decisions:r.final.decisions, self_1d:r.final.self_1d, safety:{pass:r.final.safety.pass, fail:r.final.safety.fail, drop:r.final.safety.drop, bad:r.final.safety.bad, fail_weak:r.final.safety.fail_weak}, rho:r.final.rho, actions:r.final.actions},
      ope_eval:r.ope_eval, retention:r.retention, poison:r.poison, rules}};
  fs.writeFileSync(file+'.tmp',JSON.stringify(out)); fs.renameSync(file+'.tmp',file); fs.unlinkSync(file+'.job'); }

async function main(argv){
  if(argv[0]==='--worker') return worker(argv[1]);
  const arg=(k,d)=>{ const a=argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; };
  const out=arg('out',null); if(!out){ console.error('нужен --out=DIR'); process.exit(2); }
  const dir=path.resolve(out), quick=argv.includes('--quick'), scale=quick?'quick':'full', seeds=arg('seeds',null), jobsN=+arg('jobs',Math.max(1,Math.min(4,os.cpus().length)));
  const D0=D.jobs(scale,seeds?+seeds:null), sc=D0.sc, gsel=arg('groups',null);
  /* --groups=main,abl.nosafety,curve,poison — только эти группы (или группа.плечо): быстрый прогон по нужным сравнениям */
  const jobs=gsel?D0.jobs.filter(j=>gsel.split(',').some(g=>j.group===g||(j.group+'.'+j.arm)===g||(j.group+'.'+j.arm).startsWith(g+'.'))):D0.jobs;
  fs.mkdirSync(path.join(dir,'runs'),{recursive:true});
  /* готовым считается прогон с той же конфигурацией (иначе — пересчёт: размеры могли смениться) */
  const same=j=>{ const f=path.join(dir,'runs',j.id+'.json'); if(!fs.existsSync(f)) return false; try{ return JSON.stringify(JSON.parse(fs.readFileSync(f,'utf8')).cfg)===JSON.stringify(j.cfg); }catch(e){ return false; } };
  const todo=jobs.filter(j=>!same(j));
  const t0=Date.now(); let done=0;
  console.error('оценка: '+scale+', прогонов '+jobs.length+' (осталось '+todo.length+'), параллельно '+jobsN+', студентов '+sc.N+', недель '+sc.W+', seed '+sc.S);
  /* тяжёлые первыми — ровнее загрузка */
  todo.sort((a,b)=>(b.cfg.weeks+(b.cfg.weeks2||0))-(a.cfg.weeks+(a.cfg.weeks2||0)));
  await Promise.all(Array.from({length:jobsN},async()=>{ while(todo.length){ const j=todo.shift(), f=path.join(dir,'runs',j.id+'.json');
    fs.writeFileSync(f+'.job',JSON.stringify(j));
    await new Promise((ok,no)=>cp.execFile(process.execPath,[__filename,'--worker',f],{maxBuffer:1<<26},(e,so,se)=>e?no(new Error(j.id+': '+(se||e.message))):ok()));
    done++; if(done%10===0||!todo.length) console.error('  '+done+'/'+(jobs.length-0)+' за '+Math.round((Date.now()-t0)/1000)+' с'); } }));
  const wall=Math.round((Date.now()-t0)/1000);
  const A=require('./analyze'), res=A.analyze(dir,{scale,sc,jobs,wall,jobsN});
  fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify(res,null,1)); fs.writeFileSync(path.join(dir,'report.md'),A.report(res));
  console.log(A.report(res).split('\n').slice(0,60).join('\n'));
  if(!argv.includes('--no-plots')){ const r=cp.spawnSync('python3',[path.join(__dirname,'plots.py'),dir],{stdio:'inherit'}); if(r.status) console.error('графики не построены (нужен python3 + matplotlib: pip install matplotlib)'); } }
if(require.main===module) main(process.argv.slice(2)).catch(e=>{ console.error(e.stack||e); process.exit(1); });
module.exports={main};
