#!/bin/sh
# Idempotent Dockflow stack recovery: renders the systemd unit templates
# in ops/systemd/ from env vars (ops/defaults.sh; current deployment =
# defaults), installs them if missing/changed (e.g. after a VM
# replacement wiped /etc) and starts anything not running.
# Safe to run repeatedly; used by the watchdog cron and by hand.
#
#   ops/ensure-stack.sh                    install + start the stack
#   ops/ensure-stack.sh --render-only DIR  render units into DIR, exit
#                                          (no systemctl, no downloads)
#
# Overrides: DOCKFLOW_HOME, DOCKFLOW_PROJECT_DIR, DOCKFLOW_TOOLS_DIR,
# DOCKFLOW_BUN_BIN, DOCKFLOW_EGRESS_PROXY (empty = direct outbound),
# DOCKFLOW_TUNNEL_HOST, … — full table in ops/README.md.
set -eu
OPS_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
# shellcheck source=ops/defaults.sh
. "$OPS_DIR/defaults.sh"

# Project dir defaults to the checkout containing this script, so a
# fresh clone anywhere renders units pointing at itself.
PROJECT=${DOCKFLOW_PROJECT_DIR:-$(dirname -- "$OPS_DIR")}
DOCKFLOW_PROJECT_DIR=$PROJECT
DOCKFLOW_ENV_FILE=${DOCKFLOW_ENV_FILE:-$PROJECT/.env}
DOCKFLOW_LITELLM_BIN=${DOCKFLOW_LITELLM_BIN:-$PROJECT/.venv-litellm/bin/litellm}
UNITS="dockflow-db dockflow-api dockflow-dev dockflow-tunnel dockflow-litellm"

# Escape a value for use as a sed replacement (delimiter |).
sed_escape() {
  printf '%s' "$1" | sed 's/[\\&|]/\\&/g'
}

