#!/bin/bash
# Mac dynamic ephemeral pool (canonical config.json macos-mac):
# reserve user session first, CI remaining whole CPU.
# Auto-rejoin: LaunchDaemon (RunAtLoad + KeepAlive, runs as the
# owner via UserName) so the autoscaler rejoins at boot before
# login and survives logout/restart — Patrik: the Mac is used
# automatically when it is on. A LaunchAgent only loads at login
# and dies at logout, so it is the fallback when sudo is
# unavailable, never installed alongside the daemon (two
# autoscalers would double-spawn).
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
INSTALL="$HOME/dockflow-ci-autoscaler"
LABEL="eu.marius.dockflow-ci-autoscaler"
mkdir -p "$INSTALL"
# BSD cp exits nonzero copying a file onto itself (install run
# from the install dir); only copy when source differs.
[ "$DIR" = "$INSTALL" ] || cp "$DIR/autoscaler.py" "$DIR/config.json" "$INSTALL/"
POLL="$(python3 -c "import json;print(json.load(open('$DIR/config.json'))['hosts']['macos-mac']['pollSeconds'])")"
# SoftResourceLimits: launchd's default 256 open files made every
# parallel spawn/delete fail EMFILE (Mac 2027-01-01: 0 runners,
# 138 instance dirs). autoscaler.py also raises its own limit.
plist() {
cat <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>$LABEL</string>
<key>ProgramArguments</key><array><string>/usr/bin/python3</string><string>$INSTALL/autoscaler.py</string></array>
<key>WorkingDirectory</key><string>$INSTALL</string>
<key>EnvironmentVariables</key><dict>
<key>HOME</key><string>$HOME</string>
<key>DOCKFLOW_AUTOSCALER_HOST</key><string>mac</string>
<key>DOCKFLOW_AUTOSCALER_HOST_CLASS</key><string>macos-mac</string>
<key>DOCKFLOW_AUTOSCALER_POLL</key><string>$POLL</string>
<key>DOCKFLOW_RUNNER_TEMPLATE</key><string>$HOME/actions-runner-dockflow</string>
<key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
</dict>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>SoftResourceLimits</key><dict><key>NumberOfFiles</key><integer>8192</integer></dict>
<key>StandardOutPath</key><string>$INSTALL/autoscaler.log</string>
<key>StandardErrorPath</key><string>$INSTALL/autoscaler.log</string>
</dict></plist>
EOF
}
# Remove whichever form is currently loaded before installing, so
# exactly one autoscaler ever runs.
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
if sudo -n true 2>/dev/null; then
  DAEMON="/Library/LaunchDaemons/$LABEL.plist"
  sudo launchctl bootout "system/$LABEL" 2>/dev/null || true
  rm -f "$HOME/Library/LaunchAgents/$LABEL.plist"
  plist | sed "s|</dict></plist>|<key>UserName</key><string>$USER</string></dict></plist>|" \
    | sudo tee "$DAEMON" >/dev/null
  sudo chown root:wheel "$DAEMON"
  sudo chmod 644 "$DAEMON"
  sudo launchctl enable "system/$LABEL"
  sudo launchctl bootstrap system "$DAEMON"
  sudo launchctl print "system/$LABEL" | grep -E 'state|pid' | head -4
  echo "installed LaunchDaemon $DAEMON (boot + logout-proof, user $USER)"
else
  PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
  mkdir -p "$(dirname "$PLIST")"
  plist > "$PLIST"
  launchctl enable "gui/$(id -u)/$LABEL" || true
  launchctl bootstrap "gui/$(id -u)" "$PLIST"
  launchctl print "gui/$(id -u)/$LABEL" | grep -E 'state|pid' | head -4
  echo "installed LaunchAgent $PLIST (no sudo: rejoins at login, not while logged out)"
fi
