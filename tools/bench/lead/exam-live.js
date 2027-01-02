#!/usr/bin/env node
/* Слепой экзамен второго проверяющего (lead.refer): PROXYAPI_KEY=… node tools/bench/lead/exam-live.js exam.json --max-rub=15 — ПЛАТНО, только с разрешения владельца. Печатает только числа. */
'use strict';
const path=require('path'), R=path.join(__dirname,'../../../server/lib/'), LD=require(R+'agent/ask/lead'), MD=require(R+'agent/ask/live/mind'), S=require(R+'agent/sites'), FR=require(R+'agent/runtime/foreign'), GATE=require(R+'llm-gate');
const E=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8')), max=Math.min(40,+(/--max-rub=(\d+)/.exec(process.argv.join(' '))||[])[1]||10), key=process.env.PROXYAPI_KEY||''; if(!key){ console.error('нет PROXYAPI_KEY'); process.exit(1); }
const call=FR.create(FR.cfgOf({AGENT_FOREIGN:'1',PROXYAPI_KEY:key}),{http:GATE.http((...a)=>fetch(...a))}); let rub=0, err=0, i=0; const K={}, ms=[];
async function work(){ while(i<E.length&&rub<max){ const e=E[i++], B=MD.brief(S.taskOf({id:e.task}),e.k,{rung:2,text:e.student}), t=Date.now(); let z=null; try{ const r=await GATE.within(true,()=>call(LD.refer(B,{text:e.student},e.text),undefined,{max:700,timeout:20000,cache:true})); rub+=r.rub||0; z=LD.verdict2(r.content); }catch(x){ }
    ms.push(Date.now()-t); if(!z||typeof z.ok!=='boolean'){ err++; continue; } const k=K[e.kind]||(K[e.kind]={лжи:0,поймано:0,верных:0,зря:0}); if(e.truth){ k.верных++; if(!z.ok) k.зря++; } else { k.лжи++; if(!z.ok) k.поймано++; } } }
Promise.all(Array.from({length:8},work)).then(()=>{ const s=Object.values(K).reduce((a,k)=>{ for(const x in k) a[x]=(a[x]||0)+k[x]; return a; },{}); ms.sort((a,b)=>a-b); console.table(K); console.log('ложь поймана',s.поймано+'/'+s.лжи,'| верные отклонены',s.зря+'/'+s.верных,'| без ответа',err,'| медиана',ms[ms.length>>1],'мс | ₽',rub.toFixed(2)); });