# Render one unit template ($1) to stdout, substituting @VAR@ placeholders.
render_unit() {
  sed \
    -e "s|@DOCKFLOW_PROJECT_DIR@|$(sed_escape "$DOCKFLOW_PROJECT_DIR")|g" \
    -e "s|@DOCKFLOW_HOME@|$(sed_escape "$DOCKFLOW_HOME")|g" \
    -e "s|@DOCKFLOW_PATH@|$(sed_escape "$DOCKFLOW_PATH")|g" \
    -e "s|@DOCKFLOW_BUN_BIN@|$(sed_escape "$DOCKFLOW_BUN_BIN")|g" \
    -e "s|@DOCKFLOW_ENV_FILE@|$(sed_escape "$DOCKFLOW_ENV_FILE")|g" \
    -e "s|@DOCKFLOW_EGRESS_PROXY@|$(sed_escape "$DOCKFLOW_EGRESS_PROXY")|g" \
    -e "s|@DOCKFLOW_NO_PROXY@|$(sed_escape "$DOCKFLOW_NO_PROXY")|g" \
    -e "s|@DOCKFLOW_LITELLM_NO_PROXY@|$(sed_escape "$DOCKFLOW_LITELLM_NO_PROXY")|g" \
    -e "s|@DOCKFLOW_LITELLM_BIN@|$(sed_escape "$DOCKFLOW_LITELLM_BIN")|g" \
    -e "s|@DOCKFLOW_LITELLM_HOST@|$(sed_escape "$DOCKFLOW_LITELLM_HOST")|g" \
    -e "s|@DOCKFLOW_LITELLM_PORT@|$(sed_escape "$DOCKFLOW_LITELLM_PORT")|g" \
    -e "s|@DOCKFLOW_NGSPICE_BIN@|$(sed_escape "$DOCKFLOW_NGSPICE_BIN")|g" \
    -e "s|@PANDOC_BIN@|$(sed_escape "$PANDOC_BIN")|g" \
    -e "s|@TYPST_BIN@|$(sed_escape "$TYPST_BIN")|g" \
    -e "s|@GH_BIN@|$(sed_escape "$GH_BIN")|g" \
    -e "s|@DOCKFLOW_TUNNEL_HOST@|$(sed_escape "$DOCKFLOW_TUNNEL_HOST")|g" \
    -e "s|@DOCKFLOW_SSH_BIN@|$(sed_escape "$DOCKFLOW_SSH_BIN")|g" \
    -e "s|@DOCKFLOW_SSH_CONFIG@|$(sed_escape "$DOCKFLOW_SSH_CONFIG")|g" \
    -e "s|@DOCKFLOW_TUNNEL_REMOTE_BIND@|$(sed_escape "$DOCKFLOW_TUNNEL_REMOTE_BIND")|g" \
    -e "s|@DOCKFLOW_TUNNEL_REMOTE_PORT@|$(sed_escape "$DOCKFLOW_TUNNEL_REMOTE_PORT")|g" \
    -e "s|@DOCKFLOW_TUNNEL_LOCAL_BIND@|$(sed_escape "$DOCKFLOW_TUNNEL_LOCAL_BIND")|g" \
    -e "s|@DOCKFLOW_TUNNEL_LOCAL_PORT@|$(sed_escape "$DOCKFLOW_TUNNEL_LOCAL_PORT")|g" \
    -e "s|@DOCKFLOW_TUNNEL_RETRY_SEC@|$(sed_escape "$DOCKFLOW_TUNNEL_RETRY_SEC")|g" \
    -e "s|@DOCKFLOW_TUNNEL_ALIVE_INTERVAL@|$(sed_escape "$DOCKFLOW_TUNNEL_ALIVE_INTERVAL")|g" \
    -e "s|@DOCKFLOW_TUNNEL_ALIVE_COUNT@|$(sed_escape "$DOCKFLOW_TUNNEL_ALIVE_COUNT")|g" \
    -e "s|@DOCKFLOW_TUNNEL_CONNECT_TIMEOUT@|$(sed_escape "$DOCKFLOW_TUNNEL_CONNECT_TIMEOUT")|g" \
    "$1"
}

if [ "${1:-}" = "--render-only" ]; then
  out=${2:?usage: ensure-stack.sh --render-only DIR}
  mkdir -p "$out"
  for unit in $UNITS; do
    render_unit "$OPS_DIR/systemd/$unit.service" > "$out/$unit.service"
  done
  echo "rendered units to $out (project=$PROJECT home=$DOCKFLOW_HOME tunnel=$DOCKFLOW_TUNNEL_HOST)"
  exit 0
fi

# Embedded Postgres drops from root to a postgres user: it needs o+x
# traversal on every ancestor of the project path and o+rX on its binaries.
dir=$PROJECT
while [ "$dir" != "/" ] && [ -n "$dir" ]; do
  chmod o+x "$dir" 2>/dev/null || true
  dir=$(dirname -- "$dir")
done
chmod -R o+rX "$PROJECT/node_modules/@embedded-postgres" 2>/dev/null || true

# VM replacement wipes system users; embedded Postgres needs a postgres user.
id -u postgres >/dev/null 2>&1 || useradd --create-home --shell /bin/bash postgres 2>/dev/null || true

changed=0
for unit in $UNITS; do
  tmp=$(mktemp)
  render_unit "$OPS_DIR/systemd/$unit.service" > "$tmp"
  if ! cmp -s "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit.service"; then
    cp "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit.service"
    changed=1
  fi
  rm -f "$tmp"
done
# shellcheck disable=SC2086 # $UNITS is a fixed word list
unit_files=$(for unit in $UNITS; do printf '%s.service ' "$unit"; done)
if [ "$changed" = 1 ]; then
  "$DOCKFLOW_SYSTEMCTL_BIN" daemon-reload
  # shellcheck disable=SC2086
  "$DOCKFLOW_SYSTEMCTL_BIN" restart $unit_files || true
