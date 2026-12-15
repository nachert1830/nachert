/* Аудит п.4: пользовательские пути (logout-all, /api/me/requests, trim сессий РК3) — без Scan; старые записи без списка работают как раньше. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {club}=require('./helpers');
const {memoryStore}=require('../lib/store/memory');
function spy(){ const s=memoryStore(null), n={}; const o=Object.assign({},s); o.scan=async(t,f)=>{ n[t]=(n[t]||0)+1; return s.scan(t,f); }; o.n=n; o.raw=s; return o; }

test('logout-all и «мои обращения» не сканируют sessions/feedback; закрываются все сессии',async()=>{
  const st=spy(), c=club({store:st,cfg:{openSignup:true}}); await c.owner();
  await c.login(2001,'Аня',{who:'a'}); await c.login(2001,'Аня',{who:'a2'});
  const s0=st.n.sessions||0;
  assert.equal((await c.call('POST','/api/feedback',{feature:'privacy',text:'Хочу выгрузку'},{as:'a'})).status,200);   /* первая запись у пользователя строит список (один скан для старых записей) */
  const f0=st.n.feedback||0; await c.call('POST','/api/feedback',{feature:'privacy',text:'Ещё'},{as:'a'});
  const r=await c.call('GET','/api/me/requests',undefined,{as:'a'}); assert.equal(r.data.requests.length,2);
  const lo=await c.call('POST','/api/auth/logout-all',{},{as:'a'}); assert.equal(lo.status,200); assert.equal(lo.data.closed,2,'обе сессии закрыты');
  assert.equal((await c.call('GET','/api/me',undefined,{as:'a2'})).status,401,'вторая сессия тоже закрыта');
  assert.equal(st.n.sessions||0,s0,'Scan sessions не вызывался'); assert.equal(st.n.feedback||0,f0,'Scan feedback не вызывался'); });

test('старая запись без списков: logout-all и обращения работают через скан, список достраивается при следующей записи',async()=>{
  const st=spy(), c=club({store:st,cfg:{openSignup:true}}); await c.owner();
  const a=await c.login(2002,'Боря',{who:'b'}); const u=await st.raw.get('users',a.data&&a.data.user&&a.data.user.id||(await st.raw.scan('users',x=>x.name==='Боря'))[0].id);
  await st.raw.update('users',u.id,{sessIds:undefined,sessIdsV:undefined,privIds:undefined});   /* как запись до перехода */
  const old=(await st.raw.get('users',u.id)); assert.equal(old.sessIds,undefined);
  await st.raw.put('feedback',{id:'old#1',userId:u.id,feature:'privacy',text:'старое',ts:1});
  assert.equal((await c.call('GET','/api/me/requests',undefined,{as:'b'})).data.requests.length,1,'старое обращение видно');
  assert.equal((await c.call('POST','/api/auth/logout-all',{},{as:'b'})).data.closed,1); });
