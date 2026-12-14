/* Шторка Мармелада-2 в браузере (playwright, 375 px): без агента страница не меняется и без ошибок; со стабом /api/agent/*
   (cfg agent:1 ask:1) — кнопка есть, шторка открывается, вопрос уходит в /api/agent/turn, ответ рисуется текстом,
   Esc закрывает и возвращает фокус; колода #/dz открывается. node tests/shtorka-pw.js */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..');
const TYPES={'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.woff2':'font/woff2'};
function serve(){ return new Promise(res=>{ const s=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html';
  const p=path.join(ROOT,f); if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
  r.writeHead(200,{'content-type':TYPES[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(r); }).listen(0,'127.0.0.1',()=>res(s)); }); }
/* стаб сервера агента: только /api/agent/*, остальное — как было */
function stub(cfg){ window.CLUB_API='https://d5d8eabs4lpi7jqnu2ha.4kscn31j.apigw.yandexcloud.net'; localStorage.setItem('lk_tok',JSON.stringify('t'.repeat(32)));
  localStorage.setItem('nch-preview-ok','1'); window.__AG=[]; const F=window.fetch.bind(window);
  window.fetch=function(u,o){ const s=String(typeof u==='string'?u:u&&u.url||''), m=/\/api\/agent\/(\w+)/.exec(s);
    if(!m) return s.indexOf(window.CLUB_API)===0?Promise.resolve(new Response('{}',{status:404})):F(u,o);   /* прочий API сайта — «нет», в сеть не ходим */
    const b=o&&o.body?JSON.parse(o.body):null; window.__AG.push({p:m[1], b});
    const J=d=>Promise.resolve(new Response(JSON.stringify(d),{status:200, headers:{'content-type':'application/json'}}));
    if(m[1]==='cfg') return J(cfg);
    if(m[1]==='turn') return J({text:'Посмотри на <b>след</b> плоскости.', ui:{state:'open', pos:'half', text:'Посмотри на <b>след</b> плоскости.', silent:false,
      buttons:[{act:'hint_idea', label:'Подскажи идею'}], did:'d1', ask:{rate:true}}});
    return J({ok:1, n:0, ui:{state:null, silent:true}}); }; }
async function run(){ const bad=[], B=m=>bad.push(m), srv=await serve(), base='http://127.0.0.1:'+srv.address().port+'/';
  const {chromium}=require('playwright'), br=await chromium.launch();
  async function page(cfg,hash){ const pg=await br.newPage({viewport:{width:375, height:740}}), errs=[];
    pg.on('pageerror',e=>errs.push('JS: '+e.message)); pg.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource|net::ERR|Content Security Policy/.test(m.text())) errs.push('console: '+m.text()); });
    await pg.addInitScript(()=>{ try{ if(navigator.serviceWorker) navigator.serviceWorker.register=()=>new Promise(()=>{}); }catch(e){} });
    if(cfg) await pg.addInitScript(stub,cfg);
    await pg.goto(base+'new/'+(hash||'')); await pg.waitForTimeout(1500); return {pg, errs}; }
  try{
    /* 1. агента нет (нет входа) — шторки нет, ошибок нет */
    let {pg, errs}=await page(null);
    if(await pg.$('.sht')) B('без агента появилась шторка'); if(await pg.$('link[href*="shtorka.css"]')) B('без агента подгружены стили шторки');
    const w=await pg.evaluate(()=>document.documentElement.scrollWidth); if(w>375) B('горизонтальная прокрутка на 375 px: '+w);
    errs.forEach(B); await pg.close();
    /* 2. сервер выключил агента (agent:0) — шторки нет */
    ({pg, errs}=await page({out:1, agent:0}));
    if(await pg.$('.sht')) B('agent:0 — появилась шторка'); errs.forEach(B); await pg.close();
    /* 3. ask:0 — кнопка есть, поля вопроса нет */
    ({pg, errs}=await page({out:1, agent:1, ask:0}));
    await pg.evaluate(()=>Marmelad.where({t:'perp', seed:1001, k:0})); await pg.click('.sht-launch');
    if(await pg.isVisible('.sht-input')) B('ask:0 — видно поле вопроса'); errs.forEach(B); await pg.close();
    /* 4. ask:1 — вопрос уходит в /turn, ответ рисуется текстом; Esc закрывает, фокус на кнопке */
    ({pg, errs}=await page({out:1, agent:1, ask:1, bridge:0}));
    await pg.waitForSelector('.sht-launch',{timeout:3000});
    await pg.evaluate(()=>Marmelad.where({t:'perp', seed:1001, k:0}));
    await pg.click('.sht-launch'); await pg.waitForSelector('.sht-panel:not([hidden]) .sht-input');
    if(!(await pg.evaluate(()=>document.activeElement&&document.activeElement.id==='shtIn'))) B('фокус не в поле вопроса после открытия');
    await pg.fill('.sht-input','С чего начать?'); await pg.keyboard.press('Enter');
    await pg.waitForSelector('.sht-act',{timeout:3000}).catch(()=>B('кнопки ответа не нарисованы'));
    const ag=await pg.evaluate(()=>window.__AG); const t=ag.find(x=>x.p==='turn');
    if(!t||t.b.text!=='С чего начать?'||t.b.task.id!=='perp') B('вопрос не ушёл в /api/agent/turn: '+JSON.stringify(t));
    const txt=await pg.evaluate(()=>[...document.querySelectorAll('.sht-msg-ag .sht-text')].map(e=>e.textContent).join('|'));
    if(!txt.includes('Посмотри на <b>след</b> плоскости.')) B('ответ не нарисован текстом: '+txt);
    if(await pg.$('.sht-text b')) B('серверный текст попал в HTML');
    const pw=await pg.evaluate(()=>document.documentElement.scrollWidth); if(pw>375) B('шторка даёт горизонтальную прокрутку: '+pw);
    await pg.keyboard.press('Escape');
    if(!(await pg.evaluate(()=>document.querySelector('.sht-panel').hidden&&document.activeElement===document.querySelector('.sht-launch')))) B('Esc не закрыл шторку или фокус не вернулся');
    errs.forEach(B); await pg.close();
    /* 5. колода #/dz со включённым агентом — без ошибок */
    ({pg, errs}=await page({out:1, agent:1, ask:1},'#/dz'));
    if(!(await pg.evaluate(()=>document.getElementById('view')&&document.getElementById('view').children.length>0))) B('#/dz не открылась');
    errs.forEach(B); await pg.close();
  } finally { await br.close(); srv.close(); }
  return bad; }
module.exports={run};
if(require.main===module) run().then(b=>{ console.log(b.length?'Шторка: '+b.length+' замечаний\n'+b.join('\n'):'Шторка: 0 замечаний'); process.exit(b.length?1:0); },e=>{ console.error(e); process.exit(1); });
