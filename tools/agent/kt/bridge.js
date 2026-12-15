/* Мост Python → ученик server/lib/agent/learner. Протокол: строка JSON на stdin
   {params:{…}|null, seqs:[[{ref,kc:[..],t,ok,assist}…]…]} → строка JSON {p:[[…]…]} — p ДО события (только по прошлому).
   Прод-код не меняется: используется чистая функция step/pStep модели как есть. */
'use strict';
const path=require('path');
const M=require(path.join(__dirname,'../../../server/lib/agent/learner/model.js'));
const EV=require(path.join(__dirname,'../../../server/lib/agent/learner/events.js'));
const DAY=M.DAY;
function run(params,seqs){
  const P=M.params(params||null), G={};
  return seqs.map(seq=>{ const S=M.blank(P), out=[];
    for(const x of seq){
      const e={sid:'s',ref:x.ref,kc:x.kc,kind:'attempt',ok:x.ok,assist:x.assist|0,t:x.t,prov:'kernel',check_id:'c'};
      let p=M.pStep(S,e.ref,e.kc,e.t/DAY,P,G,0);
      out.push(Number.isFinite(p)?p:0.5);
      M.step(S,e,P,G);
    } return out; });
}
/* протокол: {cmd:'load',id,seqs} запоминает выборку; {cmd:'p',id,params} → p; {cmd:'ll',id,params} → средний log-loss (для подбора) */
const DS={};
if(require.main===module){
  require('readline').createInterface({input:process.stdin}).on('line',l=>{
    if(!l.trim()) return;
    try{ const q=JSON.parse(l); let r;
      if(q.cmd==='load'){ DS[q.id]=q.seqs; r={ok:1}; }
      else if(q.cmd==='ll'){ const P=run(q.params,DS[q.id]); let s=0,n=0;
        P.forEach((a,i)=>a.forEach((p,j)=>{ const y=DS[q.id][i][j].ok; p=Math.min(1-1e-6,Math.max(1e-6,p)); s-=y?Math.log(p):Math.log(1-p); n++; })); r={ll:s/Math.max(1,n),n}; }
      else r={p:run(q.params,q.seqs||DS[q.id])};
      process.stdout.write(JSON.stringify(r)+'\n'); }
    catch(e){ process.stdout.write(JSON.stringify({err:String(e&&e.message||e)})+'\n'); }
  });
}
module.exports={run};
