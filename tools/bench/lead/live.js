#!/usr/bin/env node
/* Прогон наставника (ask/lead.js) на разговорах talks.js через настоящий ход агента.
   node tools/bench/lead/live.js                       — бесплатно: модель подменена, проверяется только обвязка
   PROXYAPI_KEY=… node tools/bench/lead/live.js --live --max-rub=10 [--no-second] [--json=ФАЙЛ] — ПЛАТНО, только с разрешения владельца
   Данных студентов нет. В лог — числа, разговоры — в JSON: их читает человек. */
'use strict';
const path=require('path'), R=path.join(__dirname,'../../../server/lib/'), fs=require('fs'), arg=k=>{ const a=process.argv.find(x=>x===('--'+k)||x.startsWith('--'+k+'=')); return a?a.split('=')[1]||true:null; };
const S=require(R+'agent/sites'), RT=require(R+'agent/route'), FR=require(R+'agent/runtime/foreign'), LD=require(R+'agent/ask/lead'), GATE=require(R+'llm-gate'), {memoryStore}=require(R+'store/memory'), talks=require('./talks');
const live=!!arg('live'), max=Math.min(40,+arg('max-rub')||5), second=!arg("no-second"), key=process.env.PROXYAPI_KEY||'';
if(live&&!key){ console.error('нет PROXYAPI_KEY'); process.exit(1); }
const ENV={AGENT_V2:'1',AGENT_ASK:'1',AGENT_ASK_SW:'hybrid',AGENT_ASK_MEMO:'1',AGENT_INTENT:'1',AGENT_MIND:'0',AGENT_HOLD:'0',AGENT_FOREIGN:'1',FOREIGN_AI:'on',PROXYAPI_KEY:key||'x'};
let spent=0; const px=FR.create(FR.cfgOf(ENV),{http:GATE.http((...a)=>fetch(...a))});
const fake=async m=>/второй преподаватель/.test(m[0].content)?{content:'{"ok":true}',rub:0}:({content:JSON.stringify({move:/назначение: (\w+)/.exec(m[1].content)?.[1]||'explain', text:'Посмотри на свой чертёж: что ты уже провёл на этом шаге?', v:null, facts:null, claim:null, show:[], say:[]}),rub:0});
const call=async(m,t,q)=>{ if(!live) return fake(m); if(spent>=max) throw new Error('потолок прогона'); try{ const r=await px(m,t,q); spent+=r.rub||0; return r; }catch(e){ spent+=0.1; /* оборванный вызов мог быть списан */ throw e; } };
async function one(t,i){ const no=async()=>{ throw new Error('нет модели'); }, C=S.taskOf({id:t.task}), G=RT.agent({store:memoryStore(),cfg:Object.assign(RT.fromEnv(ENV),{intentSeed:7}),models:{reader:no,planner:no,mk:()=>no},iamToken:()=>''});
  const L=LD.create({call, timeout:live?12000:6000, second}), out=[]; for(const u of t.turns){ const r=await G.ask.turn({C,k:t.k,mode:'try',text:u.q,sid:'bot'+i,attempted:false,aiOk:false}), rules=r.text, m=await L.turn({C,k:t.k,mode:'try',text:u.q,sid:'bot'+i},r,{labels:[...new Set(C.q.steps.slice(0,t.k+1).concat({it:C.q.given||[]}).flatMap(s=>(s.it||[]).map(x=>x&&x.l).filter(Boolean)))]});
    out.push({q:u.q, want:u.want, rules, ok:m.ok, move:m.move||null, text:m.text||null, first:m.first||null, why:m.why||null, fix:m.fix, ms:m.ms, rub:m.rub, show:m.show, say:m.say}); } return {task:t.task,k:t.k,who:t.who,turns:out}; }
(async()=>{ const res=[]; for(let i=0;i<talks.length;i+=5) res.push(...await Promise.all(talks.slice(i,i+5).map((t,j)=>one(t,i+j)))); const A=res.flatMap(r=>r.turns), n=A.length, pc=x=>Math.round(100*x/n)+' %', ms=A.map(a=>a.ms).sort((a,b)=>a-b);
  console.log(live?'ЖИВОЙ ПРОГОН':'вхолостую', 'реплик',n,'| ответила модель',pc(A.filter(a=>a.ok).length),'| с первого раза',pc(A.filter(a=>a.ok&&!a.fix).length),'| после исправления',pc(A.filter(a=>a.ok&&a.fix).length),'| уместный ход',pc(A.filter(a=>a.want.includes(a.move)).length),'| медиана',ms[n>>1],'мс | 95 %',ms[Math.floor(n*.95)],'мс | ₽',spent.toFixed(2));
  const W={}; A.forEach(a=>{ const w=a.first||(!a.ok&&a.why); if(w){ const k=w.replace(/[:«].*/,'').trim(); W[k]=(W[k]||0)+1; } }); console.log('не пропустил аптекарь:',JSON.stringify(W)); if(arg('json')) fs.writeFileSync(arg('json'),JSON.stringify(res,null,1)); })();
