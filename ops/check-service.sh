#!/bin/zsh
set -euo pipefail
for attempt in 1 2 3; do
  if /usr/bin/curl --noproxy '*' -fsS --max-time 5 http://127.0.0.1:3001/api/stats >/dev/null 2>&1; then
    exit 0
  fi
  /bin/sleep 3
done
printf '%s Service unresponsive; restarting through launchd.\n' "$(/bin/date '+%Y-%m-%d %H:%M:%S')"
/bin/launchctl kickstart -k "gui/$(/usr/bin/id -u)/com.aha.ahawords"
for attempt in 1 2 3 4 5; do
  /bin/sleep 2
  if /usr/bin/curl --noproxy '*' -fsS --max-time 5 http://127.0.0.1:3001/api/stats >/dev/null 2>&1; then
    printf '%s Service recovered.\n' "$(/bin/date '+%Y-%m-%d %H:%M:%S')"
    exit 0
  fi
done
print -u2 'Service did not recover; the next health check will retry.'
exit 1
