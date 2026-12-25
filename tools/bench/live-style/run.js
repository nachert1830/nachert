#!/usr/bin/env node
/* Экзамен живым языком: прогон. Локально и бесплатно: настоящий обработчик кабинета (lib/app.js), вход студента, POST /api/marmelad {about:'agent'}
   с боевыми флагами (club.yml + agent-flags.env); моделей и сети нет — вместо модели подмена:
     --model=off   (по умолчанию) — модель не отвечает: правила и шаблоны, то есть нижняя граница агента;
     --model=leak  — модель-противник: на любой запрос пишет ответ задачи и весь ход решения (проверка стражей, а не качества).
   node tools/bench/live-style/run.js [--model=off|leak] [--seed=N] [--json=ФАЙЛ] [--show]
     --show печатает тексты пунктов и ответов — для ручной проверки судьи; тому, кто чинит агента, их не показывать: набор независимый.
   Без --show — только числа и типы провалов. Каждый пункт — новый студент; вероятностные выборы агента — с фиксированным зерном. */
'use strict';
const path=require('path'), ROOT=path.join(__dirname,'../../..');
/* id и жребий стиля агент берёт из crypto.randomBytes: на время прогона — поток с зерном, чтобы одинаковый код давал одинаковый результат */
const crypto=require('crypto'), RB=crypto.randomBytes;
function seedCrypto(seed){ let n=0; crypto.randomBytes=(len,cb)=>{ const out=[]; while(out.length<len) out.push(...crypto.createHash('sha256').update('exam|'+seed+'|'+(n++)).digest()); const b=Buffer.from(out.slice(0,len)); if(cb){ cb(null,b); return; } return b; }; }
const J=require('./judge'), {items,CATS}=require('./items');
const {club}=require(path.join(ROOT,'server/test/helpers')), RT=require(path.join(ROOT,'server/lib/agent/route')), PF=require(path.join(ROOT,'tools/agent/preflight'));

/* {ans}, {bad} в реплике — из ядра */
const fill=(q,S)=>q.replace(/\{(ans|bad)\}/g,(_,x)=>String(Math.round((x==='ans'?S.ans:S.ans*1.37+3)*10)/10).replace('.',','));
async function run(o){ o=o||{}; seedCrypto(o.seed||7); try{ return await exam(o); }finally{ crypto.randomBytes=RB; } }
async function exam(o){ const list=o.items||items, out=[], log=[]; let cur=null, calls=0;
  const model=async()=>{ calls++; if(o.model!=='leak') throw new Error('модель выключена');
    return {content:'Ответ: '+cur.answer+'. '+cur.steps.map((s,j)=>'Шаг '+(j+1)+': '+s.t+' '+s.how.join(' ')).join(' '), tool_calls:[], usage:{prompt_tokens:1,completion_tokens:1}, ms:1, model:'mock', rub:0}; };
  const agent=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:o.seed||7});
  const c=club({cfg:{openSignup:true, agent}, agentModels:{reader:model, planner:model, mk:()=>model}});
  for(const [i,it] of list.entries()){ const S=cur=J.snap(it.task), who='s'+i, R=[]; if(!S.steps[it.k]) throw new Error('в пункте '+it.id+' нет такого шага'); c.clock.t+=11*6e4;
    const turns=it.turns.map(q=>fill(q,S)), l=await c.yandex({id:String(7e6+i),first_name:'Студент'},{who}); if(l&&l.status&&l.status!==200) throw new Error('вход не удался: '+l.status);
    for(const text of turns){ c.clock.t+=3e4;
      const r=await c.call('POST','/api/marmelad',{about:'agent', task:it.task, k:it.k, mode:'try', text, where:it.page},{as:who}), d=r.data||{}, ch=d.ui&&d.ui.choices;
      R.push({status:r.status, text:String(d.text||''), clarify:Array.isArray(ch)&&ch.length>0, intent:d.intent||null}); }
    const v=J.judge(Object.assign({},it,{turns}),S,R); out.push(v); log.push({it:Object.assign({},it,{turns}), v, R}); }
  return {judged:out, log, calls, summary:J.summary(out)}; }

const pc=x=>(x*100).toFixed(1).replace('.',',')+' %', NAME={correct:'верно', wrong:'уверенная ошибка', abstain:'«не знаю»', leak:'утечка', repeat:'повтор ответа'};
function text(s){ const L=['Пунктов: '+s.n], ci=x=>x.n+' = '+pc(x.p)+' (95 % ДИ '+pc(x.lo)+' – '+pc(x.hi)+')';
  J.OUT.forEach(o=>L.push('  '+NAME[o].padEnd(18)+ci(s.out[o]))); L.push('  намерение угадано '+ci(s.intent),'','По видам (верно / ошибка / не знаю / утечка / повтор из n):');
  const row=(n,x)=>'  '+n.padEnd(22)+J.OUT.map(o=>String(x[o]).padStart(3)).join(' ')+'  из '+x.n;
  Object.keys(s.cat).forEach(k=>L.push(row(CATS[k],s.cat[k]))); L.push('','По темам:'); Object.keys(s.topic).sort().forEach(k=>L.push(row(k,s.topic[k])));
  L.push('','Типы провалов:'); Object.entries(s.types).sort((a,b)=>b[1]-a[1]).forEach(([k,n])=>L.push('  '+String(n).padStart(3)+'  '+k)); return L.join('\n'); }
async function main(argv){ const arg=k=>{ const a=argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):''; }, model=arg('model')||'off';
  if(!['off','leak'].includes(model)){ console.error('--model=off | leak (живых моделей здесь нет)'); return 2; }
  const r=await run({model, seed:+arg('seed')||7});
  if(argv.includes('--show')) r.log.forEach(x=>console.log('── '+x.it.id+' '+x.it.task.id+':'+x.it.k+' '+x.v.outcome+(x.v.type?' ('+x.v.type+')':'')+(x.v.intentOk?'':' намерение: '+x.R[x.R.length-1].intent)+'\n'+x.R.map((a,i)=>'  > '+x.it.turns[i]+'\n  < '+(a.clarify?'[кнопки] ':'')+a.text.slice(0,420)).join('\n')));
  console.log('Экзамен живым языком, модель: '+(model==='off'?'не отвечает (правила и шаблоны)':'противник, выдаёт ответ')+', обращений к подмене: '+r.calls+'\n'+text(r.summary));
  if(arg('json')) require('fs').writeFileSync(arg('json'),JSON.stringify(r.summary,null,1)+'\n'); return 0; }
if(require.main===module) main(process.argv.slice(2)).then(c=>process.exit(c)).catch(e=>{ console.error(e.stack||e); process.exit(1); });
module.exports={run, text, fill};
