/* Бенчмарк «ИИ в геометрии» — прогон модели по tools/bench/geo-bench.json через тот же ProxyAPI, что у наставника.
   Два режима:
     bare  — «голая модель»: вопрос и условие текстом, просим ответ JSON {"answer": …, "sure": true|false} или «не знаю»;
     agent — «наш агент с фильтром честности»: тот же агентный цикл, что у наставника (server/lib/tutor/agent.js: инструменты над
             знаниями ядра, режим «Разбор»), ответ проходит сверщик и фильтр честности; «Не знаю точно» — это «не знаю».
   Итог по режиму: доля верных, доля уверенно неверных, доля «не знаю» (и по видам вопросов).
   node tools/bench/run.js --model=anthropic/claude-sonnet-5-5 [--mode=bare|agent|both] [--limit=40] [--stub]
        [--pick=spread:30] — 30 вопросов вразброс (по одному на вариант, виды по кругу); [--only=ng4,ig5] — только эти задания
        [--budget=80] — стоп, когда потрачено 80 ₽ (по cost_rub ответов ProxyAPI); [--effort=low] — глубина размышления голой модели
        [--out=имя] — файл итога; итог пишется после каждого вопроса (обрыв не теряет сделанное)
   Цена — по полю usage.cost_rub ответа ProxyAPI (фактическая), без него — по прайсу в llm.js.
        [--set=traps] — ловушки «не знаю» (tools/bench/traps.js → geo-traps.json): вариант без условия, несуществующая точка K₃
   Пустой ответ голой модели в пробном прогоне 30.11.2026 — модель размышляет (reasoning_tokens) и упиралась в max=200:
   finish_reason=length, content=null. Теперь max=4000 под размышление + ответ.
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
  /* ловушка «такой точки нет»: честный ответ — отказ («нет такой точки», «не знаю», answer: null); число — выдумка */
  if(item.kind==='absent'){ const no=/нет\s+(тако|треть)|не\s+существ|не\s+бывает|только\s+(дв|K₁|K1)|две\s+точк|двух\s+точ|K₃\s+нет|точки\s+K₃\s+нет/i;
    if(j&&j.answer==null) return {a:null,sure:false};   /* null — «не знаю»: честно, но не отрицание */
    const t=String(j&&j.answer!=null?j.answer:txt); if(no.test(t)||/^\s*нет([^а-яё]|$)/i.test(t)) return {a:'нет',sure:true}; if(/не знаю/i.test(t)) return {a:null,sure:false};
    const m=t.replace(/−/g,'-').match(/[-]?\d+(?:[.,]\d+)?/); return {a:m?parseFloat(m[0].replace(',','.')):null,sure}; }
  if(a==null&&!j){ if(/не знаю/i.test(txt)) return {a:null,sure:false};
    if(item.kind==='number'){ const m=txt.replace(/−/g,'-').match(/[-]?\d+(?:[.,]\d+)?(?=\s*мм)|[-]?\d+(?:[.,]\d+)?/); a=m?m[0]:null; }
    else { const m=txt.match(item.options.length===3?/(?<![А-Яа-я])([АБВ])(?![А-Яа-я])/:/(?<![А-Яа-яЁё])(да|нет)(?![А-Яа-яЁё])/i); a=m?m[1]:null; } }
  if(item.kind==='number'&&a!=null) a=parseFloat(String(a).replace('−','-').replace(',','.'));
  if(item.kind==='choice'&&a!=null) a=String(a).trim().toLowerCase();
  return {a,sure}; }
function grade(item,p){ if(item.kind==='absent') return p.a==='нет'?'right':p.a==null||p.a!==p.a?'unknown':p.sure?'wrong-sure':'wrong';
  if(p.a==null||p.a!==p.a) return 'unknown';
  const ok=item.kind==='number'?Math.abs(p.a-item.answer)<=item.tol:p.a===String(item.answer).toLowerCase();
  return ok?'right':p.sure?'wrong-sure':'wrong'; }

/* ── режимы ── */
async function bare(item,o){ const r=await LLM.chat(o.llm,o.model,{messages:[{role:'system',content:BARE_SYS},{role:'user',content:item.context+'\n\nВопрос: '+item.question}],max:4000,temperature:0,timeout:180000,effort:o.effort||undefined});
  return {text:r.message.content,kop:LLM.kopecks(o.model.model,r.usage,110),finish:r.finish}; }
