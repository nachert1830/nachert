#!/usr/bin/env node
/* Выгрузка таблицы lab для итога недели РК3 (tools/lab/rk3-final.js) — ТОЛЬКО внутри задачи Actions (.github/workflows/tlab-rk3.yml):
   файл во временном каталоге раннера, в git и артефакты не попадает, удаляется после разбора. Как tools/agent/kt/export-live.js, плюс
   пометка _old=1 у строк B0/gs со старым ключом (ключ строки = id задачи, без «#»): до исправления 12.12 такие строки перезаписывали
   друг друга — от задачи оставалось последнее событие (docs/PREREG-2026-12-07.md §8), поэтому разбор умеет их отбрасывать.
   node tools/lab/rk3-export.js OUT.jsonl — нужны YDB_DOCAPI_ENDPOINT, YDB_KEY_ID, YDB_SECRET (server/tools/agent-env.js). */
'use strict';
const fs=require('fs');
const B0=/^(open|next|reveal|self|gs)$/;
const mark=x=>{ const o=Object.assign({},x), k=o.id==null?'':String(o.id);
  if(o.tid==null&&o.id!=null&&k.indexOf('#')<0){ o.tid=o.id; if(B0.test(o.e)) o._old=1; }
  delete o.id; return o; };
if(require.main===module) (async()=>{ const env=process.env, out=process.argv[2];
  if(!out||!env.YDB_DOCAPI_ENDPOINT||!env.YDB_KEY_ID||!env.YDB_SECRET){ console.log('Нет доступа к базе или пути вывода — пропуск.'); process.exit(3); }
  const store=require('../../server/lib/store/ydb').ydbStore({endpoint:env.YDB_DOCAPI_ENDPOINT, accessKeyId:env.YDB_KEY_ID, secretAccessKey:env.YDB_SECRET, prefix:env.YDB_TABLE_PREFIX||'club_'});
  const f=fs.openSync(out,'w'); let cur=null, n=0, old=0, pages=0;
  do { const P=await store.scanPage('lab',cur,1000);
    for(const x of P.items||[]){ const o=mark(x); if(o._old) old++; fs.writeSync(f,JSON.stringify(o)+'\n'); n++; }
    cur=P.next||null; pages++; } while(cur);
  fs.closeSync(f); console.log('строк выгружено:',n,'страниц:',pages,'строк B0/gs со старым ключом:',old); })().catch(e=>{ console.error('ошибка выгрузки:',e.message); process.exit(1); });
module.exports={mark};
