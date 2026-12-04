/* Вход через Telegram: только бот (официальный oauth.telegram.org отключён 05.12, аудит п. 6). */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), crypto=require('crypto');
const {club}=require('./helpers');
/* так подписывает Telegram: строки «ключ=значение» по алфавиту через \n, ключ — SHA-256 токена бота */
function signed(d,token){ const dcs=Object.keys(d).sort().map(k=>k+'='+d[k]).join('\n');
  return Object.assign({},d,{hash:crypto.createHmac('sha256',crypto.createHash('sha256').update(token||'777000:TEST-token').digest()).update(dcs).digest('hex')}); }
const auth=(c,d,o)=>c.call('POST','/api/auth/telegram',Object.assign({data:d},o||{}),{as:'b'});
const now=c=>Math.floor(c.clock.t/1000);

test('официальный вход Telegram (oauth.telegram.org) отключён: 410, сессии не выдаются (аудит п. 6)',async()=>{
  const c=club({cfg:{openSignup:true}});
  const r=await c.call('POST','/api/auth/telegram',{data:{id:1000001,first_name:'Я',auth_date:Math.floor(Date.now()/1000),hash:'0'.repeat(64)}},{as:'x'});
  assert.equal(r.status,410); assert.match(r.data.error,/через бота/); assert.equal((await c.store.scan('botlogin')).length,0);
});

/* Вход ботом с возвратом в ту же вкладку: сайт ждёт, бот спрашивает «Да, войти», сайт получает вход — без номера телефона */
const wstart=(c,o)=>c.call('POST','/api/auth/tg/start',o||{},{as:'tab'});
const wpoll=(c,w,as)=>c.call('POST','/api/auth/tg/poll',{code:w.code,poll:w.poll},{as:as||'tab'});
const press=(c,id,name,data,mid)=>c.hook({callback_query:{id:'cb'+mid,from:{id,first_name:name},data,message:{message_id:mid||1,chat:{id}}}});

/* 07.12: «Да, войти» — кнопка-ссылка с одноразовым входом: нажал — сразу на сайте и вошёл; вкладка, где начат вход, входит тоже */
const sb=async(c,id,name,p)=>(await c.hook({message:{from:{id,first_name:name},chat:{id},text:'/start '+p}})).data;
const btn=m=>m.reply_markup.inline_keyboard[0][0];
const tokOf=u=>/#\/tg\/([A-Za-z0-9_-]{30,40})\/r\//.exec(u)[1];
const yes=(c,m,as)=>c.call('POST','/api/auth/bot/redeem',{token:tokOf(btn(m).url),confirm:true,consent:c.consent},{as:as||'tgapp'});

