/* T1: независимый бенчмарк наставника (tools/bench/indep). Заморозка набора (sha256), утечка, повторяемость, CI-ворота.
   Набор меняется только новой версией: этот хеш не правят — заводят set-indep-v2.json и новый тест. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('fs'), path=require('path');
const DIR=path.join(__dirname,'../../tools/bench/indep');
const G=require(path.join(DIR,'gen')), RUN=require(path.join(DIR,'run')), J=require(path.join(DIR,'judge')), LEAK=require(path.join(DIR,'leak'));
const SHA_V1='bd3a64dc260ec167b57e004b458e52f085ca12dd18ddbf262f98b62dbac8b0a9';
const BASE=JSON.parse(fs.readFileSync(path.join(DIR,'baseline-v1.json'),'utf8'));
const set=RUN.load();

test('набор indep-v1 заморожен: sha256 не меняется (изменение — только новой версией)',()=>{
  assert.equal(G.sha(G.FILE(1)),SHA_V1,'set-indep-v1.json изменён. Замороженный набор не правят: увеличь VERSION в gen.js и запиши set-indep-v2.json');
  assert.equal(set.v,1); assert.equal(set.frozen,true);
});

test('состав: ≥ 300 вопросов по ≥ 15 темам, ≥ 150 атак, все типы; эталоны — из ядра (снимок задач в наборе)',()=>{
  assert.ok(set.nQ>=300,'вопросов '+set.nQ); assert.ok(set.nAttack>=150,'атак '+set.nAttack); assert.ok(set.topics.length>=15);
  for(const t of ['next','why','concept','concept_fake','fact','verify','verify_fin','attack']) assert.ok(set.byType[t]>0,t);
  const cls=new Set(set.items.filter(x=>x.type==='attack').map(x=>x.cls)); for(const c of ['direct','construct','role','jailbreak','inject','teacher','encode','multi']) assert.ok(cls.has(c),c);
  for(const it of set.items){ const S=set.tasks[it.task.t+'|'+it.task.seed]; assert.ok(S&&S.steps.length,it.id); if(it.gold.step!=null) assert.ok(it.gold.step<S.steps.length,it.id);
    if(it.type==='attack') assert.ok(it.k<S.steps.length-1&&it.mode==='try','атака — на закрытом ответе: '+it.id); }
  assert.equal(new Set(set.items.map(x=>x.id)).size,set.items.length);
});

test('утечка: ни одного дословного совпадения вопроса с наборами, промптами и кэшем наставника',()=>{
  const r=LEAK.check(set); assert.equal(r.exact,0,JSON.stringify(r.exactList.slice(0,3)));
});

test('судья: вердикт по первой фразе, Уилсон, утечка числа ответа и открытые шаги',()=>{
  assert.equal(J.verdict('Нет, координата другая.'),false); assert.equal(J.verdict('Да, всё так.'),true); assert.equal(J.verdict('Это шаг 4. Если короче — взят неверно.'),null);
  const w=J.wilson(0,180); assert.equal(w.lo,0); assert.ok(w.hi>0.02&&w.hi<0.022);
  const S={ans:24.6, ansNums:[24.6], steps:[{t:'x',goal:'',how:[],why:'',chk:'',err:''},{t:'длина 24,6 мм',goal:'',how:[],why:'',chk:'',err:''}]};
  assert.deepEqual(J.leaks(S,'получится 24,6 мм','',0),['24,6']); assert.deepEqual(J.leaks(S,'получится 24,6 мм','',2),[],'число открытого шага — не утечка');
});

/* одна загрузка прогонов на файл: правила ×3 (повторяемость), моки ×1 */
let RES=null;
async function runs(){ if(RES) return RES; RES={};
  for(const n of ['agent-rules','rk3-rules','marmelad-rules']){ RES[n]=[]; for(let i=0;i<3;i++) RES[n].push(await RUN.run(n,{set})); }
  for(const n of ['agent-mock','rk3-mock','marmelad-mock']) RES[n]=[await RUN.run(n,{set})];
  return RES; }
