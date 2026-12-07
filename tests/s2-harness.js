/* Стенд для ночной сессии S2 (плеер шагов и РК3): статический сервер репозитория + сервер РК3 в процессе (tests/rk3.js → _srv),
   вошедший студент с доступом (промокод). open(page, hash) — открыть экран. Используется tests/player-rk3.js. */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..');
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml'};
function serve(){ return new Promise(res=>{ const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); } r.writeHead(200,{'content-type':T[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); });
  srv.listen(0,'127.0.0.1',()=>res(srv)); }); }
async function setup(br,ctxOpt,o){ o=o||{}; const srv=await serve(), URL='http://127.0.0.1:'+srv.address().port+'/';
  const ctx=await br.newContext(ctxOpt||{}), page=await ctx.newPage();
  await page.route(u=>!u.href.startsWith(URL)&&!/apigw|yookassa/.test(u.href),r=>r.abort());
  await page.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); localStorage.setItem('nch2_ck','0'); if(navigator.serviceWorker) navigator.serviceWorker.register=()=>new Promise(()=>{}); }catch(e){} });
  let S=null;
  if(o.rk3!==false){ const {_srv}=require('./rk3.js'); await page.goto(URL+'new/'); S=await _srv(page,URL);
    await page.evaluate(t=>{ localStorage.setItem('lk_tok',t); sessionStorage.clear(); },S.token);
    await page.reload(); await page.waitForTimeout(800);
    const rr=await page.evaluate(async code=>{ const A=String(self.CLUB_API||'').replace(/\/$/,''); const t=localStorage.getItem('lk_tok');
      const r=await fetch(A+"/api/rk3/redeem",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+t},body:JSON.stringify({code})}); sessionStorage.clear(); return r.status+" "+(await r.text()); },S.code); if(!/^200/.test(rr)) console.log("redeem:",rr); await page.reload(); await page.waitForTimeout(500); }
  return {srv,URL,ctx,page,S,close:async()=>{ await ctx.close(); srv.close(); }}; }
module.exports={setup,serve};
