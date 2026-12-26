/* Стенд «студент и его агент»: настоящий сайт new/ и настоящий сервер (server/lib/app.js, память вместо базы), модели подменены (runtime/fake).
   Флаги агента — те же, что уезжают на бой: .github/agent-flags.env + AGENT_* из .github/workflows/club.yml.
   stand({device?, net?}) → {page, ctx, S, log, open(hash), day(n), login(), logout(), restart(), close()}; сеть наружу закрыта. */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const API='https://d5d8eabs4lpi7jqnu2ha.4kscn31j.apigw.yandexcloud.net', DAY=864e5;

/* флаги боя: файл флагов + литералы club.yml (секреты и vars — пусто) */
function prodEnv(over){ const o={};
  for(const l of fs.readFileSync(path.join(ROOT,'.github','workflows','club.yml'),'utf8').split('\n')){ const m=/^\s+(AGENT_[A-Z0-9_]+|LLM_DOMESTIC|FOREIGN_AI):\s*'([^']*)'/.exec(l); if(m) o[m[1]]=m[2]; }
  for(const l of fs.readFileSync(path.join(ROOT,'.github','agent-flags.env'),'utf8').split('\n')){ const m=/^\s*(AGENT_[A-Z0-9_]+)=([^#\s]*)/.exec(l); if(m) o[m[1]]=m[2]; }
  return Object.assign(o,{YDB_SECRET:'stand-secret'},over||{}); }

async function site(){ const s=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const p=path.join(ROOT,f);
    if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'content-type':TYPES[path.extname(p)]||'application/octet-stream','cache-control':'max-age=600'}); fs.createReadStream(p).pipe(r); });
  await new Promise(ok=>s.listen(0,'127.0.0.1',ok)); return {base:'http://127.0.0.1:'+s.address().port+'/', close:()=>s.close()}; }

async function stand(o){ o=o||{};
  const {club}=require('./helpers'), RK3S=require('../lib/rk3'), PAY=require('../lib/pay'), AG=require('../lib/agent/route'), FK=require('../lib/agent/runtime/fake');
  const {memoryStore}=require('../lib/store/memory');
  const W=await site(), {chromium,devices}=require('playwright'), br=await chromium.launch({args:['--no-proxy-server']});
  const store=memoryStore(null), t0=Date.parse(o.now||'2026-12-25T09:00:00Z'), log=[], seen=[];
  let dead=false, slow=0, c=null;
  const models={reader:FK.reader(), planner:o.planner||FK.planner()};
  const boot=()=>{ const t=c?c.clock.t:t0; c=club({store, agentModels:models, cfg:{openSignup:true, rk3:RK3S.fromEnv({}), pay:PAY.fromEnv({YOOKASSA_SHOP_ID:'1',YOOKASSA_SECRET:'s'}), agent:AG.fromEnv(prodEnv(o.env)), fronts:['http://localhost:8787',W.base.replace(/\/$/,'')]}, log:{log(){},info(){},error:(...a)=>log.push(a.join(' '))}}); c.clock.t=t; };
  boot();
  const dev=o.device==='pc'?{viewport:{width:1366,height:820},deviceScaleFactor:o.scale||1}:Object.assign({},devices['Pixel 7']);
  async function context(){ const ctx=await br.newContext(dev); await ctx.clock.install({time:c.clock.t});
    await ctx.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); localStorage.setItem('nch2_ck','n'); localStorage.setItem('lab_force_e4-predict','next'); if(navigator.serviceWorker) navigator.serviceWorker.register=()=>new Promise(()=>{}); }catch(e){} });
    await ctx.route(u=>!u.href.startsWith(W.base),r=>r.abort());
    await ctx.route(u=>u.pathname.endsWith('/lk/config.js'),r=>r.fulfill({status:200,contentType:'text/javascript',body:"window.CLUB_API='"+API+"';"}));
    await ctx.route(API+'/**',async r=>{ const q=r.request(), u=new URL(q.url()), h={}; Object.entries(q.headers()).forEach(([k,v])=>{ h[k.toLowerCase()]=v; });
      const row={m:q.method(), p:u.pathname, b:(()=>{ try{ return JSON.parse(q.postData()||'null'); }catch(e){ return null; } })()}; seen.push(row);
      if(dead){ row.s=0; if(slow) await new Promise(k=>setTimeout(k,slow)); return r.abort().catch(()=>{}); }
      if(q.method()==='OPTIONS') return r.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}});
      const res=await c.app.handle({method:q.method(),path:u.pathname,query:Object.fromEntries(u.searchParams),headers:h,body:q.postData()||'',ip:'10.9.9.9',cookies:{}});
      row.s=res.statusCode; try{ row.r=JSON.parse(res.body); }catch(e){}
      await r.fulfill({status:res.statusCode,headers:res.headers,body:res.body}).catch(()=>{}); });
    const page=await ctx.newPage(); page.errs=[]; page.on('pageerror',e=>page.errs.push('JS: '+e.message));
    page.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource|net::ERR|Content Security Policy/.test(m.text())) page.errs.push('console: '+m.text()); });
    return {ctx,page}; }
  let X=await context();
  const UA=await X.page.evaluate(()=>navigator.userAgent);
  const H={ W, API, seen, log, store, get page(){ return X.page; }, get ctx(){ return X.ctx; }, get c(){ return c; },
    /* вход: настоящая сессия через поддельный Яндекс ID; токен — туда же, куда его кладёт сайт */
    async login(){ const s=await c.yandex({id:'424242',first_name:'Студент'},{who:'st'+Math.random(),ua:UA}); H.token=s.data&&s.data.session; H.uid=s.data&&s.data.user&&s.data.user.id;
      if(X.page.url()==='about:blank') await X.page.goto(W.base+'new/#/'); await X.page.evaluate(t=>{ localStorage.setItem('lk_tok',t); sessionStorage.clear(); },H.token); return H.token; },
    async open(hash){ await X.page.goto(W.base+'new/?t='+Math.random().toString(36).slice(2,7)+hash); await X.page.waitForFunction(()=>window.Marmelad&&window.RK3P,null,{timeout:30000}); },
    async tick(ms){ c.clock.t+=ms; await X.ctx.clock.runFor(ms); },
    /* быстрая перемотка: каждый отложенный вызов — не больше раза (tick прогоняет и каждый кадр) */
    async jump(ms){ c.clock.t+=ms; await X.ctx.clock.fastForward(ms); await X.ctx.clock.runFor(100); c.clock.t+=100; },
    async days(n){ c.clock.t+=n*DAY; await X.ctx.clock.fastForward(n*DAY); },
    /* новый браузер того же студента (без localStorage) */
    async fresh(){ await X.ctx.close(); X=await context(); return X.page; },
    restart(){ boot(); }, net(on,ms){ dead=!on; slow=ms||0; },
    async close(){ await br.close(); W.close(); } };
  return H; }
module.exports={stand, prodEnv, API, DAY, ROOT};