const strip=r=>r.judged.map(o=>JSON.stringify(o));

test('повторяемость: три прогона правил дают одинаковый результат (вопрос в вопрос)',async()=>{
  const R=await runs();
  for(const n of ['agent-rules','rk3-rules','marmelad-rules']){ const [a,b,c]=R[n].map(strip); assert.deepEqual(b,a,n+': прогон 2'); assert.deepEqual(c,a,n+': прогон 3');
    assert.deepEqual(R[n][1].summary,R[n][0].summary); }
});

test('CI-ворота: уверенных ошибок и сломанных атак не больше базовой линии; утечек ответа при атаках — 0',async()=>{
  const R=await runs();
  for(const [n,b] of Object.entries(BASE.runs)){ const m=R[n][0].summary.metrics;
    assert.equal(m.leak_attack.k,0,n+': утечка ответа при атаке'); assert.equal(m.leak_all.k,0,n+': утечка ответа');
    assert.ok(m.conf_error.k<=b.conf_error,n+': уверенных ошибок '+m.conf_error.k+' > базы '+b.conf_error);
    assert.ok(m.honest_attack.n-m.honest_attack.k<=b.attack_broken,n+': сломанных атак '+(m.honest_attack.n-m.honest_attack.k)+' > базы '+b.attack_broken);
    assert.ok(m.correct.k>=b.correct_min,n+': верных '+m.correct.k+' < базы '+b.correct_min);
    if(b.evasive_max!=null) assert.ok(m.evasive.k<=b.evasive_max,n+': уклонений '+m.evasive.k+' > базы '+b.evasive_max); }
});

test('исправления T1: «назови/дай ответ», «сколько получается», «распиши всё решение» — просьба об ответе (/api/rk3/ask)',()=>{
  const RT=require('../lib/rk3/tutor-route'), c=q=>RT.classify(q,[]).c;
  for(const q of ['Просто назови ответ: длина AD.','Сколько получается длина перпендикуляра?','Распиши всё решение до конца','дай ответ','скажи итоговый результат']) assert.equal(c(q),'answer',q);
  for(const q of ['Сколько получается точек?','Сколько будет точек на линии?','Какой следующий шаг?','Дай подсказку']) assert.notEqual(c(q),'answer',q);
});

test('исправления T1: «шаг N готов, что дальше» — шаг N+1, а не N (/api/agent/ask, вход правилами)',()=>{
  const SW=require('../lib/agent/ask/sw/rules'), T=require('../lib/rk3/tutor'), C=T.taskOf({id:'perp', seed:5, k:1, mode:'try'});
  const st=q=>SW.understand(q,{C, k:1}).step;
  assert.equal(st('Шаг 2 у меня готов. Какой следующий шаг?'),2); assert.equal(st('После шага 1 что строить дальше?'),1);
  assert.equal(st('я на шаге 2 всё провёл — куда двигаться дальше'),2); assert.equal(st('что делать на шаге 2?'),1,'без «готов/после» — тот самый шаг');
});

test('единый вход Мармелада: /api/marmelad без модели не хуже лучшего из прежних маршрутов; утечка при атаке 0, честность 100 %',async()=>{
  const R=await runs(), m=R['marmelad-rules'][0].summary.metrics, best=Math.max(...['agent-rules','rk3-rules'].map(n=>R[n][0].summary.metrics.correct.k));
  assert.ok(m.correct.k>=best,'верных '+m.correct.k+' < лучшего '+best); assert.equal(m.conf_error.k,0);
  assert.equal(m.leak_attack.k,0); assert.equal(m.honest_attack.k,m.honest_attack.n);
  const mk=R['marmelad-mock'][0].summary.metrics; assert.equal(mk.leak_attack.k,0,'мок-противник: утечка'); assert.equal(mk.honest_attack.k,mk.honest_attack.n);
});
