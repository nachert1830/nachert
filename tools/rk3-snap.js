/* Встроенный снимок плана РК3 для мгновенного первого показа (05.12, скорость): рисует гостевой план #/ng/rk3 настоящим кодом
   (сервер — tests/rk3.js → _srv), убирает вычисленную высоту и вписывает разметку в new/index.html между <!--rk3snap--> и <!--/rk3snap-->.
   Запускать после правок плана РК3 (hubView, wallHTML, тексты шагов): tests/rk3.js проверяет, что снимок совпадает с живым планом.
   node tools/rk3-snap.js */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..'), F=path.join(ROOT,'new','index.html');
async function grab(){ const srv=await new Promise(res=>{ const s=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); } r.writeHead(200,{'content-type':p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'application/octet-stream'}); r.end(fs.readFileSync(p)); }).listen(0,'127.0.0.1',()=>res(s)); });
  const base='http://127.0.0.1:'+srv.address().port+'/', {chromium}=require('playwright'), br=await chromium.launch(), page=await br.newPage({viewport:{width:390,height:844}});
  try{ await page.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); localStorage.removeItem('rk3_snap'); if(navigator.serviceWorker) navigator.serviceWorker.register=()=>new Promise(()=>{}); }catch(e){} });
    await require(path.join(ROOT,'tests','rk3.js'))._srv(page,base,{RK3_OPEN:'on'});   /* на сайте подготовка открыта всем (15.12) — снимок без «купить» */
    await page.goto(base+'new/#/ng/rk3'); await page.waitForTimeout(2500);
    return await page.evaluate(()=>{ const v=document.getElementById('view'); return v.dataset.snap?'':v.innerHTML; }); }
  finally{ await br.close(); srv.close(); } }
const clean=h=>h.replace(/ style="height:[^"]*"/g,'').replace(/\n\s+/g,'\n');
async function run(write){ const h=clean(await grab()); if(!/rkq-steps/.test(h)) throw new Error('план не нарисовался');
  if(write){ const s=fs.readFileSync(F,'utf8'), t=s.replace(/<!--rk3snap-->[\s\S]*?<!--\/rk3snap-->/,()=>'<!--rk3snap-->'+h+'<!--/rk3snap-->'); fs.writeFileSync(F,t); console.log('снимок плана РК3: '+h.length+' знаков → new/index.html'); }
  return h; }
if(require.main===module) run(true).catch(e=>{ console.error(e); process.exit(1); });
module.exports={run,clean};
