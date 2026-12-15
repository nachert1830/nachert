/* Аудит п.5: YDB — таймаут запроса и 1–2 повтора с джиттером на 5xx / Throttling; 4xx не повторяем. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {ydbStore}=require('../lib/store/ydb');
const mk=(seq,o)=>{ const calls=[]; const fetchImpl=async(url,init)=>{ calls.push(init); const s=seq[Math.min(calls.length-1,seq.length-1)];
    if(s==='hang') return new Promise((_,rej)=>{ const keep=setTimeout(()=>{},5000); init.signal&&init.signal.addEventListener('abort',()=>{ clearTimeout(keep); const e=new Error('aborted'); e.name='TimeoutError'; rej(e); }); });
    if(s==='net') throw new TypeError('fetch failed');
    return {ok:s.status<300, status:s.status, text:async()=>JSON.stringify(s.body||{})}; };
  const st=ydbStore(Object.assign({endpoint:'https://ydb.example/x',accessKeyId:'k',secretAccessKey:'s',fetchImpl,sleep:async()=>{},timeoutMs:30},o||{})); return {st,calls}; };
const OK={status:200,body:{Item:{id:{S:'a'},v:{N:'1'}}}};

test('5xx и Throttling повторяются, затем успех',async()=>{
  let r=mk([{status:503,body:{__type:'x#InternalServerError'}},OK]); assert.equal((await r.st.get('t','a')).v,1); assert.equal(r.calls.length,2);
  r=mk([{status:400,body:{__type:'com.amazonaws#ThrottlingException'}},{status:400,body:{__type:'x#ProvisionedThroughputExceededException'}},OK]); assert.equal((await r.st.get('t','a')).v,1); assert.equal(r.calls.length,3); });
test('4xx (ошибка запроса, условие) не повторяется',async()=>{
  const r=mk([{status:400,body:{__type:'x#ValidationException',message:'bad'}},OK]); await assert.rejects(r.st.get('t','a'),/ValidationException/); assert.equal(r.calls.length,1);
  const c=mk([{status:400,body:{__type:'x#ConditionalCheckFailedException'}},OK]); assert.equal(await c.st.put('t',{id:'a'},{ifNotExists:true}),false); assert.equal(c.calls.length,1); });
test('зависший запрос обрывается по таймауту (AbortSignal) и повторяется; больше 2 повторов нет',async()=>{
  let r=mk(['hang',OK]); const t0=Date.now(); assert.equal((await r.st.get('t','a')).v,1); assert.ok(Date.now()-t0<2000); assert.ok(r.calls[0].signal,'signal передан');
  r=mk([{status:500,body:{}}]); await assert.rejects(r.st.get('t','a')); assert.equal(r.calls.length,3,'1 запрос + 2 повтора'); });
test('UpdateItem (incr) не повторяется после таймаута — риск двойного счёта; Throttling повторяется',async()=>{
  let r=mk(['hang',OK]); await assert.rejects(r.st.incr('t','a','n',1)); assert.equal(r.calls.length,1);
  r=mk([{status:400,body:{__type:'x#ThrottlingException'}},{status:200,body:{Attributes:{n:{N:'2'}}}}]); assert.equal(await r.st.incr('t','a','n',1),2); assert.equal(r.calls.length,2); });
test('ifEq null: условие понимает и отсутствие поля, и NULL',async()=>{
  const r=mk([{status:200,body:{Attributes:{id:{S:'a'}}}}]); await r.st.update('t','a',{x:1},{ifEq:{r:null}}); const b=JSON.parse(r.calls[0].body);
  assert.match(b.ConditionExpression,/attribute_not_exists\(#c\d\) OR #c\d = :c\d/); assert.ok(Object.values(b.ExpressionAttributeValues).some(v=>v.NULL===true)); });
