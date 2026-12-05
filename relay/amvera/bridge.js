/* Мост бота Начерта (хостинг Amvera или любой сервер, откуда открывается Telegram).
   Зачем: Yandex Cloud и Telegram друг до друга не достают (04.12: вебхук — «Connection timed out», запросы облака к
   api.telegram.org — UND_ERR_CONNECT_TIMEOUT). Бот молчал, вход и регистрация через Telegram стояли.
   Что делает:
   1) сам забирает сообщения бота у Telegram (getUpdates) и передаёт каждое на вебхук кабинета (CLUB_HOOK) с секретом —
      ровно так, как это делал бы Telegram; ответ кабинета (sendMessage, answerCallbackQuery…) отправляет в Telegram;
   2) HTTP: /bot<токен>/<метод> — Bot API для кабинета (напоминания, правка кнопок), только для нашего бота;
      GET /health — счётчики и последняя ошибка (без токена и секретов).
   Переменные: TG_BOT_TOKEN, TG_WEBHOOK_SECRET (секреты), CLUB_HOOK (по умолчанию — шлюз кабинета), PORT (80).
   Зависимостей нет, нужен Node.js 20+. Проверка без сети — node relay/amvera/test.js */
'use strict';
const http = require('http');
const TOKEN = process.env.TG_BOT_TOKEN || '', SECRET = process.env.TG_WEBHOOK_SECRET || '';
const HOOK = process.env.CLUB_HOOK || 'https://d5d8eabs4lpi7jqnu2ha.4kscn31j.apigw.yandexcloud.net/api/tg/webhook';
const TG = (process.env.TG_UPSTREAM || 'https://api.telegram.org').replace(/\/$/, '');
const PORT = +process.env.PORT || 80, BOT_ID = TOKEN.split(':')[0];
const UPD = ['message', 'callback_query', 'my_chat_member'];
const st = { startedAt: new Date().toISOString(), polls: 0, updates: 0, replies: 0, lastPollOk: null, lastError: '', lastErrorAt: null, clubStatus: null };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const err = (s) => { st.lastError = String(s).slice(0, 200); st.lastErrorAt = new Date().toISOString(); console.error(st.lastErrorAt, st.lastError); };

async function tg(method, body, ms) {
  try {
    const r = await fetch(TG + '/bot' + TOKEN + '/' + method, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(ms || 15000) });
    return await r.json().catch(() => ({ ok: false, error_code: r.status }));
  } catch (e) { return { ok: false, description: 'нет связи с Telegram (' + String(e && e.cause && e.cause.code || e && e.name) + ')' }; }
}

/* одно обновление → кабинет; 5xx и обрыв — повторить (до 3 раз), 4xx — не повторять */
async function forward(u) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(HOOK, { method: 'POST', body: JSON.stringify(u), signal: AbortSignal.timeout(40000),
        headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': SECRET } });
      st.clubStatus = r.status;
      if (r.status >= 500) throw new Error('кабинет: HTTP ' + r.status);
      const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
      if (r.status !== 200) { err('кабинет: HTTP ' + r.status + (r.status === 403 ? ' — неверный TG_WEBHOOK_SECRET' : '')); return; }
      if (j && j.method) { const b = Object.assign({}, j); delete b.method; const s = await tg(j.method, b); if (s.ok) st.replies++; else err(j.method + ': ' + (s.description || s.error_code)); }
      return;
    } catch (e) { err(e.message || e); await sleep(2000 * (i + 1)); }
  }
}

async function loop() {
  let off = 0;
  for (;;) {
    const r = await tg('getUpdates', Object.assign({ timeout: 50, allowed_updates: UPD }, off ? { offset: off } : {}), 65000);
    st.polls++;
    if (!r.ok) {
      err('getUpdates: ' + (r.description || r.error_code));
      /* у бота стоит вебхук — снять (кабинет в режиме моста его не ставит) */
      if (r.error_code === 409) await tg('deleteWebhook', { drop_pending_updates: false });
      await sleep(3000); continue;
    }
    st.lastPollOk = new Date().toISOString();
    for (const u of Array.isArray(r.result) ? r.result : []) { if (!Number.isInteger(u && u.update_id)) continue; off = u.update_id + 1; st.updates++; await forward(u); }
  }
}

/* HTTP: Bot API для кабинета и /health */
const server = http.createServer(async (req, res) => {
  const send = (code, obj, type) => { res.writeHead(code, { 'content-type': type || 'application/json' }); res.end(typeof obj === 'string' ? obj : JSON.stringify(obj)); };
  try {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/health' || u.pathname === '/') return send(200, Object.assign({ ok: !!st.lastPollOk, bot: !!TOKEN }, st));
    const m = u.pathname.match(/^\/bot(\d+):[\w-]+\/\w+$/);
    if (!m || !BOT_ID || m[1] !== BOT_ID) return send(404, { ok: false });
    if (req.method !== 'POST' && req.method !== 'GET') return send(405, { ok: false });
    const chunks = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > 20e6) return send(413, { ok: false }); chunks.push(c); }
    let r;
    try { r = await fetch(TG + u.pathname + u.search, { method: req.method, headers: { 'content-type': req.headers['content-type'] || 'application/json' }, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined, signal: AbortSignal.timeout(60000) }); }
    catch (e) { return send(502, { ok: false, description: 'мост: нет связи с Telegram' }); }
    return send(r.status, Buffer.from(await r.arrayBuffer()), r.headers.get('content-type') || 'application/json');
  } catch (e) { send(500, { ok: false }); }
});

if (require.main === module) {
  if (!/^\d+:[\w-]{30,}$/.test(TOKEN)) { console.error('Нет TG_BOT_TOKEN'); process.exit(1); }
  if (!SECRET) { console.error('Нет TG_WEBHOOK_SECRET (тот же, что у кабинета — Lockbox club-secrets)'); process.exit(1); }
  server.listen(PORT, () => console.log('мост бота: порт ' + PORT + ', кабинет ' + HOOK));
  tg('deleteWebhook', { drop_pending_updates: false }).then(() => loop());
}
module.exports = { server, forward, st };
