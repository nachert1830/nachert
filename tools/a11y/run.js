/* Измерение доступности (a11y) ключевых страниц: axe-core в Chromium через Playwright. Без сети и без платных вызовов:
   сайт раздаётся локально из корня репозитория, все запросы к API (/api/*) получают синтетические ответы из этого файла,
   внешние адреса блокируются.
     node tools/a11y/run.js [--json out.json]
   axe-core в репозиторий не кладём: npm i --no-save axe-core@4.10.2 (или NODE_PATH на папку, где он установлен).
   Страницы: главная (/new/), РК3 (/new/#/ng/rk3), панель преподавателя (согласие студента и панель на синтетике), кабинет (/lk/, без входа).
   Каждая страница — в светлой и тёмной теме (prefers-color-scheme), окно 1280×900.
   Итог — число нарушений по уровням (critical, serious, moderate, minor) по каждой странице; правила WCAG 2.0/2.1 A и AA. */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path');
const ROOT=path.join(__dirname,'..','..');
let AXE; try{ AXE=require.resolve('axe-core/axe.min.js'); }catch(e){ console.error('нет axe-core: npm i --no-save axe-core@4.10.2 (или NODE_PATH)'); process.exit(2); }
const {chromium}=require('playwright');

const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json',
  '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
function serve(){ return new Promise(res=>{ const s=http.createServer((q,r)=>{ let p=decodeURIComponent(q.url.split('?')[0]); if(p.endsWith('/')) p+='index.html';
    const f=path.join(ROOT,path.normalize(p).replace(/^(\.\.[\/\\])+/,'')); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(r); }); s.listen(0,'127.0.0.1',()=>res(s)); }); }

/* синтетика: ни одного реального студента */
const W='2026-12-07', cell=(n,v)=>({n,v}), hid={hidden:true,why:'мало данных'};
const PANEL={group:{gid:'gdemo001',name:'Группа-пример'},k:5,week:W,avail:[W,'2026-11-30','2026-11-23'],members:12,cohort:12,changed:false,active:cell(9,9),
  topics:[{topic:'ng1',students:cell(8,8),correct:cell(8,0.7),checks:cell(8,20),hints:cell(6,1.5),dropShare:cell(7,0.3),dropStep:{n:5,v:3},dropSteps:[]},
    {topic:'ng2',students:hid,correct:hid,checks:hid,hints:hid,dropShare:hid,dropStep:hid,dropSteps:[]}],
  ai:{classes:[{cls:'hint',n:7,v:0.6,asks:30},{cls:'give',hidden:true,why:'мало данных'}],asks:cell(9,50),giveShare:hid,giveAsks:hid,refused:hid,refusedShare:hid},
  weeks:[{week:W,active:cell(9,9),checks:cell(9,40),correct:cell(9,0.7),aiAsks:cell(9,50)}]};
const API={
  'GET /api/teacher/me':{teacher:true,k:5,ctrl:true,groups:[{gid:'gdemo001',name:'Группа-пример',code:'ABCDEFGH',createdAt:Date.parse('2026-11-01'),members:12,ctrl:null}]},
  'GET /api/teacher/panel':PANEL,
  'GET /api/group/preview':{name:'Группа-пример',teacher:'Преподаватель',sees:['агрегаты по темам'],notSees:['имя, почта'],leave:'Выйти можно в любой момент.',cv:'2026-12-20'},
  'GET /api/group/me':{group:null,sees:[],notSees:[],leave:'',cv:'2026-12-20'}};
const PAGES=[
  {name:'главная',url:'/new/'},
  {name:'РК3 (подготовка и наставник)',url:'/new/#/ng/rk3'},
  {name:'панель преподавателя: согласие студента',url:'/lk/teacher/#join/ABCDEFGH',tok:true},
  {name:'панель преподавателя: панель',url:'/lk/teacher/',tok:true},
  {name:'кабинет (без входа)',url:'/lk/'}];

async function run(){ const srv=await serve(), base='http://127.0.0.1:'+srv.address().port, browser=await chromium.launch(), out=[];
  try{ for(const scheme of ['light','dark']) for(const P of PAGES){ const ctx=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',colorScheme:scheme}), page=await ctx.newPage();
      await page.route('**/*',r=>{ const u=new URL(r.request().url());
        if(u.pathname.startsWith('/api/')){ const b=API[r.request().method()+' '+u.pathname]; return r.fulfill({status:b?200:404,contentType:'application/json',body:JSON.stringify(b||{error:'Нет такого запроса.'})}); }
        return u.origin===base?r.continue():r.abort(); });
      await page.addInitScript(([api,tok])=>{ window.__A11Y=1; Object.defineProperty(window,'CLUB_API',{get:()=>api,set:()=>{}}); if(tok) try{ localStorage.setItem('lk_tok','synthetic'); }catch(e){} },[base,!!P.tok]);
      await page.goto(base+P.url,{waitUntil:'load'}); await page.waitForTimeout(1500);
      await page.addScriptTag({path:AXE});
      const r=await page.evaluate(async()=>{ const x=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']},resultTypes:['violations']});
        return x.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length,help:v.help,sample:v.nodes.slice(0,3).map(n=>n.target.join(' '))})); });
      const seen=await page.evaluate(()=>{ const h=document.querySelector('h1,h2'); return (h?h.textContent:document.title).replace(/\s+/g,' ').trim().slice(0,60)+' · '+document.body.innerText.length+' симв.'; });
      const by={critical:0,serious:0,moderate:0,minor:0}; r.forEach(v=>{ by[v.impact]=(by[v.impact]||0)+1; });
      out.push({page:P.name+' · '+(scheme==='light'?'светлая':'тёмная'),url:P.url,scheme,seen,by,violations:r}); await ctx.close(); } }
  finally{ await browser.close(); srv.close(); }
  return out; }

if(require.main===module) run().then(res=>{ const tot={critical:0,serious:0,moderate:0,minor:0};
  for(const p of res){ Object.keys(tot).forEach(k=>tot[k]+=p.by[k]||0);
    console.log(p.page+' ['+p.seen+']: critical '+p.by.critical+', serious '+p.by.serious+', moderate '+p.by.moderate+', minor '+p.by.minor);
    p.violations.forEach(v=>console.log('  ['+v.impact+'] '+v.id+' ×'+v.nodes+' — '+v.help+' — '+v.sample.join(' | '))); }
  console.log('ИТОГО (правил с нарушениями): critical '+tot.critical+', serious '+tot.serious+', moderate '+tot.moderate+', minor '+tot.minor);
  const i=process.argv.indexOf('--json'); if(i>0) fs.writeFileSync(process.argv[i+1],JSON.stringify({date:new Date().toISOString().slice(0,10),axe:require(path.join(path.dirname(AXE),'package.json')).version,pages:res,total:tot},null,1));
}).catch(e=>{ console.error(e); process.exit(1); });
module.exports={run};
