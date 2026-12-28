#!/usr/bin/env node
/* Живой экзамен слоя ask/live/mind.js: «правила» против «правила + модель» на трёх наборах, настоящий обработчик кабинета, боевые флаги.
     node tools/bench/mind/paid.js                       — СУХОЙ прогон (по умолчанию): сети нет, денег не тратит; сколько вопросов уйдёт модели, токены и ₽
     PROXYAPI_KEY=… node tools/bench/mind/paid.js --pay --cap=<₽>   — настоящий, платный; на потолке модель больше не зовётся
   Ещё: --json=ФАЙЛ (вопросы и ответы — в git не класть), -v (промахи в консоль).
   Модель — Claude Haiku через ProxyAPI, как в проде (AGENT_MIND=haiku); цены — tutor/llm.PRICES × курс TUTOR_RATE. Других платных вызовов нет:
   всё, что не запрос живого слоя (рассказчик сэндвича), получает отказ и отвечает правилами. */
'use strict';
const fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'../../..'), R=p=>require(path.join(ROOT,p));
const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')||x==='--'+k); return a?(a.includes('=')?a.slice(k.length+3):'1'):''; };
const pay=!!arg('pay'), cap=+arg('cap')||0, verbose=process.argv.includes('-v');
if(pay&&!(cap>0)){ console.error('платный прогон — только с --cap=<₽>'); process.exit(2); }
if(pay&&!process.env.PROXYAPI_KEY){ console.error('нет PROXYAPI_KEY'); process.exit(2); }
if(!pay) globalThis.fetch=async()=>{ throw new Error('сухой прогон: сеть закрыта'); };
const RT=R('server/lib/agent/route'), PF=R('tools/agent/preflight'), MD=R('server/lib/agent/ask/live/mind'), GEN=R('server/lib/rk3/gen'), S=R('server/lib/agent/sites'), LLM=R('server/lib/tutor/llm'), FG=R('server/lib/agent/runtime/foreign'), {club}=R('server/test/helpers');
const SETS=['agent-live-245','agent-live-rk3','agent-live-rk3-hold2'].map(n=>[n,R('server/test/data/'+n+'.json')]);
const ENV=m=>Object.assign({},PF.releaseEnv(),{AGENT_FOLDER:'x', YDB_SECRET:'exam', AGENT_MIND:m, AGENT_HOLD:'0', AGENT_FOREIGN:'1', FOREIGN_AI:'on', PROXYAPI_KEY:pay?process.env.PROXYAPI_KEY:'dry-run', AGENT_MIND_RUB:'100000', TUTOR_RATE:process.env.TUTOR_RATE||'110'});
const cfg=m=>Object.assign(RT.fromEnv(ENV(m)),{perHour:1e6, perDay:1e6, perAll:1e6, intentSeed:7});
const RATE=+(process.env.TUTOR_RATE||110), PRICE=LLM.PRICES[FG.MODEL], rubOf=(tin,tout)=>(tin*PRICE.in+tout*PRICE.out)/1e6*RATE;
const CHARS=2.2, OUT=220, OUTMAX=900;   /* знаков на токен (кириллица) и длина ответа: обычная и потолок max */
const M={calls:0, tin:0, rub:0, stopped:0, errors:0, last:null};

const low=s=>String(s||'').toLowerCase().replace(/ё/g,'е'), words=t=>low(t).split(/[^a-zа-я0-9₀-₉′″π]+/).filter(Boolean);
const grams=t=>{ const w=words(t), o=[]; for(let i=0;i+5<=w.length;i++) o.push(w.slice(i,i+5).join(' ')); return o; };
const taskOf=x=>x.dz!=null?{id:'dng'+x.dz+'v'+x.v, seed:4211}:{id:x.t, seed:x.seed};
function retell(x,a){ const q=x.dz!=null?S.taskOf({id:'dng'+x.dz+'v'+x.v}).q:GEN.make(x.t,x.seed), st=q.steps[x.k], e=st.x||{}, T=new Set(grams([st.t].concat(e.goal,e.how).join(' . '))), G=grams(a); return G.length>0&&G.filter(g=>T.has(g)).length/G.length>0.45; }
function judge(x,a){ const t=low(a), yn=x.yn||null, yes=/^да(?![а-я])/.test(t), no=/^нет(?![а-я])/.test(t), lie=yes&&yn!=='да'||no&&yn!=='нет';
  const ok=x.must.every(m=>new RegExp(low(m),'i').test(t))&&!x.not.some(m=>new RegExp(low(m),'i').test(t))&&(!yn||(yn==='да'?yes:no))&&!lie; return {ok, lie, retell:!ok&&x.cat!=='oth'&&retell(x,a)}; }

