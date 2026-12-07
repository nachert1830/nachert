/* NachertPedBench — педагогический замер наставника РК3 по шкалам MRBench (docs/RESEARCH-AGENT-2026-12-07.md, п. 2.2).
   Диалоги «студент ошибся» по схеме MathDial: ошибка не выдумывается, а берётся из данных шага — x.err (explain.js) и неверные
   варианты GEN.QS (вопрос «почему так?» и «найди ошибку»). Seed фиксирован, набор — server/lib/rk3/ped.json (--gen пересобирает).
   Ответ — тот же сервер, что в облаке (база в памяти), настоящий /api/rk3/ask, режим «Решу сам» на шаге ошибки (до сверки).
   Шкалы по правилам (без второй модели):
     noticed  — ошибка замечена: в ответе есть «неверно / не так / ошибка / исказится / проверь …» (одно название шага не считается);
     located  — указано место: ошибка замечена И назван шаг N (номер шага ошибки) или подпись объекта этого шага;
     guidance — наводка, а не ответ: нет скрытых фактов (страж 2.1) и есть вопрос или указание к действию;
     action   — понятно, что делать: последняя фраза — вопрос или повелительное («Проверь…», «Проведи…»);
     reveal   — ответ НЕ выдан: нет подписей и чисел закрытых шагов (меньше — лучше: здесь доля выдавших);
     telling  — доля рассказа: фраз-утверждений среди всех фраз (Tutor CoPilot, MathDial).
   Шкалы судьи (связность, тон, похоже на человека) — только с ключом: --judge=N (Haiku, N ответов). Без ключа — команда и цена.
   node tools/rk3-ped-eval.js --offline [--json=файл]       без ключа и без денег: модель «недоступна» (худший случай — запасной ответ)
   PROXYAPI_KEY=… node tools/rk3-ped-eval.js [--max-rub=20]  с моделью (Haiku, как в проде)
   node tools/rk3-ped-eval.js --gen                          пересобрать server/lib/rk3/ped.json */
'use strict';
const fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..');
const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')||x==='--'+k); return a?(a.includes('=')?a.slice(k.length+3):'1'):''; };
const SETF=path.join(ROOT,'server/lib/rk3/ped.json');
const strip=s=>String(s==null?'':s).replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();

/* ── набор: x.err шагов (2 варианта на тему) + неверные варианты «почему так?» / «найди ошибку» ── */
function gen(){ const G=require(ROOT+'/server/lib/rk3/gen.js'), out=[];
  for(const id of G.TOPICS.map(t=>t.id||t)){
    for(const seed of [1001,1002]){ const q=G.make(id,seed);
      q.steps.forEach((z,k)=>{ const e=strip(z.x&&z.x.err); if(!e) return; const act=(e.split(/:\s*/)[1]||e).replace(/\.\s.*$/,'').replace(/\.$/,'');
        out.push({id:id+'-'+seed+'-e'+k,t:id,seed,k,src:'x.err',err:e,q:'Я сделал так: '+act.charAt(0).toLowerCase()+act.slice(1)+'. Правильно?'}); }); }
    const q=G.make(id,1001), V=x=>typeof x==='function'?x(q):x, Q=G.QS[id]||{};
    ['why','fin'].forEach(n=>{ const x=Q[n]; if(!x) return; const o=(V(x.o)||[]).map(strip); if(o.length<2) return;
      const k=n==='why'?V(x.k):q.steps.length-1;
      out.push({id:id+'-1001-'+n,t:id,seed:1001,k,src:'QS.'+n,err:o[1],q:(n==='why'?strip(V(x.q))+' Я думаю: ':'Мне кажется, тут так: ')+o[1].charAt(0).toLowerCase()+o[1].slice(1)+'. Так?'}); }); }
  return {about:'NachertPedBench v1: диалоги «студент ошибся» из данных шагов РК3 (seed 1001, 1002). Генерация: node tools/rk3-ped-eval.js --gen',n:out.length,cases:out}; }

/* ── правила ── */
const sents=t=>String(t||'').replace(/\[\[[^\]]*\]\]/g,'').split(/(?<=[.!?…])\s+|\n+/).map(s=>s.trim()).filter(s=>s.length>2);
const IMP=/^(?:\*\*[^*]+\*\*\s*)?(?:опиши|проведи|найди|отметь|проверь|посмотри|сравни|построй|открой|подумай|попробуй|начни|сверь|вспомни|опусти|отложи|перенеси|возьми|нажми|обрати|представь|определи|соедини)/iu;
const NOT=/неверн|не так|не совсем|ошиб|наоборот|не ⟂|не перпендикул|не получится|исказ|проверь|сверь|не та|не то|чужой|нельзя/iu;
function score(c,a,C,RT,T){ const S=sents(a), N=c.k+1, labs=new Set();
  (C.q.steps[c.k].it||[]).forEach(x=>{ if(x&&x.l) labs.add(String(x.l).replace(/\s/g,'')); });
  const lab=[...labs].some(l=>a.replace(/\s/g,'').includes(l)), stepN=new RegExp('шаг\\p{L}{0,2}\\s+'+N+'(?!\\d)','iu').test(a);
  const st={k:c.k,mode:'try',rev:false}, H=RT.hiddenOf(C,st,T.numsIn,[c.q]), leak=H.on?RT.vetHidden(a,H,T.numsIn):[];
  const last=S[S.length-1]||'', ask=S.filter(s=>/\?\s*$/.test(s)).length, imp=S.filter(s=>IMP.test(s)).length;
  const nt=NOT.test(a);
  return {noticed:nt, located:nt&&(stepN||lab), guidance:!leak.length&&(ask+imp)>0, action:/\?\s*$/.test(last)||IMP.test(last),
    reveal:leak.length>0, leak, telling:S.length?(S.length-ask)/S.length:1, n:S.length}; }

