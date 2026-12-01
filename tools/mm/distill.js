/* Дистилляция: выученное старшей моделью → в постоянную память Мармелада (new/mm/learned.json), только через ворота.
   Источник — продвинутые сервером ответы (GET /api/mm/learned, открыт) и/или файл самоигры (tools/mm/selfplay.js).
   Ворота (всё должно пройти, иначе файл не меняется):
     1. Честность: каждый ответ заново проходит фильтр честности по базе ядра (server/lib/mm: поиск + honesty) — без вырезаний;
     2. Нужность: вопрос, на который движок уже отвечает сам (не «Ты про это?»), не запоминается — память не пухнет;
     3. Темы: «формулировка → тема» только для тем, которые есть в базе ядра;
     4. Регрессия: точность на эталоне (tests/mm-golden.json) и на слепом наборе (tests/mm-holdout.json) не падает.
   node tools/mm/distill.js [--api=https://…] [--file=learned-dump.json] [--alias=tools/mm/selfplay-out.json] [--dry] */
'use strict';
const fs=require('fs'), path=require('path'), {withSite,ROOT}=require('./site'), {evaluate}=require('./eval');
const MMS=require(path.join(ROOT,'server','lib','mm'));
const OUT=path.join(ROOT,'new','mm','learned.json');
const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')); return a?a.split('=').slice(1).join('='):null; };
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
(async()=>{ const cur=fs.existsSync(OUT)?read(OUT):{v:1,items:[],alias:[]};
  let inc={items:[],alias:[]};
  const api=arg('api')||(()=>{ try{ return /CLUB_API='([^']+)'/.exec(fs.readFileSync(path.join(ROOT,'lk','config.js'),'utf8'))[1]; }catch(e){ return null; } })();
  if(arg('file')) inc=read(arg('file'));
  else if(!process.argv.includes('--no-api')&&api){ try{ const r=await fetch(api.replace(/\/$/,'')+'/api/mm/learned'); if(r.ok) inc=await r.json(); else console.log('сервер ответил '+r.status+' — беру только файлы'); }catch(e){ console.log('сервер недоступен ('+e.message+') — беру только файлы'); } }
  if(arg('alias')) inc.alias=(inc.alias||[]).concat(read(arg('alias')).alias||[]);
  const kb=read(path.join(ROOT,'server','lib','mm','kb.json')), topics=new Set(kb.units.map(u=>u.id));
  /* 1. честность */
  const rep={in:(inc.items||[]).length,aliasIn:(inc.alias||[]).length,dishonest:0,known:0,badTopic:0,dup:0};
  const have=new Set(cur.items.map(x=>x.q.toLowerCase()));
  let items=(inc.items||[]).filter(x=>{ if(!x||!x.q||!x.a) return false; if(have.has(String(x.q).toLowerCase())){ rep.dup++; return false; }
    const v=MMS.vet(x.a,MMS.retrieve(x.q,x.topic?[x.topic]:[],5)); if(v.verdict==='unknown'||v.verdict==='cut'){ rep.dishonest++; return false; } return true; });
  let alias=(inc.alias||[]).filter(a=>{ if(!a||!a.q||!topics.has(a.to)){ rep.badTopic++; return false; } return true; });
  const res=await withSite(async page=>{
    /* 2. нужность: что движок уже знает сам — не учим */
    const known=await page.evaluate(L=>L.map(q=>{ try{ sessionStorage.removeItem('mm_ctx'); }catch(e){} const a=MM.ask(q); return !!(a&&a.via!=='suggest'&&a.via!=='none'&&(a.conf||0)>=0.45); }),items.map(x=>x.q));
    items=items.filter((x,i)=>{ if(known[i]){ rep.known++; return false; } return true; });
    const routed=await page.evaluate(L=>L.map(a=>{ try{ sessionStorage.removeItem('mm_ctx'); }catch(e){} const r=MM.ask(a.q); return !!(r&&r.unit===a.to); }),alias);
    alias=alias.filter((a,i)=>!routed[i]);
    /* 4. регрессия */
    const G=read(path.join(ROOT,'tests','mm-golden.json')).items, Hd=read(path.join(ROOT,'tests','mm-holdout.json')).items;
    const cand={items:cur.items.concat(items.map(x=>({id:x.id,q:x.q,a:x.a,demo:x.demo||null,topic:x.topic||null}))).slice(-2000),alias:cur.alias.concat(alias.map(a=>({q:a.q,to:a.to}))).slice(-4000)};
    const before=[await evaluate(page,G,cur),await evaluate(page,Hd,cur)], after=[await evaluate(page,G,cand),await evaluate(page,Hd,cand)];
    return {cand,before,after}; });
  const pc=x=>Math.round(x.acc*1000)/10+' %';
  console.log('пришло: ответов '+rep.in+', формулировок '+rep.aliasIn+'; отсеяно: нечестных '+rep.dishonest+', уже знаю сам '+rep.known+', чужих тем '+rep.badTopic+', повторов '+rep.dup);
  console.log('эталон: '+pc(res.before[0])+' → '+pc(res.after[0])+'; слепой набор: '+pc(res.before[1])+' → '+pc(res.after[1]));
  const fall=res.after[0].acc<res.before[0].acc||res.after[1].acc<res.before[1].acc||res.after[0].honest<res.before[0].honest;
  if(fall){ console.error('ворота: точность упала — learned.json не меняю'); process.exit(1); }
  const add=res.cand.items.length-cur.items.length, addA=res.cand.alias.length-cur.alias.length;
  if(!add&&!addA){ console.log('нового нет — learned.json без изменений'); return; }
  if(process.argv.includes('--dry')){ console.log('--dry: добавил бы ответов '+add+', формулировок '+addA); return; }
  fs.writeFileSync(OUT,JSON.stringify(Object.assign({},cur,res.cand,{updated:new Date().toISOString().slice(0,10)}),null,1));
  console.log('new/mm/learned.json: +'+add+' ответов, +'+addA+' формулировок'); })().catch(e=>{ console.error(e); process.exit(1); });