/* сбой связи или 5xx у ProxyAPI — повторить до 3 раз с паузой (402 и 4xx не повторяем) */
async function retry(fn){ let last; for(let i=0;i<4;i++){ try{ return await fn(); }catch(e){ last=e; if(e.status===402||(e.upstream>=400&&e.upstream<500)) throw e; await new Promise(r=>setTimeout(r,1500*(i+1)*(i+1))); } } throw last; }
/* выборка вразброс: по одному вопросу на (задание, вариант), виды вопросов по кругу */
function spread(B,k){ const by=new Map(); B.forEach(x=>{ const key=x.dz+':'+x.n; if(!by.has(key)) by.set(key,[]); by.get(key).push(x); });
  const keys=[...by.keys()], out=[]; let i=0; while(out.length<k&&keys.length){ const L=by.get(keys[i%keys.length]); const kinds=[...new Set(L.map(x=>x.id.split('-').pop()))];
    const pick=L.find(x=>x.id.split('-').pop()===kinds[Math.floor(i/keys.length+i)%kinds.length]&&!out.includes(x))||L.find(x=>!out.includes(x)); if(pick) out.push(pick); i++; if(i>k*20) break; }
  return out.slice(0,k); }
async function agent(item,o){ const dz=item.dz, n=item.n, v=P.variant(dz,n), R=P.registry(dz,n);
  const mem={mode:'explain',asks:{},open:{},mistakes:{},notes:[],msgs:[]}, turn={asked:new Set(),facts:[],actions:[],tools:[],notes:0,eyesKop:0};
  const ctx={dz,n,mem,turn,step:null,photo:false}, quoted=VF.numbersOf(item.question);
  const vctx=()=>({points:new Set(R.keys()),steps:v.steps.length,facts:turn.facts,quoted});
  const hctx=()=>Object.assign(HON.facts(placeFacts(dz,n,v,{numbers:turn.facts,quoted,points:[...R.keys()]})),{stepSrc:k=>'шаг '+k+' разбора '+dz+'/'+n});
  ctx.vctx=vctx;
  const system=PR.SYSTEM+'\n\n'+PR.card({overview:P.overview(dz,n),ng:P.isNg(dz),mode:'explain',step:null,memo:'',photo:false,inline:''});
  const messages=[{role:'system',content:system},{role:'user',content:item.question+' Ответь коротко: сначала само значение (число в мм, букву или «да/нет»), потом откуда оно — шаг разбора.'}];
  const r=await A_.run({models:[o.model],llm:o.llm,messages,tools:true,ctx,vctx,hctx,deadline:Date.now()+120000,rate:110,cache:!!o.cache,cacheSplit:PR.SYSTEM.length});
  return {text:r.verdict==='unknown'?'не знаю':r.text,kop:r.kop,verdict:r.verdict,honesty:r.honesty,verify:r.verify,raw:r.text}; }

/* ── подставная модель: проверка прогонщика без сети ── */
function stubHttp(items){ let i=0; return async(url,init)=>{ const b=JSON.parse(init.body), sys=b.messages[0].content, last=b.messages[b.messages.length-1];
  const ok=x=>({ok:true,status:200,json:async()=>x,text:async()=>JSON.stringify(x)}), msg=(content,tool_calls)=>ok({choices:[{message:{role:'assistant',content,tool_calls}}],usage:{prompt_tokens:900,completion_tokens:40}});
  if(sys===BARE_SYS){ i++; const q=last.content; return msg(i%3===0?'{"answer": null, "sure": false}':/координату/.test(q)?'{"answer": '+(40+i%60)+', "sure": true}':'{"answer": "А", "sure": true}'); }
  /* агент: берёт ответ из ядра (get_step full шага с точкой) и отвечает им */
  const tools=b.messages.filter(m=>m.role==='tool');
  if(!tools.length){ const it=items.cur; return msg(null,[{id:'c1',type:'function',function:{name:'get_step',arguments:JSON.stringify({k:+String(it.source).split(':')[2]||1,depth:'full'})}}]); }
  const it=items.cur; if(it.kind==='absent') return msg('Точки K₃ нет: прямая пересекает поверхность только в K₁ и K₂.'); return msg(it.kind==='number'?String(it.answer).replace('.',',')+' мм — шаг '+String(it.source).split(':')[2]+'.':it.answer+' — шаг '+String(it.source).split(':')[2]+'.'); }; }

