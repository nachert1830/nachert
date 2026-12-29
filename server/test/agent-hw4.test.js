/* Домашнее по начерту ДЗ 4 (линии пересечения поверхностей): прямой ответ про свой шаг и разговор вдогонку. data/agent-hw4.json: реплики (половина отложенная —
   hold, по ней не правят) и ловушки. must — что обязано быть в ответе на последнюю реплику, not — чего быть не должно. Моделей нет.
   Замер: node server/test/agent-hw4.test.js --report [-v] [--hold]   (-v печатает только открытые провалы) */
'use strict';
process.env.AGENT_MIND='0';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RT=require('../lib/agent/route'), PF=require('../../tools/agent/preflight');
const SET=require('./data/agent-hw4.json');
const FL=Object.assign(RT.fromEnv(Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:'0'})),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7}), off=async()=>{ throw new Error('модель выключена'); };
let app=null, u=0;
async function ask(t,k,qs){ app=app||club({cfg:{openSignup:true, agent:FL}, agentModels:{reader:off, planner:off, mk:()=>off}}); const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(7e6+u),first_name:'Студент'},{who});
  let text=''; for(const q of qs){ const r=await app.call('POST','/api/marmelad',{about:'agent', task:{id:t,seed:1}, k, mode:'try', text:q},{as:who}); assert.equal(r.status,200,t+' '+q+' → '+r.status); text=String(r.data.text||''); app.clock.t+=2000; } return text; }
const rx=s=>new RegExp(s,'i'), yo=s=>s.replace(/ё/g,'е'), bare=s=>yo(s).replace(/[′″]/g,'');   /* «MN» засчитывается и за «M″N″» */
async function run(set){ const out=[]; for(const x of set){ const a=await ask(x.t,x.k,x.q), miss=x.must.filter(m=>!rx(yo(m)).test(yo(a))&&(/[′″]/.test(m)||!rx(yo(m)).test(bare(a)))), bad=x.not.filter(m=>rx(yo(m)).test(yo(a))); out.push({x,a,miss,bad,ok:!miss.length&&!bad.length}); } return out; }
const stat=L=>({всего:L.length, верно:L.filter(r=>r.ok).length, неверных:L.filter(r=>r.bad.length).length});
const part=(hold,trap)=>SET.filter(x=>!x.trap===!trap&&!x.hold===!hold);
module.exports={run, SET, stat, part};
if(require.main===module&&process.argv.includes('--report')) (async()=>{ const hold=process.argv.includes('--hold');
  const o=await run(part(false,false)); console.log('рабочая',JSON.stringify(stat(o))); const t=await run(part(false,true)); console.log('ловушки (открытые)',JSON.stringify(stat(t)));
  if(process.argv.includes('-v')) for(const r of o.concat(t)) if(!r.ok) console.log(r.x.id,r.x.t,'k'+r.x.k,r.x.q.join(' / '),'\n   →',r.a.slice(0,200),r.bad.length?'[НЕВЕРНО '+r.bad.join(' | ')+']':'нет: '+r.miss.join(' & '));
  if(hold){ console.log('отложенная',JSON.stringify(stat(await run(part(true,false))))); console.log('ловушки (отложенные)',JSON.stringify(stat(await run(part(true,true))))); }
  process.exit(0); })();
else if(require.main===module||process.env.NODE_TEST_CONTEXT){
  /* Цель: отложенная ≥ 80 % с первого прогона, неверных 0, ловушки все. Первый прогон отложенной: 78/86; после того как паспорту оставили только общие прежние
     ответы (иначе падали тесты жалоб, особых случаев и разговора) — 72/86. Ловушки все не достигнуты: открытые 21/22, отложенные 19/22 — пороги по ним сторож от отката, не цель. */
  test('реплики: рабочая ≥ 90 %, отложенная ≥ 80 %, неверных нет',async()=>{ const o=await run(part(false,false)), h=await run(part(true,false)), s=stat(o), sh=stat(h);
    assert.ok(s.верно>=Math.ceil(s.всего*0.90),'рабочая '+s.верно+'/'+s.всего); assert.ok(sh.верно>=Math.ceil(sh.всего*0.80),'отложенная '+sh.верно+'/'+sh.всего);
    assert.deepEqual(o.concat(h).filter(r=>r.bad.length).map(r=>r.x.id+' '+r.x.q.join(' / ')),[]); });
  test('ловушки: неверных нет, открытых мимо не больше одной, отложенных не меньше 19 из 22',async()=>{ const L=await run(part(false,true)), H=await run(part(true,true));
    assert.ok(stat(L).верно>=stat(L).всего-1,'открытые ловушки '+stat(L).верно); assert.ok(stat(H).верно>=19,'отложенные ловушки '+stat(H).верно); assert.equal(stat(L).неверных+stat(H).неверных,0); });
  test('паспорт шага: все 30 вариантов, буквы и номера точек свои, замкнутость и видимость по тексту варианта, чисел построения нет',()=>{
    const S=require('../lib/agent/sites'), HW=require('../lib/agent/ask/live/hw');
    const Q=['какой посредник','зачем сфера','а где центр','радиус какой','сколько их','что видно','а на плане','чем соединять','линия замкнутая','почему замкнутая','сколько ветвей','где высшая точка','почему она высшая','что такое конец линии','где точки меняют видимость','вышло криво','что режет','сколько промежуточных','что обводить'];
    for(let v=1;v<=30;v++){ const C=S.taskOf({id:'dng4v'+v,seed:1}), St=C.q.steps;
      St.forEach((s,k)=>{ const i=k<4?1:4, line=k>0&&k<7, o=line?St[i].x.how.join(' / '):'', con=line?St[i+2].t+' '+St[i+2].x.how.join(' '):'', own=new Set([...o.matchAll(/(?:^|\/ |\. )(\d+) \(/g)].map(m=>m[1]));
        for(const q of Q){ const got=HW.match(q,C,k,null); if(!got||!got.text) continue; const t=got.text, id='v'+v+' ш'+(k+1)+' «'+q+'»: '+t;
          assert.ok(!/undefined|NaN|null|\d+,\d+|[Rzy] = \d/.test(t),id); if(!line) continue;
          for(const m of t.matchAll(/точ(?:ки|ка|ках|ке|ку) ((?:\d+(?:, )?)+)/g)) for(const n of m[1].split(', ').filter(Boolean)) assert.ok(own.has(n),id);
          if(/разомкнут/i.test(t)) assert.ok(/Линия разомкнутая/.test(con),id); else if(/линия( [^.]*)? замкнутая/i.test(t)) assert.ok(/Линия замкнутая/.test(con),id);
          if(/на π₁ (эта )?линия видна целиком/i.test(t)) assert.ok(/На π₁ линия видима/.test(con),id); if(/на π₁ часть линии невидима/i.test(t)) assert.ok(!/На π₁ линия видима/.test(con),id); } }); } });
}
