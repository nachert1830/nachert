#!/bin/sh
# Понимальщик «с нуля»: данные → обучение (LR + char-CNN) → предсказания → замер на стенде sandwich (офлайн, без платных вызовов).
# Использование: tools/agent/und/run-und.sh [РАБОЧИЙ_КАТАЛОГ]    (по умолчанию tools/agent/und/out)
set -e
cd "$(dirname "$0")/../../.."
W="${1:-tools/agent/und/out}"; mkdir -p "$W"
TAUS=0.5,0.7,0.8,0.9,0.95,0.98
python3 -W ignore tools/agent/und/prep.py --work="$W"
python3 -W ignore tools/agent/und/train.py --work="$W"
python3 -W ignore tools/agent/und/predict.py --work="$W" --taus=$TAUS
python3 -W ignore tools/agent/und/evaluate.py --work="$W" --out="$W" --taus=$TAUS
