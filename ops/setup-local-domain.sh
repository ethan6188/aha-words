#!/bin/zsh
set -euo pipefail
ROOT=/Users/ethan/dev/aha-words
HOSTS_LINE='127.0.0.1 localhost ahawords.com www.ahawords.com'
if ! grep -Eq '(^|[[:space:]])www\.ahawords\.com([[:space:]]|$)' /etc/hosts; then
  printf '%s\n' "$HOSTS_LINE" | sudo tee -a /etc/hosts >/dev/null
fi
cat > /tmp/com.aha.ahawords.proxy.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.aha.ahawords.proxy</string>
  <key>ProgramArguments</key><array><string>/opt/homebrew/bin/node</string><string>$ROOT/ops/local-proxy.js</string></array>
  <key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>5</integer>
  <key>StandardOutPath</key><string>/var/log/aha-words-proxy.log</string>
  <key>StandardErrorPath</key><string>/var/log/aha-words-proxy.error.log</string>
</dict></plist>
</plist>
PLIST
sudo cp /tmp/com.aha.ahawords.proxy.plist /Library/LaunchDaemons/com.aha.ahawords.proxy.plist
sudo launchctl bootout system/com.aha.ahawords.proxy 2>/dev/null || true
sudo launchctl bootstrap system /Library/LaunchDaemons/com.aha.ahawords.proxy.plist
sudo launchctl kickstart -k system/com.aha.ahawords.proxy
dscacheutil -flushcache
killall -HUP mDNSResponder 2>/dev/null || true
printf '%s\n' 'Configured: http://localhost/ and http://www.ahawords.com/'
