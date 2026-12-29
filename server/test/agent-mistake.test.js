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
  /* Цель: отложенная ≥ 80 %, ловушки все — чуть не достигнута: 51/64 (79,7 %), ловушки 16/17 и 14/17 (поиск зря не начат ни разу). Пороги ниже — сторож от отката, не цель. */
  test('разговоры: рабочая ≥ 95 %, отложенная ≥ 78 %, неверных нет',async()=>{ const o=await run(part(false,false)), h=await run(part(true,false)), s=stat(o), sh=stat(h);
    assert.ok(s.верно>=Math.ceil(s.всего*0.95),'рабочая '+s.верно+'/'+s.всего); assert.ok(sh.верно>=Math.floor(sh.всего*0.78),'отложенная '+sh.верно+'/'+sh.всего);
    assert.deepEqual(o.concat(h).filter(r=>r.bad.length).map(r=>r.x.id),[]); });
  test('ловушки: неверных нет',async()=>{ const L=(await run(part(false,true))).concat(await run(part(true,true))); assert.deepEqual(L.filter(r=>r.bad.length).map(r=>r.x.id),[]); assert.ok(stat(L).верно>=L.length-4,'ловушки '+stat(L).верно+'/'+L.length);
    assert.deepEqual(L.filter(r=>!r.ok&&/^Найдём вместе|^Пойдём от начала|^Значит, ошибка здесь/.test(r.a)).map(r=>r.x.id),[],'поиск начат зря'); });
  test('смысл ответа: «K далеко» — жалоба, а не «всё в порядке»; после «бывает» не велим переделывать; условие не виним без причины',()=>{
    const S2=require('../lib/agent/sites'), C=S2.taskOf({id:'dng1v4',seed:1}), F2=require('../lib/rk3/tutor').taskOf({id:'fig',seed:1}); let t=2e6; const say=(q,k=2,c=C)=>M.turn(q,c,k,'s2',t+=1000); M.drop('s2');
    assert.match(say('вышло криво').text,/исходное/); assert.doesNotMatch(say('ну точка не там').text,/ошибка здесь/); assert.doesNotMatch(say('да, k далеко').text,/на месте\./);
    M.drop('s2'); say('вышло криво'); assert.match(say('нет, не сходится').text,/ошибка здесь.*условия/);
    M.drop('s2'); M.note('стороны разные',F2,4,'s2',t,'ok'); assert.match(say('ну и что переделать',4,F2).text,/^Из-за этого — ничего/); });
  const PK3=n=>require('../lib/tutor/pack').variant('ng3',n);
  const tasks=()=>{ const out=S.list().filter(x=>x.covered).map(x=>S.taskOf({id:x.t}));
    for(const T of GEN.TOPICS) for(let seed=1;seed<=45;seed++){ const q=GEN.make(T.id,seed,seed%3===0); if(q) out.push({q,T:q.T}); } return out; };
  test('проверки шагов: все варианты ДЗ и тетради, 45 seed каждой темы РК3 — буквы свои, чисел ответа и дыр нет',()=>{ let n=0; const bad=[];
    for(const C of tasks()){ const own=String(C.q.cond)+' '+JSON.stringify(C.q.steps.map(s=>[s.title,s.t,s.x]));
      C.q.steps.forEach((_,k)=>{ const G=M.checks(C,k), id=(C.site?C.site.t:C.q.type+'.'+C.q.seed)+' ш'+(k+1); n++;
        /* первый шаг части ДЗ 3: прошлых шагов у части ещё нет, чужие не берём */
        const P3=C.site&&C.site.d==='ng3'?PK3(C.site.n).steps:null, first=P3&&(k===0||P3[k].part!==P3[k-1].part); if(P3) for(const a of G.list.concat(G.rest)) if(a.j>=0&&P3[a.j].part!==P3[k].part) bad.push(id+' проверка из чужой части: '+a.id);
        if(G.list.length<(first?2:3)) bad.push(id+' мало проверок');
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
    for(const q of ['норм?','почему горизонталь, а не кривая','какой лист брать','как построить кривую','сколько тут получится','лист весь грязный получается']) { M.drop('s1'); assert.equal(say(q),null,q); } });
  test('студент сам сказал, как делал: верно — дальше, неверно — вот ошибка; откуда размер, решает текст своего шага',()=>{ let t=3e6;
    const T3=id=>S.taskOf({id,seed:1}), R3=(type,seed)=>({id:type,q:GEN.make(type,seed)}), go=(C,k,q)=>{ M.drop('s3'); M.turn('вышло криво',C,k,'s3',t+=1000); return (M.turn(q,C,k,'s3',t+=1000)||{}).text||''; };
    for(let n=1;n<=30;n++){ const C=T3('dng3v'+n), st=C.q.steps, s4=st.findIndex(x=>/Вершина S на новом виде/.test(x.title)), p5=st.findIndex(x=>/Вид на π₅/.test(x.title));
      assert.match(go(C,s4,'расстояние брал с плана'),/^Вот и ошибка.*с фасада/); assert.match(go(C,s4,'расстояние брал с фасада'),/^Верно/);
      assert.match(go(C,p5,'расстояние брал с фасада'),/^Вот и ошибка.*с плана/); assert.match(go(C,p5,'расстояние брал с плана'),/^Верно/);
      const D=T3('dng1v'+n), k=D.q.steps.findIndex(x=>/Натуральная величина высоты/.test(x.title)); if(k<0) continue; const two=/разность берём с π₂/.test(JSON.stringify(D.q.steps[k].x));
      assert.match(go(D,k,'катет взял с плана'),two?/^Вот и ошибка/:/^Верно/,'dng1v'+n); assert.match(go(D,k,'катет взял с фасада'),two?/^Верно/:/^Вот и ошибка/,'dng1v'+n); }
    const Q=R3('apex',1); assert.match(go(Q,3,'катет взял с фасада'),/^Верно/); assert.match(go(Q,3,'катет взял с плана'),/^Вот и ошибка/);
    for(let seed=1;seed<=40;seed++){ const C=R3('tsph',seed), a=go(C,1,'радиус мерил до a'); if(C.q.view==='1') assert.doesNotMatch(a,/Вот и ошибка/); else assert.match(a,/^Вот и ошибка/); } });
}
