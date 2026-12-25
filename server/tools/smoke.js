#!/usr/bin/env node
/* Сторож выкладки кабинета: отвечает ли сервер, а не только «выложился». Модель не вызывается, в базу ничего не пишется, тела ответов
   не читаются и не печатаются (журнал Actions открытый) — только адрес маршрута и код.
     node server/tools/smoke.js --package          — ДО выкладки: пакет функции (deploy.js → packageFiles) распаковывается во временную папку,
        и вошедший студент (вымышленный, база в памяти, сеть закрыта) обходит все GET-маршруты кабинета и ход агента. 5xx — выкладки нет.
        Флаги — боевые (club.yml и agent-flags.env). Новые маршруты попадают в обход сами: список берётся из кода пакета.
     node server/tools/smoke.js --live [--url=…]   — ПОСЛЕ выкладки: боевые адреса без входа. Адрес — из lk/config.js.
   Почему двое ворот: без входа /api/agent/* отвечает 401 раньше, чем грузится код агента. Живая проверка видит упавшую функцию, шлюз, базу
   и пропавшие маршруты (404), но не сбой внутри маршрута вошедшего — его ловит --package. */
'use strict';
const fs=require('fs'), os=require('os'), path=require('path');
const ROOT=path.join(__dirname,'..','..');

/* без входа: какой код правильный. Агент: 401 — маршрут есть и требует входа; 404 — маршруты не зарегистрированы (AGENT_V2 потерялся) */
const LIVE=[
  ['/api/config',200],['/',200],
  ['/api/agent/cfg',401],['/api/agent/me',401],['/api/agent/consent',401],
  ['/api/me',401],['/api/progress',401],['/api/ask',401],
  ['/api/pay/plans',200],['/api/rk3/info',200],['/api/rk3/topics',[200,401,402]],['/api/rk3/theory',[200,401,402]]];   /* РК3 открыт всем (RK3_OPEN); закроют доступ — 401 / 402, это не поломка */

const wait=ms=>new Promise(r=>setTimeout(r,ms));
/* o: {base, fetch?, tries?, pause?, timeout?, list?} → [{path, want, got, ok}]; повторяются только упавшие */
async function live(o){ const f=o.fetch||fetch, tries=o.tries||4, out=(o.list||LIVE).map(([p,want])=>({path:p,want,got:0,ok:false}));
  for(let i=0;i<tries;i++){ const bad=out.filter(x=>!x.ok); if(!bad.length) break; if(i) await wait(o.pause==null?15000:o.pause);
    for(const x of bad){ try{ const r=await f(o.base+x.path,{redirect:'manual',signal:AbortSignal.timeout(o.timeout||20000)}); x.got=r.status; if(r.body&&r.body.cancel) await r.body.cancel(); }
      catch(e){ x.got=0; } x.ok=[].concat(x.want).includes(x.got); } }
  return out; }
const say=x=>x.path+' → '+(x.got||'нет ответа')+(x.want?' (должно быть '+[].concat(x.want).join(' или ')+')':'');
function apiUrl(){ const m=/CLUB_API='(https:\/\/[^']+)'/.exec(fs.readFileSync(path.join(ROOT,'lk','config.js'),'utf8')); return m?m[1].replace(/\/$/,''):''; }

/* обход пакета — в отдельном процессе и только из распакованной папки: забытый файл виден как 500 */
const WALK=`
const root=process.argv[1], fs=require('fs'), path=require('path'), crypto=require('crypto');
global.fetch=async()=>{ throw new Error('сеть закрыта'); };
require(root+'/server/index.js');
const {fromEnv}=require(root+'/server/lib/config'), {createApp}=require(root+'/server/lib/app'), {memoryStore}=require(root+'/server/lib/store/memory'), {botClient}=require(root+'/server/lib/telegram');
const keys=new Set(), walk=d=>{ for(const f of fs.readdirSync(d)){ const p=path.join(d,f); if(fs.statSync(p).isDirectory()){ if(f!=='hq') walk(p); continue; }
  if(/\\.js$/.test(f)) for(const m of fs.readFileSync(p,'utf8').matchAll(/['"\`]GET (\\/api\\/[a-z0-9\\/_-]+)['"\`]\\s*\\]\\s*=/gi)) keys.add(m[1]); } }; walk(root+'/server/lib');
const origin='https://smoke.invalid', cfg=Object.assign(fromEnv(process.env),{origin,secure:true,fronts:[origin]}), store=memoryStore(null), t=Date.now(), errs=[];
const say=(...a)=>errs.push(a.map(String).join(' ').split('\\n')[0].slice(0,160)), log={log(){},info(){},warn(){},error:say};
const app=createApp({cfg,store,clock:()=>Date.now(),log,bot:botClient({dev:true,outbox:[]}),fetch:global.fetch,iamToken:()=>''});
const who=async(id,role)=>{ const tok=crypto.randomBytes(24).toString('base64url'), h=crypto.createHash('sha256').update(tok).digest('hex');
  await store.put('users',{id,name:'Проверка',role,method:'email',createdAt:t,lastSeen:t,consent:{}});
  for(const k of new Set([h,Buffer.from(h,'hex').toString('base64url'),require(root+'/server/lib/crypto').sha256(tok)])) await store.put('sessions',{id:k,userId:id,csrf:'x',createdAt:t,lastSeen:t,expiresAt:t+864e5});
  return tok; };
(async()=>{ const st=await who('u_smoke1','member'), ad=await who('u_smoke2','admin'), out=[];
  const call=async(method,p,tok,body)=>{ errs.length=0; const r=await app.handle({method,path:p,query:{},headers:{authorization:'Bearer '+tok,'content-type':'application/json',origin,'user-agent':'smoke'},body:body?JSON.stringify(body):'',ip:'127.0.0.1',cookies:{}});
    out.push({path:(method==='GET'?'':method+' ')+p,got:r.statusCode,why:errs[0]||''}); };
  for(const k of [...keys].sort()) await call('GET',k,/\\/admin\\//.test(k)?ad:st);
  const task={id:'perp',seed:1001};
  await call('POST','/api/agent/ev',st,{ev:[{e:'res',t:'perp',seed:1001,k:0,ok:true,h:0,src:0}]});
  await call('POST','/api/agent/out',st,{ev:[{e:'res',t:'perp',seed:1001,k:0,ok:true,h:0,src:0}]});
  for(const text of ['с чего начать?','не понял, объясни проще','почему так?']) await call('POST','/api/agent/turn',st,{task,k:0,mode:'try',text});
  fs.writeFileSync(process.argv[2],JSON.stringify(out)); process.exit(0);
})().catch(e=>{ console.error(e); process.exit(1); });`;

