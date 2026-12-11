#!/usr/bin/env node
/* Выгрузка таблицы lab по страницам (?page): один проход Scan по таблице, страница — до 1000 строк.
   (До 11.12 — окнами по 1 ч, но сервер на каждое окно читал всю таблицу: ≈ 100 полных Scan за выгрузку, 504 и лишний расход YDB.)
   node tools/lab/fetch-export.js out.json [from ISO] — строки от from (по умолчанию 2026-12-07) до сейчас.
   Нужен NODE_USE_ENV_PROXY=1 в облаке; токен подставляет прокси (Bearer dummy). Выгрузку в git не класть. */
'use strict';
const B=process.env.LAB_API||'https://d5d8eabs4lpi7jqnu2ha.4kscn31j.apigw.yandexcloud.net';
const out=process.argv[2]||'lab.json', from=Date.parse(process.argv[3]||'2026-12-07T00:00:00Z'), to=Date.now()+60e3;
const get=async(cur,lim)=>{ const r=await fetch(B+'/api/admin/lab/export?page='+encodeURIComponent(cur)+'&limit='+lim+'&from='+from+'&to='+to,
    {headers:{Authorization:'Bearer '+(process.env.LAB_TOKEN||'dummy')}});
  if((r.status===502||r.status===504)&&lim>100) return get(cur,Math.floor(lim/2));
  if(!r.ok) throw new Error(r.status+' на странице '+cur); const j=await r.json();
  if(!j||!Array.isArray(j.rows)) throw new Error('сервер не знает ?page — выложен ли server/ после 11.12?'); return j; };
(async()=>{ let all=[], cur='1', n=0;
  while(cur){ const j=await get(cur,1000); all=all.concat(j.rows); cur=j.next; if(++n%20===0) console.error('страниц',n,'строк',all.length); }
  all.sort((a,b)=>a.ts-b.ts); require('fs').writeFileSync(out,JSON.stringify(all)); console.log(out,all.length,'строк,',n,'страниц'); })().catch(e=>{ console.error(e.message); process.exit(1); });
