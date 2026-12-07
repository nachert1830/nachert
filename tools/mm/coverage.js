/* Сколько сценариев знает Мармелад — честный счёт, без прибавок (docs/MARMALADE.md).
   Сценарий = различимая ситуация с готовым сверенным ответом: «объект × что студент хочет с ним сделать».
     • места разбора: каждый шаг каждого варианта всех ДЗ и тетрадей × 7 кнопок лесенки у чертежа
       (намёк, почему так, что делаем, числа, проверь себя, в 3D, объясни сам) — из пакетов знаний ядра (server/lib/tutor/*.json);
     • точки: каждая точка варианта × 2 вопроса («где она», «как построена») — из того же реестра;
     • темы карты знаний: теория, словарь, методички, справка, построения × применимые намерения (MM.coverage в браузере);
     • построения по своим данным: 14 семейств × любые координаты — не считаются числом (бесконечно), пишутся отдельно.
   node tools/mm/coverage.js [--json] */
'use strict';
const path=require('path'), {withSite,ROOT}=require('./site');
const P=require(path.join(ROOT,'server','lib','tutor','pack.js'));
(async()=>{ const per={}; let steps=0, points=0, vars=0;
  ['ng1','ng2','ng3','ng4','ng5','ig3','ig4','ig5','ig6','wb-ng','wb-ig'].forEach(dz=>{ const p=P.pack?P.pack(dz):null; if(!p||!p.variants) return; let s=0, pt=0, v=0;
    Object.keys(p.variants).forEach(n=>{ const V=p.variants[n]; if(!V||!V.steps) return; v++; s+=V.steps.length; const reg=new Set(); V.steps.forEach(st=>(st.points||[]).forEach(x=>reg.add(x.n))); pt+=reg.size; });
    per[dz]={variants:v,steps:s,points:pt}; steps+=s; points+=pt; vars+=v; });
  const site=await withSite(page=>page.evaluate(()=>MM.coverage()));
  const placeSc=steps*7, pointSc=points*2, total=placeSc+pointSc+site.topicScenarios;
  const out={variants:vars,steps,points,placeScenarios:placeSc,pointScenarios:pointSc,topicScenarios:site.topicScenarios,units:site.units,byKind:site.byKind,constructions:site.constructions,total,per};
  if(process.argv.includes('--json')){ console.log(JSON.stringify(out,null,1)); return; }
  console.log('Мармелад знает (готовый сверенный ответ, без модели):');
  console.log('  разбор: '+vars+' вариантов ДЗ и задач тетрадей, '+steps+' шагов × 7 кнопок = '+placeSc.toLocaleString('ru'));
  console.log('  точки: '+points+' × 2 вопроса = '+pointSc.toLocaleString('ru'));
  console.log('  карта знаний: '+site.units+' тем ('+Object.entries(site.byKind).map(([k,v])=>k+' '+v).join(', ')+') = '+site.topicScenarios.toLocaleString('ru')+' сценариев');
  console.log('  итого: '+total.toLocaleString('ru')+' сценариев; плюс '+site.constructions+' построений по любым своим координатам (3D + эпюр, точный расчёт).'); })().catch(e=>{ console.error(e); process.exit(1); });
