#!/usr/bin/env bash
# Публикация сайта в витрину nachert1830/site без GitHub Actions — те же шаги и проверки, что в .github/workflows/pages.yml,
# плюс чистка витрины (tools/site-prune.js). Запуск из корня репозитория:  bash tools/site-publish.sh [папка-сборки]
# Нужен доступ на запись к github.com/nachert1830/site (git push).
set -euo pipefail
S="${1:-$(mktemp -d)/_site}"; SHA=$(git rev-parse --short HEAD)
rm -rf "$S"; mkdir -p "$S"
tar --exclude=./server --exclude=./.github --exclude=./node_modules --exclude=./.git --exclude=./_site \
    --exclude=./docs --exclude=./tests --exclude=./tools --exclude=./lk/tests --exclude=./lk/tools \
    --exclude=./README.md --exclude=./eyes-eval.json --exclude=./ceo-deploy.yml -cf - . | tar -xf - -C "$S"
node tools/md-page.js tests/README.md "$S/check/index.html" "Как проверяется сайт"
test -f "$S/CNAME" && test -f "$S/.nojekyll" && test -f "$S/new/index.html" && test -f "$S/check/index.html"
STRICT=1 node tools/site-build.js "$S"
test -f "$S/index-old.html" && ls "$S"/new/b/*.js >/dev/null
for d in server docs tests tools; do if [ -e "$S/$d" ]; then echo "$d/ попал в сайт"; exit 1; fi; done
if grep -rlE "function tanSolve\(|function figPar\(|const POOL2=|function sheet2\(" "$S" --include=*.js --include=*.html; then
  echo "Генератор задач РК3 попал в файлы сайта"; exit 1; fi
node tools/site-prune.js "$S"
node tools/site-prune.js "$S" --check
cd "$S"; git init -q -b main; git config user.name "nachert-site"; git config user.email "nachert-site@users.noreply.github.com"
git add -A; git commit -qm "Сайт $SHA"
git push -q -f https://github.com/nachert1830/site.git main
echo "опубликовано: $SHA"
