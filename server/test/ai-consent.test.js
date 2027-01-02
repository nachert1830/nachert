/* Согласие на зарубежную модель спрашиваем один раз: сервер помнит и «да», и «нет» (publicUser.aiAsked), см. new/ask-once.js */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');

test('aiAsked: не спрошен → false; отказ запомнен; передумал — тоже; другие настройки профиля ответ не трогают',async()=>{
  const c=club({cfg:{openSignup:true}}); await c.owner(); await c.yandex({id:'9001',first_name:'Аня'},{who:'a'});
  const me=async()=>(await c.call('GET','/api/me',undefined,{as:'a'})).data.user;
  let u=await me(); assert.equal(u.ai,false); assert.equal(u.aiAsked,false,'новый студент — не спрашивали');
  await c.call('POST','/api/me/profile',{photos:true},{as:'a'}); assert.equal((await me()).aiAsked,false,'галочка фото — не ответ про модель');
  const no=await c.call('POST','/api/me/profile',{ai:false},{as:'a'}); assert.equal(no.data.user.ai,false); assert.equal(no.data.user.aiAsked,true,'отказ — тоже ответ');
  await c.call('POST','/api/me/profile',{name:'Анна'},{as:'a'}); u=await me(); assert.equal(u.aiAsked,true); assert.equal(u.ai,false);
  const yes=await c.call('POST','/api/me/profile',{ai:true},{as:'a'}); assert.equal(yes.data.user.ai,true); assert.equal(yes.data.user.aiAsked,true);
  /* согласие из старых записей без aiAt тоже считается ответом */
  const id=u.id, rec=await c.store.get('users',id); await c.store.update('users',id,{consent:Object.assign({},rec.consent,{aiAt:undefined})});
  assert.equal((await me()).aiAsked,true);
});
