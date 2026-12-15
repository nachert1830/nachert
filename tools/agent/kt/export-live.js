#!/usr/bin/env node
/* Выгрузка таблицы lab из YDB функции в JSONL — ТОЛЬКО внутри задачи Actions (.github/workflows/kt-live.yml): файл пишется во временный
   каталог раннера, в git и в артефакты не попадает; после замера удаляется. В строках нет имени и IP — анонимный lid и учебные поля (lab/clean).
   node tools/agent/kt/export-live.js OUT.jsonl — нужны YDB_DOCAPI_ENDPOINT, YDB_KEY_ID, YDB_SECRET (server/tools/agent-env.js). */
'use strict';
const fs=require('fs');
(async()=>{ const env=process.env, out=process.argv[2];
  if(!out||!env.YDB_DOCAPI_ENDPOINT||!env.YDB_KEY_ID||!env.YDB_SECRET){ console.log('Нет доступа к базе или пути вывода — пропуск.'); process.exit(3); }
  const store=require('../../../server/lib/store/ydb').ydbStore({endpoint:env.YDB_DOCAPI_ENDPOINT, accessKeyId:env.YDB_KEY_ID, secretAccessKey:env.YDB_SECRET, prefix:env.YDB_TABLE_PREFIX||'club_'});
  const f=fs.openSync(out,'w'); let cur=null, n=0, pages=0;
  do { const P=await store.scanPage('lab',cur,1000);
    for(const x of P.items||[]){ const o=Object.assign({},x); if(o.tid==null&&o.id!=null&&String(o.id).indexOf('#')<0) o.tid=o.id; delete o.id; fs.writeSync(f,JSON.stringify(o)+'\n'); n++; }
    cur=P.next||null; pages++; } while(cur);
  fs.closeSync(f); console.log('строк выгружено:',n,'страниц:',pages); })().catch(e=>{ console.error('ошибка выгрузки:',e.message); process.exit(1); });