/* боевые флаги без ключей: зарубежная и отечественная модели недоступны, ступени без модели обязаны ответить сами */
function envFor(){ const e=require('../../tools/agent/preflight').releaseEnv(), y=fs.readFileSync(path.join(ROOT,'.github','workflows','club.yml'),'utf8');
  for(const m of y.matchAll(/^ {10}([A-Z][A-Z0-9_]+): '([^'$]*)'/gm)) if(!(m[1] in e)) e[m[1]]=m[2];   /* RK3_OPEN, FOREIGN_AI, MM_YA — тоже боевые */
  return Object.assign({EYES_FOLDER:'smoke',PATH:process.env.PATH,ORIGIN:'https://smoke.invalid',YDB_SECRET:'smoke',YDB_KEY_ID:'smoke',YDB_DOCAPI_ENDPOINT:'https://smoke.invalid',TG_BOT_TOKEN:'1:smoke',TG_BOT_NAME:'smoke',TG_WEBHOOK_SECRET:'smoke'},e); }
/* o: {files?} — [[имя, данные]] (для теста: пакет без файла) */
function pack(o){ const files=(o&&o.files)||require('./deploy').packageFiles(), dir=fs.mkdtempSync(path.join(os.tmpdir(),'club-smoke-')), res=path.join(dir,'smoke-out.json');
  try{ for(const [name,data] of files){ const p=path.join(dir,name); fs.mkdirSync(path.dirname(p),{recursive:true}); fs.writeFileSync(p,data); }
    const r=require('child_process').spawnSync(process.execPath,['-e',WALK,dir,res],{cwd:dir,env:envFor(),encoding:'utf8',timeout:180000});
    if(r.status!==0||!fs.existsSync(res)) return {boot:false,why:String(r.stderr||r.error||'').split('\n').find(l=>/Error|Cannot/.test(l))||'код '+r.status,rows:[]};
    return {boot:true,rows:JSON.parse(fs.readFileSync(res,'utf8')).map(x=>Object.assign(x,{ok:x.got<500}))}; }
  finally{ fs.rmSync(dir,{recursive:true,force:true}); } }

async function main(argv){ const arg=k=>{ const a=argv.find(x=>x.startsWith('--'+k+'=')); return a?a.slice(k.length+3):''; };
  if(argv.includes('--package')){ const r=pack(), bad=r.rows.filter(x=>!x.ok);
    if(!r.boot){ console.log('::error::Пакет функции не запускается, выкладки не будет: '+r.why); return 1; }
    bad.forEach(x=>console.log('  '+say(x)+(x.why?' — '+x.why:'')));
    if(bad.length){ console.log('::error::Пакет функции сломан, выкладки не будет. Для вошедшего студента: '+bad.map(say).join('; ')); return 1; }
    console.log('Пакет функции: ok, маршрутов '+r.rows.length+', ни одного 5xx'); return 0; }
  if(argv.includes('--live')){ const base=(arg('url')||apiUrl()).replace(/\/$/,''); if(!base){ console.log('::error::Нет адреса API в lk/config.js — проверить нечего'); return 1; }
    const rows=await live({base}); rows.forEach(x=>console.log((x.ok?'  ok  ':'  СБОЙ ')+say(x))); const bad=rows.filter(x=>!x.ok);
    if(bad.length){ console.log('::error::Выложено, но сервер отвечает неправильно: '+bad.map(say).join('; ')); return 1; }
    console.log('Боевые адреса: ok'); return 0; }
  console.error('нужен --package или --live'); return 2; }
if(require.main===module) main(process.argv.slice(2)).then(c=>process.exit(c)).catch(e=>{ console.log('::error::Проверка сама упала: '+String(e&&e.message||e).split('\n')[0]); process.exit(1); });
module.exports={live,pack,LIVE,WALK,main};
