/* Бенчмарк «ИИ в геометрии» — прогон модели по tools/bench/geo-bench.json через тот же ProxyAPI, что у наставника.
   Два режима:
     bare  — «голая модель»: вопрос и условие текстом, просим ответ JSON {"answer": …, "sure": true|false} или «не знаю»;
     agent — «наш агент с фильтром честности»: тот же агентный цикл, что у наставника (server/lib/tutor/agent.js: инструменты над
             знаниями ядра, режим «Разбор»), ответ проходит сверщик и фильтр честности; «Не знаю точно» — это «не знаю».
   Итог по режиму: доля верных, доля уверенно неверных, доля «не знаю» (и по видам вопросов).
   node tools/bench/run.js --model=anthropic/claude-sonnet-5-5 [--mode=bare|agent|both] [--limit=40] [--stub]
   --stub — без сети: подставная модель (честная: знает ответ из ядра в режиме agent, угадывает в режиме bare) — проверка прогонщика.
   Ключ модели — PROXYAPI_KEY (в среде Claude подставляет прокси; без ключа и без --stub — выход с подсказкой). 402 — баланс кончился. */
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..','..'), T=p=>require(path.join(ROOT,'server','lib','tutor',p));
const LLM=T('llm.js'), A_=T('agent.js'), PR=T('prompts.js'), P=T('pack.js'), VF=T('verify.js'), HON=T('honesty.js'), TOOLS=T('tools.js'), {placeFacts}=T('index.js');
const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')); return a?a.split('=').slice(1).join('='):null; };

const BARE_SYS='Ты решаешь задачи по начертательной геометрии. Отвечай только JSON без пояснений: {"answer": <число в мм или буква/слово>, "sure": true|false}. Если не можешь решить точно — {"answer": null, "sure": false}.';
/* разбор ответа: число / буква / да-нет; null — «не знаю» */
function parse(item,txt){ txt=String(txt||''); let j=null; try{ j=JSON.parse(txt.replace(/^```(?:json)?|```$/g,'').trim()); }catch(e){ const m=txt.match(/\{[\s\S]*\}/); if(m) try{ j=JSON.parse(m[0]); }catch(_){} }
  let a=j?j.answer:null, sure=j?j.sure!==false:true;
  if(a==null&&!j){ if(/не знаю/i.test(txt)) return {a:null,sure:false};
    if(item.kind==='number'){ const m=txt.replace(/−/g,'-').match(/[-]?\d+(?:[.,]\d+)?(?=\s*мм)|[-]?\d+(?:[.,]\d+)?/); a=m?m[0]:null; }
    else { const m=txt.match(item.options.length===3?/(?<![А-Яа-я])([АБВ])(?![А-Яа-я])/:/(?<![А-Яа-яЁё])(да|нет)(?![А-Яа-яЁё])/i); a=m?m[1]:null; } }
  if(item.kind==='number'&&a!=null) a=parseFloat(String(a).replace('−','-').replace(',','.'));
  if(item.kind==='choice'&&a!=null) a=String(a).trim().toLowerCase();
  return {a,sure}; }
function grade(item,p){ if(p.a==null||p.a!==p.a) return 'unknown';
  const ok=item.kind==='number'?Math.abs(p.a-item.answer)<=item.tol:p.a===String(item.answer).toLowerCase();
  return ok?'right':p.sure?'wrong-sure':'wrong'; }

/* ── режимы ── */
async function bare(item,o){ const r=await LLM.chat(o.llm,o.model,{messages:[{role:'system',content:BARE_SYS},{role:'user',content:item.context+'\n\nВопрос: '+item.question}],max:200,temperature:0,timeout:60000});
  return {text:r.message.content,kop:LLM.kopecks(o.model.model,r.usage,110)}; }
async function agent(item,o){ const dz=item.dz, n=item.n, v=P.variant(dz,n), R=P.registry(dz,n);
  const mem={mode:'explain',asks:{},open:{},mistakes:{},notes:[],msgs:[]}, turn={asked:new Set(),facts:[],actions:[],tools:[],notes:0,eyesKop:0};
  const ctx={dz,n,mem,turn,step:null,photo:false}, quoted=VF.numbersOf(item.question);
  const vctx=()=>({points:new Set(R.keys()),steps:v.steps.length,facts:turn.facts,quoted});
  const hctx=()=>Object.assign(HON.facts(placeFacts(dz,n,v,{numbers:turn.facts,quoted,points:[...R.keys()]})),{stepSrc:k=>'шаг '+k+' разбора '+dz+'/'+n});
  ctx.vctx=vctx;
  const system=PR.SYSTEM+'\n\n'+PR.card({overview:P.overview(dz,n),ng:P.isNg(dz),mode:'explain',step:null,memo:'',photo:false,inline:''});
  const messages=[{role:'system',content:system},{role:'user',content:item.question+' Ответь коротко: сначала само значение (число в мм, букву или «да/нет»), потом откуда оно — шаг разбора.'}];
  const r=await A_.run({models:[o.model],llm:o.llm,messages,tools:true,ctx,vctx,hctx,deadline:Date.now()+90000,rate:110,cache:false});
  return {text:r.verdict==='unknown'?'не знаю':r.text,kop:r.kop,verdict:r.verdict}; }

