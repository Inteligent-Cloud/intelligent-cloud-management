#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
mkdir -p backups
name="backups/icdb-$(date -u +%Y%m%dT%H%M%SZ).dump"
tmp="$name.tmp"
trap 'rm -f "$tmp"' EXIT HUP INT TERM
docker compose exec -T db pg_dump -U icapp -d icdb -Fc > "$tmp"
test -s "$tmp"
mv "$tmp" "$name"
echo "$name"
