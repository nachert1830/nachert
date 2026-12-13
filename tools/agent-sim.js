#!/usr/bin/env node
/* Цифровой двойник класса: прогон матрицы «гипотеза × политика» (server/lib/agent/sim). Без сети и моделей; к живому коду не подключён.
   node tools/agent-sim.js [--hyp bastani,flat,worked] [--policy agent,baseline,full,ts] [--students 20] [--weeks 8] [--seed 1] [--poison 0.15] [--json out.json]
     --poison — доля «студентов»-отравителей в прогоне агента (отдельная строка agent+poison).
   Вывод — таблица итогов и кривые по неделям; с --json — всё в файл (в git не класть).
   node tools/agent-sim.js --exam [--hyp bastani,flat,worked,null] [--hc table,0] [--seeds 1,2] [--students 16] [--weeks 6]
     экзамен через 3 сут после последней недели: «с планом» (coach.plan) и «без плана» × гиперкоррекция в политике вкл/выкл,
     по каждой таблице гипотез и силе эффекта гиперкоррекции у студентов (table — из таблицы, 0 — эффекта нет); политика — базовая.
   node tools/agent-sim.js --feat [--hyp bastani,worked,flat,null] [--seeds 1,2,3,4] [--students 12] [--weeks 4]
     признаки поведения и «По памяти» (server/lib/agent/features, ui/recall.js): поведение студентов (beh) у обоих плеч, признаки — у одного;
     парно по seed: Δ честной награды, Δ экзамена, совпадение знаков. */
'use strict';
const fs=require('fs');
const SIM=require('../server/lib/agent/sim');

function args(a){ const o={}; for(let i=0;i<a.length;i++){ if(!a[i].startsWith('--')) continue; const k=a[i].slice(2), v=a[i+1]&&!a[i+1].startsWith('--')?a[++i]:true; o[k]=v; } return o; }
const f=x=>x==null?'—':typeof x==='number'?String(x):x;

async function exam(A){ const hyps=String(A.hyp||'bastani,flat,worked,null').split(','), seeds=String(A.seeds||'1,2').split(',').map(Number);
  const base={students:+(A.students||16), weeks:+(A.weeks||6), policy:'baseline', report:false}, arms=[[0,0],[1,0],[0,1],[1,1]], rows=[];
  for(const hyp of hyps){ const H=SIM_HY.get(hyp), hcs=[...new Set(String(A.hc||'table,0').split(',').map(x=>x==='table'?H.hc||0:+x))];
    for(const hc of hcs){ const R={hyp, hc, v:{}};
      for(const seed of seeds) for(const [plan,hcp] of arms){ const t=Date.now(), r=await SIM.run(Object.assign({},base,{hyp, seed, plan:!!plan, hcPolicy:!!hcp, hcEffect:hc}));
        (R.v[plan+''+hcp]=R.v[plan+''+hcp]||[]).push(r.final.exam_at);
        process.stderr.write(hyp+' hc='+hc+' seed='+seed+' plan='+plan+' hcPol='+hcp+' → '+r.final.exam_at+' ('+((Date.now()-t)/1000).toFixed(0)+' с)\n'); }
      rows.push(R); } }
  const m=a=>a.reduce((x,y)=>x+y,0)/a.length, d=(R,a,b)=>R.v[a].map((x,i)=>x-R.v[b][i]);
  const st=v=>{ const mm=m(v); return (mm>=0?'+':'')+mm.toFixed(3)+(v.every(x=>x>0)?' ✓':v.every(x=>x<0)?' ✗':' ~'); };
  const L=['| гипотеза | эффект hc | без плана | с планом | без плана + hc | с планом + hc | план − без (hc выкл) | hc вкл − выкл (без плана) | hc вкл − выкл (с планом) | план+hc − ничего |','|---|---|---|---|---|---|---|---|---|---|'];
  for(const R of rows) L.push('| '+[R.hyp, R.hc, m(R.v['00']).toFixed(3), m(R.v['10']).toFixed(3), m(R.v['01']).toFixed(3), m(R.v['11']).toFixed(3), st(d(R,'10','00')), st(d(R,'01','00')), st(d(R,'11','10')), st(d(R,'11','00'))].join(' | ')+' |');
  L.push('','Экзамен — средний шанс решить сам каждый шаг пройденных тем в день экзамена (истинная модель студента), среднее по сидам '+seeds.join(', ')+
    '; ✓ — выигрыш на каждом сиде, ✗ — проигрыш на каждом, ~ — знак меняется.');
  process.stdout.write(L.join('\n')+'\n'); if(A.json) fs.writeFileSync(A.json,JSON.stringify(rows,null,1)); return 0; }
const SIM_HY=require('../server/lib/agent/sim/hypotheses');

async function feat(A){ const hyps=String(A.hyp||'bastani,worked,flat,null').split(','), seeds=String(A.seeds||'1,2,3,4').split(',').map(Number);
  const base={students:+(A.students||12), weeks:+(A.weeks||4), beh:true, report:false}, L=['| гипотеза | seed | награда без → с | экзамен без → с | Δ награды | Δ экзамена | знак | «По памяти» (верно) | бросили шаг без → с |','|---|---|---|---|---|---|---|---|---|'], all=[];
  for(const hyp of hyps) for(const seed of seeds){ const o=Object.assign({},base,{hyp, seed}), a=await SIM.run(Object.assign({},o,{feat:false})), b=await SIM.run(Object.assign({},o,{feat:true}));
    const dR=b.final.reward-a.final.reward, dE=b.final.exam_at-a.final.exam_at, rc=b.final.beh.recall; all.push({hyp, seed, dR, dE});
    L.push('| '+[hyp, seed, a.final.reward+' → '+b.final.reward, a.final.exam_at+' → '+b.final.exam_at, dR.toFixed(3), dE.toFixed(3), Math.sign(dR)===Math.sign(dE)?'=':'≠', rc.n+' ('+rc.rate+')', a.final.beh.abandoned+' → '+b.final.beh.abandoned].join(' | ')+' |');
    process.stderr.write(hyp+' seed='+seed+' ΔR='+dR.toFixed(3)+' ΔE='+dE.toFixed(3)+'\n'); }
  const m=a=>a.reduce((x,y)=>x+y,0)/a.length;
  for(const hyp of hyps){ const X=all.filter(x=>x.hyp===hyp); L.push('| '+hyp+' | среднее | | | '+m(X.map(x=>x.dR)).toFixed(3)+' | '+m(X.map(x=>x.dE)).toFixed(3)+' | '+X.filter(x=>Math.sign(x.dR)===Math.sign(x.dE)).length+'/'+X.length+' | | |'); }
  process.stdout.write(L.join('\n')+'\n'); if(A.json) fs.writeFileSync(A.json,JSON.stringify(all,null,1)); return 0; }

async function main(argv){ const A=args(argv); if(A.exam) return exam(A); if(A.feat) return feat(A);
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
