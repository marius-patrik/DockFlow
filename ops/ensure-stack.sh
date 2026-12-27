#!/bin/sh
# Idempotent Dockflow stack recovery: installs systemd units if missing
# (e.g. after a VM replacement wiped /etc) and starts anything not running.
# Safe to run repeatedly; used by the watchdog cron and by hand.
set -eu
PROJECT=/home/hatch/workspace/projects/dockflow

# Embedded Postgres drops from root to a postgres user: it needs o+x
# traversal on the home/project path and o+rX on its binaries.
chmod o+x /home/hatch /home/hatch/workspace /home/hatch/workspace/projects "$PROJECT" 2>/dev/null || true
chmod -R o+rX "$PROJECT/node_modules/@embedded-postgres" 2>/dev/null || true

# VM replacement wipes system users; embedded Postgres needs a postgres user.
id -u postgres >/dev/null 2>&1 || useradd --create-home --shell /bin/bash postgres 2>/dev/null || true

changed=0
for unit in dockflow-db dockflow-api dockflow-dev dockflow-tunnel dockflow-litellm; do
  if ! cmp -s "$PROJECT/ops/systemd/$unit.service" "/etc/systemd/system/$unit.service"; then
    cp "$PROJECT/ops/systemd/$unit.service" "/etc/systemd/system/$unit.service"
    changed=1
  fi
done
if [ "$changed" = 1 ]; then
  systemctl daemon-reload
  systemctl restart dockflow-db.service dockflow-api.service dockflow-dev.service dockflow-tunnel.service dockflow-litellm.service || true
fi
systemctl enable --now dockflow-db.service dockflow-api.service dockflow-dev.service dockflow-tunnel.service dockflow-litellm.service >/dev/null 2>&1 || \
  systemctl start dockflow-db.service dockflow-api.service dockflow-dev.service dockflow-tunnel.service dockflow-litellm.service
systemctl is-active dockflow-db dockflow-api dockflow-dev dockflow-tunnel dockflow-litellm
