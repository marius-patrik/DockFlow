#!/bin/bash
# Watchdog: /etc does not persist across VM replacement, ~/workspace does.
# Run every 15s by Muse hook (runtime-managed, survives replacement);
# cron watchdog is backup. Lightweight: exits immediately when healthy. Reinstalls the autoscaler unit if missing/inactive,
# otherwise exits quietly. Never prints proxy env values.
set -uo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
if systemctl is-active --quiet dockflow-ci-autoscaler.service \
   && systemctl is-enabled --quiet dockflow-ci-autoscaler.service \
   && [ -f /etc/dockflow-ci-autoscaler.env ]; then
  echo "autoscaler active+enabled, env present: ok"
  exit 0
fi
echo "autoscaler missing/inactive/disabled or env missing: reinstalling"
bash "$DIR/install-linux.sh"
systemctl is-active dockflow-ci-autoscaler.service
