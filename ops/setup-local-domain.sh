#!/bin/zsh
set -euo pipefail
HOSTS_LINE='127.0.0.1 localhost ahawords.com www.ahawords.com'
if ! grep -Eq '(^|[[:space:]])www\.ahawords\.com([[:space:]]|$)' /etc/hosts; then
  printf '%s\n' "$HOSTS_LINE" | sudo tee -a /etc/hosts >/dev/null
fi
dscacheutil -flushcache
killall -HUP mDNSResponder 2>/dev/null || true
printf '%s\n' 'Local aliases configured. Open http://www.ahawords.com:3001'
