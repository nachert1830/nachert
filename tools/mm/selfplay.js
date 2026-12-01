/* Самоигра (синтетические данные учителя): старшая модель по каждой теме базы ядра сочиняет, как студент спросил бы о ней
   своими словами — с ошибками, сленгом, без терминов. Движок Мармелада отвечает на каждую формулировку; где он ошибся или не
   узнал тему, пара «формулировка → тема» становится уроком для маршрутизатора (метка известна: вопрос сочинён по теме).
   Уроки идут в постоянную память только через ворота: node tools/mm/distill.js --alias=tools/mm/selfplay-out.json --no-api
   node tools/mm/selfplay.js [--topics=40] [--per=5] [--kind=term,theory,construct] [--stub]
   Ключ — PROXYAPI_KEY (как у сервера); --stub — без модели, простые перестановки слов (проверка конвейера). */
'use strict';
const fs=require('fs'), path=require('path'), {withSite,ROOT}=require('./site');
const LLM=require(path.join(ROOT,'server','lib','tutor','llm'));
const arg=(k,d)=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')); return a?a.split('=').slice(1).join('='):d; };
const STUB=process.argv.includes('--stub'), KEY=process.env.PROXYAPI_KEY||'';
async function para(u,n){ if(STUB){ const w=u.title.toLowerCase().replace(/[«»?.,:()]/g,'').split(/\s+/).filter(Boolean);
    return ['объясни '+w.join(' '),w.slice().reverse().join(' ')+' это как','не понимаю '+w.slice(0,3).join(' '),'а '+w.join(' ')+' зачем','расскажи про '+w.slice(-2).join(' ')].slice(0,n); }
  const r=await LLM.chat({key:KEY},{model:LLM.pxModel(process.env.MM_MODEL||'anthropic/claude-haiku-5-5'),url:LLM.PX_URL},{messages:[{role:'system',content:'Ты генерируешь вопросы студентов первого курса. Ответ — только JSON-массив строк.'},
    {role:'user',content:'Тема курса начертательной геометрии / инженерной графики: «'+u.title+'». Суть: '+String(u.text).slice(0,500)+'\nНапиши '+n+' разных вопросов, которые студент мог бы задать про эту тему в чат на сайте: разговорно, иногда с опечатками или сленгом, иногда без точного термина, 3–12 слов. Не копируй название темы дословно.'}],max:400,temperature:0.9,timeout:25000});
  try{ const j=JSON.parse(String(r.message.content).replace(/^```(?:json)?\s*|```\s*$/g,'')); return Array.isArray(j)?j.map(String).slice(0,n):[]; }catch(e){ return []; } }
(async()=>{ if(!STUB&&!KEY){ console.error('Нужен PROXYAPI_KEY (или --stub для проверки конвейера).'); process.exit(1); }
  const kb=JSON.parse(fs.readFileSync(path.join(ROOT,'server','lib','mm','kb.json'),'utf8')), kinds=arg('kind','term,theory,construct,method,site').split(',');
  const pool=kb.units.filter(u=>kinds.includes(u.kind)).sort(()=>Math.random()-0.5).slice(0,+arg('topics',40)), per=+arg('per',5), Q=[];
  for(const u of pool){ (await para(u,per)).forEach(q=>Q.push({q,to:u.id})); }
  const got=await withSite(page=>page.evaluate(Q=>Q.map(x=>{ try{ sessionStorage.removeItem('mm_ctx'); }catch(e){} const a=MM.ask(x.q); return {q:x.q,to:x.to,got:a?a.unit||a.via:'none'}; }),Q));
  const right=got.filter(x=>x.got===x.to).length, lessons=got.filter(x=>x.got!==x.to).map(x=>({q:x.q,to:x.to}));
  const out=path.join(ROOT,'tools','mm','selfplay-out.json'); fs.writeFileSync(out,JSON.stringify({made:new Date().toISOString(),stub:STUB,asked:got.length,right,alias:lessons},null,1));
  console.log('самоигра: '+got.length+' формулировок по '+pool.length+' темам; движок узнал тему в '+right+' ('+Math.round(right/Math.max(1,got.length)*100)+' %); уроков для маршрутизатора: '+lessons.length+' → '+path.relative(ROOT,out)); })().catch(e=>{ console.error(e); process.exit(1); });
