/* Проверка моста без сети: fetch подменён. node relay/amvera/test.js */
'use strict';
const assert = require('assert/strict');
process.env.TG_BOT_TOKEN = '777000:TEST-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaa'; process.env.TG_WEBHOOK_SECRET = 'hook-secret';
process.env.CLUB_HOOK = 'https://club.example/api/tg/webhook'; process.env.TG_UPSTREAM = 'https://tg.example';
const calls = [];
global.fetch = async (url, init) => { url = String(url); calls.push({ url, init });
  const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } });
  if (url === process.env.CLUB_HOOK) { const ok = init.headers['x-telegram-bot-api-secret-token'] === 'hook-secret'; return ok ? J({ method: 'sendMessage', chat_id: 5, text: 'Войти на сайт?' }) : J({ ok: false }, 403); }
  if (url.startsWith('https://tg.example/bot777000:')) return J({ ok: true, result: {} });
  throw new Error('нет сети'); };
const { server, forward, st } = require('./bridge');
(async () => {
  /* обновление уходит в кабинет с секретом, ответ кабинета — в Telegram */
  await forward({ update_id: 1, message: { text: '/start' } });
  const hook = calls.find(c => c.url === process.env.CLUB_HOOK); assert.ok(hook); assert.equal(JSON.parse(hook.init.body).update_id, 1);
  const reply = calls.at(-1); assert.equal(reply.url, 'https://tg.example/bot' + process.env.TG_BOT_TOKEN + '/sendMessage');
  assert.deepEqual(JSON.parse(reply.init.body), { chat_id: 5, text: 'Войти на сайт?' }); assert.equal(st.replies, 1);
  /* HTTP: Bot API только для нашего бота */
  await new Promise(r => server.listen(0, r)); const base = 'http://127.0.0.1:' + server.address().port;
  const get = (p, init) => new Promise((res, rej) => { const req = require('http').request(base + p, Object.assign({ method: 'POST', headers: { 'content-type': 'application/json' } }, init), r => { let b = ''; r.on('data', c => b += c); r.on('end', () => res({ status: r.statusCode, body: b })); }); req.on('error', rej); req.end('{"chat_id":1}'); });
  let r = await get('/bot' + process.env.TG_BOT_TOKEN + '/sendMessage'); assert.equal(r.status, 200); assert.equal(calls.at(-1).url, 'https://tg.example/bot' + process.env.TG_BOT_TOKEN + '/sendMessage');
  const n = calls.length; r = await get('/bot123:OTHER/sendMessage'); assert.equal(r.status, 404); assert.equal(calls.length, n, 'чужой бот в Telegram не уходит');
  r = await get('/health', { method: 'GET' }); assert.equal(r.status, 200); assert.ok(!r.body.includes('TEST-token'), 'токен не светится');
  server.close(); console.log('Мост бота: ошибок нет');
})().catch(e => { console.error(e); process.exit(1); });
