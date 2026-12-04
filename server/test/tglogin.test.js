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

test('вход ботом: «Старт» → «Да, войти» → вкладка сама входит; ссылка одноразовая, poll — только у своей вкладки',async()=>{
  const c=club(); const w=(await wstart(c)).data; assert.match(w.url,/^https:\/\/t\.me\/club_bot\?start=w_[A-Za-z0-9_-]{20}$/);
  assert.deepEqual((await wpoll(c,w)).data,{wait:true},'пока не подтвердили — ждём');
  const st=await c.startBot(1000001,'Андрей','w_'+w.code); assert.equal(st.method,'sendMessage'); assert.match(st.text,/Войти на сайт/);
  const m=(await c.hook({message:{from:{id:1000001,first_name:'Андрей'},chat:{id:1000001},text:'/start w_'+w.code}})).data;
  assert.equal(m.reply_markup.inline_keyboard[0][0].callback_data,'w_'+w.code);
  assert.deepEqual((await wpoll(c,w)).data,{wait:true},'один «Старт» без кнопки вход не даёт');
  assert.equal((await wpoll(c,{code:w.code,poll:'x'.repeat(32)})).status,404,'чужой poll');
  const a=(await press(c,1000001,'Андрей','w_'+w.code,7)).data; assert.equal(a.method,'answerCallbackQuery'); assert.match(a.text,/вошли/);
  { const e=c.outbox.find(x=>x.method==='editMessageText'&&x.body.message_id===7); assert.ok(e,'кнопка «Да, войти» убрана из чата');
    assert.match(e.body.reply_markup.inline_keyboard[0][0].url,/^https:\/\/[^/]+\/new\/$/,'вместо неё — «Вернуться на сайт»'); }
  assert.match((await press(c,555,'Чужой','w_'+w.code,8)).data.text,/другой аккаунт/,'второй аккаунт не перехватит');
  const p=await wpoll(c,w); assert.equal(p.status,200); assert.equal(p.data.name,'Андрей');
  assert.equal((await wpoll(c,w)).status,410,'забрать вход второй раз нельзя');
  const ok=await c.call('POST','/api/auth/bot/redeem',{token:p.data.token,confirm:true,consent:c.consent},{as:'tab'}); assert.equal(ok.status,200); assert.equal(ok.data.user.role,'admin');
});

test('вход ботом: «Вернуться на сайт» ведёт на страницу, где начат вход; чужой адрес не принимается',async()=>{
  const c=club(); const w=(await wstart(c,{ret:'/new/#/ng/rk3/buy'})).data; await c.startBot(1000001,'Андрей','w_'+w.code); await press(c,1000001,'Андрей','w_'+w.code,9);
  const e=c.outbox.find(x=>x.method==='editMessageText'&&x.body.message_id===9); assert.match(e.body.reply_markup.inline_keyboard[0][0].url,/\/new\/#\/ng\/rk3\/buy$/);
  for(const bad of ['https://evil.example/','//evil.example/new/','/new/#/x?y=<b>','javascript:alert(1)']){ const w2=(await wstart(c,{ret:bad})).data; await c.startBot(1000001,'Андрей','w_'+w2.code); await press(c,1000001,'Андрей','w_'+w2.code,10);
    const e2=c.outbox.filter(x=>x.method==='editMessageText'&&x.body.message_id===10).pop(); assert.match(e2.body.reply_markup.inline_keyboard[0][0].url,/^https:\/\/[^/]+\/new\/$/,bad); }
});

test('вход ботом: устаревший вход, закрытая регистрация и приглашение',async()=>{
  const c=club(); await c.owner();
  const w=(await wstart(c)).data; c.clock.t+=11*60e3;
  assert.equal((await wpoll(c,w)).status,410); assert.match((await c.startBot(4242,'Аня','w_'+w.code)).text,/устарела/);
  const w2=(await wstart(c)).data; assert.match((await c.startBot(4242,'Аня','w_'+w2.code)).text,/бот личного кабинета/,'без приглашения — нет');
  assert.equal((await press(c,4242,'Аня','w_'+w2.code,3)).data.show_alert,true); assert.deepEqual((await wpoll(c,w2)).data,{wait:true});
  const code=await c.invite(); const w3=(await wstart(c,{invite:code})).data;
  assert.match((await c.startBot(4242,'Аня','w_'+w3.code)).text,/Войти на сайт/); await press(c,4242,'Аня','w_'+w3.code,4);
  const p=await wpoll(c,w3); const ok=await c.call('POST','/api/auth/bot/redeem',{token:p.data.token,confirm:true,consent:c.consent},{as:'tab'}); assert.equal(ok.data.isNew,true);
});
