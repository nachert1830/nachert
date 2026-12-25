/* Сторож: server/tools/smoke.js (пакет до выкладки, боевые адреса после) и server/tools/canary-gate.js (сводка канарейки красная, а не «success»). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), path=require('path');
const SM=require('../tools/smoke'), CG=require('../tools/canary-gate'), {packageFiles}=require('../tools/deploy');
const {memoryStore}=require('../lib/store/memory'), {club}=require('./helpers'), RT=require('../lib/agent/route');
const W=n=>fs.readFileSync(path.join(__dirname,'..','..','.github','workflows',n),'utf8');

test('пакет целиком: вошедший студент обходит маршруты без единого 5xx, агент отвечает 200',()=>{
  const r=SM.pack(); assert.equal(r.boot,true,r.why); assert.deepEqual(r.rows.filter(x=>!x.ok),[]);
  const by=p=>r.rows.filter(x=>x.path===p).map(x=>x.got);
  assert.deepEqual([by('/api/agent/cfg'),by('/api/agent/me'),by('/api/agent/consent'),by('/api/me'),by('POST /api/agent/turn')],[[200],[200],[200],[200],[200,200,200]]);
  assert.ok(r.rows.length>50,'маршруты найдены в коде: '+r.rows.length); });
test('та самая поломка: из пакета выпала server/lib/agent/tools — обход красный',()=>{
  const r=SM.pack({files:packageFiles().filter(f=>!f[0].startsWith('server/lib/agent/tools/'))});
  assert.ok(r.rows.some(x=>x.path==='/api/agent/me'&&!x.ok)); });
test('пакет не запускается вовсе — boot:false с причиной',()=>{
  const r=SM.pack({files:packageFiles().filter(f=>f[0]!=='server/lib/http.js')}); assert.equal(r.boot,false); assert.match(r.why,/http/); });

const srv=codes=>{ const n={}; return {n,fetch:async u=>{ const p=new URL(u).pathname, c=codes[p]; n[p]=(n[p]||0)+1; const v=Array.isArray(c)?c[Math.min(n[p]-1,c.length-1)]:c; if(!v) throw new Error('нет сети'); return {status:v}; }}; };
const L=[['/a',200],['/b',401]];
test('боевые адреса: разовый сбой прощается повтором, постоянный 500, 404 и молчание — нет; здоровые повторно не дёргаются',async()=>{
  let s=srv({'/a':200,'/b':[500,401]}), r=await SM.live({base:'https://x',list:L,fetch:s.fetch,pause:0}); assert.ok(r.every(x=>x.ok)); assert.deepEqual(s.n,{'/a':1,'/b':2});
  for(const bad of [500,404,200,0]){ s=srv({'/a':200,'/b':bad}); r=await SM.live({base:'https://x',list:L,fetch:s.fetch,pause:0,tries:3}); assert.deepEqual([r[0].ok,r[1].ok,r[1].got,s.n['/b']],[true,false,bad,3]); } });
test('ожидаемые коды LIVE — те, что даёт приложение без входа',async()=>{
  const c=club({cfg:{agent:RT.fromEnv({AGENT_V2:'1',AGENT_BRIDGE:'1',AGENT_FOLDER:'x'})}});
  for(const [p,want] of SM.LIVE){ if(p==='/'||/^\/api\/(pay|rk3)/.test(p)) continue; assert.equal((await c.call('GET',p,undefined,{as:'гость'})).status,want,p); }
  const off=club({}); assert.equal((await off.call('GET','/api/agent/cfg',undefined,{as:'гость'})).status,404,'без AGENT_V2 — 404, сторож это видит'); });

const NOW=Date.parse('2026-12-25T12:00:00Z'), TD=Math.floor((NOW+3*36e5)/864e5), ON={on:true,share:100};
async function canary(o){ const s=memoryStore(null); if(o.body!==null) await s.put('ag_ix',{h:'canary',r:'latest',at:o.at||NOW-6e4,body:Object.assign({codes:[],students:{on:0,hold:0,ctl:0}},o.body)});
  for(const [i,u] of (o.users||[]).entries()) await s.put('users',Object.assign({id:'u'+i,name:'Секретное Имя',role:'member',lastSeen:NOW-36e5,lastLogin:NOW-5*864e5},u));
  for(const [i,d] of (o.solved||[]).entries()) if(d!=null) await s.put('progress',{id:'u'+i,data:{nch2_rk3p:JSON.stringify({t:{perp:{r:[[d-9,1,0],[d,1,0]]}},x:{}})},mt:{}});
  const g=await CG.gate({store:s,cfg:o.cfg||ON,now:NOW}), log=[]; return {g,code:CG.print(g,x=>log.push(x)),log:log.join('\n')}; }
test('канарейка: студент сегодня решал задачи, в агенте ноль — красный; имён и чисел в логе нет',async()=>{
  const r=await canary({body:{codes:['no_students']},users:[{}],solved:[TD]}); assert.equal(r.code,1); assert.deepEqual(r.g.red,['no_agent_students']);
  assert.match(r.log,/^::error::ТРЕВОГА/); assert.doesNotMatch(r.log,/Секретное|u0|\d+ студ/); });
test('канарейка: зашёл, но не решал; решал вчера; решал гостем и вошёл сегодня; админ; откат AGENT_SHARE=0; студенты в агенте — не тревога',async()=>{
  for(const o of [{body:{codes:['no_students']}},{body:{},users:[{}]},{body:{},users:[{}],solved:[TD-1]},{body:{},users:[{lastLogin:NOW-36e5}],solved:[TD]},{body:{},users:[{role:'admin'},{lastSeen:NOW-3*864e5},{blocked:true}],solved:[TD,TD,TD]},{body:{},users:[{}],solved:[TD],cfg:{on:true,share:0}},{body:{students:{on:2}},users:[{}],solved:[TD]}]) assert.equal((await canary(o)).code,0); });
test('канарейка: errors и breaker — красный, leak и cost — предупреждение; сводки нет или старая — красный; нет ключей базы — красный',async()=>{
  const st={on:1}; assert.deepEqual((await canary({body:{codes:['errors','breaker'],students:st}})).g.red,['errors','breaker']);
  const w=await canary({body:{codes:['leak','cost'],students:st}}); assert.equal(w.code,0); assert.match(w.log,/::warning::/);
  assert.deepEqual((await canary({body:null})).g.red,['stale']); assert.deepEqual((await canary({body:{students:st},at:NOW-7*36e5})).g.red,['stale']);
  const L0=console.log; let out=''; console.log=x=>{ out+=x; }; try{ assert.equal(await CG.main([],{AGENT_V2:'1'}),1); }finally{ console.log=L0; } assert.match(out,/no_access/); });

test('признак «решал» — та же запись, что пишет сайт: ключ rk3p, addRes кладёт день первым и там же зовёт AGW.res',()=>{
  const h=fs.readFileSync(path.join(__dirname,'..','..','new','index.html'),'utf8'), f=h.slice(h.indexOf('function addRes('),h.indexOf('function addRes(')+3000);
  assert.match(h,/const KEY='rk3p'/); assert.match(f,/st\.r=\(st\.r\|\|\[\]\)\.concat\(\[\[d,/); assert.match(f,/AGW\.res\(/); assert.match('nch2_rk3p',require('../../lk/lib/sync').KEY); });

test('workflow: пакет проверяется до «Развернуть», боевые адреса — после; ворота — после сводки и при любом её исходе',()=>{
  const y=W('club.yml'), at=s=>{ const i=y.indexOf(s); assert.ok(i>0,s); return i; };
  assert.ok(at('smoke.js --package')<at('deploy.js --write-front')); assert.ok(at('smoke.js --live')>at('deploy.js --write-front'));
  assert.doesNotMatch(y.slice(at('smoke.js --live')-300,at('smoke.js --live')),/continue-on-error/);
  const c=W('agent-canary.yml'); assert.ok(c.lastIndexOf('canary-gate.js')>c.indexOf('canary-report.js --live --hours=24')); assert.doesNotMatch(c,/continue-on-error/); });
