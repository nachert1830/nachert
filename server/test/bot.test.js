/* Бот кабинета (server/lib/app.js → onUpdate): меню кнопками, /help, /rk3 — свой доступ, /ask, пауза кнопкой и обратно;
   непонятный текст в личке — меню, в группе — молчание; незнакомому — меню и /start; список команд ставится, когда поменялся. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const RK3=require('../lib/rk3');
const msg=(c,id,text,type)=>c.hook({message:{message_id:1,from:{id,first_name:'Тест'},chat:{id,type:type||'private'},text}}).then(r=>r.data);
const btns=m=>((m.reply_markup&&m.reply_markup.inline_keyboard)||[]).flat();

test('Бот: меню, помощь, доступ к РК3, вопрос автору; пауза кнопкой и обратно; непонятное — меню, в группе — тишина',async()=>{
  const c=club({cfg:{openSignup:true,rk3:RK3.fromEnv({}),frontUrl:'https://nachert1830.ru/lk/'}}); await c.owner();
  await c.member(5005);
  let m=await msg(c,5005,'/menu'); assert.equal(m.method,'sendMessage');
  const b=btns(m); assert.ok(b.some(x=>x.url==='https://nachert1830.ru/new/'),'сайт'); assert.ok(b.some(x=>/#\/ask$/.test(x.url||'')),'спросить автора');
  assert.ok(b.some(x=>/#\/ng\/rk3\/buy$/.test(x.url||'')),'без доступа — открыть доступ'); assert.ok(b.some(x=>x.callback_data==='pause'));
  m=await msg(c,5005,'/help'); assert.match(m.text,/\/rk3/); assert.match(m.text,/Наставник/);
  m=await msg(c,5005,'/rk3'); assert.match(m.text,/шаг 1 открыт бесплатно/);
  m=await msg(c,5005,'/ask'); assert.ok(btns(m).some(x=>/#\/ask$/.test(x.url)));
  /* пауза кнопкой — в меню появляется «Включить»; «Включить» снимает паузу */
  let r=await c.hook({callback_query:{id:'q1',data:'pause',from:{id:5005}}}); assert.match(r.data.text,/на паузе/);
  m=await msg(c,5005,'/menu'); assert.ok(btns(m).some(x=>x.callback_data==='resume'));
  r=await c.hook({callback_query:{id:'q2',data:'resume',from:{id:5005}}}); assert.match(r.data.text,/включены/);
  /* непонятное в личке — меню с объяснением; неизвестная команда — тоже; в группе — ничего */
  m=await msg(c,5005,'помоги с задачей 3'); assert.match(m.text,/Наставник на сайте/); assert.ok(btns(m).length>=4);
  m=await msg(c,5005,'/foo'); assert.match(m.text,/Такой команды нет/);
  r=await c.hook({message:{message_id:2,from:{id:5005,first_name:'Тест'},chat:{id:-100,type:'group'},text:'привет'}}); assert.deepEqual(r.data,{ok:true});
  /* незнакомый человек — меню без кнопки паузы и подсказка про /start */
  m=await msg(c,7007,'здравствуйте'); assert.match(m.text,/\/start/); assert.ok(!btns(m).some(x=>x.callback_data));
  /* с доступом — до какого числа */
  const u=(await c.store.scan('identities',x=>x.id==='tg:5005'))[0]; await c.store.update('users',u.userId,{rk3:{until:c.clock.t+10*864e5,via:'code',code:'x',at:c.clock.t}});
  m=await msg(c,5005,'/rk3'); assert.match(m.text,/открыта до \d\d\.\d\d\.\d{4}/); assert.ok(btns(m).some(x=>/#\/ng\/rk3$/.test(x.url||'')));
  /* владелец: /rk3 — по-прежнему сводка по кодам */
  m=await msg(c,1000001,'/rk3'); assert.doesNotMatch(m.text,/шаг 1 открыт бесплатно/);
});