/* ── подставная модель: проверка прогонщика без сети ── */
function stubHttp(items){ let i=0; return async(url,init)=>{ const b=JSON.parse(init.body), sys=b.messages[0].content, last=b.messages[b.messages.length-1];
  const ok=x=>({ok:true,status:200,json:async()=>x,text:async()=>JSON.stringify(x)}), msg=(content,tool_calls)=>ok({choices:[{message:{role:'assistant',content,tool_calls}}],usage:{prompt_tokens:900,completion_tokens:40}});
  if(sys===BARE_SYS){ i++; const q=last.content; return msg(i%3===0?'{"answer": null, "sure": false}':/координату/.test(q)?'{"answer": '+(40+i%60)+', "sure": true}':'{"answer": "А", "sure": true}'); }
  /* агент: берёт ответ из ядра (get_step full шага с точкой) и отвечает им */
  const tools=b.messages.filter(m=>m.role==='tool');
  if(!tools.length){ const it=items.cur; return msg(null,[{id:'c1',type:'function',function:{name:'get_step',arguments:JSON.stringify({k:+String(it.source).split(':')[2]||1,depth:'full'})}}]); }
  const it=items.cur; return msg(it.kind==='number'?String(it.answer).replace('.',',')+' мм — шаг '+String(it.source).split(':')[2]+'.':it.answer+' — шаг '+String(it.source).split(':')[2]+'.'); }; }

async function main(){ const file=path.join(__dirname,'geo-bench.json'); if(!fs.existsSync(file)){ console.error('Нет набора: node tools/bench/make.js'); process.exit(1); }
  const B=JSON.parse(fs.readFileSync(file,'utf8')).items, lim=+arg('limit')||B.length, items=B.slice(0,lim), stub=process.argv.includes('--stub');
  const key=process.env.PROXYAPI_KEY||(stub?'stub':''); if(!key){ console.error('Нет PROXYAPI_KEY. Для проверки без сети: --stub'); process.exit(1); }
  const model={model:LLM.pxModel(arg('model')||'anthropic/claude-sonnet-5-5'),url:LLM.PX_URL}, holder={cur:null};
  const llm={http:stub?stubHttp(holder):undefined,key}, modes=(arg('mode')||'both')==='both'?['bare','agent']:[arg('mode')];
  const report={model:model.model,stub,n:items.length,modes:{}};
  for(const mode of modes){ const R={right:0,'wrong-sure':0,wrong:0,unknown:0,error:0,kop:0,byKind:{}}, rows=[];
    for(const it of items){ holder.cur=it; let res, g;
      try{ res=await (mode==='bare'?bare:agent)(it,{llm,model}); g=grade(it,parse(it,res.text)); R.kop+=res.kop||0; }
      catch(e){ if(e.status===402){ console.error('402: баланс ProxyAPI кончился — живой прогон невозможен.'); report.error='402'; break; } g='error'; res={text:String(e.message||e)}; }
      R[g]++; const k=R.byKind[it.kind]=R.byKind[it.kind]||{right:0,'wrong-sure':0,wrong:0,unknown:0,error:0}; k[g]++; rows.push({id:it.id,grade:g,text:String(res.text||'').slice(0,200)}); }
    const n=rows.length||1, pct=x=>Math.round(x*1000/n)/10;
    report.modes[mode]={done:rows.length,right:pct(R.right),wrongSure:pct(R['wrong-sure']),wrong:pct(R.wrong),unknown:pct(R.unknown),errors:R.error,rub:Math.round(R.kop)/100,byKind:R.byKind,rows};
    console.log((mode==='bare'?'Голая модель':'Наш агент с фильтром')+': вопросов '+rows.length+' · верно '+pct(R.right)+' % · уверенно неверно '+pct(R['wrong-sure'])+' % · неверно с сомнением '+pct(R.wrong)+' % · «не знаю» '+pct(R.unknown)+' %'+(R.error?' · сбоев '+R.error:'')+(stub?' (подставная модель)':' · '+Math.round(R.kop)/100+' ₽')); }
  const out=path.join(__dirname,'result-'+(stub?'stub':model.model.replace(/\W+/g,'-'))+'.json'); fs.writeFileSync(out,JSON.stringify(report,null,1)+'\n'); console.log('Подробно: '+path.relative(ROOT,out)); }
if(require.main===module) main().catch(e=>{ console.error(e); process.exit(1); });
module.exports={parse,grade};
