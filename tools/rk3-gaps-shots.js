/* Снимки правок курса РК3 (09.12, ветка rk3-gaps): план с пройденными 1–11 и новыми шагами 12–14, по одному разбору каждого нового шага.
   Телефон 390×844 и ноутбук 1366×900 → docs/launch/shots/gaps/. node tools/rk3-gaps-shots.js */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..'), OUT=path.join(ROOT,'docs','launch','shots','gaps');
const GEN=require(path.join(ROOT,'server','lib','rk3','gen'));
const SETS=[['fig','rhombS',['lsurf','ocyl']],['apex','isoB',['proj','torYcyl']],['fig','parK',['lsurf','torY']],['fig','rhomb34',['pl','lc']]];
async function main(){ fs.mkdirSync(OUT,{recursive:true});
  const srv=await new Promise(res=>{ const s=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); } r.writeHead(200,{'content-type':p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'application/octet-stream'}); r.end(fs.readFileSync(p)); }).listen(0,'127.0.0.1',()=>res(s)); });
  const base='http://127.0.0.1:'+srv.address().port+'/', {chromium}=require('playwright'), br=await chromium.launch();
  try{ for(const [dev,vp] of [['phone',{width:390,height:844}],['laptop',{width:1366,height:900}]]){
      const page=await br.newPage({viewport:vp});
      await page.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); if(navigator.serviceWorker) navigator.serviceWorker.register=()=>new Promise(()=>{}); }catch(e){} });
      const S=await require(path.join(ROOT,'tests','rk3.js'))._srv(page,base);
      await page.goto(base+'new/'); await page.evaluate(t=>{ localStorage.setItem('lk_tok',t); sessionStorage.clear(); },S.token);
      await page.goto(base+'new/#/ng/rk3/buy'); await page.waitForTimeout(1200);
      await page.evaluate(k=>{ document.getElementById('rk3CodeIn').value=k; document.querySelector('[data-rk3code] button').click(); },S.code); await page.waitForTimeout(1000);
      /* студент прошёл шаги 1–11 (st.ok — день), новые 12–14 не начаты */
      await page.evaluate(()=>{ const d=Math.floor(Date.now()/864e5), t={}; ['perp','fig','apex','tsph','tcone','ttor','lsurf','proj','pl','csph','esph'].forEach(id=>{ t[id]={ok:d,sol:1}; });
        const v=JSON.stringify({t,x:{best:0,h:[]}}); localStorage.setItem('nch2_rk3p',v); localStorage.setItem('rk3p',v); localStorage.removeItem('rk3_snap3'); localStorage.removeItem('rk3_snap4'); });
      await page.goto(base+'new/#/ng/rk3'); await page.waitForTimeout(2500); await page.evaluate(()=>{ const c=document.querySelector('[data-ck="y"]'); if(c) c.click(); });
      await page.screenshot({path:path.join(OUT,dev+'-plan-top.png')});
      const nw=await page.$('.rkq-new'); if(nw){ await nw.scrollIntoViewIfNeeded(); await page.evaluate(()=>window.scrollBy(0,-160)); await page.waitForTimeout(300); await page.screenshot({path:path.join(OUT,dev+'-plan-new.png')}); }
      for(const id of ['figx','tocyl','lsx']){
        await page.goto(base+'new/#/ng/rk3'); await page.waitForTimeout(400); await page.goto(base+'new/#/ng/rk3/p/'+id); await page.waitForTimeout(2500);
        for(let i=0;i<3;i++){ await page.evaluate(()=>{ const b=document.querySelector('[data-sstep="1"]'); if(b) b.click(); }); await page.waitForTimeout(400); }
        await page.screenshot({path:path.join(OUT,dev+'-step-'+id+'.png')}); }
      console.log(dev); await page.close(); } }
  finally{ await br.close(); srv.close(); } }
main().catch(e=>{ console.error(e); process.exit(1); });
