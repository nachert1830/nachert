/* 08.12, решение владельца: без FOREIGN_AI=on зарубежные модели (Claude через ProxyAPI) не подключаются — ключ ProxyAPI в секретах не включает их */
'use strict';
const test=require('node:test'), assert=require('node:assert');
const env={PROXYAPI_KEY:'k'};
test('зарубежные модели выключены по умолчанию', ()=>{
  assert.equal(require('../lib/rk3/tutor').fromEnv(env).on,false,'наставник РК3');
  assert.equal(require('../lib/mm').fromEnv(env).on,false,'Мармелад');
  const t=require('../lib/tutor').fromEnv(env); assert.equal(t.on,false,'наставник ДЗ'); assert.equal(t.key,'');
  const e=require('../lib/eyes').eyesFromEnv(Object.assign({EYES_FOLDER:'f'},env)); assert.equal(e.best,null); assert.equal(e.digit,null); assert.equal(e.layout,null);
  assert.equal(require('../lib/tutor/llm').pxKey(Object.assign({FOREIGN_AI:'on'},env)),'k');
});
