/* Пакет функции (tools/deploy.js → packageFiles) запускается сам по себе: распаковка во временную папку и живые маршруты агента ИЗ НЕЁ.
   Остальные тесты гоняют код репозитория и не видят файл, забытый в пакете: так из него выпала lib/agent/tools/, и все маршруты агента,
   кроме /api/agent/cfg, отвечали 500. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), os=require('os'), path=require('path');
const {execFileSync}=require('child_process');
const {packageFiles}=require('../tools/deploy.js');

const BOOT=`
const root=process.argv[1], {memoryStore}=require(root+'/server/lib/store/memory.js'), RT=require(root+'/server/lib/agent/route.js'), R={}, A={};
require(root+'/server/index.js');
const cfg=RT.fromEnv({AGENT_V2:'1',AGENT_FOLDER:'x',AGENT_SHARE:'100',AGENT_HOLD:'0',AGENT_OUT:'1',AGENT_BRIDGE:'1',AGENT_ASK:'1',AGENT_ASK_SW:'hybrid',AGENT_INTENT:'1',AGENT_ASK_MEMO:'1',AGENT_ASK_CACHE:'1',AGENT_CHAIN:'1'});
RT.register(R,A,{cfg,store:memoryStore(),now:Date.now,log:{info(){},log(){},error(){}},json:(status,data)=>({status,data}),body:r=>JSON.parse(r.body),fail:(s,m)=>{ throw new Error(s+' '+m); },limit:async()=>{}});
(async()=>{ const S={user:{id:'u_test123'}}, out={};
  for(const [k,b] of [['GET /api/agent/cfg',{}],['GET /api/agent/me',{}],['POST /api/agent/ev',{ev:[{e:'res',t:'perp',seed:1001,k:0,ok:true,h:0,src:0}]}]])
    try{ out[k]=(await A[k]({query:{},headers:{},body:JSON.stringify(b)},S)).status; }catch(e){ out[k]=String(e.message).split('\\n')[0]; }
  console.log(JSON.stringify(out)); process.exit(0); })();`;

test('пакет функции: агент работает из пакета, а не только из репозитория',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'club-pkg-'));
  try{
    for(const [name,data] of packageFiles()){ const p=path.join(dir,name); fs.mkdirSync(path.dirname(p),{recursive:true}); fs.writeFileSync(p,data); }
    const out=JSON.parse(execFileSync(process.execPath,['-e',BOOT,dir],{encoding:'utf8',cwd:dir}).trim().split('\n').pop());
    assert.deepEqual(out,{'GET /api/agent/cfg':200,'GET /api/agent/me':200,'POST /api/agent/ev':200});
  }finally{ fs.rmSync(dir,{recursive:true,force:true}); }
});
