#!/usr/bin/env bash
# Аудит расходов Yandex Cloud: только чтение (list/get/stats/metrics), ничего не меняет.
# Отчёт шифруется открытым ключом tools/yc-audit/pub.pem (закрытый — только у владельца аудита) и в лог идёт шифротекстом.
set -u
F="$YC_FOLDER_ID"; OUT="$RUNNER_TEMP/report.txt"; : > "$OUT"
r(){ echo "### $*" >>"$OUT"; timeout 60 "$@" >>"$OUT" 2>&1 || echo "(ошибка/нет доступа)" >>"$OUT"; echo >>"$OUT"; }
# (инвентарь снят 13.12 — см. отчёт)
# метрики Monitoring: какие есть у сервисов (имена), затем суммы за 30 суток
T=$(yc iam create-token); echo "::add-mask::$T"
M=https://monitoring.api.cloud.yandex.net/monitoring/v2
FROM=$(date -u -d '30 days ago' +%Y-%m-%dT%H:%M:%SZ); TO=$(date -u +%Y-%m-%dT%H:%M:%SZ)
q(){ echo "### q $1" >>"$OUT"; jq -n --arg q "$1" --arg f "$FROM" --arg t "$TO" '{query:$q,fromTime:$f,toTime:$t,downsampling:{gridInterval:86400000,gridAggregation:"SUM"}}' \
  | curl -s -X POST "$M/data/read?folderId=$F" -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d @- \
  | jq -c '.metrics[]?|{l:.labels,sum:([.timeseries.doubleValues[]?]|add)}' 2>&1 | head -c 4000 >>"$OUT"; echo >>"$OUT"; }
raw(){ echo "### raw $1" >>"$OUT"; jq -n --arg q "$1" --arg f "$FROM" --arg t "$TO" '{query:$q,fromTime:$f,toTime:$t,downsampling:{gridInterval:86400000,gridAggregation:"'"${2:-SUM}"'"}}' \
  | curl -s -X POST "$M/data/read?folderId=$F" -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d @- \
  | jq -c '.metrics[]?|{l:.labels,v:[.timeseries.doubleValues[]?|.*100|round/100]}, (.message? // empty)' 2>&1 | head -c 3000 >>"$OUT"; echo >>"$OUT"; }
for svc in serverless-functions serverless-apigateway yandex-gpt ydb logging storage postbox; do
  N=$(curl -s -G "$M/metrics/names" -H "Authorization: Bearer $T" --data-urlencode "folderId=$F" --data-urlencode "selectors={service=\"$svc\"}" | jq -r '.names[]?')
  echo "### names $svc: $(echo $N | tr '\n' ' ' | head -c 1500)" >>"$OUT"
  for m in $N; do case "$svc:$m" in
    serverless-functions:*|serverless-apigateway:*requests*|serverless-apigateway:*count*|yandex-gpt:*|ydb:*request_units*|ydb:*size*|ydb:*storage*|logging:ingest_processed*|storage:space_usage|storage:traffic|storage:rps|postbox:*)
      raw "series_sum(\"$m\"{service=\"$svc\"})" AVG;; esac; done
done
echo "### bytes: $(wc -c <"$OUT")" >>"$OUT"
# шифрование: случайный ключ AES → RSA-OAEP открытым ключом; в лог — base64
KEYF="$RUNNER_TEMP/k.bin"; openssl rand 32 > "$KEYF"
gzip -9c "$OUT" | openssl enc -aes-256-cbc -pbkdf2 -salt -pass file:"$KEYF" | base64 -w 0 > "$RUNNER_TEMP/d.b64"
openssl pkeyutl -encrypt -pubin -inkey tools/yc-audit/pub.pem -pkeyopt rsa_padding_mode:oaep -in "$KEYF" | base64 -w 0 > "$RUNNER_TEMP/k.b64"
echo "AUDIT-KEY $(cat "$RUNNER_TEMP/k.b64")"
fold -w 8000 "$RUNNER_TEMP/d.b64" | sed 's/^/AUDIT-DATA /'
rm -f "$KEYF" "$OUT"
