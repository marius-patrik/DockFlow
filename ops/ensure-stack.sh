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

# Local=remote enforcement (Patrik 2026-12-28): the VM git wrapper
# disables hooks, so a 5-minute sync timer is the enforcement here;
# it exits 1 on any remaining branch mismatch.
for unit in dockflow-branch-sync.service dockflow-branch-sync.timer; do
  if ! cmp -s "$PROJECT/ops/systemd/$unit" "/etc/systemd/system/$unit"; then
    cp "$PROJECT/ops/systemd/$unit" "/etc/systemd/system/$unit"
    systemctl daemon-reload
  fi
done
systemctl enable --now dockflow-branch-sync.timer >/dev/null 2>&1 || true
# Automatic branch hygiene (Patrik 2026-12-28): 30-min timer running
# scripts/branch-hygiene.ts from a dedicated runner worktree pinned to
# origin/dev (ops/branch-hygiene.sh self-updates it). Bootstrap the
# runner once; install/refresh units without restarting the stack.
RUNNER=/home/hatch/workspace/projects/dockflow-wt/branch-hygiene-runner
if [ ! -e "$RUNNER/.git" ]; then
  git -C "$PROJECT" fetch --prune origin '+refs/heads/*:refs/remotes/origin/*' || true
  mkdir -p "$(dirname "$RUNNER")"
  git -C "$PROJECT" worktree add --detach "$RUNNER" origin/dev || true
fi
hygiene_changed=0
for unit in dockflow-branch-hygiene.service dockflow-branch-hygiene.timer; do
  if [ -f "$RUNNER/ops/systemd/$unit" ] && ! cmp -s "$RUNNER/ops/systemd/$unit" "/etc/systemd/system/$unit"; then
    cp "$RUNNER/ops/systemd/$unit" "/etc/systemd/system/$unit"
    hygiene_changed=1
  fi
done
if [ "$hygiene_changed" = 1 ]; then systemctl daemon-reload; fi
systemctl enable --now dockflow-branch-hygiene.timer >/dev/null 2>&1 || true

# Document panel binaries: typst 0.15.1 + pandoc 3.8.2.1 (~/workspace/tools).
TOOLS=/home/hatch/workspace/tools
mkdir -p "$TOOLS"
if [ ! -x "$TOOLS/typst-x86_64-unknown-linux-musl/typst" ]; then
  curl -fsSL https://github.com/typst/typst/releases/download/v0.15.1/typst-x86_64-unknown-linux-musl.tar.xz \
    | tar -xJ -C "$TOOLS" || echo "typst download failed (document PDF export unavailable)"
fi
if [ ! -x "$TOOLS/pandoc-3.8.2.1/bin/pandoc" ]; then
  curl -fsSL https://github.com/jgm/pandoc/releases/download/3.8.2.1/pandoc-3.8.2.1-linux-amd64.tar.gz \
    | tar -xz -C "$TOOLS" || echo "pandoc download failed (document conversion unavailable)"
fi

# PCB simulation binary: ngspice 42 (Ubuntu noble .deb extracted, no root
# install) at ~/workspace/tools/ngspice/usr/bin/ngspice.
if [ ! -x "$TOOLS/ngspice/usr/bin/ngspice" ]; then
  (cd /tmp && apt-get download ngspice >/dev/null 2>&1 && \
    mkdir -p "$TOOLS/ngspice" && dpkg-deb -x ngspice_*.deb "$TOOLS/ngspice") || \
    echo "ngspice download failed (PCB simulation unavailable)"
fi

# GitHub device-flow login spawns the GitHub CLI (GH_BIN, default
# /usr/bin/gh) from the API server. It is a system package, not installed
# here; warn only, the rest of the stack works without it.
command -v gh >/dev/null 2>&1 || [ -x /usr/bin/gh ] || \
  echo "gh (GitHub CLI) not found: Connect GitHub device flow unavailable (set GH_BIN)"

systemctl is-active dockflow-db dockflow-api dockflow-dev dockflow-tunnel dockflow-litellm
