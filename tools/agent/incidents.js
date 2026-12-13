#!/usr/bin/env node
/* Мармелад-2: разбор инцидентов «чёрного ящика» (server/lib/agent/safety/blackbox.js) — just culture: ищем системную причину, не виноватого.
     node tools/agent/incidents.js --store=FILE.json [--from=ISO] [--to=ISO] [--type=left_after_turn] [--kc=…] [--action=…] [--json]
   FILE.json — выгрузка хранилища (memoryStore: {ag_ix:{…}}) или {ag_ix:[…]}; в git не класть. По умолчанию — последние 7 суток.
   Печатает сводку (тип, действие × KC) и строки инцидентов: время, тип, псевдоним ученика, KC, действие, ступень, маршрут, счётчик.
   Текста студента и ответов в журнале нет by design — разбор по структуре: какое действие политики на каком KC чаще кончается плохо.
   Вопросы разбора (по образцу ASRS): что произошло (тип), где (KC, ступень), что сделал агент (действие, маршрут), повторяется ли (top),
   какое системное изменение снизит повтор (маска, шаблон, порог) — изменение идёт через чек-лист (tools/agent/preflight.js). */
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..','..');
const BB=require(path.join(ROOT,'server','lib','agent','safety','blackbox'));
const {memoryStore}=require(path.join(ROOT,'server','lib','store','memory'));

async function load(file){ const raw=JSON.parse(fs.readFileSync(file,'utf8'));
  if(Array.isArray(raw.ag_ix)){ const st=memoryStore(); for(const x of raw.ag_ix) await st.put('ag_ix',x); return st; }
  return memoryStore(file); }
async function review(store,o){ o=o||{}; const to=o.to==null?Date.now():o.to, from=o.from==null?to-7*864e5:o.from;
  let L=await BB.create({store}).list(from,to);
  for(const k of ['type','kc','action']) if(o[k]) L=L.filter(x=>x[k]===o[k]);
  return {summary:BB.summarize(L,{from,to}), rows:L.map(x=>({at:x.at, type:x.type, a:x.a, kc:x.kc, action:x.action, rung:x.rung, route:x.route, n:x.n, code:x.code}))}; }
function text(r){ const L=[BB.text(r.summary), '', 'время | тип | ученик | KC | действие | ступень | маршрут | n | код'];
  r.rows.slice(-200).forEach(x=>L.push([new Date(x.at).toISOString().slice(0,16).replace('T',' '), x.type, x.a||'—', x.kc||'—', x.action||'—', x.rung==null?'—':x.rung, x.route||'—', x.n==null?'—':x.n, x.code||'—'].join(' | ')));
  return L.join('\n'); }

async function main(argv){ const arg=k=>{ const a=argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):null; };
  const f=arg('store'); if(!f){ console.error('нужен --store=FILE.json'); return 2; }
  const r=await review(await load(f),{from:arg('from')?Date.parse(arg('from')):null, to:arg('to')?Date.parse(arg('to')):null, type:arg('type'), kc:arg('kc'), action:arg('action')});
  console.log(argv.includes('--json')?JSON.stringify(r,null,1):text(r)); return 0; }
if(require.main===module) main(process.argv.slice(2)).then(c=>process.exit(c||0)).catch(e=>{ console.error(e.stack||e); process.exit(1); });
module.exports={load, review, text};
