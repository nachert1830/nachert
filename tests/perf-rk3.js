/* ═══════════ Скорость экрана РК3 на телефоне (05.12, критика п. 5: 13 с на Slow 4G, 21 с на Fast 3G) ═══════════
   Как у GitHub Pages: gzip для текста, Cache-Control: max-age=600. iPhone 13 в Playwright, процессор ×4, сеть — эмуляция CDP:
   Slow 4G (RTT 150 мс, 1,6 Мбит/с) и Fast 3G (RTT 562 мс, 1,44 Мбит/с), как в Lighthouse.
   Меряет время от начала перехода до плана РК3 на экране (#/ng/rk3: видны шаги .rkq-steps li) — первый вход (пустой кеш)
   и повторный (тот же браузер, кеш и сервис-воркер), плюс число запросов и байт по сети при первом входе.
   API подготовки — настоящий серверный код (tests/rk3.js → _srv), его запросы не замедляются.
   node tests/perf-rk3.js [--net=4g|3g|all] [--runs=2] */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), zlib=require('zlib'), ROOT=path.join(__dirname,'..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.ico':'image/x-icon'};
const NETS={'none':{name:'без сети',latency:0,downloadThroughput:-1,uploadThroughput:-1},'4g':{name:'Slow 4G',latency:150,downloadThroughput:1.6e6/8*.9,uploadThroughput:.75e6/8*.9},'3g':{name:'Fast 3G',latency:562.5,downloadThroughput:1.6e6/8*.9,uploadThroughput:.75e6/8*.9}};
const CPU=+(process.argv.find(x=>x.startsWith('--cpu='))||'--cpu=4').split('=')[1];
const arg=k=>{ const a=process.argv.find(x=>x.startsWith('--'+k+'=')); return a?a.split('=')[1]:null; };
function serve(){ return new Promise(res=>{ const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    const ext=path.extname(p), type=TYPES[ext]||'application/octet-stream', h={'content-type':type,'cache-control':'max-age=600'}; let body=fs.readFileSync(p);
    if(/text|javascript|json|svg|manifest/.test(type)&&/gzip/.test(q.headers['accept-encoding']||'')){ body=zlib.gzipSync(body,{level:6}); h['content-encoding']='gzip'; }
    const et='"'+require('crypto').createHash('md5').update(body).digest('hex').slice(0,16)+'"'; h.etag=et;   /* как у Pages: ETag и 304 */
    if(q.headers['if-none-match']===et){ r.writeHead(304,{etag:et,'cache-control':'max-age=600'}); return r.end(); }
    h['content-length']=body.length; r.writeHead(200,h); r.end(body); }).listen(0,'127.0.0.1',()=>res(srv)); }); }
async function one(br,base,net,_srv){ const {devices}=require('playwright'), ctx=await br.newContext(devices['iPhone 13']), out={};
  await ctx.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); }catch(e){} });
  const page=await ctx.newPage(), cdp=await ctx.newCDPSession(page);
  await _srv(page,base+'/');
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions',Object.assign({offline:false},NETS[net]));
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:CPU});
  let reqs=0, bytes=0; cdp.on('Network.loadingFinished',e=>{ reqs++; bytes+=e.encodedDataLength||0; });
  const go=async()=>{ const t0=Date.now(); await page.goto(base+'/new/#/ng/rk3',{waitUntil:'commit',timeout:120000});
    await page.waitForFunction(()=>document.querySelectorAll('.rkq-steps li').length>=11&&[...document.querySelectorAll('.rkq-steps li')].some(x=>x.offsetParent),null,{timeout:120000,polling:100});
    const seen=Date.now()-t0; await page.waitForFunction(()=>window.RK3P&&!document.getElementById('view').dataset.snap&&document.querySelectorAll('.rkq-steps li').length>=11,null,{timeout:120000,polling:100});
    return [seen,Date.now()-t0]; };
  [out.cold,out.coldLive]=await go(); out.reqs=reqs; out.kb=Math.round(bytes/1024);
  await page.waitForTimeout(+(process.env.PAUSE||10000));   /* сервис-воркер успевает закешировать оболочку */
  const p2=await ctx.newPage(); await _srv(p2,base+'/'); const c2=await ctx.newCDPSession(p2);
  await c2.send('Network.enable'); await c2.send('Network.emulateNetworkConditions',Object.assign({offline:false},NETS[net])); await c2.send('Emulation.setCPUThrottlingRate',{rate:CPU});
  { const t0=Date.now(); await p2.goto(base+'/new/#/ng/rk3',{waitUntil:'commit',timeout:120000});
    await p2.waitForFunction(()=>document.querySelectorAll('.rkq-steps li').length>=11&&[...document.querySelectorAll('.rkq-steps li')].some(x=>x.offsetParent),null,{timeout:120000,polling:100}); out.warm=Date.now()-t0;
    await p2.waitForFunction(()=>window.RK3P&&!document.getElementById('view').dataset.snap&&document.querySelectorAll('.rkq-steps li').length>=11,null,{timeout:120000,polling:100}); out.warmLive=Date.now()-t0; }
  await ctx.close(); return out; }
async function run(){ const which=arg('net')||'all', runs=+arg('runs')||1, nets=which==='all'?['4g','3g']:[which];
  const srv=await serve(), base='http://127.0.0.1:'+srv.address().port, {chromium}=require('playwright'), br=await chromium.launch(), {_srv}=require('./rk3.js'), res={};
  try{ for(const n of nets){ const R=[]; for(let i=0;i<runs;i++) R.push(await one(br,base,n,_srv)); const med=k=>R.map(x=>x[k]).sort((a,b)=>a-b)[R.length>>1];
      res[n]={cold:med('cold'),coldLive:med('coldLive'),warm:med('warm'),warmLive:med('warmLive'),reqs:med('reqs'),kb:med('kb')};
      console.log('РК3 · '+NETS[n].name+', CPU ×'+CPU+': первый вход — план на экране '+(res[n].cold/1000).toFixed(1)+' с, работает '+(res[n].coldLive/1000).toFixed(1)+' с ('+res[n].reqs+' запросов, '+res[n].kb+' КБ); повторный — '+(res[n].warm/1000).toFixed(1)+' с / '+(res[n].warmLive/1000).toFixed(1)+' с'); } }
  finally{ await br.close(); srv.close(); }
  return res; }
if(require.main===module) run().catch(e=>{ console.error(e); process.exit(1); });
module.exports={run};
