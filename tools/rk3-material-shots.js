/* Снимки этапа «материал» РК3 (09.12, ветка rk3-material): шаг «Теорема Монжа» (рамка теоремы), сферы с постоянным центром — тор и цилиндр, тор и сфера, касательная к цилиндру с осью ∥ x, пробный билет «два цилиндра».
   Телефон 390×844 и ноутбук 1366×900 → docs/launch/shots/gaps/. node tools/rk3-material-shots.js */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..'), OUT=path.join(ROOT,'docs','launch','shots','material');
const GEN=require(path.join(ROOT,'server','lib','rk3','gen'));
const SETS=[['fig','rhombS',['lsurf','ocyl']],['apex','isoB',['proj','torYcyl']],['fig','parK',['lsurf','torY']],['fig','rhomb34',['pl','lc']]];
async function main(){ fs.mkdirSync(OUT,{recursive:true});
  const srv=await new Promise(res=>{ const s=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); } r.writeHead(200,{'content-type':p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'application/octet-stream'}); r.end(fs.readFileSync(p)); }).listen(0,'127.0.0.1',()=>res(s)); });
  const base='http://127.0.0.1:'+srv.address().port+'/', {chromium}=require('playwright'), br=await chromium.launch();
  let FORCE=null, TK=false; const mk0=GEN.make, tk0=GEN.ticket;
  GEN.make=(t,seed,hard,kind)=>mk0(t,seed,hard,kind||(FORCE&&FORCE[0]===t?FORCE[1]:undefined));
  GEN.ticket=seed=>{ if(!TK) return tk0(seed); const qa=mk0('fig',seed,false,'sqD'), s2=GEN.sheet2(seed,['monge','yy']); qa.L='А'; s2.qb.L='Б'; s2.qv.L='В'; return [qa,s2.qb,s2.qv]; };
  try{ for(const [dev,vp] of [['phone',{width:390,height:844}],['laptop',{width:1366,height:900}]]){
      const page=await br.newPage({viewport:vp});
      await page.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); if(navigator.serviceWorker) navigator.serviceWorker.register=()=>new Promise(()=>{}); }catch(e){} });
      const S=await require(path.join(ROOT,'tests','rk3.js'))._srv(page,base);
      await page.goto(base+'new/'); await page.evaluate(t=>{ localStorage.setItem('lk_tok',t); sessionStorage.clear(); },S.token);
      await page.goto(base+'new/#/ng/rk3/buy'); await page.waitForTimeout(1200);
      await page.evaluate(k=>{ document.getElementById('rk3CodeIn').value=k; document.querySelector('[data-rk3code] button').click(); },S.code); await page.waitForTimeout(1000);
      const shot=async(hash,force,clicks,name)=>{ FORCE=force; await page.goto(base+'new/#/ng/rk3'); await page.waitForTimeout(400); await page.goto(base+'new/'+hash); await page.waitForTimeout(2500);
        await page.evaluate(()=>{ const c=document.querySelector('[data-ck="y"]'); if(c) c.click(); });
        for(let i=0;i<clicks;i++){ await page.evaluate(()=>{ const b=document.querySelector('[data-sstep="1"]'); if(b) b.click(); }); await page.waitForTimeout(350); }
        await page.screenshot({path:path.join(OUT,dev+'-'+name+'.png')}); };
      await shot('#/ng/rk3/p/monge',['monge','kk'],5,'monge-kk-lines');
      await shot('#/ng/rk3/p/csph',['csph','lemc'],8,'csph-tor-cyl');
      await shot('#/ng/rk3/p/csph',['csph','lsph'],8,'csph-tor-sph');
      await shot('#/ng/rk3/p/tocyl',['tocyl','xcyl'],2,'tocyl-xcyl');
      await shot('#/ng/rk3/p/esph',['esph','xcone'],6,'esph-tor-xcone');
      /* пробный билет: А — квадрат, Б и В — два цилиндра (Б на цилиндре ∥ x) */
      FORCE=null; TK=true; await page.goto(base+'new/#/ng/rk3/x'); await page.waitForTimeout(1500);
      await page.evaluate(()=>{ const c=document.querySelector('[data-ck="y"]'); if(c) c.click(); document.querySelector('.rkp-fw[data-go]').click(); }); await page.waitForSelector('[data-open]',{timeout:30000});
      await page.evaluate(()=>document.querySelector('[data-open]').click()); await page.waitForTimeout(600);
      for(const [L,k] of [['В',4],['Б',1]]){ for(let i=0;i<k;i++){ await page.evaluate(L=>document.querySelector('[data-xw="'+L+'"] [data-xws][data-d="1"]').click(),L); await page.waitForTimeout(250); }
        const el=await page.$('[data-xw="'+L+'"]'); await el.scrollIntoViewIfNeeded(); await el.screenshot({path:path.join(OUT,dev+'-mock-'+(L==='В'?'V':'B')+'.png')}); }
      TK=false;
      console.log(dev); await page.close(); } }
  finally{ await br.close(); srv.close(); } }
main().catch(e=>{ console.error(e); process.exit(1); });
