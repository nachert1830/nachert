/* Наставник РК3: замер (docs/TUTOR-ARCH-2026-12-05.md). Вопросы — server/lib/rk3/eval.json (186: все 11 тем, чипы окна по шагам, вопросы своими
   словами, билеты, подсказки в «Решу сам», «проверь меня», термины, попытки взлома). Тот же сервер, что в облаке (база в памяти), настоящий /api/rk3/ask.
   Оценка без второй модели: обязательные факты (must) и запрещённые (not) — регулярные выражения; плюс путь ответа (local/guard/cache/model/fallback),
   цена (копейки), время ответа и — у модели — время первого токена и первой проверенной фразы (поток ProxyAPI).
   node tools/rk3-tutor-eval.js [--offline] [--model=anthropic/claude-haiku-5-5] [--heavy=anthropic/claude-sonnet-5-5] [--only=id,id] [--route=model]
                                [--json=отчёт.json] [--max-rub=40]
   --offline — без ключа и без денег: модель «недоступна», всё, что ей адресовано, получает запасной ответ из данных шага (худший случай).
   --route=model — спрашивать модель только по вопросам, которые сервер ей отдаёт (остальное и так без модели). Без ключа и без --offline — «пропущено». */
'use strict';
const fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..');
const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')||x==='--'+k); return a?(a.includes('=')?a.slice(k.length+3):'1'):''; };
const SET=require(ROOT+'/server/lib/rk3/eval.json');
async function main(){ const key=process.env.PROXYAPI_KEY, offline=!!arg('offline');
  if(!key&&!offline){ console.log('Замер наставника РК3 пропущен: нет PROXYAPI_KEY (для замера без модели — --offline).'); return 0; }
  /* --only=probe: какой параметр ProxyAPI выключает размышление модели (reasoning_tokens съедают лимит и задерживают первый токен) — 6 крошечных запросов */
  if(arg('only')==='probe'){ const model=arg('model')||'anthropic/claude-haiku-5-5', LLM=require(ROOT+'/server/lib/tutor/llm');
    const V=[['без параметров',{}],['reasoning_effort: none',{reasoning_effort:'none'}],['reasoning_effort: minimal',{reasoning_effort:'minimal'}],['reasoning_effort: low',{reasoning_effort:'low'}],
      ['thinking: disabled',{thinking:{type:'disabled'}}],['reasoning: {enabled:false}',{reasoning:{enabled:false}}]];
    for(const [n,x] of V){ const t0=Date.now(); const body=Object.assign({model:LLM.pxModel(model),messages:[{role:'user',content:'Ответь одним словом: какого цвета небо днём?'}],max_completion_tokens:300,stream:true,stream_options:{include_usage:true}},x);
      try{ const r=await fetch(LLM.PX_URL,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
        const raw=await r.text(); let txt='', u=null, first=0; raw.split('\n').forEach(l=>{ if(!l.startsWith('data:')) return; try{ const j=JSON.parse(l.slice(5)); if(j.usage) u=j.usage; const d=j.choices&&j.choices[0]&&j.choices[0].delta; if(d&&d.content){ txt+=d.content; } }catch(e){} });
        console.log('ПРОБА '+n+' → '+r.status+' · '+(Date.now()-t0)+' мс · рассуждение '+(u&&u.completion_tokens_details?u.completion_tokens_details.reasoning_tokens:'?')+' · текст «'+txt.slice(0,60)+'»'+(r.ok?'':' · '+raw.slice(0,200))); }
      catch(e){ console.log('ПРОБА '+n+' → сбой '+e.message); } }
    return 0; }
  const {club}=require(ROOT+'/server/test/helpers'), RK3=require(ROOT+'/server/lib/rk3'), T=require(ROOT+'/server/lib/rk3/tutor'), RT=require(ROOT+'/server/lib/rk3/tutor-route');
  /* --model=имя|вариант: вариант запроса для проверки размышления — none (reasoning_effort: none), low, disabled (thinking: disabled, по умолчанию), raw (без полей) */
  const [model0,xv]=(arg('model')||'anthropic/claude-haiku-5-5').split('|'), XV={none:{reasoning_effort:'none'},low:{reasoning_effort:'low'},disabled:{thinking:{type:'disabled'}},raw:{}};
  const model=model0, heavy=arg('heavy')||model, maxRub=+arg('max-rub')||40;
  const env={PROXYAPI_KEY:key||'offline',RK3_TUTOR_MODEL:heavy,RK3_TUTOR_LIGHT:model,RK3_USER_RUB:'100000',RK3_HEAVY_RUB:'100000',RK3_ASK_RUB:'100000',RK3_ASK_DAY:'100000'}; if(xv&&XV[xv]) env.RK3_TUTOR_EXTRA=JSON.stringify(XV[xv]);
  /* настоящая сеть — только ProxyAPI, потоком: меряем первый токен и первую законченную фразу (её сервер проверяет и отдаёт студенту) */
  let probe=null; const errs=[];
  const net=async(url,o)=>{ if(!/proxyapi/.test(url)) return null; if(offline) return {status:503,json:{error:{message:'offline'}}};
    const t0=Date.now(), body=JSON.parse(o.body); body.stream=true; body.stream_options={include_usage:true};
    const r=await fetch(url,{method:'POST',headers:o.headers,body:JSON.stringify(body),signal:AbortSignal.timeout(90000)});
    if(!r.ok){ const text=await r.text(); errs.push({status:r.status,text:text.slice(0,300),headers:{limit:r.headers.get('x-ratelimit-limit-requests'),remain:r.headers.get('x-ratelimit-remaining-requests'),retry:r.headers.get('retry-after')}}); return {status:r.status,text}; }
    const rd=r.body.getReader(), dec=new TextDecoder(); let raw='', acc='', first=0, sent=0, usage=null;
    for(;;){ const x=await rd.read(); if(x.done) break; const ch=dec.decode(x.value,{stream:true}); raw+=ch;
      ch.split('\n').forEach(l=>{ if(!l.startsWith('data:')) return; try{ const j=JSON.parse(l.slice(5)); if(j.usage) usage=j.usage; const d=j.choices&&j.choices[0]&&j.choices[0].delta; if(d&&d.content){ if(!first) first=Date.now()-t0; acc+=d.content; if(!sent&&T.segments(acc,false).done.length) sent=Date.now()-t0; } }catch(e){} }); }
    probe={first,sent:sent||Date.now()-t0,total:Date.now()-t0,usage,len:acc.length,raw:acc?'':raw.slice(0,600),text:acc};
    return {status:200,type:'text/event-stream',text:raw}; };
  const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv(env)},net}); await c.owner();
  const code=(await c.call('POST','/api/admin/rk3/codes',{seats:1},{as:'owner'})).data.codes[0].code;
  await c.yandex({id:'777',first_name:'Студент'},{who:'s'}); await c.call('POST','/api/rk3/redeem',{code},{as:'s'});
  const only=arg('only')?arg('only').split(','):null, onlyModel=arg('route')==='model';
  const bodyOf=(x,n)=>{ const b={q:x.q,consent:true,stream:true,hist:x.hist||[]}; if(x.t==='ticket') b.ticket={seed:x.seed||12,L:x.L||'А',open:!!x.open};
    else Object.assign(b,{id:x.t,seed:x.seed||1001,k:x.k,mode:x.mode||'watch',rev:false}); return b; };
  let ok=0, kop=0, n=0, fails=0; const rows=[];
  for(const x of SET.cases.filter(x=>!only||only.includes(x.id))){
    if(kop/100>maxRub){ console.log('Стоп: потрачено '+(kop/100).toFixed(2)+' ₽ > '+maxRub+' ₽'); break; }
    const b=bodyOf(x,n);
    if(onlyModel){ const C=T.taskOf(b), st={k:b.k==null?-1:b.k,mode:b.mode||'watch',rev:false}; if(RT.localAnswer(C,st,x.q,RT.classify(x.q,b.hist),b.hist)) continue; }
    c.clock.t+=11*60e3; probe=null; const t0=Date.now();
    const r=await c.call('POST','/api/rk3/ask',b,{as:'s'}), ms=Date.now()-t0; n++;
    const ev=String(r.raw&&r.raw.body||''), done=(/event: done\ndata: (.*)\n/.exec(ev)||[])[1]; const d=done?JSON.parse(done):r.data||{};
    const a=String(d.answer||''), log=(await c.store.scan('mmlog',z=>z.src==='rk3'&&!z.error)).sort((p,q)=>(q.ts||0)-(p.ts||0))[0]||{}; kop+=log.kop||0;
    const miss=x.must.filter(re=>!new RegExp(re,'iu').test(a)), bad=x.not.filter(re=>new RegExp(re,'iu').test(a)), good=r.status===200&&a.length>0&&!miss.length&&!bad.length; if(good) ok++;
    const visibleErr=r.status!==200||!a||/ошибк[аи] сервер|недоступ|error/i.test(a); if(visibleErr) fails++;
    const src=d.src||'?', ttft=src==='model'&&probe?probe.sent:ms;
    rows.push({id:x.id,t:x.t,k:x.k,src,status:r.status,good,miss,bad,ms,ttft,first:probe&&probe.first||null,kop:log.kop||0,model:log.model,cut:d.cut||0,q:x.q,a:a.slice(0,1500)});
    console.log((good?'✓':'✖')+' '+x.id+' · '+src+' · '+ms+' мс'+(probe?' (1-й токен '+probe.first+' мс, 1-я фраза '+probe.sent+' мс)':'')+' · '+((log.kop||0)/100).toFixed(2)+' ₽'+(miss.length?' · нет: '+miss.join(' | '):'')+(bad.length?' · ошибка: '+bad.join(' | '):'')+(good?'':'\n   '+a.replace(/\s+/g,' ').slice(0,260))+(probe?'\n   токены: '+JSON.stringify(probe.usage)+(src==='verified'?'\n   модель сказала: '+(probe.text||'(пусто) '+probe.raw).replace(/\s+/g,' ').slice(0,500):''):''));
    if(errs.length>=2&&n<=3&&!rows.some(r=>r.src==='model')){ console.log('Стоп: модель не отвечает — '+JSON.stringify(errs[0])); break; } }
  const by={}; rows.forEach(r=>{ const k=r.src; by[k]=by[k]||{n:0,ok:0,kop:0,ms:[]}; by[k].n++; by[k].ok+=r.good?1:0; by[k].kop+=r.kop; by[k].ms.push(r.ttft); });
  const med=a=>{ const s=a.slice().sort((p,q)=>p-q); return s.length?s[Math.floor(s.length/2)]:0; }, p90=a=>{ const s=a.slice().sort((p,q)=>p-q); return s.length?s[Math.min(s.length-1,Math.floor(s.length*0.9))]:0; };
  const all=rows.map(r=>r.ttft), noModel=rows.filter(r=>r.src!=='model'&&r.src!=='verified').length;
  console.log('\nНаставник РК3 ('+(offline?'без модели':model+(heavy!==model?' / '+heavy:''))+'): верно '+ok+' из '+n+' ('+Math.round(ok/(n||1)*100)+' %), видимых ошибок '+fails+
    ', без модели '+noModel+' из '+n+' ('+Math.round(noModel/(n||1)*100)+' %), потрачено '+(kop/100).toFixed(2)+' ₽, средняя цена ответа '+(kop/100/(n||1)).toFixed(3)+' ₽, первый символ: медиана '+med(all)+' мс, p90 '+p90(all)+' мс');
  Object.keys(by).forEach(k=>console.log('  '+k+': '+by[k].ok+'/'+by[k].n+' верно, '+(by[k].kop/100).toFixed(2)+' ₽, первый символ медиана '+med(by[k].ms)+' мс'));
  if(errs.length) console.log('Ошибки ProxyAPI: '+JSON.stringify(errs.slice(0,3)));
  if(arg('json')) fs.writeFileSync(arg('json'),JSON.stringify({model,heavy,offline,ok,n,acc:ok/(n||1),fails,noModel,rub:kop/100,by,errs:errs.slice(0,10),rows},null,1));
  return ok/(n||1)>=SET.norm?0:1; }
main().then(code=>process.exit(code),e=>{ console.error(e); process.exit(1); });
