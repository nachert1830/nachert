/* ═══════════ Наставник на ДЗ — ИИ-агент на чертеже (окно new/rk3tutor.js — один Наставник сайта, docs/AGENT.md; руки на чертеже —
   lk/tutor.js в режиме TUTOR_HEADLESS; сервер — server/lib/tutor, docs/TUTOR.md) ═══════════
   1) пакет знаний сервера (server/lib/tutor/ig4.json) совпадает с решением, которое строит сайт (варианты 3, 7, 19 и методика):
      поменяли решатель и не пересобрали пакет (node tools/tutor-pack.js) — красная проверка;
   2) настоящий сервер кабинета (база в памяти) и сайт на своих адресах, модель — поддельная (сценарий ниже):
      гость → «Войди»; вошёл → согласие на зарубежную модель → вопрос → наставник САМ открывает шаг 5 плеера решения;
      вторая просьба — подсвечены точки 9 и 12 на всех видах; «шаг N» в ответе — ссылка; фото листа уходит с эталоном;
   3) телефон: без горизонтальной прокрутки, окно помещается, после показа шага окно уступает место чертежу; без ошибок JS.
   node tests/tutor.js — отдельно; в node tests/run.js — блок tutor. */
const http=require('http'), fs=require('fs'), path=require('path'), ROOT=path.join(__dirname,'..');
const {createApp}=require(ROOT+'/server/lib/app'), {memoryStore}=require(ROOT+'/server/lib/store/memory'), {botClient}=require(ROOT+'/server/lib/telegram'), {fromEvent}=require(ROOT+'/server/lib/http');
const TUTOR=require(ROOT+'/server/lib/tutor'), PACK=require(ROOT+'/tools/tutor-pack.js');
const TY={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.svg':'image/svg+xml'};
const listen=srv=>new Promise(res=>srv.listen(0,'127.0.0.1',()=>res('http://127.0.0.1:'+srv.address().port)));

/* поддельная модель: по последнему сообщению студента и результатам инструментов */
function fakeModel(log){ return async(url,o)=>{ if(!/proxyapi\.ru/.test(url)) return {ok:false,status:404,text:async()=>'{}',json:async()=>({})};
  const b=JSON.parse(o.body); log.push(b); const ms=b.messages, last=ms[ms.length-1], user=[...ms].reverse().find(m=>m.role==='user');
  const ok=j=>({ok:true,status:200,text:async()=>JSON.stringify(j),json:async()=>j});
  const say=t=>ok({choices:[{message:{role:'assistant',content:t},finish_reason:'stop'}],usage:{prompt_tokens:5000,completion_tokens:200}});
  const call=(name,args)=>ok({choices:[{message:{role:'assistant',content:null,tool_calls:[{id:'c'+log.length,type:'function',function:{name,arguments:JSON.stringify(args)}}]},finish_reason:'tool_calls'}],usage:{prompt_tokens:4000,completion_tokens:50}});
  /* глаза */
  if(Array.isArray(ms[1]&&ms[1].content)) return say('{"readable":true,"findings":[{"point":9,"view":"top","problem":"9′ ближе к оси"}],"overall":"почти верно"}');
  const tools=ms.filter(m=>m.role==='tool').map(m=>JSON.parse(m.content)), lastTool=last.role==='tool'?JSON.parse(last.content):null;
  /* начерт (ДЗ №3, вариант 3): шаг 7 — подзадача б), точки A₄ и B₄ */
  if(/начерт 3д/.test(user.content||'')){ if(!tools.length) return call('show_3d',{k:7}); return say('Открыл 3D: посмотри, как ребро AB становится точкой.'); }
  if(/начерт/.test(user.content||'')&&!/лист/.test(user.content||'')){ if(!tools.length) return call('get_step',{k:7,depth:'full'}); if(tools.length===1) return call('show_on_drawing',{k:7,points:['A₄','b4'],say:'На π₄ ребро AB — в натуральную величину.',notes:[{point:'A₄',text:'проекция A на π₄'},{point:'B₄',text:'проекция B на π₄'}]});
    return say(lastTool.highlighted&&lastTool.highlighted.length?'Подсветил A₄ и B₄ — это шаг 7, вид на π₄.':'Это шаг 7: строим вид на π₄, где AB в натуральную величину. С чего начнёшь?'); }
  /* ИГ №5 (вариант 1): шаг 3 — первый элемент, точки 1 и 2 */
  if(/игэ/.test(user.content||'')){ if(!tools.length) return call('get_step',{k:3,depth:'full'}); if(tools.length===1) return call('show_on_drawing',{k:3,points:[1,2],say:'Высоту переносим с главного вида.',notes:[{point:1,text:'верх элемента'},{point:2,text:'низ элемента'}]});
    return say(lastTool.highlighted&&lastTool.highlighted.length?'Подсветил точки 1 и 2 — перенеси их на вид слева.':'Это шаг 3: первый элемент детали на виде слева. С чего начнёшь?'); }
  if(/лист/.test(user.content||'')){ if(!tools.length) return call('look_at_photo',{}); if(tools.length===1) return call('show_on_drawing',{k:5,points:[9]}); return say('Похоже, точка 9′ стоит ближе к оси. Проверь засечку на шаге 5.'); }
  if(!tools.length) return call('get_step',{k:5,depth:'full'});
  if(tools.length===1) return call('show_on_drawing',{k:5,points:[9,12]});
  return say(lastTool.highlighted&&lastTool.highlighted.length?'Подсветил точки 9 и 12 — найди 9′ на виде сверху.':'Это шаг 5: переносим точки выреза K на другие виды. С какой точки начнёшь?'); }; }

async function runTutor(browser){
  const bad=[], B=(rule,msg)=>bad.push({name:'Наставник',rule,msg:String(msg)}), errs=[];
  /* 1) пакет знаний = решение сайта */
  { const p=await browser.newPage({bypassCSP:true}); const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html'; const fp=path.join(ROOT,f);
      if(!fp.startsWith(ROOT)||!fs.existsSync(fp)||fs.statSync(fp).isDirectory()){ r.writeHead(404); return r.end(); } r.writeHead(200,{'Content-Type':TY[path.extname(fp)]||'application/octet-stream'}); fs.createReadStream(fp).pipe(r); });
    const U=await listen(srv); await p.addInitScript(()=>{ try{ localStorage.setItem('nch-preview-ok','1'); }catch(e){} }); await p.goto(U+'/new/#/ig4/7'); await p.waitForFunction(()=>window.IG4S&&window.IGUI&&IGUI.tutor&&window.DZR&&DZR.get('ig4'),null,{timeout:30000});
    const snap=await PACK.build(p,[3,7,19]), file=JSON.parse(fs.readFileSync(PACK.OUT,'utf8'));
    for(const n of [3,7,19]) if(JSON.stringify(snap.variants[n])!==JSON.stringify(file.variants[n])) B('пакет знаний устарел','вариант '+n+': решение на сайте поменялось — пересоберите: node tools/tutor-pack.js');
    if(JSON.stringify(snap.method)!==JSON.stringify(file.method)) B('пакет знаний устарел','методика ДЗ №4 поменялась — node tools/tutor-pack.js');
    /* начерт: по варианту каждого ДЗ и методика */
    for(const [dz,n] of [['ng1',4],['ng2',17],['ng3',3],['ng4',22],['ng5',13],['ig5',1]]){ const sn=await PACK.buildDz(p,dz,[n]), fl=JSON.parse(fs.readFileSync(PACK.outOf(dz),'utf8'));
      if(JSON.stringify(sn.variants[n])!==JSON.stringify(fl.variants[n])||JSON.stringify(sn.method)!==JSON.stringify(fl.method)) B('пакет знаний устарел',dz+', вариант '+n+': решение на сайте поменялось — node tools/tutor-pack.js '+dz); }
    await p.close(); srv.close(); }

  /* 2) сайт + настоящий сервер кабинета + поддельная модель */
  const store=memoryStore(null), mlog=[]; let API='', SITE='';
  const apiSrv=http.createServer((q,r)=>{ let body=''; q.on('data',c=>body+=c); q.on('end',async()=>{ const u=new URL(q.url,'http://x'), headers={};
    for(let i=0;i<q.rawHeaders.length;i+=2) headers[q.rawHeaders[i]]=q.rawHeaders[i+1];
    const res=await app.handle(fromEvent({httpMethod:q.method,path:u.pathname,url:u.pathname+u.search,headers,queryStringParameters:Object.fromEntries(u.searchParams),body,isBase64Encoded:false,requestContext:{identity:{sourceIp:'127.0.0.1'}}}));
    r.writeHead(res.statusCode,res.headers); r.end(res.body); }); });
  const siteSrv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split('?')[0]); if(f.endsWith('/')) f+='index.html';
    if(f==='/lk/config.js'){ r.writeHead(200,{'Content-Type':TY['.js']}); return r.end("window.CLUB_API='"+API+"';"); }
    const p=path.join(ROOT,f); if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){ r.writeHead(404); return r.end(); }
    let b=fs.readFileSync(p); if(f==='/index.html'||f==='/new/index.html') b=Buffer.from(b.toString().replace("connect-src 'self'","connect-src 'self' "+API));
    r.writeHead(200,{'Content-Type':TY[path.extname(p)]||'application/octet-stream'}); r.end(b); });
  API=await listen(apiSrv); SITE=await listen(siteSrv);
  const cfg={dev:true,origin:API,secure:false,botToken:'1:x',botName:'b',webhookSecret:'s',adminTg:['1000001'],mainUrl:SITE,week1:'',yandex:{clientId:'',secret:''},adminYa:[],fronts:[API,SITE],frontUrl:SITE+'/lk/',openSignup:true,
    tutor:TUTOR.fromEnv({FOREIGN_AI:'on',PROXYAPI_KEY:'px-test',TUTOR_CACHE:'off'})   /* с 13.12 зарубежная модель включается только FOREIGN_AI=on (server/lib/tutor/llm.js pxKey) */};
  const app=createApp({cfg,store,log:{log(){},error(){}},bot:botClient({dev:true,outbox:[]}),fetch:fakeModel(mlog)});
  async function session(id,name){ const act=await app.onUpdate({message:{from:{id,first_name:name},chat:{id},text:'/start login'}}); const t=act.reply_markup.inline_keyboard[0][0].url.split('#/tg/')[1];
    const res=await app.handle({method:'POST',path:'/api/auth/bot/redeem',query:{},headers:{origin:SITE,'content-type':'application/json'},body:JSON.stringify({token:t,confirm:true,consent:{terms:true,pd:true}}),ip:'127.0.0.1',cookies:{}});
    return JSON.parse(res.body).session; }
  const ctxs=[], page=async(o,who)=>{ const c=await browser.newContext(Object.assign({bypassCSP:true},o));   /* waitForFunction в новых Playwright исполняет код через eval — CSP страницы его запрещает */ ctxs.push(c); await c.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
    /* окно согласия на статистику закрыто (пока оно открыто, кнопка наставника спрятана — проверяет tests/new-copy.js) */
    await c.addInitScript(()=>{ try{ localStorage.setItem('nch2_ck','n'); localStorage.setItem('nch-preview-ok','1'); }catch(e){}
      /* с 14.12 на ДЗ окно ведёт Мармелад (LUKA, lkHere()) — заслонки dzGate с «Согласен — начать» там нет, согласие спрашивается галочкой в самом окне.
         Этот тест проверяет собственное окно наставника (rk3tutor.js: dzGate, setConsent, действия на чертеже), поэтому агент у чертежа выключен (localStorage mm_off=1 → MM_OFF) */
      localStorage.setItem('mm_off','1'); }); const p=await c.newPage(); p.on('pageerror',e=>errs.push(who+': '+e.message)); return p; };
  try{
    const st=await session(3003,'Аня');
    /* гость */
    const g=await page({viewport:{width:1280,height:860}},'гость'); await g.goto(SITE+'/new/#/ig4/7'); await g.waitForSelector('.rk3t-fab',{state:'visible',timeout:15000}).catch(()=>B('кнопка наставника на ИГ №4','нет'));
    await g.click('.rk3t-fab'); await g.waitForSelector('.rk3t-gate',{timeout:5000}).catch(()=>{}); if(!/Войди/.test(await g.textContent('.rk3t-log').catch(()=>''))) B('гость: предложение войти',await g.textContent('.rk3t-log').catch(()=>''));
    await g.goto(SITE+'/new/#/ig2/8'); await g.waitForTimeout(400); if(await g.locator('.rk3t-fab >> visible=true').count()) B('кнопка — только на ДЗ с наставником','видна на #/ig2/8');
    await g.goto(SITE+'/new/#/ng3/8'); await g.waitForSelector('.rk3t-fab',{state:'visible',timeout:15000}).catch(()=>B('кнопка наставника на начерте','нет на #/ng3/8'));
    await g.goto(SITE+'/new/#/theory'); await g.waitForTimeout(400); if(await g.locator('.rk3t-fab >> visible=true').count()) B('кнопка — только на вариантах ДЗ','видна на #/theory');
    /* студент: согласие → вопрос → шаг 5 открыт сам */
    const pg=await page({viewport:{width:1280,height:860}},'студент'); await pg.goto(SITE+'/new/#/ig4/7'); await pg.evaluate(t=>localStorage.setItem('lk_tok',t),st); await pg.reload();
    await pg.waitForSelector('.rk3t-fab',{state:'visible',timeout:15000}); await pg.click('.rk3t-fab');
    await pg.waitForSelector('[data-act="consent"]',{timeout:8000}).catch(()=>B('согласие на зарубежную модель','нет экрана согласия'));
    if(!/Имя, почта, группа/.test(await pg.textContent('.rk3t-log').catch(()=>''))) B('согласие: что не уходит модели','нет объяснения');
    await pg.click('[data-act="consent"]'); await pg.waitForSelector('.rk3t textarea:visible',{timeout:5000});
    if(!(await store.scan('users',u=>u.consent&&u.consent.ai)).length) B('согласие сохранено','нет consent.ai');
    await pg.fill('.rk3t textarea','Не понимаю шаг 5'); await pg.press('.rk3t textarea','Enter');
    await pg.waitForSelector('.rk3t-m.ai:not(.pend)',{timeout:15000}).catch(()=>B('ответ наставника','нет'));
    const cur=await pg.waitForFunction(()=>window.IG4S&&IG4S.player&&IG4S.player.current()===5&&document.querySelector('#igbPic svg'),null,{timeout:60000}).then(()=>5).catch(()=>pg.evaluate(()=>window.IG4S&&IG4S.player&&IG4S.player.current()));
    if(cur!==5) B('наставник открыл шаг 5 плеера','шаг '+cur);
    if(!/Шаг 5 на чертеже/.test(await pg.textContent('.rk3t-m.ai').catch(()=>''))) B('кнопка «Шаг 5 на чертеже»','нет');
    if(!await pg.$('.rk3t-m.ai .rk3t-st[data-step="5"]')) B('«шаг 5» в ответе — ссылка на чертёж','нет');
    if(!/сверено/.test(await pg.textContent('.rk3t-m.ai').catch(()=>''))) B('отметка «сверено»','нет');
    const sent=mlog.find(b=>b.tools); if(!sent||!/Сейчас у студента на экране|вариант 7/.test(sent.messages[0].content)) B('контекст варианта — модели','нет');
    if(JSON.stringify(mlog).includes('Аня')) B('имя студента не уходит модели','ушло');
    /* вторая просьба: точки подсвечены */
    await pg.fill('.rk3t textarea','Всё равно не понял'); await pg.press('.rk3t textarea','Enter');
    await pg.waitForFunction(()=>document.querySelectorAll('.rk3t-m.ai:not(.pend)').length===2,null,{timeout:15000}).catch(()=>B('второй ответ','нет'));
    const hl=await pg.waitForFunction(()=>document.querySelectorAll('#igbPic svg circle[fill="#ffd23f"]').length>=4,null,{timeout:10000}).then(()=>true).catch(()=>false);
    if(!hl) B('подсветка точек 9 и 12 на чертеже',await pg.evaluate(()=>document.querySelectorAll('#igbPic svg circle[fill="#ffd23f"]').length));
    /* ссылка «шаг 5» снова открывает шаг */
    await pg.evaluate(()=>IG4S.player.go(1)); await pg.click('.rk3t-m.ai .rk3t-st[data-step="5"]'); await pg.waitForTimeout(300);
    if(await pg.evaluate(()=>IG4S.player.current())!==5) B('ссылка «шаг 5» в ответе','не открыла шаг');
    /* 06.12: проверки по фото нет (решение автора) — кнопки камеры и «Проверь мой лист» в окне нет */
    { const ph=await pg.evaluate(()=>{ const l=document.querySelector('.rk3t [data-phl]'); return { cam:!!l&&!l.hidden&&getComputedStyle(l).display!=='none', chip:[...document.querySelectorAll('.rk3t .rk3t-ch')].some(b=>/лист|фото/i.test(b.textContent)) }; });
      if(ph.cam||ph.chip) B('без проверки по фото',JSON.stringify(ph)); }
    /* история после перезагрузки */
    await pg.reload(); await pg.waitForSelector('.rk3t-fab',{state:'visible',timeout:15000}); await pg.click('.rk3t-fab'); await pg.waitForFunction(()=>document.querySelectorAll('.rk3t-m.ai:not(.pend)').length===2,null,{timeout:8000}).catch(()=>B('история разговора после перезагрузки','нет'));
    /* начерт: с листа варианта — наставник открывает разбор, подзадачу б) и шаг 7; вторая просьба — подсветка A₄, B₄ */
    { const ng=await page({viewport:{width:1280,height:860}},'начерт'); await ng.goto(SITE+'/new/#/ng3/3/list'); await ng.evaluate(t=>localStorage.setItem('lk_tok',t),st); await ng.reload();
      await ng.waitForSelector('.rk3t-fab',{state:'visible',timeout:15000}); await ng.click('.rk3t-fab'); await ng.waitForSelector('.rk3t textarea:visible',{timeout:8000});
      if(!/Начерт · ДЗ №3 · вариант 3/.test(await ng.textContent('.rk3t [data-where]').catch(()=>''))) B('начерт: заголовок окна',await ng.textContent('.rk3t [data-where]').catch(()=>''));
      await ng.fill('.rk3t textarea','начерт: помоги с б)'); await ng.press('.rk3t textarea','Enter');
      await ng.waitForSelector('.rk3t-m.ai:not(.pend)',{timeout:15000}).catch(()=>B('начерт: ответ наставника','нет'));
      const at=await ng.waitForFunction(()=>{ try{ return PLR&&PLR.state&&PLR.state.pi===1&&PLR.state.k===2&&/^#\/ng3\/3/.test(location.hash)&&document.querySelector('#dzPl svg.dwg'); }catch(e){ return false; } },null,{timeout:30000}).then(()=>true).catch(()=>false);
      if(!at) B('начерт: открыта подзадача б), шаг 2 (шаг 7 по порядку)',await ng.evaluate(()=>{ try{ return location.hash+' pi='+PLR.state.pi+' k='+PLR.state.k; }catch(e){ return location.hash+' нет плеера'; } }));
      await ng.fill('.rk3t textarea','начерт: всё равно не понял'); await ng.press('.rk3t textarea','Enter');
      await ng.waitForFunction(()=>document.querySelectorAll('.rk3t-m.ai:not(.pend)').length===2,null,{timeout:15000}).catch(()=>B('начерт: второй ответ','нет'));
      const hl=await ng.waitForFunction(()=>[...document.querySelectorAll('#dzPl svg.dwg text.tu-hl')].map(t=>t.textContent.replace(/[″′‴]/g,'')).filter((x,i,a)=>a.indexOf(x)===i).length>=2,null,{timeout:10000}).then(()=>true).catch(()=>false);
      if(!hl) B('начерт: подсвечены подписи A₄ и B₄',await ng.evaluate(()=>[...document.querySelectorAll('#dzPl svg.dwg text')].map(t=>t.textContent).slice(0,30).join(' ')));
      /* ответ на чертеже: плашка и выноски у A₄, B₄ — внутри чертежа */
      const od=await ng.waitForFunction(()=>{ const p=document.querySelector('#dzPl .pl-paper'); if(!p) return null; const s=p.querySelector('.tu-say'), n=p.querySelectorAll('.tu-note'); if(!s||n.length<2) return null;
        const B=p.getBoundingClientRect(); return [...n].every(x=>{ const r=x.getBoundingClientRect(); return r.left>=B.left-1&&r.right<=B.right+1&&r.top>=B.top-1&&r.bottom<=B.bottom+1; })?s.textContent+' | '+[...n].map(x=>x.textContent).join(' | '):null; },null,{timeout:10000}).then(h=>h.jsonValue()).catch(()=>null);
      if(!od||!/натуральную/.test(od)||!/проекция A на π₄/.test(od)) B('начерт: ответ прямо на чертеже (плашка и выноски у точек)',od||'нет');
      /* 3D: открывается пространственная картина шага 7 (подзадача б), шаг 2) */
      await ng.evaluate(()=>{ const o=TASK3D.open; window.__t3=''; TASK3D.open=function(t,pi,k){ window.__t3=pi+':'+k; try{ return o.apply(this,arguments); }catch(e){} }; });
      await ng.fill('.rk3t textarea','начерт 3д'); await ng.press('.rk3t textarea','Enter');
      const t3=await ng.waitForFunction(()=>window.__t3,null,{timeout:15000}).then(h=>h.jsonValue()).catch(()=>'');
      if(t3!=='1:2') B('начерт: наставник открыл 3D шага 7 (б), шаг 2)',t3||'не открыл');
      await ng.keyboard.press('Escape').catch(()=>{});
      /* текущий шаг плеера уходит серверу: студент на шаге 7 */
      const lastAsk=[...mlog].reverse().find(b=>b.tools&&/начерт: всё равно/.test(JSON.stringify(b.messages.slice(-1))))||mlog[mlog.length-1];
      if(!/шаг 7/.test(String(lastAsk&&lastAsk.messages[0].content))) B('начерт: модель знает шаг студента','нет «шаг 7» в карточке');
      if(!/Начертательная геометрия, ДЗ №3/.test(String(lastAsk&&lastAsk.messages[0].content))) B('начерт: карточка варианта','нет');
      /* фото: эталон — черновик листа */
      /* 06.12 (решение автора): проверки по фото в окне нет — поля [data-file] нет; блок выполняется, только если оно вернётся */
      const hasPh=!!(await ng.$('[data-file]')); if(hasPh){ await ng.setInputFiles('[data-file]',path.join(ROOT,'og.jpg')); await ng.waitForSelector('[data-pv] img',{timeout:5000}); }
      const nEyes=mlog.filter(b=>Array.isArray(b.messages[1]&&b.messages[1].content)).length;
      await ng.fill('.rk3t textarea','начерт лист'); await ng.press('.rk3t textarea','Enter');
      await ng.waitForFunction(()=>document.querySelectorAll('.rk3t-m.ai:not(.pend)').length===4,null,{timeout:30000}).catch(()=>B('начерт: ответ по фото','нет'));
      const eyes=mlog.filter(b=>Array.isArray(b.messages[1]&&b.messages[1].content))[nEyes];
      if(!hasPh){} else if(!eyes) B('начерт: фото ушло глазам','нет'); else { if(!/эпюре Монжа/.test(eyes.messages[0].content)) B('начерт: глаза — промпт эпюра','нет');
        const imgs=eyes.messages[1].content.filter(c=>c.type==='image_url').map(c=>c.image_url.url); if(imgs.length!==2||imgs[1].length<20000) B('начерт: эталон — черновик листа','нет или пустой'); } }
    /* ИГ №5: шаги по элементам детали — IGUI.player */
    { const ig=await page({viewport:{width:1280,height:860}},'ИГ №5'); await ig.goto(SITE+'/new/#/ig5/1'); await ig.evaluate(t=>localStorage.setItem('lk_tok',t),st); await ig.reload();
      await ig.waitForSelector('.rk3t-fab',{state:'visible',timeout:15000}).catch(()=>B('ИГ №5: кнопка наставника','нет')); await ig.click('.rk3t-fab'); await ig.waitForSelector('.rk3t textarea:visible',{timeout:8000});
      await ig.fill('.rk3t textarea','игэ: не понимаю шаг'); await ig.press('.rk3t textarea','Enter');
      const on3=await ig.waitForFunction(()=>window.IGUI&&IGUI.player&&IGUI.player.current()===3&&document.querySelector('#igbPic svg'),null,{timeout:60000}).then(()=>true).catch(()=>false);
      if(!on3) B('ИГ №5: наставник открыл шаг 3 плеера',await ig.evaluate(()=>window.IGUI&&IGUI.player?IGUI.player.current():'нет плеера'));
      await ig.fill('.rk3t textarea','игэ: всё равно не понял'); await ig.press('.rk3t textarea','Enter');
      const hl=await ig.waitForFunction(()=>document.querySelectorAll('#igbPic svg text.tu-hl').length>=2,null,{timeout:15000}).then(()=>true).catch(()=>false);
      const igN=await ig.waitForFunction(()=>document.querySelectorAll('#igbPic .tu-note').length>=2&&document.querySelector('#igbPic .tu-say'),null,{timeout:10000}).then(()=>true).catch(()=>false);
      if(!igN) B('ИГ №5: ответ прямо на чертеже (плашка и выноски у точек 1, 2)','нет');
      if(!hl) B('ИГ №5: подсвечены подписи точек 1 и 2',await ig.evaluate(()=>[...document.querySelectorAll('#igbPic svg text')].map(t=>t.textContent).slice(0,20).join(' '))); }
    /* 3) телефон */
    const ph=await page({viewport:{width:390,height:844},isMobile:true,hasTouch:true},'телефон'); await ph.goto(SITE+'/new/#/ig4/7'); await ph.evaluate(t=>localStorage.setItem('lk_tok',t),st); await ph.reload();
    await ph.waitForSelector('.rk3t-fab',{state:'visible',timeout:15000}); await ph.click('.rk3t-fab'); await ph.waitForSelector('.rk3t-m.ai:not(.pend)',{timeout:8000});
    const geo=await ph.evaluate(()=>{ const b=document.querySelector('.rk3t').getBoundingClientRect(); return {sw:document.documentElement.scrollWidth,w:innerWidth,l:b.left,r:b.right,t:b.top}; });
    if(geo.sw>geo.w+1) B('телефон: без горизонтальной прокрутки',geo.sw+' > '+geo.w); if(geo.l<0||geo.r>geo.w+1||geo.t<0) B('телефон: окно помещается',JSON.stringify(geo));
    await ph.click('.rk3t-m.ai [data-act="dz"]'); await ph.waitForFunction(()=>!document.querySelector('.rk3t').classList.contains('on')&&IG4S.player&&IG4S.player.current()===5,null,{timeout:60000}).catch(()=>B('телефон: окно уступает место чертежу','нет'));
    if(errs.length) B('ошибки JS',errs.slice(0,3).join(' / '));
  } finally { for(const c of ctxs) await c.close().catch(()=>{}); apiSrv.close(); siteSrv.close(); }
  return bad; }
module.exports={runTutor};

if(require.main===module)(async()=>{ let chromium; try{ ({chromium}=require('playwright')); }catch(e){ ({chromium}=require('/opt/node-tools/node_modules/playwright')); }
  const browser=await chromium.launch({executablePath:fs.existsSync('/opt/pw-browsers/chromium')?'/opt/pw-browsers/chromium':undefined}).catch(()=>chromium.launch());
  const bad=await runTutor(browser); bad.forEach(b=>console.log(b.name+' | '+b.rule+' | '+b.msg)); console.log('Наставник: замечаний '+bad.length);
  await browser.close(); process.exit(bad.length?1:0); })();
