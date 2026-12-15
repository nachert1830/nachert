/* Мост «учитель»: правила понимальщика (server/lib/agent/ask/sw/rules.js) и данные задач. Только чтение, прод не меняется.
   node teach.js tasks  <ids,через,запятую> <seed1,seed2,…>            → JSON {tasks:[{t,seed,n,keys,kinds,steps:[{t,goal,how,why,chk,err}]}], cpt:[{id,title}], terms:{id:{t}}, lex:[ids]}
   node teach.js label  < in.json                                       → [{ctx key, keys, kinds, n, text (после pii.scrub), form (учитель)|null}]  in: [{t,seed,k,sel,text}]
   node teach.js ctx --set=blind-v2|dialog-v1                           → контексты тестового набора (для предсказаний модели)  */
'use strict';
const path=require('path'), fs=require('fs');
const ROOT=path.join(__dirname,'../../..');
const T=require(path.join(ROOT,'server/lib/rk3/tutor'));
const O=require(path.join(ROOT,'server/lib/agent/ask/sw/objects')), F=require(path.join(ROOT,'server/lib/agent/ask/sw/form')), R=require(path.join(ROOT,'server/lib/agent/ask/sw/rules'));
const PII=require(path.join(ROOT,'server/lib/pii'));
const strip=s=>String(s==null?'':s).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const cache=new Map();
function taskC(t,seed,k){ const key=t+'|'+seed+'|'+k; if(!cache.has(key)){ if(cache.size>400) cache.clear(); cache.set(key,T.taskOf({id:t,seed,k,mode:'try'})); } return cache.get(key); }
function info(C){ const I=O.index(C), kinds={}; I.items.forEach(x=>{ if(!(x.key in kinds)) kinds[x.key]=x.kind; }); return {keys:I.keys, kinds, n:I.n, items:I.items.map(x=>({key:x.key,pr:x.pr,step:x.step,kind:x.kind})) }; }
const ckey=(C,k,sel,text)=>C.q.type+'|'+C.q.seed+'|'+k+'|'+(sel||'')+'|'+text;
const mode=process.argv[2];
if(mode==='tasks'){ const ids=process.argv[3].split(','), seeds=process.argv[4].split(',').map(Number), out=[];
  ids.forEach(t=>seeds.forEach(seed=>{ try{ const C=taskC(t,seed,0), i=info(C); out.push({t,seed,n:i.n,keys:i.keys,kinds:i.kinds,items:i.items,
      steps:C.q.steps.map(s=>{ const x=s.x||{}; return {t:strip(s.t),goal:strip(x.goal),how:(x.how||[]).map(strip),why:strip(x.why),chk:strip(x.chk),err:strip(x.err)}; })}); }catch(e){} }));
  console.log(JSON.stringify({tasks:out,cpt:F.CPT().map(c=>({id:c.id,title:c.title})),terms:Object.fromEntries(F.TERM_IDS.map(id=>[id,{t:F.TERMS[id].t,l:F.TERMS[id].l||null}])),lex:F.LEX_IDS,parts:F.PARTS})); }
else if(mode==='label'||mode==='ctx'){ let items;
  if(mode==='label') items=JSON.parse(fs.readFileSync(0,'utf8'));
  else{ const sn=(process.argv.find(a=>a.startsWith('--set='))||'').slice(6), set=require(path.join(ROOT,'tools/bench/sandwich/set-'+sn+'.json'));
    items=[]; set.items.forEach(it=>{ if(it.turns) it.turns.forEach((tu,j)=>items.push({id:it.id+'#'+j,t:it.task.t,seed:it.task.seed,k:it.k,sel:tu.sel||null,text:tu.q})); else items.push({id:it.id,t:it.task.t,seed:it.task.seed,k:it.k,sel:it.sel||null,text:it.q}); }); }
  const out=items.map(x=>{ const C=taskC(x.t,x.seed,x.k), i=info(C), text=PII.scrub(String(x.text||'').slice(0,1500)); let form=null;
    try{ form=R.understand(text,{C,k:x.k|0,sel:x.sel||undefined}); }catch(e){}
    return Object.assign({id:x.id,key:ckey(C,x.k|0,x.sel,text),t:x.t,seed:x.seed,k:x.k|0,sel:x.sel||null,text,form},i); });
  process.stdout.write(JSON.stringify(out)); }
