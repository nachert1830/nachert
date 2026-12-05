# Посредник Telegram ↔ кабинет

**Зачем.** С 3–4 декабря 2026 Yandex Cloud и Telegram друг до друга не достают: вебхук Telegram → кабинет —
«Connection timed out», запросы кабинета → `api.telegram.org` — `UND_ERR_CONNECT_TIMEOUT`. Бот не отвечал на «Старт»,
вход и регистрация через Telegram стояли. Посредник — Cloudflare Worker вне России (`worker.js`, бесплатный тариф):

- `POST /hook` — сюда Telegram шлёт обновления, посредник передаёт их на `/api/tg/webhook` кабинета и возвращает ответ
  (в нём `sendMessage` — Telegram выполнит его сам). Секрет вебхука проверяет кабинет, посредник его не знает.
- `/bot<токен>/<метод>` — Bot API для кабинета (напоминания, правка кнопок). Только для нашего бота (`BOT_ID`).
- `GET /health` — достаёт ли посредник до кабинета и до Telegram.

## Включить (один раз)

1. Аккаунт на cloudflare.com (бесплатный). Workers & Pages → задать поддомен `*.workers.dev`.
2. My Profile → API Tokens → Create Token → шаблон **Edit Cloudflare Workers** → скопировать токен.
   ID аккаунта — на главной Workers & Pages справа (Account ID).
3. GitHub → Settings → Secrets and variables → Actions → **Secrets**: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
4. Actions → «Бот Telegram — посредник (Cloudflare Worker)» → Run workflow. В конце лога — адрес посредника
   и самопроверка (`health`, чужой бот — 404, вебхук без секрета — 403).
5. Settings → Variables → **`TG_RELAY`** = этот адрес (`https://nachert-tg.<поддомен>.workers.dev`).
6. Actions → «Личный кабинет — развёртывание в Yandex Cloud» → Run workflow. В логе шага «Бот: вебхук и команды» —
   «вебхук подключён через посредника» и «самопроверка вебхука: HTTP 200, ответ бота: sendMessage».

Выключить — удалить переменную `TG_RELAY` и развернуть кабинет ещё раз (вебхук вернётся напрямую на кабинет).
Проверка без сети — `node relay/tg/test.mjs`.
