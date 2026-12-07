#!/usr/bin/env bash
# Вход в Yandex Cloud из GitHub Actions — тот же сервисный аккаунт, что развёртывает кабинет (секрет YC_SA_KEY, docs/CI-VM.md).
# Ставит yc в $HOME/yc и печатает путь к нему последней строкой.
set -euo pipefail
: "${YC_SA_KEY:?нет секрета YC_SA_KEY}"; : "${YC_FOLDER_ID:?нет YC_FOLDER_ID}"
if [ ! -x "$HOME/yc/bin/yc" ]; then
  for i in 1 2 3; do timeout 120 bash -c 'curl -sSL --max-time 100 https://storage.yandexcloud.net/yandexcloud-yc/install.sh | bash -s -- -i "$HOME/yc" -n >/dev/null' && break; echo "yc не скачался, попытка $((i+1))" >&2; sleep 5; done
fi
K="${RUNNER_TEMP:-/tmp}/yc-key.json"; printf '%s' "$YC_SA_KEY" > "$K"
"$HOME/yc/bin/yc" config profile create ci >/dev/null 2>&1 || "$HOME/yc/bin/yc" config profile activate ci >/dev/null
"$HOME/yc/bin/yc" config set service-account-key "$K"
"$HOME/yc/bin/yc" config set folder-id "$YC_FOLDER_ID"
"$HOME/yc/bin/yc" config set endpoint api.cloud.yandex.net:443
echo "$HOME/yc/bin/yc"
