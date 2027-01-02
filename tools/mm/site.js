/* Общий стенд для инструментов Мармелада: поднимает копию сайта /new/ на свободном порту и открывает её в Chromium
   (сеть наружу закрыта, занавеска снята). withSite(async (page, base) => …). */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
async function withSite(fn,o){ o=o||{};
  const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'content-type':TYPES[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); });
  await new Promise(res=>srv.listen(0,'127.0.0.1',res)); const base='http://127.0.0.1:'+srv.address().port;
  const {chromium,devices}=require('playwright'), br=await chromium.launch({args:['--no-proxy-server']});
  try{ const ctx=await br.newContext(o.phone?devices['iPhone 13']:{viewport:{width:1280,height:860}});
    await ctx.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); localStorage.setItem('mm_ai','{"v":1}');}   /* согласие на модель уже дано (карточка — tests/ask-once.js) */catch(e){} });
    await ctx.route(u=>!u.href.startsWith(base),r=>r.abort());
    const page=await ctx.newPage(); page.errors=[]; page.on('pageerror',e=>page.errors.push(e.message));
    await page.goto(base+'/new/'+(o.hash||'#/')); await page.waitForFunction(()=>window.MM&&window.GLOSS&&window.DZR,null,{timeout:60000}); await page.evaluate(()=>MM.ready);
    return await fn(page,base,ctx); }
  finally{ await br.close(); srv.close(); } }
module.exports={withSite,ROOT};
