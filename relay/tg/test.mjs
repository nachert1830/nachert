/* Проверка посредника без сети: fetch подменён. node relay/tg/test.mjs */
import assert from 'node:assert/strict';
import worker from './worker.js';
const env = { CLUB_HOOK: 'https://club.example/api/tg/webhook', BOT_ID: '777000' };
const calls = [];
globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init });
  if (String(url).startsWith(env.CLUB_HOOK)) { const sec = init.headers['x-telegram-bot-api-secret-token'];
    return new Response(sec === 'hook-secret' ? JSON.stringify({ method: 'sendMessage', chat_id: 1, text: 'Вход' }) : '{"ok":false}', { status: sec === 'hook-secret' ? 200 : 403, headers: { 'content-type': 'application/json' } }); }
  if (String(url).startsWith('https://api.telegram.org/')) return new Response('{"ok":true,"result":{}}', { headers: { 'content-type': 'application/json' } });
  throw new Error('нет сети'); };
const go = (path, init) => worker.fetch(new Request('https://relay.example' + path, init), env);

/* вебхук: обновление с секретом — ответ кабинета (sendMessage) возвращается Telegram как есть */
let r = await go('/hook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'hook-secret' }, body: '{"update_id":1}' });
assert.equal(r.status, 200); assert.equal((await r.json()).method, 'sendMessage');
assert.equal(calls.at(-1).init.body, '{"update_id":1}');
/* без секрета — 403 от кабинета */
r = await go('/hook', { method: 'POST', body: '{}' }); assert.equal(r.status, 403);
r = await go('/hook'); assert.equal(r.status, 405);
/* Bot API — только наш бот */
r = await go('/bot777000:TEST-token_abc/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"chat_id":1}' });
assert.equal(r.status, 200); assert.equal(calls.at(-1).url, 'https://api.telegram.org/bot777000:TEST-token_abc/sendMessage');
const n = calls.length;
r = await go('/bot123:OTHER/sendMessage', { method: 'POST', body: '{}' }); assert.equal(r.status, 404); assert.equal(calls.length, n, 'чужой токен в Telegram не уходит');
r = await worker.fetch(new Request('https://relay.example/bot777000:X/getMe', { method: 'POST' }), { CLUB_HOOK: env.CLUB_HOOK }); assert.equal(r.status, 404, 'без BOT_ID — никому');
/* кабинет не отвечает — 502 (Telegram повторит) */
r = await worker.fetch(new Request('https://relay.example/hook', { method: 'POST', body: '{}' }), { CLUB_HOOK: 'https://down.example/x', BOT_ID: '1' }); assert.equal(r.status, 502);
/* health */
r = await go('/health'); const h = await r.json(); assert.equal(h.ok, true); assert.equal(h.club.status, 403);
r = await go('/'); assert.equal(r.status, 404);
console.log('Посредник Telegram: ошибок нет');
