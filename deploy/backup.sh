#!/bin/sh
# The target must be a host directory outside the checkout, readable only by the operator.
set -eu
cd "$(dirname "$0")/.."
dest=${BACKUP_DIR:-/var/backups/opticgeo}
umask 077
mkdir -p "$dest"
name="opticgeo-$(date -u +%Y%m%dT%H%M%SZ).db"
docker compose run --rm --no-deps -T -v "$dest:/snapshots" backend \
    python -m app.maintenance backup --file "/snapshots/$name"
test -s "$dest/$name"
