#!/usr/bin/env bash
# Один раз при создании ВМ (cloud-init): Node 20, gh, Playwright 1.47.2 + Chromium (та же версия, что в проверке на GitHub),
# N раннеров GitHub Actions с меткой yc (задания потоков проверки идут на них параллельно), сторож простоя.
# __TOKEN__ — одноразовый токен регистрации раннеров (живёт час); после настройки файл удаляется.
set -euxo pipefail
TOKEN='__TOKEN__'; REPO='__REPO__'; N='__N__'
export DEBIAN_FRONTEND=noninteractive
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs git jq curl ca-certificates
mkdir -p -m 755 /etc/apt/keyrings
curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg -o /etc/apt/keyrings/githubcli-archive-keyring.gpg
chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list
apt-get update && apt-get install -y gh
# пакеты проверки — в /home/runner/node_modules: Node находит их, поднимаясь из папки задания, и checkout их не стирает
sudo -u runner -H bash -c 'cd ~ && [ -f package.json ] || echo "{\"private\":true}" > package.json; npm install --no-save --no-package-lock playwright@1.47.2 acorn@8'
cd /home/runner && npx playwright install-deps chromium && sudo -u runner -H bash -c 'cd ~ && npx playwright install chromium'
V=$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest | jq -r .tag_name | sed 's/^v//')
curl -fsSL -o /tmp/runner.tgz "https://github.com/actions/runner/releases/download/v$V/actions-runner-linux-x64-$V.tar.gz"
for i in $(seq 1 "$N"); do
  D=/home/runner/r$i; mkdir -p "$D"; tar xzf /tmp/runner.tgz -C "$D"; chown -R runner:runner "$D"
  [ "$i" = 1 ] && "$D/bin/installdependencies.sh"
  sudo -u runner -H bash -c "cd $D && ./config.sh --unattended --replace --url https://github.com/$REPO --token $TOKEN --name nachert-ci-$i --labels yc --work _work"
  (cd "$D" && ./svc.sh install runner && ./svc.sh start)
done
rm -f /tmp/runner.tgz
systemctl daemon-reload && systemctl enable --now ci-idle.timer
echo "Машина проверки готова: раннеров $N" | logger -t ci-setup
rm -f "$0"
