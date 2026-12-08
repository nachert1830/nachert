#!/usr/bin/env node
/* Выгрузка таблицы lab кусками по времени: целиком ответ стал больше предела шлюза (502).
   node tools/lab/fetch-export.js out.json [from ISO] — от 2026-12-07 до сейчас, окна по 1 ч (дробит окно, если 502).
   Нужен NODE_USE_ENV_PROXY=1 в облаке; токен подставляет прокси (Bearer dummy). Выгрузку в git не класть. */
'use strict';
const B=process.env.LAB_API||'https://d5d8eabs4lpi7jqnu2ha.4kscn31j.apigw.yandexcloud.net', H=3600e3;
const out=process.argv[2]||'lab.json', from=Date.parse(process.argv[3]||'2026-12-07T00:00:00Z'), to=Date.now()+60e3;
const get=async(a,b)=>{ const r=await fetch(B+'/api/admin/lab/export?from='+a+'&to='+b,{headers:{Authorization:'Bearer '+(process.env.LAB_TOKEN||'dummy')}});
  if(r.status===502&&b-a>60e3){ const m=Math.floor((a+b)/2); return (await get(a,m)).concat(await get(m,b)); }
  if(!r.ok) throw new Error(r.status+' '+new Date(a).toISOString()); return r.json(); };
(async()=>{ let all=[]; for(let a=from;a<to;a+=H) all=all.concat(await get(a,Math.min(a+H,to)));
  require('fs').writeFileSync(out,JSON.stringify(all)); console.log(out,all.length,'строк'); })().catch(e=>{ console.error(e.message); process.exit(1); });
