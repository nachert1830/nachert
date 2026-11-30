/* Примеры для витрины фильтра честности (#/honesty в копии /new/) — без модели и без сети.
   Берёт живые ответы наставника (tools/bench/filter-live-*.json: сырой ответ модели до фильтра) и факты места из ядра
   (index.js placeFacts — те же, что у наставника на сервере), а также две подсадки: в живой ответ вставлена ошибка
   (сдвинутое число, чужой способ) — помечены как подсадка. Плюс сводные цифры замеров с источниками.
   node tools/bench/honesty-examples.js → new/honesty-examples.json */
'use strict';
const fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..','..'), T=p=>require(path.join(ROOT,'server','lib','tutor',p));
const P=T('pack.js'), HON=T('honesty.js'), {placeFacts}=T('index.js');
const last=re=>fs.readdirSync(__dirname).filter(f=>re.test(f)).sort().pop();
const live=JSON.parse(fs.readFileSync(path.join(__dirname,last(/^filter-live-\d.*\.json$/)),'utf8'));
const factsOf=(dz,n,nums)=>{ const v=P.variant(dz,n), F=placeFacts(dz,n,v,{numbers:nums||[],quoted:[],points:[...P.registry(dz,n).keys()]});
  return {points:F.points.map(String),steps:F.steps,numbers:[...new Set(F.numbers)],texts:F.texts.map((t,i)=>({t:String(t).replace(/<[^>]+>/g,' ').slice(0,1800),src:F.src[i]}))}; };
const ex=[];
live.rows.filter(r=>r.raw).forEach(r=>ex.push({kind:'live',date:live.date,model:live.model,dz:r.dz,n:r.n,step:r.step,q:r.q,raw:r.raw,text:r.text,verdict:r.verdict,honesty:r.honesty,facts:factsOf(r.dz,r.n,r.facts&&r.facts.numbers)}));
/* подсадки: живой ответ + одна вставленная ошибка */
const base=ex.find(e=>e.dz==='ng5')||ex[0];
if(base){ const R=P.registry(base.dz,base.n), K=R.get('K₁');
  if(K) ex.push(Object.assign({},base,{kind:'plant',q:base.q+' (подсадка: сдвинута координата K₁)',raw:base.raw.split('\n')[0]+'\nТочка K₁ лежит на высоте z = '+String(Math.round((K.z+7)*10)/10).replace('.',',')+' мм — проверь по линии связи.',text:null,verdict:null,honesty:null}));
  ex.push(Object.assign({},base,{kind:'plant',q:base.q+' (подсадка: чужой способ)',raw:'Здесь удобнее всего способ замены плоскостей проекций: введи новую плоскость π₄ параллельно AB. '+base.raw.split('\n')[0],text:null,verdict:null,honesty:null})); }
/* сводные цифры — только измеренное, с источником */
const J=f=>{ try{ return JSON.parse(fs.readFileSync(path.join(__dirname,f),'utf8')); }catch(e){ return null; } };
const bare=J(last(/^live-.*-bare-.*\.json$/)||'-'), agent=J(last(/^live-.*-agent-.*\.json$/)||'-');
const tb=J(last(/^traps-.*-bare\.json$/)||'-'), ta=J(last(/^traps-.*-agent\.json$/)||'-');
const stats={
  traps:tb&&ta?{agent:ta.modes.agent.counts,agentDone:ta.modes.agent.done,bare:tb.modes.bare.counts,bareDone:tb.modes.bare.done,rub:Math.round((ta.modes.agent.rub+tb.modes.bare.rub)*100)/100,date:ta.date,src:'tools/bench/'+last(/^traps-.*-agent\.json$/)+', '+last(/^traps-.*-bare\.json$/)}:null,
  test:{right:'180 из 180',plants:'356 из 360',src:'server/test/honesty.test.js (cd server && node --test)'},
  live:live.sum?{answers:live.sum.answers,claims:live.sum.claims,verified:live.sum.verified,rewritten:live.sum.rewritten,cut:live.sum.cut,unknown:live.sum.unknown,kept:live.sum.keptSent+' из '+live.sum.rawSent,rub:live.sum.rub,date:live.date,src:'tools/bench/'+last(/^filter-live-\d.*\.json$/)}:null,
  bench:agent&&bare?{n:agent.modes.agent.done,agent:agent.modes.agent.counts,bare:bare.modes.bare.counts,bareDone:bare.modes.bare.done,rubAgent:agent.modes.agent.rub,rubBare:bare.modes.bare.rub,claims:agent.modes.agent.honesty,date:agent.date,src:'tools/bench/'+last(/^live-.*-agent-.*\.json$/)+', '+last(/^live-.*-bare-.*\.json$/)}:null};
const out=path.join(ROOT,'new','honesty-examples.json');
fs.writeFileSync(out,JSON.stringify({about:'Витрина фильтра честности: живые ответы наставника (сырой ответ модели до фильтра) и подсадки. Собирает tools/bench/honesty-examples.js.',stats,examples:ex},null,1)+'\n');
console.log('Записан '+path.relative(ROOT,out)+': примеров '+ex.length+' (живых '+ex.filter(e=>e.kind==='live').length+', подсадок '+ex.filter(e=>e.kind==='plant').length+')');
/* самопроверка: подсадки фильтр должен ловить, живые — пропускать */
ex.forEach(e=>{ const F=HON.facts(Object.assign({},e.facts,{texts:e.facts.texts.map(x=>x.t),src:e.facts.texts.map(x=>x.src),numbersFromTexts:false})), r=HON.check(e.raw,F);
  console.log((e.kind==='plant'?(r.ok?'✖ подсадка прошла':'✓ подсадка поймана'):(r.ok?'✓ живой прошёл':'△ живой: '+r.bad.length+' фраз не прошли'))+' — '+e.dz+'/'+e.n+' «'+e.q.slice(0,60)+'»'); });
