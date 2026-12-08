/* Снимки правок курса РК3 (09.12, ветка rk3-gaps): теория «Теорема Монжа», шаги курса с новыми вариантами.
   Телефон 390×844 и ноутбук 1366×900 → docs/launch/shots/gaps/. node tools/rk3-gaps-shots.js */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..'), OUT=path.join(ROOT,'docs','launch','shots','gaps');
const GEN=require(path.join(ROOT,'server','lib','rk3','gen'));
const SETS=[['fig','rhombS',['lsurf','ocyl']],['apex','isoB',['proj','torYcyl']],['fig','parK',['lsurf','torY']],['fig','rhomb34',['pl','lc']]];
async function main(){ fs.mkdirSync(OUT,{recursive:true});
  const srv=await new Promise(res=>{ const s=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); } r.writeHead(200,{'content-type':p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'application/octet-stream'}); r.end(fs.readFileSync(p)); }).listen(0,'127.0.0.1',()=>res(s)); });
  const base='http://127.0.0.1:'+srv.address().port+'/', {chromium}=require('playwright'), br=await chromium.launch();
  const mk0=GEN.make; let force=null; GEN.make=(t,seed,hard,kind)=>mk0(t,seed,hard,kind||(force&&force[0]===t?force[1]:undefined));
  try{ for(const [dev,vp] of [['phone',{width:390,height:844}],['laptop',{width:1366,height:900}]]){
      const page=await br.newPage({viewport:vp});
      await page.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); if(navigator.serviceWorker) navigator.serviceWorker.register=()=>new Promise(()=>{}); }catch(e){} });
      const S=await require(path.join(ROOT,'tests','rk3.js'))._srv(page,base);
      await page.goto(base+'new/'); await page.evaluate(t=>{ localStorage.setItem('lk_tok',t); sessionStorage.clear(); },S.token);
      await page.goto(base+'new/#/ng/rk3/buy'); await page.waitForTimeout(1200);
      await page.evaluate(k=>{ document.getElementById('rk3CodeIn').value=k; document.querySelector('[data-rk3code] button').click(); },S.code); await page.waitForTimeout(1000);
      await page.goto(base+'new/#/ng/rk3/t'); await page.waitForTimeout(1800); await page.evaluate(()=>{ const c=document.querySelector('[data-ck="y"]'); if(c) c.click(); });
      const m=await page.evaluateHandle(()=>[...document.querySelectorAll('#view details,#view section,#view li')].find(e=>/Теорема Монжа/.test(e.textContent)&&e.textContent.length<4000)||document.querySelector('#view'));
      await m.evaluate(e=>{ if(e.tagName==='DETAILS') e.open=true; e.scrollIntoView(); }); await page.waitForTimeout(300); await page.screenshot({path:path.join(OUT,dev+'-theory-monge.png')});
      for(const f of [['lsurf','ocyl'],['proj','torYcyl'],['fig','rhombS'],['apex','isoB']]){ force=f;
        await page.goto(base+'new/#/ng/rk3'); await page.waitForTimeout(400); await page.goto(base+'new/#/ng/rk3/p/'+f[0]); await page.waitForTimeout(2500);
        for(let i=0;i<3;i++){ await page.evaluate(()=>{ const b=document.querySelector('[data-sstep="1"]'); if(b) b.click(); }); await page.waitForTimeout(400); }
        await page.screenshot({path:path.join(OUT,dev+'-course-'+f.join('-')+'.png')}); }
      console.log(dev); await page.close(); } }
  finally{ await br.close(); srv.close(); } }
main().catch(e=>{ console.error(e); process.exit(1); });
