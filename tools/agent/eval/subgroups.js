#!/usr/bin/env node
/* Двойник по подгруппам (EU AI Act ст. 10, 15): агент против эвристики (базовой политики) у слабых и сильных. Платных вызовов нет.
     node tools/agent/eval/subgroups.js [--seeds=6] [--jobs=4] [--out=DIR] [--policy=agent] [--quick]
   Конфигурация — как группа main в design.js (FULL: план, признаки, защита; гипотеза bastani). Исход — экзамен студента (exam_at, истинная модель).
   Подгруппы:
     θ  — терцили истинной способности θ (до вмешательства; одни и те же студенты в обоих плечах при одном seed → разность парная по студенту);
     acc0 — терцили наблюдаемого начального уровня (первые 20 самостоятельных сверок; так же, как на живом трафике — ope/groups.js), считаются в плече
          базовой политики и переносятся на того же студента в плече агента (иначе определение группы зависело бы от вмешательства).
   ДИ — бутстрэп по студентам (пары агент/база одного студента), 2000 повторов; разрыв выгоды = Δ(low) − Δ(high) из тех же выборок.
   DIR (по умолчанию out/subgroups) — в .gitignore; в git только код. */
'use strict';
const fs=require('fs'), path=require('path'), cp=require('child_process'), os=require('os');
const ROOT=path.join(__dirname,'..','..','..');
const D=require('./design'), T=require(path.join(ROOT,'server','lib','agent','policy','ts'));

async function worker(file){ const job=JSON.parse(fs.readFileSync(file+'.job','utf8')), SIM=require(path.join(ROOT,'server','lib','agent','sim'));
  const r=await SIM.run(job.cfg); fs.writeFileSync(file,JSON.stringify({arm:job.arm, seed:job.seed, per:r.final.per, exam_at:r.final.exam_at})); fs.unlinkSync(file+'.job'); }

const quant=(a,q)=>{ const s=a.slice().sort((x,y)=>x-y), i=(s.length-1)*q, lo=Math.floor(i); return s[lo]+(s[Math.min(s.length-1,lo+1)]-s[lo])*(i-lo); };
const mean=a=>a.reduce((x,y)=>x+y,0)/(a.length||1), r3=x=>+x.toFixed(3);
function analyze(runs,B){ const by={}; runs.forEach(r=>{ (by[r.seed]=by[r.seed]||{})[r.arm]=r; });
  const P=[]; Object.keys(by).forEach(seed=>{ const a=by[seed].agent, b=by[seed].baseline; if(!a||!b) return; const bm=new Map(b.per.map(x=>[x.id,x]));
    a.per.forEach(x=>{ const y=bm.get(x.id); if(y) P.push({seed:+seed, theta:y.theta, acc0:y.acc0, d:x.exam-y.exam, ea:x.exam, eb:y.exam}); }); });
  const tert=(f)=>{ const v=P.map(f).filter(x=>x!=null), q1=quant(v,1/3), q2=quant(v,2/3); return p=>{ const x=f(p); return x==null?'na':x<=q1?'low':x<=q2?'mid':'high'; }; };
  const out={pairs:P.length, seeds:Object.keys(by).length};
  for(const [name,f] of [['theta',p=>p.theta],['acc0',p=>p.acc0]]){ const g=tert(f), R=T.rng(17), groups={};
    const stat=ix=>{ const s={}; ['low','mid','high','*'].forEach(k=>{ const xs=ix.filter(i=>k==='*'||g(P[i])===k).map(i=>P[i].d); s[k]=xs.length?mean(xs):NaN; }); s.gap=s.low-s.high; return s; };
    const all=P.map((_,i)=>i), e0=stat(all), bs=[]; for(let b=0;b<B;b++){ const ix=all.map(()=>Math.floor(R()*all.length)); bs.push(stat(ix)); }
    for(const k of ['low','mid','high','*','gap']){ const v=bs.map(s=>s[k]).filter(Number.isFinite); groups[k]={d:r3(e0[k]), lo:r3(quant(v,0.025)), hi:r3(quant(v,0.975)),
      n:k==='gap'?undefined:all.filter(i=>k==='*'||g(P[i])===k).length,
      agent:k==='gap'?undefined:r3(mean(all.filter(i=>k==='*'||g(P[i])===k).map(i=>P[i].ea))), base:k==='gap'?undefined:r3(mean(all.filter(i=>k==='*'||g(P[i])===k).map(i=>P[i].eb)))}; }
    /* парно по seed: знак Δ(low) − Δ(high) в каждом прогоне */
    const seeds=[...new Set(P.map(p=>p.seed))], ps=seeds.map(s=>{ const ix=all.filter(i=>P[i].seed===s), x=stat(ix); return r3(x.gap); });
    groups.gap.per_seed=ps; out[name]=groups; }
  return out; }

async function main(argv){ if(argv[0]==='--worker') return worker(argv[1]);
  const arg=(k,d)=>{ const a=argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):d; };
  const S=+arg('seeds',6), J=+arg('jobs',Math.max(1,Math.min(4,os.cpus().length))), dir=path.resolve(arg('out',path.join(ROOT,'out','subgroups'))), pol=arg('policy','agent');
  const sc=Object.assign({},D.SCALES?D.SCALES[argv.includes('--quick')?'quick':'full']:{N:30,W:6});
  const F={students:sc.N||30, weeks:sc.W||6, plan:true, beh:true, feat:true, safety:{warn:1, triage:1, blackbox:1}, applyRules:true, report:false, perStudent:true};
  fs.mkdirSync(dir,{recursive:true}); const jobs=[];
  for(let seed=1;seed<=S;seed++) for(const arm of [pol,'baseline']) jobs.push({arm:arm===pol?'agent':'baseline', seed, cfg:Object.assign({seed, hyp:'bastani', policy:arm},F)});
  const todo=jobs.filter(j=>!fs.existsSync(path.join(dir,j.arm+'.s'+j.seed+'.json')));
  await new Promise((res,rej)=>{ let i=0, run=0; const next=()=>{ if(i>=todo.length&&!run) return res(); while(run<J&&i<todo.length){ const j=todo[i++], f=path.join(dir,j.arm+'.s'+j.seed+'.json');
      fs.writeFileSync(f+'.job',JSON.stringify(j)); run++; const t=Date.now(); const c=cp.spawn(process.execPath,[__filename,'--worker',f],{stdio:['ignore','ignore','inherit']});
      c.on('exit',code=>{ run--; if(code) return rej(new Error('прогон '+j.arm+' s'+j.seed+': код '+code)); process.stderr.write(j.arm+' s'+j.seed+' — '+((Date.now()-t)/1000).toFixed(0)+' с\n'); next(); }); } }; next(); });
  const runs=jobs.map(j=>JSON.parse(fs.readFileSync(path.join(dir,j.arm+'.s'+j.seed+'.json'),'utf8')));
  const r=analyze(runs,2000); r.cfg={seeds:S, students:F.students, weeks:F.weeks, policy:pol, hyp:'bastani'};
  fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify(r,null,1)); process.stdout.write(JSON.stringify(r,null,1)+'\n'); }

if(require.main===module) main(process.argv.slice(2)).catch(e=>{ console.error(e&&e.stack||e); process.exit(1); });
module.exports={analyze};
