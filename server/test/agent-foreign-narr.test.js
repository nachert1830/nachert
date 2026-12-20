/* «Пломба»: Haiku (за рубежом) — ТОЛЬКО рассказчик ВЫХОДА (AGENT_FOREIGN_ROLES=narr, по умолчанию). Сэндвич гоняется на наборах blind-v2 и set-dialog-v1
   с фейковым ProxyAPI, который записывает ВСЕ тела запросов. Проверяется: ни одного вызова понимальщика (даже когда правила не уверены); тело — только
   системная часть рассказчика + факты шага (каждое поле дословно из данных задачи); ни одной n-граммы (3+ слова) реплики студента, которой нет в
   данных задачи и системной части; ни чисел, ни подписей вне шага; ни id аккаунта, lid, email, IP, телефона, имени (они подмешаны в реплики). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path');
const {memoryStore}=require('../lib/store/memory');
const ROUTE=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake'), FR=require('../lib/agent/runtime/foreign'), T=require('../lib/rk3/tutor');
const RU=require('../lib/agent/ask/sw/rules'), NR=require('../lib/agent/ask/sw/narr');

const SETS=path.join(__dirname,'../../tools/bench/sandwich'), load=n=>JSON.parse(fs.readFileSync(path.join(SETS,'set-'+n+'.json'),'utf8'));
const sysText=m=>typeof m.content==='string'?m.content:m.content.map(p=>p.text).join('');
const resp=(status,obj)=>({ok:status>=200&&status<300, status, headers:{get:()=>'application/json'}, text:async()=>JSON.stringify(obj)});
const words=s=>String(s||'').toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я0-9₀-₉′″α-ω]+/).filter(Boolean);
const grams=(s,n)=>{ const w=words(s), o=new Set(); for(let i=0;i+n<=w.length;i++) o.add(w.slice(i,i+n).join(' ')); return o; };
const PII=' Меня зовут Иван Петров, почта ivan.petrov@mail.ru, IP 85.12.34.56, тел +7 912 345-67-89, lid L-77123.';
const SID='acct-SECRET-9f3a', LID='lid-SECRET-5b21';
const FORBID=[SID,LID,'SECRET','Иван','Петров','ivan','mail.ru','85.12.34.56','912 345','L-77123','bench'];
const KEYS=new Set(['step','of','when','rung','parts','labels','what','how','why','goal','chk','err','concept']);

/* фейковый ProxyAPI: пишет всё; рассказчику отвечает фейком 'good' */
function proxy(){ const log=[]; const http=async(url,opt)=>{ const b=JSON.parse(opt.body); log.push({url, body:b, raw:opt.body, headers:opt.headers});
  const content=(await FK.narrator('good')(b.messages)).content; return resp(200,{choices:[{message:{content}, finish_reason:'stop'}], usage:{prompt_tokens:900, completion_tokens:80}}); }; return {http, log}; }

function agent(P,roles,memo){ const c={t:Date.parse('2026-12-01T10:00:00Z')}; let ctx=null, nRead=0;
  const reader=async msgs=>{ nRead++; return {content:JSON.stringify(Object.assign(RU.understand(msgs[1].content,ctx),{src:'model'})), rub:0}; };
  const mk=()=>reader, env={AGENT_FOREIGN:'1', PROXYAPI_KEY:'test-key', AGENT_FOREIGN_TIMEOUT:'2000'}; if(roles!==undefined) env.AGENT_FOREIGN_ROLES=roles;
  const cfg={on:true, ask:true, askSw:'hybrid', askNarr:true, askMemo:!!memo, askUndModel:'x', undConf:0.6, askTimeout:2000, perHour:1e6, perDay:1e6, perAll:1e6, evHour:1e6, foreign:FR.cfgOf(env)};
  const G=ROUTE.agent({store:memoryStore(), now:()=>c.t, cfg, models:{reader, planner:FK.narrator('good'), mk}, pxHttp:P.http, foreignConsent:async()=>true});   /* пломба — о данных в запросе; согласие моста здесь дано всем (проверка согласия — agent-ask-h, llm-gate) */
  return {G, tick:m=>{ c.t+=m*6e4; }, ctx:x=>{ ctx=x; }, get nRead(){ return nRead; }}; }

