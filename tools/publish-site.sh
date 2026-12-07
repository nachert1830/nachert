#!/usr/bin/env bash
# Выложить сайт в витрину nachert1830/site без GitHub Actions — то же, что делает .github/workflows/pages.yml.
# Запуск из корня репозитория: bash tools/publish-site.sh   (нужен node и право пуша в nachert1830/site)
set -euo pipefail
ROOT=$(git rev-parse --show-toplevel); cd "$ROOT"
SHA=$(git rev-parse --short HEAD)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/_site"
tar --exclude=./server --exclude=./.github --exclude=./node_modules --exclude=./.git --exclude=./_site \
    --exclude=./docs --exclude=./tests --exclude=./tools --exclude=./lk/tests --exclude=./lk/tools \
    --exclude=./README.md --exclude=./eyes-eval.json --exclude=./ceo-deploy.yml -cf - . | tar -xf - -C "$T/_site"
node tools/md-page.js tests/README.md "$T/_site/check/index.html" "Как проверяется сайт" >/dev/null
test -f "$T/_site/CNAME" && test -f "$T/_site/.nojekyll" && test -f "$T/_site/new/index.html"
STRICT=1 node tools/site-build.js "$T/_site" >/dev/null
test -f "$T/_site/index-old.html" && ls "$T/_site/new/b/"*.js >/dev/null
for d in server docs tests tools; do [ ! -e "$T/_site/$d" ] || { echo "ОШИБКА: $d/ попал в сайт"; exit 1; }; done
if grep -rlE "function tanSolve\(|function figPar\(|const POOL2=|function sheet2\(" "$T/_site" --include=*.js --include=*.html; then
  echo "ОШИБКА: генератор задач РК3 попал в файлы сайта"; exit 1; fi
git clone -q --depth 1 https://github.com/nachert1830/site.git "$T/site"
cd "$T/site"; find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +; cp -a "$T/_site/." .
git add -A
if git diff --cached --quiet; then echo "Сайт уже свежий ($SHA)"; exit 0; fi
git -c user.name=nachert-site -c user.email=nachert-site@users.noreply.github.com commit -qm "Сайт $SHA"
git push -q origin main && echo "Готово: сайт $SHA выложен, через 1–2 минуты будет на nachert1830.ru"
