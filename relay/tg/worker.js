/* Посредник Telegram ↔ кабинет Начерта (Cloudflare Worker).
   Зачем: Yandex Cloud и Telegram друг до друга не достают (04.12: вебхук Telegram → облако — «Connection timed out»,
   облако → api.telegram.org — UND_ERR_CONNECT_TIMEOUT). Бот молчал, вход и регистрация через Telegram встали.
   Что делает:
   • POST /hook — сюда Telegram шлёт обновления; посредник передаёт их на вебхук кабинета (CLUB_HOOK) вместе с секретным
     заголовком Telegram и возвращает Telegram ответ кабинета (в нём sendMessage — Telegram выполнит его сам).
     Секрет проверяет кабинет: без него — 403, подделать «Старт» через посредника нельзя.
   • /bot<токен>/<метод> — Bot API для кабинета (напоминания, правка кнопок). Только для нашего бота (BOT_ID),
     чужие токены — 404: открытым прокси посредник не служит. Токен не хранится и не пишется в журнал.
   • GET /health — достаёт ли посредник до кабинета и до Telegram (без токена и секретов).
   Развёртывание — .github/workflows/tg-relay.yml. Переменные: CLUB_HOOK, BOT_ID. */
const J = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'content-type': 'application/json' } });

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === '/hook') {
      if (req.method !== 'POST') return J({ ok: false }, 405);
      let r;
      try {
        r = await fetch(env.CLUB_HOOK, { method: 'POST', body: await req.text(), signal: AbortSignal.timeout(50000),
          headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': req.headers.get('x-telegram-bot-api-secret-token') || '' } });
      } catch (e) { return J({ ok: false, error: 'кабинет не отвечает' }, 502); }   /* 5xx — Telegram повторит доставку */
      return new Response(await r.text(), { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'application/json' } });
    }
    const m = u.pathname.match(/^\/bot(\d+):[\w-]+\/(?:\w+)$/);
    if (m) {
      if (!env.BOT_ID || m[1] !== String(env.BOT_ID)) return J({ ok: false }, 404);
      if (req.method !== 'POST' && req.method !== 'GET') return J({ ok: false }, 405);
      let r;
      try {
        r = await fetch('https://api.telegram.org' + u.pathname + u.search, { method: req.method,
          headers: { 'content-type': req.headers.get('content-type') || 'application/json' },
          body: req.method === 'POST' ? await req.arrayBuffer() : undefined });
      } catch (e) { return J({ ok: false, description: 'посредник: нет связи с api.telegram.org' }, 502); }
      return new Response(r.body, { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'application/json' } });
    }
    if (u.pathname === '/health') {
      const probe = async (url, init) => { const t0 = Date.now(); try { const r = await fetch(url, Object.assign({ signal: AbortSignal.timeout(15000) }, init)); return { status: r.status, ms: Date.now() - t0 }; } catch (e) { return { error: String(e && e.name || e), ms: Date.now() - t0 }; } };
      /* вебхук кабинета без секрета обязан ответить 403 — значит, кабинет достижим и проверяет секрет */
      const club = await probe(env.CLUB_HOOK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      const tg = await probe('https://api.telegram.org/', { method: 'GET' });
      return J({ ok: club.status === 403 && !!tg.status, club, telegram: tg, bot: !!env.BOT_ID });
    }
    return J({ ok: false }, 404);
  }
};
