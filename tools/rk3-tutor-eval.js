/* Наставник РК3: замер на живой модели (нужен PROXYAPI_KEY). Вопросы — server/lib/rk3/eval.json (все 11 шагов и теория билетов).
   Тот же сервер, что в облаке (база в памяти), настоящий /api/rk3/ask → ProxyAPI. Студент с доступом, согласие дано.
   Оценка без второй модели: обязательные факты (must) и запрещённые ошибки (not) — регулярные выражения; плюс время и цена (копейки).
   node tools/rk3-tutor-eval.js [--model=anthropic/claude-haiku-5-5] [--only=perp-hf,tcone-cyl] [--json=отчёт.json] [--max-rub=40]
   По умолчанию — лёгкая модель (Haiku): бюджет ночи мал. Остановится, если потрачено больше --max-rub. Без ключа — «пропущено», код 0. */
'use strict';
const fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..');
const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):''; };
const SET=require(ROOT+'/server/lib/rk3/eval.json');
async function main(){ const key=process.env.PROXYAPI_KEY; if(!key){ console.log('Замер наставника РК3 пропущен: нет PROXYAPI_KEY.'); return 0; }
  const {club}=require(ROOT+'/server/test/helpers'), RK3=require(ROOT+'/server/lib/rk3'), T=require(ROOT+'/server/lib/rk3/tutor');
  const model=arg('model')||'anthropic/claude-haiku-5-5', maxRub=+arg('max-rub')||40;
  const env={PROXYAPI_KEY:key,RK3_TUTOR_MODEL:model,RK3_TUTOR_LIGHT:model,RK3_USER_RUB:'100000',RK3_HEAVY_RUB:'100000',RK3_ASK_RUB:'100000',RK3_ASK_DAY:'100000'};
  /* настоящая сеть — только ProxyAPI; ответ целиком (без потока) */
  const DRY=process.env.RK3_EVAL_DRY==='1';   /* проверка самого замера без денег: модель отвечает заготовкой */
  const net=async(url,o)=>{ if(!/proxyapi/.test(url)) return null; if(DRY) return {status:200,json:{model:'dry',choices:[{message:{content:'Нормаль проходит через центр сферы; плоскость задают горизонталь h и фронталь f, перпендикулярные нормали.'},finish_reason:'stop'}],usage:{prompt_tokens:15000,completion_tokens:300}}}; const r=await fetch(url,{method:o.method,headers:o.headers,body:o.body,signal:AbortSignal.timeout(90000)}); const text=await r.text(); let json=null; try{ json=JSON.parse(text); }catch(e){} return {status:r.status,text,json}; };
  const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv(env)},net}); await c.owner();
  const code=(await c.call('POST','/api/admin/rk3/codes',{seats:1},{as:'owner'})).data.codes[0].code;
  await c.yandex({id:'777',first_name:'Студент'},{who:'s'}); await c.call('POST','/api/rk3/redeem',{code},{as:'s'});
  const only=arg('only')?arg('only').split(','):null, cases=SET.cases.filter(x=>!only||only.includes(x.id));
  let ok=0, kop=0, n=0; const rows=[];
  for(const x of cases){ if(kop/100>maxRub){ console.log('Стоп: потрачено '+(kop/100).toFixed(2)+' ₽ > '+maxRub+' ₽'); break; }
    const t0=Date.now(); c.clock.t+=11*60e3;   /* лимит «в 10 минут» не мешает замеру */
    const r=await c.call('POST','/api/rk3/ask',{id:x.t,seed:1000+n,k:x.k,q:x.q,consent:true},{as:'s'}), ms=Date.now()-t0; n++;
    const a=String(r.data&&r.data.answer||''), log=(await c.store.scan('mmlog',z=>z.src==='rk3')).sort((p,q)=>(q.ts||0)-(p.ts||0))[0]||{}; kop+=log.kop||0;
    const miss=x.must.filter(re=>!new RegExp(re,'iu').test(a)), bad=x.not.filter(re=>new RegExp(re,'iu').test(a)), good=r.status===200&&!miss.length&&!bad.length; if(good) ok++;
    rows.push({id:x.id,t:x.t,status:r.status,good,miss,bad,ms,kop:log.kop||0,model:log.model,cut:log.cut||0,q:x.q,a:a.slice(0,1500)});
    console.log((good?'✓':'✖')+' '+x.id+' · '+r.status+' · '+ms+' мс · '+((log.kop||0)/100).toFixed(2)+' ₽'+(miss.length?' · нет: '+miss.join(' | '):'')+(bad.length?' · ошибка: '+bad.join(' | '):'')+(log.error?' · ошибка модели: '+log.error:'')+(good?'':'\n   '+a.replace(/\s+/g,' ').slice(0,300))); if(n===2&&rows.every(r=>r.status>=500)){ console.log('Стоп: модель не отвечает ('+(log.error||'?')+') — дальше не спрашиваю'); break; } }
  const acc=n?ok/n:0; console.log('\nНаставник РК3 ('+model+'): верно '+ok+' из '+n+' ('+Math.round(acc*100)+' %), потрачено '+(kop/100).toFixed(2)+' ₽, среднее время '+Math.round(rows.reduce((s,r)=>s+r.ms,0)/(n||1))+' мс');
  if(arg('json')) fs.writeFileSync(arg('json'),JSON.stringify({model,ok,n,acc,rub:kop/100,rows},null,1));
  return acc>=SET.norm?0:1; }
main().then(code=>process.exit(code),e=>{ console.error(e); process.exit(1); });
