#!/usr/bin/env node
/* Названия блоков и подписи шагов «Подготовки к ДЗ» (события stp с темой ngN:навык) — для панели преподавателя.
   Берутся из кода сайта (prep/*.js) в браузере, ничего не придумывается.
     node tools/teacher-steps.js          — записать server/lib/teacher/site-steps.json
     node tools/teacher-steps.js --check  — только сравнить: код выхода 1, если на сайте поменялось, а файл нет */
'use strict';
const fs=require('fs'), path=require('path'), http=require('http');
const ROOT=path.join(__dirname,'..'), OUT=path.join(ROOT,'server','lib','teacher','site-steps.json');
const TYPES={'.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.json':'application/json'};
async function collect(){
  const {chromium}=require('playwright');
  const srv=http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u.endsWith('/')) u+='index.html'; const f=path.join(ROOT,u);
    if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'Content-Type':TYPES[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(r); });
  await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));
  const origin='http://127.0.0.1:'+srv.address().port, browser=await chromium.launch();
  try{
    const page=await browser.newPage();
    await page.route(u=>!String(u).startsWith(origin),r=>r.abort());
    await page.goto(origin+'/new/index.html#/');
    await page.waitForFunction(()=>window.PREP&&PREP.PLANS&&PREP.PLANS.ng5,null,{timeout:60000});
    return await page.evaluate(()=>{ const plain=s=>{ const d=document.createElement('div'); d.innerHTML=String(s||''); return d.textContent.replace(/\s+/g,' ').trim(); };
      const out={}; Object.keys(PREP.PLANS).filter(k=>/^(ng|ig)\d$/.test(k)).sort().forEach(k=>{ PREP.PLANS[k].skills.forEach(s=>{
        const T=s.topic&&PREP.TOPICS[s.topic]; if(!T||!T.watch) return; out[k+':'+s.topic]={t:plain(s.t), s:T.watch.steps.map(x=>plain(x.cap))}; }); });
      return out; });
  } finally{ await browser.close(); srv.close(); }
}
(async()=>{
  const text=JSON.stringify(await collect(),null,1)+'\n';
  if(process.argv.includes('--check')){
    if(fs.readFileSync(OUT,'utf8')!==text){ console.error('site-steps.json расходится с сайтом: node tools/teacher-steps.js'); process.exit(1); }
    console.log('site-steps.json совпадает с сайтом'); return; }
  fs.writeFileSync(OUT,text); console.log('записано:',Object.keys(JSON.parse(text)).length,'блоков');
})().catch(e=>{ console.error(e); process.exit(1); });
