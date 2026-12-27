#!/bin/sh
# Run every five minutes via cron. Report errors only, so MAILTO stays quiet on success.
set -eu
cd "$(dirname "$0")/.."
failed=0
for url in http://127.0.0.1:3000/ http://127.0.0.1:3000/api/health; do
    curl --max-time 12 --fail --silent --show-error --output /dev/null "$url" || {
        echo "OpticGEO health check failed for $url" >&2
        failed=1
    }
done
logs=$(docker compose logs --no-color --since 5m backend frontend)
if printf '%s\n' "$logs" | grep -Eq 'HTTP/[0-9.]+" 5[0-9]{2}|Started server process|Reset delivery failed|Digest delivery failed|Application startup failed'; then
    echo "OpticGEO reported a restart, server error or email failure. Check recent container logs." >&2
    failed=1
fi
exit "$failed"
