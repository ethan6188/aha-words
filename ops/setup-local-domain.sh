#!/bin/zsh
set -euo pipefail
ROOT=/Users/ethan/dev/aha-words
if (( EUID != 0 )); then
  exec /usr/bin/osascript -e 'do shell script "/bin/zsh /Users/ethan/dev/aha-words/ops/setup-local-domain.sh" with administrator privileges'
fi
for domain in ahawords.com www.ahawords.com; do
  if ! /usr/bin/awk -v domain="$domain" '$1 == "127.0.0.1" {for (i=2;i<=NF && $i !~ /^#/;i++) if ($i == domain) found=1} END {exit !found}' /etc/hosts; then
    if /usr/bin/awk -v domain="$domain" '!/^#/ {for (i=2;i<=NF && $i !~ /^#/;i++) if ($i == domain) found=1} END {exit !found}' /etc/hosts; then
      print -u2 "Conflicting hosts entry for $domain; leaving /etc/hosts unchanged."
      exit 1
    fi
  fi
done
for domain in ahawords.com www.ahawords.com; do
  if ! /usr/bin/awk -v domain="$domain" '$1 == "127.0.0.1" {for (i=2;i<=NF && $i !~ /^#/;i++) if ($i == domain) found=1} END {exit !found}' /etc/hosts; then
    printf '127.0.0.1 %s\n' "$domain" >> /etc/hosts
  fi
done
PLIST_PATH=/Library/LaunchDaemons/com.aha.ahawords.proxy.plist
cat > "$PLIST_PATH" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.aha.ahawords.proxy</string>
  <key>ProgramArguments</key><array><string>/opt/homebrew/bin/node</string><string>$ROOT/ops/local-proxy.js</string></array>
  <key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>5</integer>
  <key>StandardOutPath</key><string>/var/log/aha-words-proxy.log</string>
  <key>StandardErrorPath</key><string>/var/log/aha-words-proxy.error.log</string>
</dict></plist>
PLIST
/usr/bin/plutil -lint "$PLIST_PATH"
/usr/sbin/chown root:wheel "$PLIST_PATH"
/bin/chmod 644 "$PLIST_PATH"
if ! /bin/launchctl print system/com.aha.ahawords.proxy >/dev/null 2>&1; then
  /bin/launchctl bootstrap system "$PLIST_PATH"
fi
/bin/launchctl kickstart system/com.aha.ahawords.proxy
/usr/bin/dscacheutil -flushcache
/usr/bin/killall -HUP mDNSResponder 2>/dev/null || true
/usr/bin/curl --noproxy '*' -fsS --retry 5 --retry-connrefused --retry-delay 1 --max-time 5 http://127.0.0.1/api/stats >/dev/null
printf '%s\n' 'Configured and verified: http://ahawords.com/ and http://www.ahawords.com/'
