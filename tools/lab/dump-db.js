#!/usr/bin/env node
/* Зашифрованная выгрузка таблиц лаборатории для разбора (.github/workflows/lab-dump.yml).
   Читает lab и журнал наставника РК3 (mmlog, src=rk3) из базы (Document API; ключи — server/tools/agent-env.js),
   сжимает и шифрует открытым ключом tools/lab/dump-pub.pem (RSA-OAEP + AES-256-GCM). В лог — только число строк.
   Расшифровка: node tools/lab/dump-db.js --open dump.bin priv.pem outdir. Выгрузку в git не класть. */
'use strict';
const fs=require('fs'), zlib=require('zlib'), crypto=require('crypto'), path=require('path');
if(process.argv[2]==='--open'){ const b=fs.readFileSync(process.argv[3]), n=b.readUInt16BE(0), ek=b.subarray(2,2+n), iv=b.subarray(2+n,14+n), tag=b.subarray(14+n,30+n), ct=b.subarray(30+n);
  const k=crypto.privateDecrypt({key:fs.readFileSync(process.argv[4]),oaepHash:'sha256'},ek), d=crypto.createDecipheriv('aes-256-gcm',k,iv); d.setAuthTag(tag);
  const o=JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(ct),d.final()])).toString('utf8')), dir=process.argv[5]||'.';
  for(const [f,v] of Object.entries(o)){ fs.writeFileSync(path.join(dir,f+'.json'),JSON.stringify(v)); console.log(f,v.length); } process.exit(0); }
const {ydbStore}=require('../../server/lib/store/ydb.js');
const exportRow=x=>{ const o=Object.assign({},x); if(o.tid==null&&o.id!=null&&String(o.id).indexOf('#')<0) o.tid=o.id; delete o.id; return o; };
const F=['ts','tid','k','mode','via','cls','cut','hid','hon','len','paid','ms','good','model','kop','d3','error','status','x14','ah','f14','out','outs'];
(async()=>{ const E=process.env, s=ydbStore({endpoint:E.YDB_DOCAPI_ENDPOINT,accessKeyId:E.YDB_KEY_ID,secretAccessKey:E.YDB_SECRET,prefix:E.YDB_TABLE_PREFIX||'club_'});
  const all=async t=>{ let out=[], cur=null; do{ const p=await s.scanPage(t,cur,1000); out=out.concat(p.items); cur=p.next; }while(cur); return out; };
  const lab=(await all('lab')).map(exportRow).sort((a,b)=>a.ts-b.ts);
  const asklog=(await all('mmlog')).filter(x=>x.src==='rk3').sort((a,b)=>a.ts-b.ts).map(x=>{ const o={}; F.forEach(k=>{ if(x[k]!==undefined) o[k]=x[k]; }); return o; });
  console.log('lab',lab.length,'asklog',asklog.length);
  const z=zlib.gzipSync(Buffer.from(JSON.stringify({lab,asklog}))), k=crypto.randomBytes(32), iv=crypto.randomBytes(12), c=crypto.createCipheriv('aes-256-gcm',k,iv);
  const ct=Buffer.concat([c.update(z),c.final()]), ek=crypto.publicEncrypt({key:fs.readFileSync(path.join(__dirname,'dump-pub.pem')),oaepHash:'sha256'},k), h=Buffer.alloc(2); h.writeUInt16BE(ek.length);
  fs.writeFileSync(process.argv[2]||'dump.bin',Buffer.concat([h,ek,iv,c.getAuthTag(),ct])); })().catch(e=>{ console.error(e.message); process.exit(1); });