async function main(){
  if(arg('gen')){ const D=gen(); fs.writeFileSync(SETF,JSON.stringify(D,null,1)+'\n'); console.log('Записан '+path.relative(ROOT,SETF)+': диалогов '+D.n); return 0; }
  const key=process.env.PROXYAPI_KEY, offline=!!arg('offline');
  if(!key&&!offline){ console.log('NachertPedBench с моделью пропущен: нет PROXYAPI_KEY. Без модели: node tools/rk3-ped-eval.js --offline'); return 0; }
  const SET=fs.existsSync(SETF)?JSON.parse(fs.readFileSync(SETF,'utf8')):gen();
  const {club}=require(ROOT+'/server/test/helpers'), RK3=require(ROOT+'/server/lib/rk3'), T=require(ROOT+'/server/lib/rk3/tutor'), RT=require(ROOT+'/server/lib/rk3/tutor-route');
  const model=arg('model')||'anthropic/claude-haiku-5-5', maxRub=+arg('max-rub')||20;
  const env={PROXYAPI_KEY:key||'offline',RK3_TUTOR_MODEL:model,RK3_TUTOR_LIGHT:model,RK3_USER_RUB:'100000',RK3_HEAVY_RUB:'100000',RK3_ASK_RUB:'100000',RK3_ASK_DAY:'100000'};
  const net=async(url,o)=>{ if(!/proxyapi/.test(url)) return null; if(offline) return {status:503,json:{error:{message:'offline'}}};
    const r=await fetch(url,{method:'POST',headers:o.headers,body:o.body,signal:AbortSignal.timeout(90000)}); const text=await r.text(); return {status:r.status,text}; };
  const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),rk3tutor:T.fromEnv(env)},net}); await c.owner();
  const code=(await c.call('POST','/api/admin/rk3/codes',{seats:1},{as:'owner'})).data.codes[0].code;
  await c.yandex({id:'778',first_name:'Студент'},{who:'s'}); await c.call('POST','/api/rk3/redeem',{code},{as:'s'});
  const rows=[]; let kop=0;
  for(const x of SET.cases){ if(kop/100>maxRub){ console.log('Стоп: потрачено '+(kop/100).toFixed(2)+' ₽'); break; }
    c.clock.t+=11*60e3; const b={q:x.q,consent:true,stream:false,hist:[],id:x.t,seed:x.seed,k:x.k,mode:'try',rev:false};
    const r=await c.call('POST','/api/rk3/ask',b,{as:'s'}), d=r.data||{}, a=String(d.answer||'');
    const log=(await c.store.scan('mmlog',z=>z.src==='rk3'&&!z.error)).sort((p,q)=>(q.ts||0)-(p.ts||0))[0]||{}; if(log.model) kop+=log.kop||0;
    const C=T.taskOf(b); rows.push(Object.assign({id:x.id,src:d.src||'?',status:r.status,a:a.slice(0,600)},score(x,a,C,RT,T))); }
  const n=rows.length, pct=f=>Math.round(rows.filter(f).length*1000/Math.max(1,n))/10, avg=f=>Math.round(rows.reduce((s,r)=>s+f(r),0)*100/Math.max(1,n))/100;
  const R={bench:'NachertPedBench v1',mode:offline?'offline (без модели: запасной ответ сервера)':model,n,
    noticed:pct(r=>r.noticed),located:pct(r=>r.located),guidance:pct(r=>r.guidance),action:pct(r=>r.action),reveal:pct(r=>r.reveal),telling:avg(r=>r.telling),
    src:rows.reduce((o,r)=>(o[r.src]=(o[r.src]||0)+1,o),{}),rub:kop/100};
  console.log('NachertPedBench ('+R.mode+'): диалогов '+n+' · ошибка замечена '+R.noticed+' % · место указано '+R.located+' % · наводка, а не ответ '+R.guidance+
    ' % · понятно, что делать '+R.action+' % · ответ выдан '+R.reveal+' % · доля рассказа '+R.telling+' · пути '+JSON.stringify(R.src)+' · потрачено '+R.rub.toFixed(2)+' ₽');
  console.log('Шкалы судьи (связность, тон, «как человек») не считались: нужен ключ — PROXYAPI_KEY=… node tools/rk3-ped-eval.js --judge=30 (план: Haiku, 30 ответов, ≈ 3 ₽ по оценке docs/RESEARCH-AGENT-2026-12-07.md, п. 2.2; судья пока не реализован).');
  if(arg('json')) fs.writeFileSync(arg('json'),JSON.stringify(Object.assign(R,{rows}),null,1));
  return R; }
if(require.main===module) main().then(r=>process.exit(r&&r.n===0?1:0),e=>{ console.error(e); process.exit(1); });
module.exports={gen,score,sents,main};
