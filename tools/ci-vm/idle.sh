#!/usr/bin/env bash
# Сторож машины проверки: раз в минуту (ci-idle.timer). Есть задание (Runner.Worker) — запоминает время;
# 10 минут без заданий и машина включена дольше 10 минут — выключает ОС, ВМ переходит в «остановлена» и не тарифицируется (кроме диска).
F=/var/lib/ci-idle/last; mkdir -p /var/lib/ci-idle; NOW=$(date +%s); IDLE=${CI_IDLE_SEC:-600}
if pgrep -f Runner.Worker >/dev/null; then echo "$NOW" > "$F"; exit 0; fi
UP=$(cut -d. -f1 /proc/uptime); LAST=$(cat "$F" 2>/dev/null || echo 0)
[ "$UP" -lt "$IDLE" ] && exit 0
[ $((NOW-LAST)) -lt "$IDLE" ] && exit 0
logger -t ci-idle "нет заданий $(( (NOW-LAST)/60 )) мин — выключаюсь"; systemctl poweroff
