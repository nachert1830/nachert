/* «Тайный покупатель»: каждую ночь выдуманные студенты с известными ошибками проверяют сам сайт — так же, как живые: вариант случайный, линейка
   немного врёт. Ошибку мы знаем заранее, поэтому видно, верить ли сайту. Моделей нет, денег не тратит.
     run({seed, n})       → {sheets, good:{n,ok}, bad:{n,hit,wrong,miss,idk}, broken:[что упало], by:{ng1:{…},…}}
       good — верный лист принят; bad: hit — ошибка названа (сразу или в двух версиях), wrong — названа чужая, miss — неверный лист принят, idk — честно не узнал
     night({store,now})   → то же и запись: ag_cfg 'fpq|last' и ag_ix 'fpq' / ДЕНЬ — журнал, который видит преподаватель
     brief(row)           → то, что можно показать: числа на 100 листов
   Ошибки, которые в этом варианте почти не меняют чисел, в счёт не идут: по числам их не увидит никто. */
'use strict';
const J=require('./index'), W=require('./where'), F=require('./self'), FD=require('./find'), T=require('./task'), B=require('./book');
const DZ=['ng1','ng2','ng3','ng5'], ERR={'мм':1,'°':1.5}, MAX=400;
function rng(s){ let a=s>>>0; return ()=>{ a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function run(o){ const r=rng(o.seed), pick=L=>L[Math.floor(r()*L.length)], gs=()=>Math.sqrt(-2*Math.log(r()+1e-9))*Math.cos(2*Math.PI*r()), zero=()=>({good:{n:0,ok:0}, bad:{n:0,hit:0,wrong:0,miss:0,idk:0}});
  const R=Object.assign({sheets:0},zero(),{broken:[],by:{}}), add=(dz,k,f)=>{ for(const x of [R,R.by[dz]]){ x[k].n++; if(f) x[k][f]++; } }; DZ.forEach(d=>R.by[d]=zero());
  for(let i=0;i<o.n;i++){ const dz=pick(DZ), S=J.SETS[dz], n=1+Math.floor(r()*S.N), t=pick(J.tasksOf(dz,n)), D=S.TASKS[t], v=S.given(n); R.sheets++;
    try{ const ok=D.run(v).m, E=Object.keys(D.errs).filter(c=>D.errs[c].num!==false), code=r()<.3||!E.length?null:pick(E), m=code?D.run(v,new Set([code])).m:ok;
      if(code&&D.vals.every(f=>Math.abs(m[f.id]-ok[f.id])<1.5*ERR[f.unit])) continue;
      const all={}, x={}; D.vals.forEach(f=>{ all[f.id]=Math.min(MAX,Math.max(0,m[f.id]+gs()*ERR[f.unit])); }); J.fields(dz,t).forEach(f=>{ x[f.id]=all[f.id]; });
      let a=null; for(let k=0;k<6;k++){ a=J.judge({dz,task:t,variant:n,values:x}); if(!a||a.kind!=='ask') break; x[a.field.id]=all[a.field.id]; } if(!a||a.kind==='ask') throw new Error('судья не ответил');
      if(!code) add(dz,'good',a.kind==='ok'?'ok':''); else add(dz,'bad',a.kind==='guess'?(a.code===code?'hit':'wrong'):a.kind==='pick'?(a.options.some(p=>p.code===code)?'hit':'idk'):a.kind==='ok'?'miss':'idk');
      /* остальные экраны на том же варианте: должны собраться */
      if(i%5===0){ if(W.has(dz,t)&&!W.walk(dz,t,n,[])) throw new Error('поиск места'); if(!F.make(dz,n,'s'+i)) throw new Error('подвинуть точку'); const top=code?D.errs[code].topic:'nat-vel', s=1+Math.floor(r()*1e6); if(!T.make(top,s)) throw new Error('короткая задача'); if(FD.topics().includes(top)) FD.show(top,s); } }
    catch(e){ if(R.broken.length<10) R.broken.push((dz+' '+n+' '+t+': '+(e&&e.message||e)).slice(0,120)); } }
  return R; }
const dayOf=t=>new Date(t).toISOString().slice(0,10);
async function night(o){ const day=dayOf(o.now), body=Object.assign(run({seed:parseInt(day.replace(/-/g,''),10), n:o.n||1500}),{at:o.now});
  await o.store.put('ag_cfg',{id:'fpq|last', body}); await o.store.put('ag_ix',{h:'fpq', r:day, body:{sheets:body.sheets, good:body.good, bad:body.bad, broken:body.broken.length}}); return body; }
const pct=(a,b)=>b?Math.round(100*a/b):null;
function brief(row){ const b=row&&row.body; if(!b||!b.good) return null; const one=x=>({ok:pct(x.good.ok,x.good.n), hit:pct(x.bad.hit,x.bad.n), wrong:pct(x.bad.wrong,x.bad.n)}); return Object.assign({at:b.at, sheets:b.sheets, broken:b.broken.length, by:Object.fromEntries(Object.entries(b.by||{}).map(([k,x])=>[k,one(x)]))},one(b)); }
const text=b=>'Тайный покупатель: листов '+b.sheets+', верный принят '+pct(b.good.ok,b.good.n)+' %, ошибка названа '+pct(b.bad.hit,b.bad.n)+' %, чужая '+pct(b.bad.wrong,b.bad.n)+' %, сломалось '+b.broken.length+'.';
module.exports={run,night,brief,text,DZ};