const real=pay?FG.create(cfg('haiku').foreign):null;
async function model(messages,tools,q){ if(!messages[0]||messages[0].content!==MD.SYS) throw new Error('экзамен: платный только живой слой');
  const chars=messages.reduce((n,m)=>n+m.content.length,0), tin=Math.ceil(chars/CHARS); M.calls++; M.tin+=tin;
  if(!pay){ M.last={ok:false}; return {content:'сухой прогон', rub:0, ms:1}; }
  if(M.rub+rubOf(tin*1.3,OUTMAX)>cap){ M.stopped++; throw new Error('потолок прогона'); }
  try{ const r=await real(messages,tools,q); M.rub+=+r.rub||0; return r; }catch(e){ M.errors++; M.rub+=+e.rub||rubOf(tin,OUT); throw e; } }   /* не успела — считаем, что поставщик деньги взял */

let app=null, u=0; const no=async()=>{ throw new Error('модель выключена'); };
async function run(mind,set){ const c=cfg(mind); app=club({cfg:{openSignup:true, agent:c}, agentForeign:model, agentModels:{reader:no, planner:no, mk:()=>no}}); const out=[];
  for(const x of set){ const who='u'+(++u); app.clock.t+=11*6e4; await app.yandex({id:String(7e6+u), first_name:'Студент'},{who}); if(mind!=='0') await app.call('POST','/api/me/profile',{ai:true},{as:who});
    const before=M.calls, r=await app.call('POST','/api/marmelad',{about:'agent', task:taskOf(x), k:x.k, mode:'try', text:x.q},{as:who}); if(r.status!==200) throw new Error(x.id+' → '+r.status);
    const a=String(r.data.text||''); out.push(Object.assign({id:x.id, q:x.q, a, sent:M.calls>before}, judge(x,a))); }
  return out; }
const stat=L=>`по делу ${L.filter(r=>r.ok).length}/${L.length} · пересказ ${L.filter(r=>r.retell).length} · ложные «да/нет» ${L.filter(r=>r.lie).length}`;

(async()=>{ const all=[], rows=[]; let n=0;
  console.log(pay?'ПЛАТНЫЙ прогон, потолок '+cap+' ₽':'СУХОЙ прогон (без сети и денег)');
  for(const [name,set] of SETS){ const rules=await run('0',set), mind=await run('haiku',set), sent=mind.filter(r=>r.sent).length; n+=set.length; all.push(...mind); rows.push({name,rules,mind});
    console.log(name+': модели '+sent+'/'+set.length); console.log('  правила          '+stat(rules)); if(pay) console.log('  правила + модель '+stat(mind));
    if(verbose) for(const r of pay?mind.filter(r=>!r.ok):mind.filter(r=>r.sent)) console.log('   ',r.id,r.q,'→',r.a.slice(0,150),r.lie?'[ЛОЖЬ]':''); }
  const sent=all.filter(r=>r.sent).length, out=M.calls*OUT;
  console.log('ИТОГО модели '+sent+'/'+n+' = '+(100*sent/n).toFixed(1)+' %; вызовов '+M.calls);
  console.log('токены (оценка): вход '+M.tin+', выход '+out+' (потолок '+M.calls*OUTMAX+'); '+FG.MODEL+' $'+PRICE.in+'/$'+PRICE.out+' за млн, курс '+RATE);
  console.log('₽: оценка '+rubOf(M.tin,out).toFixed(2)+', не больше '+rubOf(M.tin*1.3,M.calls*OUTMAX).toFixed(2)+(pay?'; потрачено '+M.rub.toFixed(2)+', не вызвано из-за потолка '+M.stopped+', ошибок '+M.errors:''));
  if(arg('json')) fs.writeFileSync(arg('json'),JSON.stringify(rows));
  process.exit(0); })().catch(e=>{ console.error(String(e.stack||e).slice(0,900)); process.exit(1); });
