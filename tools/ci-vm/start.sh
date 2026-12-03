#!/usr/bin/env bash
# Включить машину проверки (прерываемая ВМ nachert-ci) перед прогоном. Код выхода 0 — машина работает, раннеры поднимутся сами;
# не 0 — машины нет или Яндекс её не дал (прерываемых мощностей нет): проверка пойдёт на машинах GitHub, как раньше.
# Выключается машина сама: после 10 минут без заданий (ci-idle на ВМ), прерываемая — не позже чем через сутки.
set -uo pipefail
YC=$(bash "$(dirname "$0")/yc-login.sh" | tail -1) || exit 1
NAME=${CI_VM_NAME:-nachert-ci}
for i in $(seq 1 24); do
  ST=$("$YC" compute instance get --name "$NAME" --format json 2>/dev/null | jq -r .status)
  case "$ST" in
    RUNNING) echo "Машина проверки работает"; exit 0;;
    STOPPED) echo "Включаю машину проверки"; "$YC" compute instance start --name "$NAME" >/dev/null && { echo "Включена"; exit 0; }; echo "Яндекс не включил машину (нет прерываемых мощностей?)"; exit 2;;
    STOPPING|STARTING|PROVISIONING|RESTARTING|UPDATING) echo "Машина: $ST, жду"; sleep 10;;
    ""|null) echo "Машины $NAME нет — создай её процессом «Машина проверки» (docs/CI-VM.md)"; exit 3;;
    *) echo "Машина в состоянии $ST"; exit 4;;
  esac
done
echo "Машина не перешла в рабочее состояние за 4 минуты"; exit 5
