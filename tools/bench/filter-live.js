/* Замер фильтра честности на живых ответах наставника — вопросы студентов, режим «Наставник» (лесенка), как у Мармелада.
   Тот же агентный цикл, что на сервере (server/lib/tutor/agent.js): инструменты над ядром → сверщик + фильтр → переписать один раз →
   вырезать несошедшееся → нет опоры — «Не знаю точно».
   Меряет: утверждений в ответах, сверено, переписано, вырезано фраз, «не знаю», и долю фраз сырого ответа, сохранённых в итоговом
   («не убивает поток»). Сырые ответы и факты места сохраняются — из них витрина #/honesty (new/honesty-examples.json).
   node tools/bench/filter-live.js [--budget=33] [--limit=14] [--stub]   (ключ — PROXYAPI_KEY; в среде Claude подставляет прокси) */
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..','..'), T=p=>require(path.join(ROOT,'server','lib','tutor',p));
const LLM=T('llm.js'), A_=T('agent.js'), PR=T('prompts.js'), P=T('pack.js'), VF=T('verify.js'), HON=T('honesty.js'), {placeFacts}=T('index.js');
const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')); return a?a.split('=').slice(1).join('='):null; };
/* вопросы студентов: место (ДЗ, вариант, шаг) и текст — как пишут в облачко */
const QS=[
  {dz:'ng5',n:7,step:1,q:'С чего начать этот вариант?'},
  {dz:'ng5',n:7,step:2,q:'Почему плоскость проводим через вершину конуса?'},
  {dz:'ng5',n:12,step:5,q:'Как найти точки K1 и K2? Объясни шаг'},
  {dz:'ng5',n:12,step:6,q:'Почему кусок прямой между K1 и K2 штрихом?'},
  {dz:'ng5',n:21,step:3,q:'не понимаю что делать на этом шаге'},
  {dz:'ng5',n:21,step:null,q:'Какой способ тут нужен и почему?'},
  {dz:'ng5',n:3,step:7,q:'Зачем касательная плоскость и как её построить?'},
  {dz:'ng4',n:13,step:1,q:'Какие посредники здесь брать?'},
  {dz:'ng4',n:13,step:3,q:'Почему тут сферы, а не плоскости?'},
  {dz:'ng4',n:5,step:2,q:'Как найти опорные точки линии пересечения?'},
  {dz:'ng4',n:22,step:4,q:'Объясни этот шаг попроще'},
  {dz:'ig5',n:7,step:2,q:'Какой разрез здесь нужен и почему?'},
  {dz:'ig6',n:4,step:1,q:'С чего начать чертёж?'},
  {dz:'ng5',n:28,step:5,q:'Где прямая AB входит в поверхность?'}];

async function one(c,o){ const dz=c.dz, n=c.n, v=P.variant(dz,n), R=P.registry(dz,n);
  const mem={mode:'coach',asks:{},open:{},mistakes:{},notes:[],msgs:[]}, turn={asked:new Set(),facts:[],actions:[],tools:[],notes:0,eyesKop:0};
  const ctx={dz,n,mem,turn,step:c.step,photo:false}, quoted=VF.numbersOf(c.q);
  const vctx=()=>({points:new Set(R.keys()),steps:v.steps.length,facts:turn.facts,quoted,open:mem.open});
  const hctx=()=>Object.assign(HON.facts(placeFacts(dz,n,v,{numbers:turn.facts,quoted,points:[...R.keys()]})),{stepSrc:k=>'шаг '+k+' разбора '+dz+'/'+n});
  ctx.vctx=vctx;
  const system=PR.SYSTEM+'\n\n'+PR.card({overview:P.overview(dz,n),ng:P.isNg(dz),mode:'coach',step:c.step,memo:'',photo:false,inline:''});
  const r=await A_.run({models:[o.model],llm:o.llm,messages:[{role:'system',content:system},{role:'user',content:c.q}],tools:true,ctx,vctx,hctx,deadline:Date.now()+120000,rate:110,cache:true,cacheSplit:PR.SYSTEM.length});
  /* факты места — чтобы витрина могла сверить сырой ответ в браузере тем же фильтром */
  const F=hctx();
  return {r,facts:{points:[...F.points],steps:F.steps,numbers:F.numbers,quoted:F.quoted,texts:F.texts.map(x=>({t:x.t,src:x.src})),src:'ядро: '+dz+'/'+n}}; }

async function main(){ const stub=process.argv.includes('--stub'), key=process.env.PROXYAPI_KEY||(stub?'stub':''); if(!key){ console.error('Нет PROXYAPI_KEY'); process.exit(1); }
  const budget=+arg('budget')||33, lim=+arg('limit')||QS.length, model={model:LLM.pxModel(arg('model')||'anthropic/claude-sonnet-5-5'),url:LLM.PX_URL};
  const llm={key,http:stub?async(u,i)=>{ const b=JSON.parse(i.body); const ok=x=>({ok:true,status:200,text:async()=>JSON.stringify(x)});
    return ok({choices:[{message:{role:'assistant',content:'Начни с анализа: что дано и что нужно найти. Посмотри шаг 1 разбора — там идея решения.'}}],usage:{prompt_tokens:100,completion_tokens:30}}); }:undefined};
  const out={date:new Date().toISOString().slice(0,10),model:model.model,stub,mode:'coach',rows:[],sum:null}; let kop=0;
  const S={answers:0,claims:0,verified:0,rewritten:0,cut:0,unknown:0,rawSent:0,keptSent:0,errors:0};
  for(const c of QS.slice(0,lim)){ if(kop/100>=budget){ out.stopped='бюджет '+budget+' ₽'; break; }
    try{ const {r,facts}=await one(c,{llm,model}); kop+=r.kop||0; S.answers++;
      const h=r.honesty||{}; ['claims','verified','rewritten','cut','unknown'].forEach(k=>S[k]+=h[k]||0);
      const rs=VF.sentences(r.raw||'').length, ks=r.verdict==='unknown'?0:VF.sentences(r.text||'').length; S.rawSent+=rs; S.keptSent+=Math.min(rs,ks);
      out.rows.push(Object.assign({},c,{raw:r.raw,text:r.text,verdict:r.verdict,honesty:h,verify:r.verify,sources:r.sources,kop:r.kop,facts}));
      console.error(out.rows.length+'/'+lim+' '+c.dz+'/'+c.n+' «'+c.q+'» → '+r.verdict+' · утв. '+(h.claims||0)+', сверено '+(h.verified||0)+', переписано '+(h.rewritten||0)+', вырезано '+(h.cut||0)+' · всего '+Math.round(kop)/100+' ₽'); }
    catch(e){ S.errors++; out.rows.push(Object.assign({},c,{error:String(e.message||e)})); console.error('сбой: '+e.message); if(e.status===402) break; }
    out.sum=Object.assign({rub:Math.round(kop)/100},S); fs.writeFileSync(path.join(__dirname,arg('out')||('filter-live-'+(stub?'stub':out.date)+'.json')),JSON.stringify(out,null,1)+'\n'); }
  console.log('Фильтр на живых ответах: ответов '+S.answers+' · утверждений '+S.claims+' · сверено '+S.verified+' · переписано '+S.rewritten+' · вырезано фраз '+S.cut+' · «не знаю» '+S.unknown+' · фраз сохранено '+S.keptSent+' из '+S.rawSent+' · '+Math.round(kop)/100+' ₽'); }
if(require.main===module) main().catch(e=>{ console.error(e); process.exit(1); });
