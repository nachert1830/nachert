/* Граф предмета (server/lib/agent/kg): сводка в консоль — узлы и рёбра по типам, доказательства и правила, покрытие,
   ошибки без «лечения», шаги без понятий, мосты между курсами, единицы знания (KC), пустые строки Q-матрицы, ограничения, sim ошибок. Только печать, в файлы ничего не пишет.
   node tools/kg/report.js            — сводка
   node tools/kg/report.js --full     — плюс полные списки (ошибки без лечения, непривязанное) */
'use strict';
const K=require('../../server/lib/agent/kg');
const full=process.argv.includes('--full');
const t0=Date.now(), g=K.graph(), ms=Date.now()-t0, s=K.stats(), v=K.validate();
const row=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]).map(([k,n])=>'  '+String(n).padStart(5)+'  '+k).join('\n');
const list=(a,n)=>(full?a:a.slice(0,n)).map(x=>'  · '+x).join('\n')+(!full&&a.length>n?'\n  … ещё '+(a.length-n)+' (--full)':'');
const title=id=>{ const n=K.node(id); return n?id+' — '+String(n.title||'').slice(0,70):id; };

console.log('Граф предмета: '+s.nodes+' узлов, '+s.edges+' рёбер; сборка '+ms+' мс; валидатор: '+(v.ok?'ок':'ОШИБКИ ('+v.errors.length+')'));
if(!v.ok) console.log(list(v.errors,20));
console.log('\nУзлы по типам\n'+row(s.node_types));
console.log('\nРёбра по типам\n'+row(s.edge_types));
console.log('\nДоказательства (узлы+рёбра)\n'+row(s.evidence));
console.log('\nПравила вывода\n'+row(s.rules));
console.log('\nТипы шагов по курсам\n'+row(s.steptypes_by_course));
console.log('\nРК3: тем '+s.rk3_topics+'; без типовых шагов: '+(s.rk3_topics_without_steptypes.join(', ')||'нет'));
console.log('  шагов без ключа explain.js (XS в gen.js), макс. на задачу: '+Object.entries(s.rk3_untyped_steps).filter(([,n])=>n).map(([k,n])=>k+' '+n).join(', '));
const er=g.nodes.filter(n=>n.type==='error'), nofix=er.filter(n=>!K.path(n.id).length).map(n=>n.id);
const direct=er.filter(n=>K.out(n.id,'fixes').length).length;
console.log('\nОшибки: '+er.length+' в графе; лечение прямо (fixes) у '+direct+', с same_as — у '+(er.length-nofix.length)+' ('+Math.round(100*(er.length-nofix.length)/er.length)+' %)');
console.log('  без лечения: '+nofix.length+'\n'+list(nofix.map(title),12));
console.log('  не привязаны к шагу и не вошли в граф: '+s.dropped.filter(d=>d.id.startsWith('error:')).length);
if(full) console.log(list(s.dropped.filter(d=>d.id.startsWith('error:')).map(d=>d.id+' — '+String(d.text).slice(0,60)),0));
console.log('\nШаги без понятий и способов: '+s.steptypes_without_concept.length+'; убраны из графа: '+s.dropped.filter(d=>d.id.startsWith('steptype:')).map(d=>d.id+' ('+d.text+')').join(', '));
const tm=g.edges.filter(e=>e.rule==='topic-mention'), tmS=new Set(tm.map(e=>e.from));
console.log('  понятия взяты из текста задачи (topic-mention): '+tmS.size+' шагов');
console.log('\nМосты — понятия и способы, на которые ссылаются шаги ≥ 2 курсов: '+s.bridges.length+'\n'+list(s.bridges.map(b=>title(b.id)+'  ['+b.courses.join(', ')+']'),20));
console.log('\nsame_as ('+g.edges.filter(e=>e.type==='same_as').length+')\n'+list(g.edges.filter(e=>e.type==='same_as').map(e=>K.node(e.from).title+' = '+K.node(e.to).title),40));
const kc=K.kcs(), kt={}; kc.forEach(id=>{ const t=K.node(id).type; kt[t]=(kt[t]||0)+1; });
console.log('\nЕдиницы знания (KC): '+kc.length+' ('+Object.entries(kt).map(([t,n])=>t+' '+n).join(', ')+')');
const qc=K.qcoverage();
console.log('Q-матрица — ссылок и пустых (KC надёжно не выводятся):');
Object.entries(qc).forEach(([k,v])=>console.log('  '+k.padEnd(11)+String(v.refs).padStart(5)+' ссылок, пустых '+v.empty+(v.empty?': '+(full?v.empty_refs:v.empty_refs.slice(0,6)).join(' ')+(!full&&v.empty>6?' …':''):'')));
console.log('\nОграничения (constraint)');
g.nodes.filter(n=>n.type==='constraint').forEach(n=>console.log('  · '+n.id+' — шагов '+K.in(n.id,'enforces').length+', ошибок '+K.in(n.id,'violates').length+', check: '+(n.check||'null')));
const sim={}; er.forEach(n=>{ sim[n.sim]=(sim[n.sim]||0)+1; });
console.log('\nМутанты misc (error, sim: true): '+s.mutants+'; same_as с текстовыми ошибками: '+g.edges.filter(e=>e.rule==='desc-overlap').length);
console.log('Ошибки по sim: '+Object.entries(sim).map(([k,n])=>k+' '+n).join(', '));
const {W}=require('../../server/lib/agent/kg/build.js'), wc={}; g.edges.forEach(e=>{ wc[e.w]=(wc[e.w]||0)+1; });
console.log('\nВеса доверия рёбер (w: рёбер): '+Object.keys(wc).sort((a,b)=>b-a).map(w=>w+': '+wc[w]).join(', ')+'; ждут проверки данными (verify): '+g.edges.filter(e=>e.verify).length);
console.log('KC-опоры (kc-order): '+g.edges.filter(e=>e.rule==='kc-order').length);
