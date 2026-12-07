#!/usr/bin/env bash
# Выгрузка в открытый репозиторий nachert1830/site, ветка main (--branch=имя — другая). Закрытый nachert — вся работа; открытый — исходник сайта
# (то, что браузер и так скачивает) и его проверки. Проверки и публикация на Pages идут в Actions открытого репозитория —
# бесплатно и по правилам GitHub: они проверяют и публикуют код того же репозитория.
#   bash tools/public-sync.sh            — выгрузить
#   bash tools/public-sync.sh --dry      — только собрать в папку и проверить, ничего не отправлять
#   Pages витрины: Settings → Pages → Source «GitHub Actions» (публикует .github/workflows/site.yml витрины)
# Каждая выгрузка — один коммит «Сайт <дата>» поверх истории открытого репозитория: сообщения закрытых коммитов наружу не идут.
# Что не уходит: server/, docs/, tools/ (кроме сборки), .github/ закрытого, пульты владельца (ceo/, lk/hq/, joke/), relay/,
# заметки и отчёты (*.md), проверки, которым нужен закрытый код (PRIVATE_TESTS). Сторож — tools/public-check.js.
set -euo pipefail
DRY=0; BR=main
for a in "$@"; do case "$a" in --dry) DRY=1;; --branch=*) BR="${a#--branch=}";; esac; done
ROOT=$(git rev-parse --show-toplevel); cd "$ROOT"
W=$(mktemp -d); P="$W/pub"
# проверки, которым нужен закрытый код (сервер, генератор РК3, база и эталоны наставника, документы) — их гоняет закрытый репозиторий
PRIVATE_TESTS="impact.js analyze-ab.test.js new-copy.js ask.js demo.js gap.test.js lab-ui.test.js mm.js mm-golden.json mm-holdout.json mm-holdout2.json pii.js rk3.js s2-perf.js tutor.js vitals.js hq-agent.test.js"
URL=https://github.com/nachert1830/site.git; [ -n "${SITE_TOKEN:-}" ] && URL="https://x-access-token:${SITE_TOKEN}@github.com/nachert1830/site.git"
git clone -q --depth 1 -b "$BR" "$URL" "$P" 2>/dev/null || { git init -q "$P"; git -C "$P" remote add origin "$URL"; git -C "$P" checkout -q -b "$BR"; }
find "$P" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
tar --exclude=./server --exclude=./.github --exclude=./node_modules --exclude=./.git --exclude=./_site \
    --exclude=./docs --exclude=./tools --exclude=./lk/tests --exclude=./lk/tools --exclude=./README.md \
    --exclude=./eyes-eval.json --exclude=./ceo-deploy.yml --exclude=./ceo --exclude=./lk/hq --exclude=./joke --exclude=./.claude --exclude=./index.js \
    -cf - . | tar -xf - -C "$P"
node tools/site-prune.js "$P" >/dev/null              # заметки, отчёты, *.py, relay/, lab/photos — как в сайте
for t in $PRIVATE_TESTS; do rm -f "$P/tests/$t"; done
mkdir -p "$P/tools"
cp tools/site-build.js tools/site-prune.js tools/critical-css.js tools/md-page.js "$P/tools/"
cp tests/README.md "$P/tests/README.md"
cp -r tools/public/. "$P/"                             # README и .github/workflows/site.yml открытого репозитория
node tools/public-check.js "$P"
cd "$P"
git config user.name "nachert1830"; git config user.email "nachert1830@users.noreply.github.com"
git add -A
if git diff --cached --quiet; then echo "без изменений"; exit 0; fi
git commit -qm "Сайт $(date +%Y-%m-%d)"
if [ $DRY = 1 ]; then echo "проверено, не отправлено: $P"; git show --stat --format= HEAD | tail -1; exit 0; fi
git push -q origin HEAD:"$BR"
echo "выгружено: $(git rev-parse --short HEAD)"