test('вход ботом: «Старт» → «Да, войти» (ссылка) → сайт сразу открыт со входом, вкладка тоже входит; всё одноразовое',async()=>{
  const c=club(); const w=(await wstart(c)).data; assert.match(w.url,/^https:\/\/t\.me\/club_bot\?start=w_[A-Za-z0-9_-]{20}$/);
  assert.deepEqual((await wpoll(c,w)).data,{wait:true},'пока не подтвердили — ждём');
  const st=await sb(c,1000001,'Андрей','w_'+w.code); assert.equal(st.method,'sendMessage'); assert.match(st.text,/Войти на сайт/);
  assert.equal(st.protect_content,true,'сообщение с входом не переслать'); assert.equal(btn(st).text,'✅ Да, войти');
  assert.match(btn(st).url,/#\/tg\/[A-Za-z0-9_-]{30,40}\/r\/%2Fnew%2F$/,'кнопка сама ведёт на сайт с одноразовым входом');
  assert.equal(c.outbox.length,0,'отдельных запросов к Telegram нет — ответ в ответе на «Старт»');
  assert.deepEqual((await wpoll(c,w)).data,{wait:true},'один «Старт» без нажатия вход не даёт');
  const pk=await c.call('POST','/api/auth/bot/redeem',{token:tokOf(btn(st).url)},{as:'tgapp'}); assert.equal(pk.data.name,'Андрей');
  assert.deepEqual((await wpoll(c,w)).data,{wait:true},'показ «Войти как…» вкладку не впускает');
  const ok=await yes(c,st); assert.equal(ok.status,200,JSON.stringify(ok.data)); assert.equal(ok.data.user.role,'admin');
  assert.equal((await yes(c,st,'again')).status,410,'кнопка срабатывает один раз');
  assert.equal((await wpoll(c,{code:w.code,poll:'x'.repeat(32)})).status,404,'чужой poll');
  const p=await wpoll(c,w); assert.equal(p.status,200); assert.equal(p.data.name,'Андрей');
  assert.equal((await wpoll(c,w)).status,410,'забрать вход второй раз нельзя');
  const ok2=await c.call('POST','/api/auth/bot/redeem',{token:p.data.token,confirm:true,consent:c.consent},{as:'tab'}); assert.equal(ok2.status,200); assert.equal(ok2.data.user.role,'admin');
});

test('вход ботом: второй Telegram по той же ссылке вкладку не перехватит; старая кнопка-callback работает',async()=>{
  const c=club({cfg:{openSignup:true}}); const w=(await wstart(c)).data;
  const s1=await sb(c,1000001,'Андрей','w_'+w.code), s2=await sb(c,555,'Чужой','w_'+w.code);
  assert.equal((await yes(c,s1)).status,200); assert.equal((await yes(c,s2,'other')).status,200,'чужой входит только в свой браузер');
  const p=await wpoll(c,w); assert.equal(p.data.name,'Андрей','вкладке достался первый подтвердивший');
  const w2=(await wstart(c)).data; await sb(c,1000001,'Андрей','w_'+w2.code);
  const a=(await press(c,1000001,'Андрей','w_'+w2.code,7)).data; assert.match(a.text,/вошли/); assert.equal((await wpoll(c,w2)).status,200);
});

test('вход ботом: «Да, войти» ведёт на страницу, где начат вход; чужой адрес не принимается',async()=>{
  const c=club(); const w=(await wstart(c,{ret:'/new/#/ng/rk3/buy'})).data; const st=await sb(c,1000001,'Андрей','w_'+w.code);
  assert.equal(decodeURIComponent(btn(st).url.split('/r/')[1]),'/new/#/ng/rk3/buy');
  for(const bad of ['https://evil.example/','//evil.example/new/','/new/#/x?y=<b>','javascript:alert(1)']){ const w2=(await wstart(c,{ret:bad})).data;
    assert.match(btn(await sb(c,1000001,'Андрей','w_'+w2.code)).url,/\/r\/%2Fnew%2F$/,bad); }
});

test('вход ботом: устаревший вход, закрытая регистрация и приглашение',async()=>{
  const c=club(); await c.owner();
  const w=(await wstart(c)).data; const s0=await sb(c,1000001,'Андрей','w_'+w.code); c.clock.t+=11*60e3;
  assert.equal((await wpoll(c,w)).status,410); assert.match((await sb(c,4242,'Аня','w_'+w.code)).text,/устарела/);
  assert.equal((await yes(c,s0)).status,410,'кнопка живёт не дольше ожидания');
  const w2=(await wstart(c)).data; const s2=await sb(c,4242,'Аня','w_'+w2.code); assert.match(s2.text,/бот личного кабинета/,'без приглашения — нет');
  assert.equal(s2.reply_markup,undefined,'и кнопки входа нет'); assert.deepEqual((await wpoll(c,w2)).data,{wait:true});
  const code=await c.invite(); const w3=(await wstart(c,{invite:code})).data;
  const s3=await sb(c,4242,'Аня','w_'+w3.code); assert.match(s3.text,/Войти на сайт/);
  const ok=await yes(c,s3); assert.equal(ok.status,200,JSON.stringify(ok.data)); assert.equal(ok.data.isNew,true);
  const p=await wpoll(c,w3); const ok2=await c.call('POST','/api/auth/bot/redeem',{token:p.data.token,confirm:true,consent:c.consent},{as:'tab'}); assert.equal(ok2.data.isNew,false);
});

/* Серверы Telegram не достают до Yandex Cloud (вебхук — «Connection timed out»): бот забирает обновления сам (getUpdates).
   Поддельный Telegram: очередь обновлений, getUpdates отдаёт с offset и тем подтверждает прочитанное; ответы бота — в sent */
function fakeTg(){ const q=[], sent=[]; let next=1, hook='https://old/api/tg/webhook';
  return {q,sent,get hook(){ return hook; },
    push(u){ q.push(Object.assign({update_id:next++},u)); },
    async api(method,body){ body=body||{};
      if(method==='getUpdates'){ if(hook) return {ok:false,error_code:409,description:'Conflict: can\'t use getUpdates method while webhook is active; use deleteWebhook to delete the webhook first'};
        if(body.offset) while(q.length&&q[0].update_id<body.offset) q.shift(); return {ok:true,result:q.slice()}; }
      if(method==='deleteWebhook'){ hook=''; return {ok:true,result:true}; }
      if(method==='getWebhookInfo') return {ok:true,result:{url:hook}};
      sent.push(Object.assign({method},body)); return {ok:true,result:{}}; },
    send(chat,text,extra){ return this.api('sendMessage',Object.assign({chat_id:chat,text},extra||{})); }}; }

test('бот без вебхука: вкладка ждёт — сервер сам забирает «Старт» и «Да, войти» у Telegram и отвечает; вход проходит',async()=>{
  const tg=fakeTg(), c=club({bot:tg,cfg:{tgPull:true}}); const w=(await wstart(c)).data;
  assert.deepEqual((await wpoll(c,w)).data,{wait:true}); assert.equal(tg.hook,'','вебхук снят (иначе getUpdates — 409)');
  tg.push({message:{from:{id:1000001,first_name:'Андрей'},chat:{id:1000001,type:'private'},text:'/start w_'+w.code}});
  assert.deepEqual((await wpoll(c,w)).data,{wait:true});
  const m=tg.sent.find(x=>x.method==='sendMessage'&&x.chat_id===1000001); assert.ok(m,'бот ответил на «Старт»'); assert.match(btn(m).url,/#\/tg\//);
  assert.equal((await yes(c,m)).status,200,'«Да, войти» — сразу на сайте со входом');
  const p=await wpoll(c,w); assert.equal(p.status,200,JSON.stringify(p.data)); assert.equal(p.data.name,'Андрей','вкладка тоже вошла');
  const n=tg.sent.length; await c.app.pullBot(0); assert.equal(tg.sent.length,n,'прочитанное второй раз не обрабатывается');
  const ok=await c.call('POST','/api/auth/bot/redeem',{token:p.data.token,confirm:true,consent:c.consent},{as:'tab'}); assert.equal(ok.status,200);
});

test('бот без вебхука: опрос по таймеру отвечает на /start; пока идёт один опрос, второй не начинается; ensureBot снимает вебхук',async()=>{
  const tg=fakeTg(), c=club({bot:tg,cfg:{tgPull:true}});
  assert.match(await c.app.ensureBot(),/^pull/); assert.equal(tg.hook,'');
  tg.push({message:{from:{id:42,first_name:'Аня'},chat:{id:42,type:'private'},text:'/start'}});
  const r=await c.app.pullBot(0); assert.equal(r.got,1); assert.ok(tg.sent.some(x=>x.chat_id===42),'новичку бот ответил');
  await c.store.update('config','tgpull',{until:Date.now()+30e3}); assert.deepEqual(await c.app.pullBot(0),{busy:true});
});
