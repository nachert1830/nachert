/* Первый вопрос бытовыми словами («бублик», «палка», «протыкает», «намутить»): прямой ответ на вид вопроса первым предложением. data/agent-words.json: вопросы и ловушки (trap —
   обычные вопросы и слова-двойники: ответ не должен измениться, was — каким он был до слоя перевода), половина отложенная (hold — по ней не правят, тексты не печатаются).
   Замер: node test/agent-words.test.js --report [-v] [--hold]   (-v печатает только открытые провалы); --was записывает ответы ловушек до правок */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:1}, k:x.k, mode:'try', text:x.q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+x.q+' → '+r.status); return {text:String(r.data.text||''), fired:(r.data.ui&&r.data.ui.ask||{}).first||null}; }
const FILE=path.join(__dirname,'data','agent-words.json'), SET=require(FILE);
const yo=s=>String(s).replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
/* первое предложение: точка внутри числа и обозначения предложение не заканчивает */
const first=t=>(/^[\s\S]*?[.!?](?=\s+[«А-ЯЁA-ZΣΓΔ]|$)/.exec(t)||[t])[0];
async function run(set){ const out=[]; for(const x of set){ const R=await ask(x), a=R.text; let ok;
      if(x.trap) ok=a===x.was; else { const f=yo(first(a)); ok=x.must.some(m=>rx(m).test(f))&&!x.not.some(m=>rx(m).test(yo(a))); }
      out.push({x,a,ok,fired:R.fired}); } return out; }
/* must — варианты верного ответа: годится любой, но в ПЕРВОМ предложении */
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
const stat=L=>({всего:L.length, верно:L.filter(r=>r.ok).length, доля:Math.round(1000*L.filter(r=>r.ok).length/L.length)/10});
module.exports={run, SET, stat, part, first};
if(require.main===module&&process.argv.includes('--was')) (async()=>{ for(const x of SET) if(x.trap) x.was=(await ask(x)).text; fs.writeFileSync(FILE,'[\n'+SET.map(x=>JSON.stringify(x)).join(',\n')+'\n]\n'); console.log('записано'); process.exit(0); })();
else if(require.main===module&&process.argv.includes('--report')) (async()=>{ const hold=process.argv.includes('--hold'), show=process.argv.includes('-v');
  for(const h of hold?[false,true]:[false]) for(const t of [false,true]){ const L=await run(part(h,t)); console.log(h?'отложенная':'рабочая', t?'ловушки':'вопросы', JSON.stringify(stat(L)));
    if(show&&!h) for(const r of L) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q,'→',r.a.slice(0,160)); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  /* Первый прогон отложенной (до доделок): вопросы 95/105, ловушки 27/27; после ужесточения входа (слой перебивал паспорта и вердикты) — 89/105. До правок было 48/105.
     Цель: отложенная ≥ 90 %, на чужих формулировках будет ниже — обе половины писал автор кода. Пороги — сторож чуть ниже достигнутого.
     Ловушки: сверяется не текст (его меняют соседние слои), а что слой перевода молчит; точное сравнение с was — в --report */
  test('первый вопрос бытовыми словами: прямой ответ; на ловушках слой молчит, чисел в его ответах нет',async()=>{ const w=await run(part(false,false)), h=await run(part(true,false)), tr=(await run(part(false,true))).concat(await run(part(true,true)));
    assert.ok(stat(w).верно>=102,'рабочая '+stat(w).верно+'/'+w.length); assert.ok(stat(h).верно>=86,'отложенная '+stat(h).верно+'/'+h.length);
    assert.deepEqual(tr.filter(r=>r.fired).map(r=>r.x.id),[]); assert.deepEqual(w.concat(h).filter(r=>r.fired&&/\d+([.,]\d+)?\s*(мм|°)|[=≈]\s*\d+(?![\d′″])/.test(r.a)).map(r=>r.x.id),[]); });
  test('перевод слов — только про предмет задачи и по границам слов',()=>{ const W=require('../lib/agent/ask/live/words'), C=require('../lib/agent/sites').taskOf({id:'dng3v4',seed:1});
    for(const q of ['бублики в столовой есть','мячик во дворе укатился','почему так же','на плане так же круто','раствор циркуля какой','почему пунктир']) assert.equal(W.plain(q,C,2),null,q);
    assert.match(W.plain('как эту палку намутить',C,2),/прямая построить|прямую построить/); });
  test('чужие бытовые слова: верх линии, «ныряет», ластик, буквы — ответ на вид вопроса; не вопрос о шаге — слой молчит',async()=>{ const bad=[];
    for(const [t,k,q,re] of [['pl',0,'самая верхняя где сидит',/^Это на шаге 2: .*высшая/],['pl',8,'где линия ныряет за бублик',/^Видна часть/],['dng2v7',2,'палка торчит из плоскости под каким углом',/^Под прямым/],
      ['dig6v7',4,'шарик на всех картинках одинаковый?',/^Да: шар/],['dig4v8',7,'что ластиком тереть',/^Участки р/],['dig5v2',7,'буковки ставить надо',/^Да/],['dng1v3',3,'а палка для указки не нужна',/^Не понял/]]){
      const a=(await ask({t,k,q})).text; if(!re.test(a)) bad.push(t+' «'+q+'» → '+a.slice(0,120)); }
    assert.deepEqual(bad,[]); });
}
