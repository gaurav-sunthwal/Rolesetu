#!/usr/bin/env bash
# One-time setup of the reel server on a fresh Ubuntu 24.04 machine (Oracle Cloud
# Always Free, Ampere A1). Run as the default `ubuntu` user from the repo's
# marketing/ folder:  bash deploy/setup.sh
# Safe to run again: every step checks before it changes anything.
set -euo pipefail

cd "$(dirname "$0")/.."
APP_DIR="$(pwd)"
IP="$(curl -fsS https://api.ipify.org)"
DOMAIN="${DOMAIN:-${IP//./-}.sslip.io}"

echo "==> System packages (Chrome libraries for Remotion, fonts, Caddy)"
sudo apt-get update -y
sudo apt-get install -y curl git sqlite3 debian-keyring debian-archive-keyring apt-transport-https \
  libnss3 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libgbm1 libasound2t64 libxrandr2 \
  libxkbcommon0 libxfixes3 libxcomposite1 libxdamage1 libpango-1.0-0 libcairo2 libcups2 \
  fonts-noto-color-emoji fonts-noto-core
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo apt-get update -y && sudo apt-get install -y caddy
fi

echo "==> Node 22 + pnpm, and uv for Python"
if ! command -v node >/dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
sudo corepack enable
command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | sh
export PATH="$HOME/.local/bin:$PATH"

echo "==> App dependencies"
uv sync --no-dev
(cd studio && pnpm install --frozen-lockfile && pnpm exec remotion browser ensure)

echo "==> Firewall: Oracle's Ubuntu image blocks everything but SSH by default"
for port in 80 443; do
  sudo iptables -C INPUT -p tcp --dport "$port" -j ACCEPT 2>/dev/null \
    || sudo iptables -I INPUT 5 -p tcp --dport "$port" -j ACCEPT
done
sudo apt-get install -y iptables-persistent
sudo netfilter-persistent save

echo "==> Services"
sed -e "s#__APP_DIR__#$APP_DIR#g" -e "s#__USER__#$USER#g" deploy/marketing.service \
  | sudo tee /etc/systemd/system/rolesetu-marketing.service >/dev/null
sed -e "s#__APP_DIR__#$APP_DIR#g" -e "s#__USER__#$USER#g" deploy/backup.service \
  | sudo tee /etc/systemd/system/rolesetu-marketing-backup.service >/dev/null
sudo cp deploy/backup.timer /etc/systemd/system/rolesetu-marketing-backup.timer
sed "s#__DOMAIN__#$DOMAIN#g" deploy/Caddyfile | sudo tee /etc/caddy/Caddyfile >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable --now rolesetu-marketing rolesetu-marketing-backup.timer
sudo systemctl restart rolesetu-marketing caddy

echo
echo "Done. The reel server is at: https://$DOMAIN"
echo "Set NEXT_PUBLIC_MARKETING_URL=https://$DOMAIN on the admin panel (Vercel), and add the"
echo "admin panel's address to ADMIN_ORIGINS in marketing/.env, then:"
echo "  sudo systemctl restart rolesetu-marketing"
