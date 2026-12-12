#!/usr/bin/env node
/* Мармелад-2, слой 5: ночной отчёт агента по снимку данных. По расписанию пока НЕ запускается.
   node tools/agent-nightly.js --snapshot snap.json [--memory mem.json] [--lab lab.json] [--apply] [--json] [--now ISO]
     snap.json — {ag_dec:[…], ag_dlink:[…], ag_ev:[…], ag_rw?:[…], lab?:[…]} (выгрузка таблиц; в git не класть);
     mem.json  — файл памяти опыта {ag_mem:[…], ag_mem_log:[…]}; без него память берётся из снимка;
     --apply   — перед отчётом пройти задачу награды (reward.run) и ворота памяти (curate); изменения пишутся только в mem.json.
   Вывод — текст (или JSON с --json). */
'use strict';
const fs=require('fs');
const {memoryStore}=require('../server/lib/store/memory');
const {createPolicy}=require('../server/lib/agent/policy');
const KG=require('../server/lib/agent/kg');
const X=require('../server/lib/agent/experience');
const RP=require('../server/lib/agent/experience/report');

/* ночной проход по хранилищу: честная награда (reward.run) → ворота памяти (curate). Тот же код зовёт цифровой двойник класса (server/lib/agent/sim).
   o: {store, now (мс), name?, policy? (экземпляр слоя 3; иначе — createPolicy по store), memory? (опции createMemory), reward? (варианты reward.judge)} → {reward, memory:[изменения]} */
async function night(o){ const store=o.store, now=o.now, name=o.name||'main';
  const pol=o.policy||createPolicy({store, name, now:()=>now});
  const rw=await X.reward.run(Object.assign({},o.reward||{},{store, policy:pol, now:()=>now, qmatrix:KG.qmatrix, name}));
  const mem=X.createMemory(Object.assign({store, now:()=>now},o.memory||{})), cur=await mem.curate();
  return {reward:rw, memory:cur.changes}; }

function args(a){ const o={}; for(let i=0;i<a.length;i++){ if(!a[i].startsWith('--')) continue; const k=a[i].slice(2), v=a[i+1]&&!a[i+1].startsWith('--')?a[++i]:true; o[k]=v; } return o; }

async function main(argv){ const A=args(argv); if(!A.snapshot){ console.error('нужен --snapshot'); return 2; }
  const snap=JSON.parse(fs.readFileSync(A.snapshot,'utf8')), now=A.now?Date.parse(A.now):Date.now();
  /* всё — в памяти процесса; в файл памяти опыта пишутся только ag_mem и ag_mem_log (и только с --apply): данные учеников туда не попадают */
  const store=memoryStore(), MT=['ag_mem','ag_mem_log'];
  const mem0=A.memory&&fs.existsSync(A.memory)?JSON.parse(fs.readFileSync(A.memory,'utf8')):{};
  for(const t of ['ag_dec','ag_dlink','ag_ev','ag_rw']) for(const it of snap[t]||[]) await store.put(t,it);
  for(const t of MT) for(const it of mem0[t]||snap[t]||[]) await store.put(t,it);
  const logs0=await store.scan('ag_mem_log'); if(logs0.length) await store.incr('ag_cfg','mem|seq','v',Math.max(...logs0.map(x=>+String(x.id).slice(1)||0)));
  let applied=null;
  if(A.apply){ applied=await night({store, now, name:A.policy||'main'});
    if(A.memory){ const o={}; for(const t of MT) o[t]=await store.scan(t); const tmp=A.memory+'.tmp'; fs.writeFileSync(tmp,JSON.stringify(o)); fs.renameSync(tmp,A.memory); } }
  const labRows=A.lab?JSON.parse(fs.readFileSync(A.lab,'utf8')):snap.lab||[];
  const r=await RP.report({store, now, labRows}); if(applied) r.applied=applied;
  process.stdout.write((A.json?JSON.stringify(r,null,1):RP.text(r))+'\n'); return 0; }

if(require.main===module) main(process.argv.slice(2)).then(c=>process.exit(c||0),e=>{ console.error(e&&e.stack||e); process.exit(1); });
module.exports={main, night};