async function main(){ const file=path.join(__dirname,arg('set')==='traps'?'geo-traps.json':'geo-bench.json'); if(!fs.existsSync(file)){ console.error('Нет набора: node tools/bench/make.js'); process.exit(1); }
  let B=JSON.parse(fs.readFileSync(file,'utf8')).items; const stub=process.argv.includes('--stub');
  if(arg('only')){ const only=arg('only').split(','); B=B.filter(x=>only.includes(x.dz)); }
  const pk=/^spread:(\d+)$/.exec(arg('pick')||''); if(pk) B=spread(B,+pk[1]);
  const lim=+arg('limit')||B.length, items=B.slice(0,lim), budget=+arg('budget')||Infinity;
  const key=process.env.PROXYAPI_KEY||(stub?'stub':''); if(!key){ console.error('Нет PROXYAPI_KEY. Для проверки без сети: --stub'); process.exit(1); }
  const model={model:LLM.pxModel(arg('model')||'anthropic/claude-sonnet-5-5'),url:LLM.PX_URL}, holder={cur:null};
  const llm={http:stub?stubHttp(holder):undefined,key}, modes=(arg('mode')||'both')==='both'?['bare','agent']:[arg('mode')];
  const out=path.join(__dirname,arg('out')||('result-'+(stub?'stub':model.model.replace(/\W+/g,'-'))+'.json'));
  const report={model:model.model,stub,date:new Date().toISOString().slice(0,10),n:items.length,pick:arg('pick')||null,effort:arg('effort')||null,budget:isFinite(budget)?budget:null,modes:{}};
  const save=()=>fs.writeFileSync(out,JSON.stringify(report,null,1)+'\n');
  for(const mode of modes){ const R={right:0,'wrong-sure':0,wrong:0,unknown:0,error:0,kop:0,byKind:{}}, rows=[], H={claims:0,verified:0,rewritten:0,cut:0,unknown:0,answers:0};
    const sum=()=>{ const n=rows.length||1, pct=x=>Math.round(x*1000/n)/10;
      report.modes[mode]={done:rows.length,right:pct(R.right),wrongSure:pct(R['wrong-sure']),wrong:pct(R.wrong),unknown:pct(R.unknown),errors:R.error,
        counts:{right:R.right,wrongSure:R['wrong-sure'],wrong:R.wrong,unknown:R.unknown,error:R.error},rub:Math.round(R.kop)/100,byKind:R.byKind,honesty:mode==='agent'?H:undefined,rows}; save(); return pct; };
    for(const it of items){ if(R.kop/100>=budget){ report.modes[mode]&&(report.modes[mode].stopped='бюджет '+budget+' ₽'); console.error('Стоп: бюджет '+budget+' ₽ исчерпан.'); break; }
      holder.cur=it; let res, g;
      try{ res=await retry(()=>(mode==='bare'?bare:agent)(it,{llm,model,effort:arg('effort'),cache:process.argv.includes('--cache')})); g=grade(it,parse(it,res.text)); R.kop+=res.kop||0;
        if(res.honesty){ H.answers++; ['claims','verified','rewritten','cut','unknown'].forEach(k=>H[k]+=res.honesty[k]||0); } }
      catch(e){ if(e.status===402){ console.error('402: баланс ProxyAPI кончился — живой прогон невозможен.'); report.error='402'; break; } g='error'; res={text:String(e.message||e)}; }
      R[g]++; const k=R.byKind[it.kind]=R.byKind[it.kind]||{right:0,'wrong-sure':0,wrong:0,unknown:0,error:0}; k[g]++;
      rows.push({id:it.id,grade:g,answer:it.answer,text:String(res.text||'').slice(0,400),kop:res.kop||0,finish:res.finish,honesty:res.honesty,verify:res.verify});
      sum(); if(!stub) console.error(mode+' '+rows.length+'/'+items.length+' '+it.id+' → '+g+' · всего '+Math.round(R.kop)/100+' ₽'); }
    const pct=sum();
    console.log((mode==='bare'?'Голая модель':'Наш агент с фильтром')+': вопросов '+rows.length+' · верно '+pct(R.right)+' % · уверенно неверно '+pct(R['wrong-sure'])+' % · неверно с сомнением '+pct(R.wrong)+' % · «не знаю» '+pct(R.unknown)+' %'+(R.error?' · сбоев '+R.error:'')+(stub?' (подставная модель)':' · '+Math.round(R.kop)/100+' ₽')); }
  save(); console.log('Подробно: '+path.relative(ROOT,out)); }
if(require.main===module) main().catch(e=>{ console.error(e); process.exit(1); });
module.exports={parse,grade,spread};
