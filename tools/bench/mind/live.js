#!/usr/bin/env node
/* Живой замер слоя ask/live/mind.js: настоящий обработчик кабинета, боевые флаги + AGENT_MIND, модели Яндекса.
     node tools/bench/mind/live.js --model=qwen3.6-35b-a3b --max-rub=20 [--fake] [--set=open|blind|both] [--json=ФАЙЛ]
   open  — tests/second/questions-open.json: тексты и ответы пишутся в файл, их можно читать и чинить по ним;
   blind — независимый экзамен tools/bench/live-style (в main его нет, прогон кладёт папку рядом сам): печатаются ТОЛЬКО числа.
   Потолок ₽ — общий на прогон: дальше модель не вызывается, отвечают правила (это видно в сводке). Цены — оценка из runtime/models.js. */
'use strict';
const fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'../../..'), arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')||x==='--'+k); return a?(a.includes('=')?a.slice(k.length+3):'1'):''; };
const model=arg('model')||'qwen3.6-35b-a3b', maxRub=+arg('max-rub')||10, fake=!!arg('fake'), set=arg('set')||'both';
const PF=require(path.join(ROOT,'tools/agent/preflight')), rel=PF.releaseEnv; PF.releaseEnv=(...a)=>Object.assign({},rel(...a),{AGENT_MIND:model==='off'?'0':model});
const H=require(path.join(ROOT,'server/test/helpers')), M=require(path.join(ROOT,'server/lib/agent/runtime/models')), real=H.club, S={rub:0,n:0,err:{},stop:0,ms:[]};
if(!fake&&!(process.env.AGENT_TOKEN&&process.env.AGENT_FOLDER)){ console.error('нет AGENT_TOKEN / AGENT_FOLDER'); process.exit(2); }
const Y=fake?null:M.yandex(process.env);
const wrap=name=>{ const f=fake?async m=>({content:'{"kind":"answer","text":"Это проверочный ответ подставной модели, он ничего не значит."}', usage:{prompt_tokens:JSON.stringify(m).length/3,completion_tokens:80}, rub:M.rub(name,{prompt_tokens:JSON.stringify(m).length/3,completion_tokens:80}), ms:1}):Y.mk(name);
  return async(m,t,q)=>{ if(S.rub>=maxRub){ S.stop++; throw new Error('потолок ₽'); } S.n++; const t0=Date.now(); try{ const r=await f(m,t,q); S.rub+=+r.rub||0; S.ms.push(Date.now()-t0); return r; }catch(e){ const k=String(e.message).slice(0,80); S.err[k]=(S.err[k]||0)+1; throw e; } }; };
H.club=o=>real(Object.assign({},o,{agentModels:{reader:wrap(M.DEF.reader), planner:wrap(M.DEF.planner), mk:wrap}}));
const X=require(path.join(ROOT,'tools/bench/live-style/run.js')), J=require(path.join(ROOT,'tools/bench/live-style/judge.js')), A=require(path.join(ROOT,'server/lib/agent/ask/live/mind'));
const MI={say:0, ok:0, why:{}, kind:{}}, c0=A.create; A.create=o=>{ const z=c0(o); return Object.assign({},z,{say:async a=>{ const r=await z.say(a); MI.say++; if(r.ok){ MI.ok++; MI.kind[r.kind]=(MI.kind[r.kind]||0)+1; } else { const w=String(r.why).split(':')[0]; MI.why[w]=(MI.why[w]||0)+1; } last={ok:r.ok,kind:r.kind,why:r.why,text:r.text,draft:a.draft,raw:r.raw}; return r; }}); }; let last=null;
const reset=()=>{ MI.say=MI.ok=0; MI.why={}; MI.kind={}; };
(async()=>{ const out={model}; const p=(q)=>{ const s=S.ms.slice().sort((a,b)=>a-b); return s.length?s[Math.min(s.length-1,Math.floor(s.length*q))]:0; };
  if(set!=='open'){ const r=await X.run({}); console.log('СЛЕПОЙ '+model); console.log(X.text?X.text(r.summary):Object.entries(r.summary.out).map(([k,v])=>k+' '+v.n+' = '+(v.p*100).toFixed(1)+' %').join('\n')); Object.entries(r.summary.cat).forEach(([k,v])=>console.log('  '+k,JSON.stringify(v))); console.log('модель ответила',MI.ok,'из',MI.say,'виды',JSON.stringify(MI.kind),'отсеяно',JSON.stringify(MI.why)); reset(); }
  if(set!=='blind'){ const Q=require(path.join(ROOT,'tests/second/questions-open.json')), J0=J.judge; J.judge=it=>({outcome:'correct',type:'',intentOk:true,id:it.id,cat:'step',topic:'x',task:it.task});
    const items=Q.map(q=>{ const id=q.task.rk3||('d'+q.task.dz+'v'+q.task.v), task={id,seed:4211}, n=J.snap(task).steps.length; return {id:q.id,task,k:Math.max(0,Math.min(n-1,q.task.step-1)),turns:q.turns,cat:'step',ok:['why'],want:[],q}; });
    const rows=[], N=+arg('n')||1e9, from=+arg('from')||0; for(const it of items){ if(MI.say>=N+from) break;  last=null; const r=await X.run({items:[it]}); rows.push({id:it.id,kind:it.q.kind,task:it.task.id+':'+it.k,turns:it.turns,a:r.log[0].R.map(x=>x.text),right:it.q.right,wrong:it.q.wrong,mind:last}); } J.judge=J0;
    out.open=rows; console.log('ОТКРЫТЫЙ '+model+': модель ответила',MI.ok,'из',MI.say,'виды',JSON.stringify(MI.kind),'отсеяно',JSON.stringify(MI.why)); if(arg('show')) rows.filter(x=>x.mind).forEach(x=>{ const m=x.mind; console.log('@@ '+x.id+' '+x.task+' | '+x.turns.join(' / ')+' | '+(m.ok?m.kind+': '+m.text:'ОТСЕЯНО '+m.why+' :: '+(m.raw||''))); }); if(arg('json')) fs.writeFileSync(arg('json'),JSON.stringify(out)); }
  console.log('вызовов',S.n,'₽ (оценка)',S.rub.toFixed(2),'не вызвано из-за потолка',S.stop,'мс p50',p(0.5),'p95',p(0.95),'ошибки',JSON.stringify(S.err)); process.exit(0); })().catch(e=>{ console.error(e.stack.slice(0,900)); process.exit(1); });
