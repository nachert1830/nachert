# Мост бота Начерта на Amvera

Yandex Cloud и Telegram друг до друга не достают — бот молчал. Мост (`bridge.js`, без зависимостей) живёт на хостинге,
откуда Telegram открывается: сам забирает сообщения бота и передаёт их кабинету, ответ кабинета шлёт в Telegram.
Кабинет, база и логика входа остаются в Yandex Cloud.

## Запуск (≈15 минут)

1. **amvera.ru** → регистрация → пополнить баланс на минимальный тариф.
2. **Создать проект** → тип «Приложение» → имя `nachert-bot` → минимальный тариф → регион: за границей
   (Варшава), если есть; иначе Москва (у Amvera там свой прокси до Telegram).
3. **Загрузка кода** → «Через интерфейс» → три файла из `relay/amvera/`: `bridge.js`, `package.json`, `amvera.yml`.
   Конфигурацию взять из файла `amvera.yml` (Node 20, команда `node bridge.js`, порт 80).
4. **Переменные** → добавить как **секреты**:
   - `TG_BOT_TOKEN` — токен бота: @BotFather → /mybots → бот кабинета → API Token;
   - `TG_WEBHOOK_SECRET` — Yandex Cloud консоль → Lockbox → `club-secrets` → ключ `TG_WEBHOOK_SECRET`.
5. **Домены** → добавить бесплатный домен `*.amvera.io` (HTTPS). Нужен кабинету для исходящих сообщений.
6. **Пересобрать / запустить.** В логах: «мост бота: порт 80». Открыть `https://<домен>/health` — `"ok": true`.
7. Написать боту `/start` — должен ответить. Вход на сайте через Telegram — работает.

## Потом (исходящие сообщения: напоминания, правка кнопок)

GitHub → Settings → Secrets and variables → Actions → Variables → `TG_BRIDGE` = `https://<домен>`,
влить ветку с мостом в `main`, запустить «Личный кабинет — развёртывание в Yandex Cloud». В логе шага «Бот»:
«вебхук снят — сообщения забирает мост» и строка «мост: забирает сообщения…».

## Если не работает — `https://<домен>/health`

- `ok: false`, `lastError: getUpdates: нет связи с Telegram` — регион не достаёт до Telegram: сменить регион.
- `lastError: кабинет: HTTP 403 — неверный TG_WEBHOOK_SECRET` — переписать секрет из Lockbox.
- `lastError: … UND_ERR_CONNECT_TIMEOUT` при `clubStatus: null` — мост не достаёт до Yandex Cloud.
- `Conflict: terminated by other getUpdates` — запущено два моста: оставить один.

Проверка без сети: `node relay/amvera/test.js`.