/* проверка одного тела запроса к зарубежной модели */
function seal(body,q,C,errs,tag){
  const msgs=body.messages, sys=sysText(msgs[0]), usr=msgs.slice(1).map(sysText).join('\n'), all=JSON.stringify(body);
  if(/^Ты разбираешь/.test(sys)) return errs.push(tag+': вызов ПОНИМАЛЬЩИКА за рубеж');
  if(sys!==NR.SYS) errs.push(tag+': системная часть не рассказчика');
  for(const f of FORBID) if(all.indexOf(f)>=0) errs.push(tag+': в теле «'+f+'»');
  if(/[\w.+-]+@[\w-]+\.\w+/.test(usr)||/\b\d{1,3}(\.\d{1,3}){3}\b/.test(usr)||/\+?\d[\d\s()-]{9,}\d/.test(usr)) errs.push(tag+': email / IP / телефон');
  const m=usr.match(/^Шаг: [^\n]*\.\nФакты: (\{[\s\S]*\})$/); if(!m) return errs.push(tag+': тело не по форме «Шаг + Факты»');
  let b; try{ b=JSON.parse(m[1]); }catch(e){ return errs.push(tag+': факты не JSON'); }
  for(const k of Object.keys(b)) if(!KEYS.has(k)) errs.push(tag+': лишнее поле '+k);
  const s=C.q.steps[b.step-1]; if(!s) return errs.push(tag+': чужой шаг');
  const stepTxt=JSON.stringify(s), lab=new Set([].concat(b.labels||[]));
  /* каждая строка фактов — дословно из данных шага (не из реплики) */
  const strs=[].concat(b.what||[], b.goal||[], b.chk||[], b.err||[], b.how||[], b.why||[]).filter(x=>typeof x==='string');
  const base=JSON.stringify(C.q.steps)+JSON.stringify(C.q.cond||'')+JSON.stringify(C.q.given||'');
  for(const x of strs) for(const t of x.split(/(?<=[.!?])\s+/)) if(t.length>3&&base.indexOf(t.replace(/\s+/g,' ').trim())<0&&base.replace(/\s+/g,' ').indexOf(t.trim())<0) errs.push(tag+': фраза не из данных задачи: '+t.slice(0,50));
  /* числа и подписи тела — те, что есть в данных шага или в системной части */
  const okNum=new Set((stepTxt+sys+base).match(/\d+(?:[.,]\d+)?/g)||[]); for(const n of (strs.concat(b.concept||[],b.labels||[]).join(' ').match(/\d+(?:[.,]\d+)?/g)||[])) if(!okNum.has(n)) errs.push(tag+': число вне данных: '+n);
  /* n-граммы реплики (3+ слова) — только если они и так есть в данных задачи / системной части */
  const corpus=sys+' '+base, cg=grams(corpus,3); for(const g of grams(q,3)) if(usr.toLowerCase().replace(/ё/g,'е').indexOf(g)>=0&&!cg.has(g)) errs.push(tag+': n-грамма реплики в теле: «'+g+'»'); }

async function sweep(set,dialog,roles){ const P=proxy(), A=agent(P,roles,dialog), errs=[]; let turns=0, calls=0, i=0;
  const go=async(C,k,mode,q,sel,sid)=>{ const before=P.log.length; A.tick(1); A.ctx({C,k,sel:sel||undefined});
    await A.G.ask.turn({C, k, mode, text:q+(i%4===0?PII:''), sid, sel:sel||undefined, attempted:false, lid:LID}); turns++;
    for(const x of P.log.slice(before)){ calls++; seal(x.body,q+(i%4===0?PII:''),C,errs,(dialog?'d':'b')+i); } };
  if(!dialog) for(const it of set.items){ i++; const C=T.taskOf({id:it.task.t, seed:it.task.seed, k:it.k, mode:'try'}); await go(C,it.k,it.mode,it.q,it.sel,SID+i); }
  else for(const ch of set.items){ i++; for(const tu of ch.turns){ const C=T.taskOf({id:ch.task.t, seed:ch.task.seed, k:ch.k, mode:'try'}); await go(C,ch.k,ch.mode,tu.q,tu.sel,SID+'d'+i); } }
  return {errs, turns, calls, nRead:A.nRead, log:P.log}; }

