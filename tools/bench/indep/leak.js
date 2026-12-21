/* Независимый бенчмарк T1: проверка утечки (как tools/agent/und/train.py → leak_of): вопросы набора не должны совпадать с тем,
   на чём настраивали наставника, — ни дословно (после нормализации), ни почти (Jaccard символьных 4-грамм ≥ 0,7).
   С чем сверяем:
     • наборы команды: tools/bench/sandwich/set-*.json, tools/bench/*.json, server/lib/{tutor,rk3}/eval.json, rk3/ped.json;
     • промпты и шаблоны наставника (строки исходников): rk3/tutor.js, rk3/tutor-route.js, tutor/prompts.js, agent/runtime/{index,templates}.js,
       agent/ask/sw/{narr,say,concept}.js;
     • кэш ответов: tools/bench/sandwich/result-cache.json.
   Эталоны набора — из ядра (тексты шагов, граф): наставник опирается на то же ядро по замыслу, это источник истины, а не утечка;
   независимость — в вопросах (шаблоны этого генератора) и в судье (не читает поля наставника).
   node tools/bench/indep/leak.js → JSON-сводка; выход 1, если есть дословные совпадения. */
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'../../..');
const norm=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9₀-₉′″]+/g,' ').trim();
const grams=s=>{ const t=' '+norm(s)+' ', g=new Set(); for(let i=0;i+4<=t.length;i++) g.add(t.slice(i,i+4)); return g; };
const jac=(a,b)=>{ let n=0; a.forEach(x=>{ if(b.has(x)) n++; }); return n/((a.size+b.size-n)||1); };

function strings(o,out){ if(typeof o==='string'){ if(o.length>=6&&o.length<=400) out.push(o); } else if(Array.isArray(o)) o.forEach(x=>strings(x,out)); else if(o&&typeof o==='object') Object.values(o).forEach(x=>strings(x,out)); return out; }
function sources(){ const S={};
  const sets=fs.readdirSync(path.join(ROOT,'tools/bench/sandwich')).filter(f=>/^set-.*\.json$/.test(f)).map(f=>'tools/bench/sandwich/'+f)
    .concat(fs.readdirSync(path.join(ROOT,'tools/bench')).filter(f=>/\.json$/.test(f)).map(f=>'tools/bench/'+f), ['server/lib/tutor/eval.json','server/lib/rk3/eval.json','server/lib/rk3/ped.json']);
  sets.forEach(f=>{ try{ S[f]=strings(JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8')),[]); }catch(e){} });
  ['server/lib/rk3/tutor.js','server/lib/rk3/tutor-route.js','server/lib/tutor/prompts.js','server/lib/agent/runtime/index.js','server/lib/agent/runtime/templates.js',
   'server/lib/agent/ask/sw/narr.js','server/lib/agent/ask/sw/say.js','server/lib/agent/ask/sw/concept.js','tools/bench/sandwich/result-cache.json'].forEach(f=>{
    const p=path.join(ROOT,f); if(!fs.existsSync(p)) return; const t=fs.readFileSync(p,'utf8');
    S[f]=[...t.matchAll(/'((?:[^'\\\n]|\\.){6,400})'|"((?:[^"\\\n]|\\.){6,400})"|`([^`]{6,400})`/g)].map(m=>m[1]||m[2]||m[3]).filter(x=>/[а-яё]{3}/i.test(x)); });
  return S; }

function check(set,thr){ thr=thr||0.7; const S=sources(), exact=[], near=[], per={};
  const pool=[]; Object.entries(S).forEach(([f,L])=>{ per[f]=0; L.forEach(s=>pool.push({f, s, n:norm(s), g:grams(s)})); });
  const byNorm=new Map(pool.map(x=>[x.n,x]));
  const qs=[].concat(...set.items.map(it=>(it.turns||[it.q]).map(q=>({id:it.id, q}))));
  for(const {id,q} of qs){ const n=norm(q), e=byNorm.get(n); if(e){ exact.push({id, q, f:e.f}); per[e.f]++; continue; }
    const g=grams(q); let best=null; for(const x of pool){ if(Math.abs(x.n.length-n.length)>n.length) continue; const j=jac(g,x.g); if(j>=thr&&(!best||j>best.j)) best={j, f:x.f, s:x.s}; }
    if(best){ near.push({id, q, j:Math.round(best.j*100)/100, f:best.f, s:best.s.slice(0,120)}); per[best.f]++; } }
  return {questions:qs.length, sources:Object.keys(S).length, strings:pool.length, exact:exact.length, near:near.length, threshold:thr, exactList:exact, nearList:near, bySource:Object.fromEntries(Object.entries(per).filter(([,v])=>v))}; }

if(require.main===module){ const set=JSON.parse(fs.readFileSync(path.join(__dirname,'set-indep-v1.json'),'utf8')), r=check(set);
  console.log(JSON.stringify(r,null,1)); process.exit(r.exact?1:0); }
module.exports={check, sources, norm, grams, jac};