fi
# shellcheck disable=SC2086
"$DOCKFLOW_SYSTEMCTL_BIN" enable --now $unit_files >/dev/null 2>&1 || \
  "$DOCKFLOW_SYSTEMCTL_BIN" start $unit_files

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

# Document panel binaries: typst + pandoc (versions/arch in defaults.sh).
TOOLS=$DOCKFLOW_TOOLS_DIR
mkdir -p "$TOOLS"
if [ ! -x "$TYPST_BIN" ]; then
  curl -fsSL "https://github.com/typst/typst/releases/download/v$DOCKFLOW_TYPST_VERSION/typst-$DOCKFLOW_TYPST_TARGET.tar.xz" \
    | tar -xJ -C "$TOOLS" || echo "typst download failed (document PDF export unavailable)"
fi
if [ ! -x "$PANDOC_BIN" ]; then
  curl -fsSL "https://github.com/jgm/pandoc/releases/download/$DOCKFLOW_PANDOC_VERSION/pandoc-$DOCKFLOW_PANDOC_VERSION-$DOCKFLOW_PANDOC_ARCH.tar.gz" \
    | tar -xz -C "$TOOLS" || echo "pandoc download failed (document conversion unavailable)"
fi

# PCB simulation binary: ngspice (Ubuntu .deb extracted, no root install)
# at $DOCKFLOW_TOOLS_DIR/ngspice/usr/bin/ngspice.
if [ ! -x "$DOCKFLOW_NGSPICE_BIN" ]; then
  (cd /tmp && apt-get download ngspice >/dev/null 2>&1 && \
    mkdir -p "$TOOLS/ngspice" && dpkg-deb -x ngspice_*.deb "$TOOLS/ngspice") || \
    echo "ngspice download failed (PCB simulation unavailable)"
fi

# GitHub device-flow login spawns the GitHub CLI (GH_BIN) from the API
# server. It is a system package, not installed here; warn only, the
# rest of the stack works without it.
command -v gh >/dev/null 2>&1 || [ -x "$GH_BIN" ] || \
  echo "gh (GitHub CLI) not found: Connect GitHub device flow unavailable (set GH_BIN)"

# shellcheck disable=SC2086
"$DOCKFLOW_SYSTEMCTL_BIN" is-active $UNITS
    -e "s|@DOCKFLOW_BRANCH_HYGIENE_RUNNER@|$(sed_escape "$DOCKFLOW_BRANCH_HYGIENE_RUNNER")|g" \
  for unit in dockflow-branch-sync.service dockflow-branch-sync.timer \
    dockflow-branch-hygiene.service dockflow-branch-hygiene.timer; do
    render_unit "$OPS_DIR/systemd/$unit" > "$out/$unit"
# it exits 1 on any remaining branch mismatch. Units render from the
# same templates/vars as the stack units above.
  render_unit "$OPS_DIR/systemd/$unit" > "$tmp"
  if ! cmp -s "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit"; then
    cp "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit"
    "$DOCKFLOW_SYSTEMCTL_BIN" daemon-reload
"$DOCKFLOW_SYSTEMCTL_BIN" enable --now dockflow-branch-sync.timer >/dev/null 2>&1 || true
RUNNER=$DOCKFLOW_BRANCH_HYGIENE_RUNNER
  if [ -f "$RUNNER/ops/systemd/$unit" ]; then
    tmp=$(mktemp)
    render_unit "$RUNNER/ops/systemd/$unit" > "$tmp"
    if ! cmp -s "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit"; then
      cp "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit"
      hygiene_changed=1
    fi
    rm -f "$tmp"
if [ "$hygiene_changed" = 1 ]; then "$DOCKFLOW_SYSTEMCTL_BIN" daemon-reload; fi
"$DOCKFLOW_SYSTEMCTL_BIN" enable --now dockflow-branch-hygiene.timer >/dev/null 2>&1 || true