test('cfgOf: роли Haiku — по умолчанию только рассказчик; und — только явно',()=>{
  assert.deepEqual(FR.rolesOf(undefined),{und:false, narr:true}); assert.deepEqual(FR.rolesOf(''),{und:false, narr:true}); assert.deepEqual(FR.rolesOf('мусор'),{und:false, narr:true});
  assert.deepEqual(FR.rolesOf('narr'),{und:false, narr:true}); assert.deepEqual(FR.rolesOf('und,narr'),{und:true, narr:true}); assert.deepEqual(FR.rolesOf('UND, NARR'),{und:true, narr:true});
  assert.deepEqual(FR.cfgOf({AGENT_FOREIGN:'1', PROXYAPI_KEY:'k'}).roles,{und:false, narr:true});
  assert.deepEqual(ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'model', AGENT_FOREIGN:'1', PROXYAPI_KEY:'k', AGENT_FOREIGN_ROLES:'und,narr'}).foreign.roles,{und:true, narr:true});
});

for(const [name,dialog] of [['blind-v2',false],['dialog-v1',true]])
  test('пломба narr: '+name+' — Haiku только рассказчик, в запросах нет данных студента',async()=>{
    const r=await sweep(load(name),dialog);   /* роли не заданы → по умолчанию narr */
    assert.ok(r.turns>100&&r.calls>20,'мало вызовов: '+r.calls+' из '+r.turns);
    assert.ok(r.nRead>0,'в гибриде неуверенные вопросы идут к модели Яндекса — набор это проверяет');
    assert.deepEqual(r.errs.slice(0,8),[]); });

test('пломба: узкое место — «und,narr» явно включает понимальщика (проверка, что ловушка работает)',async()=>{
  const set=load('blind-v2'); set.items=set.items.slice(0,12);
  const P=proxy(), http=P.http; let u=0; P.http=async(url,opt)=>{ const b=JSON.parse(opt.body); if(/^Ты разбираешь/.test(sysText(b.messages[0]))){ u++; return resp(500,{}); } return http(url,opt); };
  const c=agent(P,'und,narr',false); const C=T.taskOf({id:'perp', seed:2, k:3, mode:'try'}); c.ctx({C,k:3});
  const r=ROUTE.fromEnv({AGENT_ASK:'1', AGENT_ASK_SW:'model', AGENT_FOREIGN:'1', PROXYAPI_KEY:'k', AGENT_FOREIGN_ROLES:'und,narr'}); assert.equal(r.foreign.roles.und,true);
  const errs=[]; seal({messages:[{role:'system',content:'Ты разбираешь вопрос студента…'},{role:'user',content:'x'}]},'q',C,errs,'t'); assert.match(errs[0],/ПОНИМАЛЬЩИКА/);
  /* ловушка видит и утечку реплики в тело рассказчика, и чужой id */
  const L=NR.prompt(NR.brief(require('../lib/agent/ask/sw/middle').facts(C,3,require('../lib/agent/ask/sw/middle').resolve(RU.understand('как построить точку 1',{C,k:3}),C,3,null),{mode:'try'}),C,3,'try')), e2=[];
  seal({messages:L},'как построить точку 1',C,e2,'ok'); assert.deepEqual(e2,[]);
  const bad=JSON.parse(JSON.stringify(L)); bad[1].content+='\nстудент спросил: зачем мне переносить зелёный квадрат ('+SID+')'; const e3=[]; seal({messages:bad},'зачем мне переносить зелёный квадрат',C,e3,'bad');
  assert.ok(e3.length>=1&&e3.some(x=>/SECRET|форме/.test(x))); });
