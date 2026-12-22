#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
if [ ! -f .env ]; then
  python3 - <<'PY'
import secrets
with open('.env','x') as f:
 f.write('DB_PASSWORD='+secrets.token_hex(32)+'\nCEO_USERNAME=ceo\nCEO_INITIAL_PASSWORD='+secrets.token_urlsafe(24)+'\nCOOKIE_SECURE=1\n')
PY
  echo "Initial CEO account created in .env. Read privately, then change password on first login."
fi
docker compose up -d --build
echo "Application is bound to 127.0.0.1:8080. Configure HTTPS reverse proxy before LAN use."
