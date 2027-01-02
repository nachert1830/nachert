/* Согласие на ответы модели Claude спрашиваем один раз (new/ask-once.js): сайт + настоящий сервер кабинета + поддельная модель, 360 и 1280.
   node tests/ask-once.js [--shots=папка] */
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..');
const {createApp}=require('../server/lib/app'), {botClient}=require('../server/lib/telegram'), {fromEvent}=require('../server/lib/http'), {memoryStore}=require('../server/lib/store/memory'), TUTOR=require('../server/lib/tutor');
const TY={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const SHOTS=(process.argv.find(a=>a.startsWith('--shots='))||'').slice(8);
const listen=srv=>new Promise(res=>srv.listen(0,'127.0.0.1',()=>res('http://127.0.0.1:'+srv.address().port)));

async function run(browser){
  const bad=[], store=memoryStore(null), model=[]; let API='', SITE='';
  const apiSrv=http.createServer((q,r)=>{ let body=''; q.on('data',c=>body+=c); q.on('end',async()=>{ const u=new URL(q.url,'http://x'), headers={};
    for(let i=0;i<q.rawHeaders.length;i+=2) headers[q.rawHeaders[i]]=q.rawHeaders[i+1];
    const res=await app.handle(fromEvent({httpMethod:q.method,path:u.pathname,url:u.pathname+u.search,headers,queryStringParameters:Object.fromEntries(u.searchParams),body,isBase64Encoded:false,requestContext:{identity:{sourceIp:'127.0.0.1'}}}));
    r.writeHead(res.statusCode,res.headers); r.end(res.body); }); });
  const siteSrv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html';
    if(f==='/lk/config.js'){ r.writeHead(200,{'Content-Type':TY['.js']}); return r.end("window.CLUB_API='"+API+"';"); }
    const p=path.join(ROOT,f); if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    let b=fs.readFileSync(p); if(/index\.html$/.test(f)) b=Buffer.from(b.toString().replace("connect-src 'self'","connect-src 'self' "+API));
    r.writeHead(200,{'Content-Type':TY[path.extname(p)]||'application/octet-stream'}); r.end(b); });
  API=await listen(apiSrv); SITE=await listen(siteSrv);
  const cfg={dev:true,origin:API,secure:false,botToken:'1:x',botName:'b',webhookSecret:'s',adminTg:['1000001'],mainUrl:SITE,week1:'',yandex:{clientId:'',secret:''},adminYa:[],fronts:[API,SITE],frontUrl:SITE+'/lk/',openSignup:true,
    tutor:TUTOR.fromEnv({FOREIGN_AI:'on',PROXYAPI_KEY:'px-test',TUTOR_CACHE:'off'})};
  const fake=async(url,o)=>{ if(!/proxyapi\.ru/.test(url)) return {ok:false,status:404,text:async()=>'{}',json:async()=>({})};
    model.push(String(o.body)); const j={choices:[{message:{role:'assistant',content:'Ответ модели: начни с анализа формы.'},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:20}};
    return {ok:true,status:200,text:async()=>JSON.stringify(j),json:async()=>j}; };
  const app=createApp({cfg,store,log:{log(){},error(){}},bot:botClient({dev:true,outbox:[]}),fetch:fake});
  let UID=5000;
  async function student(){ const id=++UID, act=await app.onUpdate({message:{from:{id,first_name:'Студент'+id},chat:{id},text:'/start login'}}), t=act.reply_markup.inline_keyboard[0][0].url.split('#/tg/')[1];
    const res=await app.handle({method:'POST',path:'/api/auth/bot/redeem',query:{},headers:{origin:SITE,'content-type':'application/json'},body:JSON.stringify({token:t,confirm:true,consent:{terms:true,pd:true}}),ip:'127.0.0.1',cookies:{}});
    const j=JSON.parse(res.body); return {tok:j.session,id:j.user.id}; }
  const api=(who,p,body)=>app.handle({method:'POST',path:p,query:{},headers:{origin:SITE,'content-type':'application/json',authorization:'Bearer '+who.tok},body:JSON.stringify(body),ip:'127.0.0.1',cookies:{}});
  const rec=async who=>(await store.get('users',who.id)).consent||{};

  for(const W of [360,1280]){
    const ctxs=[], B=(who,m)=>bad.push(W+' px · '+who+': '+m);
    /* «устройство»: свой браузер; sent — всё, что страница отправила наставнику */
    async function device(who,o){ o=o||{}; const c=await browser.newContext({viewport:{width:W,height:W<700?740:860},bypassCSP:true}); ctxs.push(c);
      await c.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
      await c.addInitScript(o=>{ try{ localStorage.setItem('nch2_ck','n'); localStorage.setItem('nch-preview-ok','1'); if(o.own) localStorage.setItem('mm_off','1');
        if(o.tok&&!sessionStorage.getItem('t_init')){ localStorage.setItem('lk_tok',o.tok); sessionStorage.setItem('t_init','1'); }
        if(o.legacy) localStorage.setItem('mm_cloud_ok','1'); if(o.onb) localStorage.setItem('lk_profile',JSON.stringify({name:'Студент',group:'ИУ5-12',variant:7,onb:1})); }catch(e){} },{tok:o.tok||'',own:!!o.own,legacy:!!o.legacy,onb:!!o.onb});
      const p=await c.newPage(), sent=[]; p.on('pageerror',e=>B(who,'JS: '+e.message));
      p.on('request',r=>{ if(r.method()==='POST'&&/\/api\/(marmelad|mm\/ask|rk3\/ask|tutor\/chat)$/.test(r.url())){ let j={}; try{ j=r.postDataJSON(); }catch(e){} sent.push(j); } });
      return {p,sent}; }
    const openWin=async(p,hash)=>{ await p.goto(SITE+'/new/'+hash); await p.waitForFunction(()=>window.AskOnce&&window.RK3T&&window.MM,null,{timeout:30000});
      if(hash!=='#/ai'){ await p.waitForSelector('.rk3t-fab',{state:'visible',timeout:30000}); await p.click('.rk3t-fab'); } await p.waitForSelector('.rk3t textarea',{state:'visible',timeout:15000}); };
    const uniq=n=>'расскажи про погоду на марсе завтра, вопрос '+n;
    const ask=async(p,q)=>{ await p.fill('.rk3t textarea',q); await p.press('.rk3t textarea','Enter'); };
    const cards=p=>p.locator('.ao').count();
    const noOld=async(p,who)=>{ const n=await p.locator('[data-cons],[data-sht-cons],[data-act="consent"],.sht-consent').count(); if(n) B(who,'осталась старая галочка согласия'); };
    const done=async p=>p.waitForFunction(()=>document.querySelector('.rk3t-m.ai')&&!document.querySelector('.rk3t-m.ai.pend'),null,{timeout:20000});
    const card=async(p,who)=>{ await p.waitForSelector('.ao',{timeout:10000}); if(await cards(p)!==1) B(who,'карточек: '+await cards(p)); };
    try{
      /* ── гость ── */
      { const who='гость соглашается', Q='расскажи про погоду на марсе завтра', {p,sent}=await device(who,{legacy:true}); await openWin(p,'#/ai');
        await p.waitForTimeout(800); if(await cards(p)) B(who,'карточка до вопроса');
        await ask(p,Q); await card(p,who);
        if(sent.length) B(who,'до нажатия ушло: '+JSON.stringify(sent));
        const t=await p.textContent('.ao'); if(!/Claude/.test(t)||!/зарубежная/.test(t)||!/без имени, почты и группы/.test(t)||!/профиле/.test(t)) B(who,'текст карточки: '+t);
        if(await p.locator('.ao [data-ao-bridge]').count()) B(who,'гостю показана галочка моста');
        const box=await p.evaluate(()=>{ const r=[...document.querySelectorAll('.ao [data-ao]')].map(b=>b.getBoundingClientRect()), a=document.querySelector('.ao').getBoundingClientRect(); return {w:r.map(x=>Math.round(x.width)),h:r.map(x=>Math.round(x.height)),in:a.left>=0&&a.right<=innerWidth&&a.bottom<=innerHeight+1,sw:document.documentElement.scrollWidth}; });
        if(Math.abs(box.w[0]-box.w[1])>1||box.h[0]!==box.h[1]) B(who,'кнопки не равны: '+JSON.stringify(box)); if(!box.in||box.sw>W) B(who,'карточка не помещается: '+JSON.stringify(box));
        await p.keyboard.press('Escape'); if(!await cards(p)) B(who,'Esc закрыл карточку — вопрос потерялся бы');
        if(SHOTS) await p.screenshot({path:path.join(SHOTS,'card-'+W+'.png')});
        await p.click('.ao [data-ao="yes"]'); await p.waitForTimeout(1500);
        if(!sent.some(j=>j.q===Q&&j.consent===true)) B(who,'вопрос не ушёл сам после согласия: '+JSON.stringify(sent));
        if(!(await p.textContent('.rk3t-log')).includes(Q)) B(who,'вопроса нет в разговоре');
        await p.reload(); await openWin(p,'#/ai'); await ask(p,'а что насчёт погоды на венере'); await p.waitForTimeout(1200); if(await cards(p)) B(who,'карточка второй раз'); }
      { const who='гость отказывается', {p,sent}=await device(who); await openWin(p,'#/ai');
        await ask(p,'расскажи про погоду на марсе завтра'); await card(p,who); await p.click('.ao [data-ao="no"]'); await done(p);
        await p.reload(); await openWin(p,'#/ai'); await ask(p,'а что насчёт погоды на венере'); await done(p); await p.waitForTimeout(800);
        if(await cards(p)) B(who,'карточка после отказа'); if(sent.some(j=>j.consent===true)) B(who,'ушло с согласием после отказа'); await noOld(p,who);
        const log=await p.textContent('.rk3t-log'); if(/согласи|Claude/i.test(log)) B(who,'напоминание после отказа: '+log.slice(-200)); }
      /* ── вошедший: окно Мармелада на ДЗ (own — без агента у чертежа, иначе — у чертежа, luka.js) ── */
      for(const own of [true,false]){ const tag=own?'окно ДЗ':'у чертежа';
        { const who='согласие, '+tag, s=await student(), d=await device(who,{tok:s.tok,own}), before=model.length; await openWin(d.p,'#/ig4/7'); const Q=uniq(s.id);
          await d.p.waitForTimeout(800); if(await cards(d.p)) B(who,'карточка до вопроса');
          await ask(d.p,Q); await card(d.p,who);
          if(model.length!==before||d.sent.length) B(who,'до нажатия что-то ушло наставнику: '+JSON.stringify(d.sent));
          if((await rec(s)).ai!==undefined) B(who,'согласие записано без нажатия');
          await d.p.click('.ao [data-ao="yes"]');
          await d.p.waitForFunction(()=>/Ответ модели/.test(document.querySelector('.rk3t-log').textContent),null,{timeout:20000}).catch(()=>B(who,'ответ модели после согласия не пришёл'));
          if(model.length===before||!model.slice(before).join('').includes(Q)) B(who,'написанный вопрос не ушёл модели');
          if((await rec(s)).ai!==true) B(who,'сервер не записал согласие');
          const d2=await device(who+' (другое устройство)',{tok:s.tok,own}); await openWin(d2.p,'#/ig4/7'); await ask(d2.p,uniq(s.id+'б'));
          await d2.p.waitForFunction(()=>/Ответ модели/.test(document.querySelector('.rk3t-log').textContent),null,{timeout:20000}).catch(()=>B(who,'другое устройство: нет ответа'));
          if(await cards(d2.p)) B(who,'другое устройство спросило второй раз'); }
        { const who='отказ, '+tag, s=await student(), d=await device(who,{tok:s.tok,own}), mine=()=>model.some(b=>b.includes('вопрос '+s.id)); await openWin(d.p,'#/ig4/7');
          await ask(d.p,uniq(s.id)); await card(d.p,who); await d.p.click('.ao [data-ao="no"]'); await done(d.p);
          const c=await rec(s); if(c.ai!==false||!c.aiAt) B(who,'отказ не записан: '+JSON.stringify(c));
          await d.p.reload(); await openWin(d.p,'#/ig4/7'); await ask(d.p,uniq(s.id+'б')); await d.p.waitForTimeout(2500);
          if(await cards(d.p)) B(who,'карточка после отказа и перезагрузки'); await noOld(d.p,who);
          const d2=await device(who+' (другое устройство)',{tok:s.tok,own}); await openWin(d2.p,'#/ig4/7'); await ask(d2.p,uniq(s.id)); await d2.p.waitForTimeout(2500);
          if(await cards(d2.p)) B(who,'другое устройство спросило после отказа'); await noOld(d2.p,who);
          if(mine()) B(who,'после отказа вопрос ушёл зарубежной модели');
          const log=await d2.p.textContent('.rk3t-log'); if(/согласи|Claude/i.test(log)) B(who,'напоминание после отказа: '+log.slice(-200)); }
      }
      { const who='согласился раньше', s=await student(); await api(s,'/api/me/profile',{ai:true}); const d=await device(who,{tok:s.tok,own:true}); await openWin(d.p,'#/ig4/7'); await ask(d.p,'Почему вырез идёт именно так?');
        await d.p.waitForFunction(()=>/Ответ модели/.test(document.querySelector('.rk3t-log').textContent),null,{timeout:20000}).catch(()=>B(who,'нет ответа'));
        if(await cards(d.p)) B(who,'показана карточка'); await noOld(d.p,who); }
      /* ── сервер не сохранил ── */
      { const who='сервер не сохранил', s=await student(), d=await device(who,{tok:s.tok,own:true}), before=model.length;
        await d.p.route(/\/api\/me\/profile$/,r=>r.request().method()==='POST'?r.fulfill({status:500,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"error":"x"}'}):r.continue());
        await openWin(d.p,'#/ig4/7'); await ask(d.p,'Почему вырез идёт именно так?'); await card(d.p,who); await d.p.click('.ao [data-ao="yes"]');
        await d.p.waitForFunction(()=>/не сохранил/.test((document.querySelector('.ao-err')||{}).textContent||''),null,{timeout:10000}).catch(()=>B(who,'нет честной ошибки'));
        if(model.length!==before||d.sent.length) B(who,'вопрос ушёл, хотя согласие не сохранено');
        await d.p.click('.ao [data-ao="no"]'); await d.p.waitForSelector('.ao [data-ao="ok"]',{timeout:10000}).catch(()=>B(who,'отказ: нет сообщения')); await d.p.click('.ao [data-ao="ok"]');
        await d.p.waitForTimeout(1500); if(model.length!==before) B(who,'после отказа ушло за рубеж'); }
      /* ── мост: отдельной неотмеченной строкой ── */
      { const who='мост', s=await student(), d=await device(who,{tok:s.tok,own:true}), agreed=[];
        const json=b=>({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify(b)});
        await d.p.route(/\/api\/agent\//,r=>{ const u=r.request().url(), m=r.request().method(); if(/\/cfg$/.test(u)) return r.fulfill(json({out:1,agent:1,bridge:1}));
          if(/\/consent$/.test(u)){ if(m==='POST') agreed.push(r.request().postDataJSON()); return r.fulfill(json({on:false,cur:'v-test',text:'Полный текст с сервера про мост.'})); } return r.fulfill(json({})); });
        await openWin(d.p,'#/ig4/7'); await ask(d.p,'Почему вырез идёт именно так?'); await card(d.p,who);
        const cb=d.p.locator('.ao [data-ao-bridge]'); if(await cb.count()!==1) B(who,'нет строки моста'); else if(await cb.isChecked()) B(who,'галочка моста отмечена заранее');
        if(!(await d.p.textContent('.ao')).includes('Полный текст с сервера про мост.')) B(who,'нет текста с сервера');
        if(SHOTS) await d.p.screenshot({path:path.join(SHOTS,'card-bridge-'+W+'.png')});
        await d.p.click('.ao [data-ao="yes"]'); await d.p.waitForTimeout(800); if(agreed.length) B(who,'согласие моста без галочки'); }
      /* ── переключатель в кабинете ── */
      { const who='кабинет', s=await student(); await api(s,'/api/me/profile',{ai:false}); const d=await device(who,{tok:s.tok,onb:true}); await d.p.goto(SITE+'/lk/'); await d.p.click('.tab[data-tab="me"]');
        await d.p.waitForFunction(()=>document.querySelector('#aiTog [data-ai-set="0"].on'),null,{timeout:20000}).catch(()=>B(who,'отказ не показан в переключателе'));
        await d.p.click('#aiTog [data-ai-set="1"]'); await d.p.waitForFunction(()=>document.querySelector('#aiTog [data-ai-set="1"].on'),null,{timeout:10000}).catch(()=>B(who,'не включается'));
        if((await rec(s)).ai!==true) B(who,'сервер не записал «Вкл»');
        if(SHOTS){ await d.p.locator('#aiRow').scrollIntoViewIfNeeded(); await d.p.screenshot({path:path.join(SHOTS,'lk-'+W+'.png')}); }
        const sw=await d.p.evaluate(()=>document.documentElement.scrollWidth); if(sw>W) B(who,'горизонтальная прокрутка '+sw);
        await d.p.click('#aiTog [data-ai-set="0"]'); await d.p.waitForFunction(()=>document.querySelector('#aiTog [data-ai-set="0"].on'),null,{timeout:10000}).catch(()=>B(who,'не выключается'));
        if((await rec(s)).ai!==false) B(who,'сервер не записал «Выкл»'); }
    }catch(e){ B('сценарий',e.message.split('\n').slice(0,14).join(' / ')); }
    for(const c of ctxs) await c.close();
  }
  apiSrv.close(); siteSrv.close(); return bad; }

module.exports={run};
if(require.main===module)(async()=>{ const {chromium}=require('playwright'), br=await chromium.launch(), t0=Date.now(), bad=await run(br); await br.close();
  bad.forEach(b=>console.log('✗ '+b)); console.log('Согласие один раз: '+bad.length+' замечаний · '+Math.round((Date.now()-t0)/1000)+' с'); process.exit(bad.length?1:0); })();
