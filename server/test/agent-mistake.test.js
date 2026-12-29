/* Поиск ошибки вместе со студентом (live/mistake.js): на размытую жалобу — одна проверка за реплику, дальше по ответам «норм / не сходится / как проверить».
   data/agent-mistake.json: разговоры по 2–4 реплики и ловушки (trap), половина отложенная (hold — по ней не правят, тексты не печатаются).
   must — смысл ответа на ПОСЛЕДНЮЮ реплику (каждая строка — regex, нужны все), not — чего быть не должно, norep — последний ответ не повторяет прежние,
   flow0 — поиска ошибки в последнем ответе быть не должно. Моделей нет.
   Замер: node server/test/agent-mistake.test.js --report [-v] [--hold]   (-v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-mistake.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function talk(x){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(8e6+u),first_name:'Студент'},{who});
  const out=[]; for(const q of x.q){ const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:x.t,seed:x.seed||1}, k:x.k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,x.t+' ш'+(x.k+1)+' '+q+' → '+r.status);
    out.push({text:String(r.data.text||''), ask:r.data.ui&&r.data.ui.ask||{}}); app.clock.t+=2000; } return out; }
const yo=s=>s.replace(/ё/g,'е'), rx=s=>new RegExp(yo(s),'i');
async function run(set){ const out=[]; for(const x of set){ const R=await talk(x), last=R[R.length-1], a=last.text, miss=x.must.filter(m=>!rx(m).test(yo(a))), bad=x.not.filter(m=>rx(m).test(yo(a)));
    if(x.norep&&R.slice(0,-1).some(r=>r.text===a)) miss.push('повтор'); if(x.flow0&&last.ask.mistake) bad.push('поиск ошибки не к месту');
    out.push({x,a,R,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>({всего:L.length, верно:L.filter(r=>r.ok).length, неверных:L.filter(r=>r.bad.length).length});
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, talk, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const hold=process.argv.includes('--hold');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(process.argv.includes('-v')) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'ш'+(r.x.k+1),r.x.q.join(' / '),'\n   →',r.R.map(z=>z.text.slice(0,170)).join('\n   → '),r.bad.length?'[НЕВЕРНО '+r.bad.join(' | ')+']':'нет: '+r.miss.join(' & '));
  if(hold){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  const M=require('../lib/agent/ask/live/mistake'), S=require('../lib/agent/sites'), GEN=require('../lib/rk3/gen');
  /* Цель: отложенная ≥ 80 % с первого прогона, неверных 0, ловушки все. Пороги — сторож от отката; что вышло с первого прогона, сказано в отчёте. */
  test('разговоры: рабочая ≥ 95 %, отложенная ≥ 80 %, неверных нет',async()=>{ const o=await run(part(false,false)), h=await run(part(true,false)), s=stat(o), sh=stat(h);
    assert.ok(s.верно>=Math.ceil(s.всего*0.95),'рабочая '+s.верно+'/'+s.всего); assert.ok(sh.верно>=Math.ceil(sh.всего*0.80),'отложенная '+sh.верно+'/'+sh.всего);
    assert.deepEqual(o.concat(h).filter(r=>r.bad.length).map(r=>r.x.id),[]); });
  test('ловушки: неверных нет',async()=>{ const L=(await run(part(false,true))).concat(await run(part(true,true))); assert.deepEqual(L.filter(r=>r.bad.length).map(r=>r.x.id),[]); assert.ok(stat(L).верно>=L.length-2,'ловушки '+stat(L).верно+'/'+L.length); });
  const tasks=()=>{ const out=S.list().filter(x=>x.covered).map(x=>S.taskOf({id:x.t}));
    for(const T of GEN.TOPICS) for(let seed=1;seed<=45;seed++){ const q=GEN.make(T.id,seed,seed%3===0); if(q) out.push({q,T:q.T}); } return out; };
  test('проверки шагов: все варианты ДЗ и тетради, 45 seed каждой темы РК3 — буквы свои, чисел ответа и дыр нет',()=>{ let n=0; const bad=[];
    for(const C of tasks()){ const own=String(C.q.cond)+' '+JSON.stringify(C.q.steps.map(s=>[s.title,s.t,s.x]));
      C.q.steps.forEach((_,k)=>{ const G=M.checks(C,k), id=(C.site?C.site.t:C.q.type+'.'+C.q.seed)+' ш'+(k+1); n++;
        if(G.list.length<3) bad.push(id+' мало проверок');
        for(const a of G.list.concat(G.rest)) for(const t of [a.say,a.fix,a.redo,a.how,a.yes]){ if(/undefined|NaN|null|\{|\d+,\d/.test(t)||a.say==='') bad.push(id+' '+a.id+': '+t);
          for(const m of String(t).matchAll(/(?<![A-Za-zА-Яа-яЁё])[A-Z](?=[A-Z₀-₉′″]|(?![a-zA-Zа-яА-ЯЁё]))/g)) if(own.indexOf(m[0])<0) bad.push(id+' '+a.id+' буква '+m[0]+': '+t); }
        if(G.list.concat(G.rest).some(a=>a.id==='s-norm-rev')&&!(C.site?/мериди|центр дуги/i.test(own):['tsph','ttor','tcone'].includes(C.q.type))) bad.push(id+' радиальная нормаль не у тела вращения'); }); }
    assert.ok(n>3000,String(n)); assert.deepEqual([...new Set(bad)].slice(0,12),[]); });
  test('разговор: по одной проверке, без повторов, в конце — координаты; выход по «нашёл», вопросу и другому шагу',()=>{
    const C=require('../lib/rk3/tutor').taskOf({id:'perp',seed:1}); let t=1e6; const say=(q,k=2)=>M.turn(q,C,k,'s1',t+=1000);
    const seen=[say('что-то не сходится').text]; let r; for(let i=0;i<12;i++){ r=say('проверил, норм'); assert.ok(r,'ответ '+i); if(r.kind==='end') break; assert.ok(!seen.includes(r.text.replace(/^Хорошо, это на месте\. /,''))); seen.push(r.text); }
    assert.equal(r.kind,'end'); assert.match(r.text,/координаты точки [A-Z]/);
    M.drop('s1'); say('вышло криво'); assert.equal(say('а как это проверить').kind,'how'); assert.equal(say('нет, не сходится').kind,'fail'); assert.equal(say('ну и что переделать').kind,'redo'); assert.equal(say('должно быть так?').kind,'should');
    assert.equal(say('всё, нашёл!').kind,'found'); assert.equal(say('норм'),null);
    say('вышло криво'); assert.equal(say('а что такое горизонталь'),null); assert.equal(say('норм'),null);
    say('вышло криво'); assert.equal(say('норм',1),null);
    say('вышло криво'); t+=16*6e4; assert.equal(say('норм'),null);
    for(const q of ['норм?','почему горизонталь, а не кривая','какой лист брать','как построить кривую','сколько тут получится']) { M.drop('s1'); assert.equal(say(q),null,q); } });
}
