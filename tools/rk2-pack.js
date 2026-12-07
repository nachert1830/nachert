/* Наставник на РК2: пакет знаний «РК2 за 9 шагов» (server/lib/rk2/pack.json) — из того же кода, что рисует разбор на сайте.
   Для каждой из 9 тем (RKP.TOPICS): суть, способы по шагам, ловушки, вопрос на суть; для каждой задачи с разбором (RK9.all(тема)):
   условие, «словами» (A), «в пространстве» (Bs), шаги {что делаем, построение, почему так, подписи на чертеже шага}, ответ, ошибки.
   Сервер берёт задачу отсюда по номеру, а не из браузера: модель видит ровно то, что студент видит в разборе.
   node tools/rk2-pack.js           — собрать и записать (≈ 10 с, браузер Playwright)
   node tools/rk2-pack.js --check   — сравнить с файлом: код выхода 1, если разбор на сайте поменялся, а пакет нет */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..'), OUT=path.join(ROOT,'server','lib','rk2','pack.json');
const CHECK=process.argv.includes('--check');

async function build(){
  const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'content-type':/\.html$/.test(p)?'text/html; charset=utf-8':/\.js$/.test(p)?'text/javascript':/\.css$/.test(p)?'text/css':'application/octet-stream'}); fs.createReadStream(p).pipe(r); });
  await new Promise(res=>srv.listen(0,'127.0.0.1',res)); const URL='http://127.0.0.1:'+srv.address().port+'/';
  const {chromium}=require('playwright'), br=await chromium.launch(), page=await br.newPage();
  await page.route(u=>!u.href.startsWith(URL),r=>r.abort());
  await page.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); localStorage.setItem('nch_consent','1'); }catch(e){} });
  await page.goto(URL+'new/'); await page.waitForFunction(()=>window.RKP&&typeof RK9!=='undefined',null,{timeout:30000});
  const pack=await page.evaluate(()=>{
    const strip=h=>String(h==null?'':h).replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/_\{(\d+)\}/g,(m,d)=>d.replace(/\d/g,c=>'₀₁₂₃₄₅₆₇₈₉'[c])).replace(/\s+/g,' ').trim();
    /* подпись на чертеже: «h″ ∥ x₁₂» → «h″»; оси и служебные — не подписи задачи */
    const lab=l=>{ const s=strip(l).split(/\s/)[0]; return /^(x|X|Y|Z|O)[₀-₉]*$/.test(s)?'':s; };
    const MT=RKP.MT;
    return {built:new Date().toISOString().slice(0,10),topics:RKP.TOPICS.map((T,i)=>({id:T.id,n:i+1,t:strip(T.t),sub:strip(T.sub),idea:strip(T.idea),
      asks:(T.asks||[]).map(strip),
      methods:Object.keys(T.m||{}).map(k=>({k,name:MT[k]?MT[k].t:k,steps:(T.m[k]||[]).map(strip)})),
      traps:(T.traps||[]).map(strip),
      chk:T.chk?{q:strip(T.chk.q),o:(T.chk.o||[]).map(strip),c:T.chk.c,e:strip(T.chk.e)}:null,
      tasks:(RK9.byId(T.id)?RK9.all(T.id):[]).map((t,j)=>{ const it=(t.D&&t.D.it)||[], labs=st=>[...new Set(it.filter(o=>o.st===st&&o.l&&(o.k==='pt'||o.k==='lab')).map(o=>lab(o.l)).filter(Boolean))];
        return {j,t:strip(t.t),method:strip(t.m),cond:strip(t.cond),words:(t.A||[]).map(strip),space:(t.Bs||[]).map(strip),given:labs(0),
          steps:(t.steps||[]).map((s,k)=>({t:strip(s.t),v:strip(s.v),s:strip(s.s),labels:labs(k+1)})),ans:strip(t.ans),err:(t.err||[]).map(strip)}; })}))}; });
  await br.close(); srv.close(); return pack; }

(async()=>{ const p=await build(), body=JSON.stringify(Object.assign({},p,{built:undefined}),null,1)+'\n';
  if(CHECK){ let old=''; try{ old=JSON.stringify(Object.assign({},JSON.parse(fs.readFileSync(OUT,'utf8')),{built:undefined}),null,1)+'\n'; }catch(e){}
    if(old!==body){ console.log('РК2: разбор на сайте поменялся — пересобери: node tools/rk2-pack.js'); process.exit(1); } console.log('РК2: пакет совпадает с сайтом'); process.exit(0); }
  fs.mkdirSync(path.dirname(OUT),{recursive:true}); fs.writeFileSync(OUT,JSON.stringify(p,null,1)+'\n');
  const n=p.topics.reduce((s,T)=>s+T.tasks.length,0), st=p.topics.reduce((s,T)=>s+T.tasks.reduce((z,t)=>z+t.steps.length,0),0);
  console.log('РК2: тем '+p.topics.length+', задач с разбором '+n+', шагов '+st+' → '+path.relative(ROOT,OUT)); process.exit(0); })().catch(e=>{ console.error(e); process.exit(2); });
