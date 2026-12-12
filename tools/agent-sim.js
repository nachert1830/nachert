#!/usr/bin/env node
/* Цифровой двойник класса: прогон матрицы «гипотеза × политика» (server/lib/agent/sim). Без сети и моделей; к живому коду не подключён.
   node tools/agent-sim.js [--hyp bastani,flat,worked] [--policy agent,baseline,full,ts] [--students 20] [--weeks 8] [--seed 1] [--poison 0.15] [--json out.json]
     --poison — доля «студентов»-отравителей в прогоне агента (отдельная строка agent+poison).
   Вывод — таблица итогов и кривые по неделям; с --json — всё в файл (в git не класть). */
'use strict';
const fs=require('fs');
const SIM=require('../server/lib/agent/sim');

function args(a){ const o={}; for(let i=0;i<a.length;i++){ if(!a[i].startsWith('--')) continue; const k=a[i].slice(2), v=a[i+1]&&!a[i+1].startsWith('--')?a[++i]:true; o[k]=v; } return o; }
const f=x=>x==null?'—':typeof x==='number'?String(x):x;

async function main(argv){ const A=args(argv);
  const hyps=String(A.hyp||'bastani,flat,worked').split(','), pols=String(A.policy||'agent,baseline,full,ts').split(',');
  const base={seed:+(A.seed||1), students:+(A.students||20), weeks:+(A.weeks||8)}, poison=A.poison==null?0.15:+A.poison;
  const out=[];
  for(const hyp of hyps){
    const runs=pols.map(p=>({hyp, policy:p, poison:0})); if(poison>0&&pols.includes('agent')) runs.push({hyp, policy:'agent', poison});
    for(const r of runs){ const t=Date.now(); const res=await SIM.run(Object.assign({},base,r)); res.ms=Date.now()-t; out.push(res);
      process.stderr.write(hyp+' '+r.policy+(r.poison?'+poison':'')+' — '+(res.ms/1000).toFixed(0)+' с\n'); } }
  const L=['| гипотеза | политика | экзамен (3 сут) | слабые | сильные | сам ≥1 сут | награда | ρ | вне базовой | бит/студ·нед | допущено/откат | отравление |','|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for(const r of out){ const F=r.final, w=r.weeks, last=w[w.length-1]||{};
    L.push('| '+[r.cfg.hyp, r.cfg.policy+(r.cfg.poison?'+'+r.cfg.poison+' отр.':''), F.exam, F.exam_weak, F.exam_strong, F.self_1d, F.reward, F.rho, f(mean(w.map(x=>x.off_baseline))), F.bits_per_student_week,
      last.admitted+'/'+last.rolled_back, r.cfg.poison?'допущено '+r.poison.admitted+', в планировщик '+r.poison.planner_seen+', самоотчёт отбит '+r.poison.self_ok_blocked:'—'].map(f).join(' | ')+' |'); }
  L.push('','Кривые по неделям (награда · ρ · вне базовой · сам ≥1 сут · освоение KC):');
  for(const r of out) L.push(r.cfg.hyp+'/'+r.cfg.policy+(r.cfg.poison?'+отр':'')+': '+r.weeks.map(w=>[f(w.reward),f(w.rho),f(w.off_baseline),f(w.self_1d),f(w.mastery)].join('·')).join('  '));
  process.stdout.write(L.join('\n')+'\n');
  if(A.json) fs.writeFileSync(A.json,JSON.stringify(out,null,1));
  return 0; }
const mean=a=>{ a=a.filter(x=>x!=null); return a.length?+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(3):null; };

if(require.main===module) main(process.argv.slice(2)).then(c=>process.exit(c||0),e=>{ console.error(e&&e.stack||e); process.exit(1); });
module.exports={main};
