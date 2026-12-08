/* Снимки пробного РК3 (09.12): билет с заданными типами задач (новые варианты), ответы открыты, разбор по шагам.
   Телефон 390×844 и ноутбук 1366×900 → docs/launch/shots/mock/. node tools/rk3-mock-shots.js */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..'), OUT=path.join(ROOT,'docs','launch','shots','mock');
const GEN=require(path.join(ROOT,'server','lib','rk3','gen'));
const SETS=[['fig','rhombS',['lsurf','ocyl']],['apex','isoB',['proj','torYcyl']],['fig','parK',['lsurf','torY']],['fig','rhomb34',['pl','lc']]];
async function main(){ fs.mkdirSync(OUT,{recursive:true});
  const srv=await new Promise(res=>{ const s=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); } r.writeHead(200,{'content-type':p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'application/octet-stream'}); r.end(fs.readFileSync(p)); }).listen(0,'127.0.0.1',()=>res(s)); });
  const base='http://127.0.0.1:'+srv.address().port+'/', {chromium}=require('playwright'), br=await chromium.launch();
  let cur=0; GEN.ticket=seed=>{ const [ta,ka,v]=SETS[cur], qa=GEN.make(ta,seed,false,ka), s2=GEN.sheet2(seed,v); qa.L='А'; s2.qb.L='Б'; s2.qv.L='В'; return [qa,s2.qb,s2.qv]; };
  try{ for(const [dev,vp] of [['phone',{width:390,height:844}],['laptop',{width:1366,height:900}]]) for(cur=0;cur<SETS.length;cur++){
      const page=await br.newPage({viewport:vp});
      await page.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); if(navigator.serviceWorker) navigator.serviceWorker.register=()=>new Promise(()=>{}); }catch(e){} });
      const S=await require(path.join(ROOT,'tests','rk3.js'))._srv(page,base);
      await page.goto(base+'new/'); await page.evaluate(t=>{ localStorage.setItem('lk_tok',t); sessionStorage.clear(); },S.token);
      await page.goto(base+'new/#/ng/rk3/buy'); await page.waitForTimeout(1200);
      await page.evaluate(k=>{ document.getElementById('rk3CodeIn').value=k; document.querySelector('[data-rk3code] button').click(); },S.code); await page.waitForTimeout(1000);
      await page.goto(base+'new/#/ng/rk3/x'); await page.waitForTimeout(1500);
      await page.evaluate(()=>{ const c=document.querySelector('[data-ck="y"]'); if(c) c.click(); document.querySelector('.rkp-fw[data-go]').click(); }); await page.waitForSelector('[data-open]',{timeout:20000});
      const nm=SETS[cur].map(x=>Array.isArray(x)?x.join('-'):x).join('_');
      await page.screenshot({path:path.join(OUT,dev+'-'+(cur+1)+'-ticket.png'),fullPage:false});
      await page.evaluate(()=>{ const c=document.querySelector('[data-ck="y"]'); if(c) c.click(); document.querySelector('[data-open]').click(); }); await page.waitForTimeout(600);
      for(const L of ['А','В','Б']){ const n=await page.evaluate(L=>{ const d=document.querySelector('[data-xw="'+L+'"]'); return d?1:0; },L); if(!n) continue;
        const k=L==='А'?4:L==='В'?2:1;
        for(let i=0;i<k;i++){ await page.evaluate(L=>document.querySelector('[data-xw="'+L+'"] [data-xws][data-d="1"]').click(),L); await page.waitForTimeout(250); }
        const el=await page.$('[data-xw="'+L+'"]'); await el.scrollIntoViewIfNeeded(); await el.screenshot({path:path.join(OUT,dev+'-'+(cur+1)+'-'+({А:'A',Б:'B',В:'V'}[L])+'-step.png')}); }
      console.log(dev,nm); await page.close(); } }
  finally{ await br.close(); srv.close(); } }
main().catch(e=>{ console.error(e); process.exit(1); });
