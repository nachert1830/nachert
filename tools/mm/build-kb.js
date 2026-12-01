/* База знаний ядра для сервера Мармелада (server/lib/mm/kb.json): то же, что знает браузер (new/mm/engine.js — теория, словарь,
   методички ДЗ, заготовки, справка, построения), — из живой копии сайта, без пересказа. Старшая модель отвечает только по ней.
   node tools/mm/build-kb.js          — собрать
   node tools/mm/build-kb.js --check  — сверить с сайтом (ошибка, если файл устарел) */
'use strict';
const fs=require('fs'), path=require('path'), {withSite,ROOT}=require('./site');
const OUT=path.join(ROOT,'server','lib','mm','kb.json');
(async()=>{ const kb=await withSite(page=>page.evaluate(()=>{ const strip=h=>String(h||'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&[a-z]+;/g,' ').replace(/\s+/g,' ').trim();
    MM._reset(); const units=MM.units().filter(u=>u.kind!=='learned').map(u=>({id:u.id,kind:u.kind,title:u.title,kw:(u.kw||[]).filter(x=>typeof x==='string').slice(0,12),
      text:strip((u.short||'')+' '+(u.html||'')+' '+(u.steps||[]).map(s=>strip(s.t)+' '+strip(s.d||'')).join(' ')).slice(0,2400),demo:u.demo||null}));
    return {v:1,about:'База знаний ядра для старшей модели Мармелада. Собирает node tools/mm/build-kb.js из копии сайта /new/. Руками не править.',units,cat:GEO.list()}; }));
  const txt=JSON.stringify(kb,null,0).replace(/\},\{"id"/g,'},\n{"id"');
  if(process.argv.includes('--check')){ const cur=fs.existsSync(OUT)?fs.readFileSync(OUT,'utf8'):''; if(cur!==txt){ console.error('server/lib/mm/kb.json устарел — node tools/mm/build-kb.js'); process.exit(1); } console.log('kb.json совпадает с сайтом: '+kb.units.length+' тем'); return; }
  fs.writeFileSync(OUT,txt); console.log('server/lib/mm/kb.json: '+kb.units.length+' тем, '+kb.cat.length+' построений, '+Math.round(txt.length/1024)+' КБ'); })().catch(e=>{ console.error(e); process.exit(1); });
