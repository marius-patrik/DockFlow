#!/bin/bash
# Mac dynamic ephemeral pool (canonical config.json macos-mac):
# reserve user session first, CI remaining whole CPU, launchd.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
INSTALL="$HOME/dockflow-ci-autoscaler"
mkdir -p "$INSTALL"
cp "$DIR/autoscaler.py" "$DIR/config.json" "$INSTALL/"
PLIST="$HOME/Library/LaunchAgents/eu.marius.dockflow-ci-autoscaler.plist"
mkdir -p "$(dirname "$PLIST")"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>eu.marius.dockflow-ci-autoscaler</string>
<key>ProgramArguments</key><array><string>/usr/bin/python3</string><string>$INSTALL/autoscaler.py</string></array>
<key>EnvironmentVariables</key><dict>
<key>DOCKFLOW_AUTOSCALER_HOST</key><string>mac</string>
<key>DOCKFLOW_AUTOSCALER_HOST_CLASS</key><string>macos-mac</string>
<key>DOCKFLOW_AUTOSCALER_POLL</key><string>15</string>
<key>DOCKFLOW_RUNNER_TEMPLATE</key><string>$HOME/actions-runner-dockflow</string>
<key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>
</dict>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>StandardOutPath</key><string>$INSTALL/autoscaler.log</string>
<key>StandardErrorPath</key><string>$INSTALL/autoscaler.log</string>
</dict></plist>
EOF
launchctl unload "$PLIST" 2>/dev/null || true
launchctl load "$PLIST"
launchctl list | grep dockflow-ci-autoscaler
