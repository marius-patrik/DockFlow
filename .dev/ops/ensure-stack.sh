#!/bin/sh
# Idempotent Dockflow stack recovery: renders the systemd unit templates
# in .dev/ops/systemd/ from env vars (.dev/ops/defaults.sh; current deployment =
# defaults), installs them if missing/changed (e.g. after a VM
# replacement wiped /etc) and starts anything not running.
# Safe to run repeatedly; used by the watchdog cron and by hand.
#
#   .dev/ops/ensure-stack.sh                    install + start the stack
#   .dev/ops/ensure-stack.sh --hygiene-only     install + enable only the
#                                          branch sync/hygiene timers
#                                          (merged-branch cleanup runs
#                                          even when the stack is off,
#                                          e.g. served from elsewhere)
#   .dev/ops/ensure-stack.sh --check            name missing setup items, exit
#   .dev/ops/ensure-stack.sh --render-only DIR  render units into DIR, exit
#                                          (no systemctl, no downloads)
#
# Overrides: DOCKFLOW_HOME, DOCKFLOW_PROJECT_DIR, DOCKFLOW_TOOLS_DIR,
# DOCKFLOW_BUN_BIN, DOCKFLOW_EGRESS_PROXY (empty = direct outbound),
# DOCKFLOW_TUNNEL_HOST, … — full table in .dev/ops/README.md.
# DOCKFLOW_SERVING_MODE=production (default dev): build the client,
# API serves dist/ same-origin under NODE_ENV=production, no dev
# client unit; requires DOCKFLOW_PUBLIC_URL (see --check).
set -eu
# Fail closed on arguments before sourcing defaults or touching the
# host: an unknown flag must never fall through to install + start.
usage() { echo "usage: ensure-stack.sh [--check|--hygiene-only|--render-only DIR]" >&2; }
case $# in
  0) ;;
  1)
    case $1 in
      --check|--hygiene-only) ;;
      *) echo "unknown argument: $1" >&2; usage; exit 2 ;;
    esac ;;
  2)
    if [ "$1" != --render-only ] || [ -z "$2" ]; then
      echo "unknown arguments: $*" >&2; usage; exit 2
    fi ;;
  *) echo "unknown arguments: $*" >&2; usage; exit 2 ;;
esac
OPS_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
# shellcheck source=.dev/ops/defaults.sh
. "$OPS_DIR/defaults.sh"

# Project dir defaults to the checkout containing this script, so a
# fresh clone anywhere renders units pointing at itself.
PROJECT=${DOCKFLOW_PROJECT_DIR:-$(dirname -- "$(dirname -- "$OPS_DIR")")}
DOCKFLOW_PROJECT_DIR=$PROJECT
DOCKFLOW_ENV_FILE=${DOCKFLOW_ENV_FILE:-$PROJECT/.env}
DOCKFLOW_LITELLM_BIN=${DOCKFLOW_LITELLM_BIN:-$PROJECT/.venv-litellm/bin/litellm}
# Production has no dev client unit: the API serves the built client
# same-origin, so dockflow-dev is neither rendered nor started there.
if [ "$DOCKFLOW_SERVING_MODE" = production ]; then
  UNITS="dockflow-db dockflow-api dockflow-tunnel dockflow-litellm"
else
  UNITS="dockflow-db dockflow-api dockflow-dev dockflow-tunnel dockflow-litellm"
fi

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
    -e "s|@DOCKFLOW_BRANCH_HYGIENE_RUNNER@|$(sed_escape "$DOCKFLOW_BRANCH_HYGIENE_RUNNER")|g" \
    -e "s|@DOCKFLOW_BACKUP_DIR@|$(sed_escape "$DOCKFLOW_BACKUP_DIR")|g" \
    -e "s|@DOCKFLOW_PUBLIC_URL@|$(sed_escape "$DOCKFLOW_PUBLIC_URL")|g" \
    -e "s|@DOCKFLOW_PITR_DIR@|$(sed_escape "$DOCKFLOW_PITR_DIR")|g" \
    -e "s|@DOCKFLOW_PITR_RETENTION_DAYS@|$(sed_escape "$DOCKFLOW_PITR_RETENTION_DAYS")|g" \
    -e "s|@DOCKFLOW_NODE_ENV@|$(sed_escape "$DOCKFLOW_NODE_ENV")|g" \
    "$1"
}


# Fail closed on an unrendered @VAR@ placeholder: a template variable
# render_unit does not substitute (or a value that itself contains a
# placeholder) must never reach systemd as a literal.
assert_rendered() {
  placeholder=$(grep -Eo '@[A-Z][A-Z0-9_]*@' "$1" | head -n 1 || true)
  if [ -n "$placeholder" ]; then
    echo "invalid: unrendered placeholder $placeholder in $1" >&2
    return 1
  fi
}

# Install/refresh + enable the branch sync (5 min), capacity watchdog
# (5 min) and branch hygiene (30 min) timers. Independent of the serving stack: merged-branch
# cleanup and local=remote enforcement must run on any checkout host,
# including when the app stack itself is stopped/served elsewhere.
install_branch_timers() {
  for unit in dockflow-branch-sync.service dockflow-branch-sync.timer; do
    tmp=$(mktemp)
    render_unit "$OPS_DIR/systemd/$unit" > "$tmp"
    assert_rendered "$tmp"
    if ! cmp -s "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit"; then
      cp "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit"
      "$DOCKFLOW_SYSTEMCTL_BIN" daemon-reload
    fi
    rm -f "$tmp"
  done
  "$DOCKFLOW_SYSTEMCTL_BIN" enable --now dockflow-branch-sync.timer >/dev/null 2>&1 || true
  # Capacity watchdog: 5-min timer writing
  # .capacity-status.json with refill assignments; coordinators spawn
  # them and dispatch --check exits 1 while below cap.
  for unit in dockflow-capacity.service dockflow-capacity.timer; do
    tmp=$(mktemp)
    render_unit "$OPS_DIR/systemd/$unit" > "$tmp"
    assert_rendered "$tmp"
    if ! cmp -s "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit"; then
      cp "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit"
      "$DOCKFLOW_SYSTEMCTL_BIN" daemon-reload
    fi
    rm -f "$tmp"
  done
  "$DOCKFLOW_SYSTEMCTL_BIN" enable --now dockflow-capacity.timer >/dev/null 2>&1 || true
  # Runner worktree pinned to origin/dev (.dev/ops/branch-hygiene.sh
  # self-updates it); bootstrap once.
  RUNNER=$DOCKFLOW_BRANCH_HYGIENE_RUNNER
  if [ ! -e "$RUNNER/.git" ]; then
    git -C "$PROJECT" fetch --prune origin '+refs/heads/*:refs/remotes/origin/*' || true
    mkdir -p "$(dirname "$RUNNER")"
    git -C "$PROJECT" worktree add --detach "$RUNNER" origin/dev || true
  fi
  hygiene_changed=0
  for unit in dockflow-branch-hygiene.service dockflow-branch-hygiene.timer; do
    if [ -f "$RUNNER/.dev/ops/systemd/$unit" ]; then
      tmp=$(mktemp)
      render_unit "$RUNNER/.dev/ops/systemd/$unit" > "$tmp"
      assert_rendered "$tmp"
      if ! cmp -s "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit"; then
        cp "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit"
        hygiene_changed=1
      fi
      rm -f "$tmp"
    fi
  done
  if [ "$hygiene_changed" = 1 ]; then "$DOCKFLOW_SYSTEMCTL_BIN" daemon-reload; fi
  "$DOCKFLOW_SYSTEMCTL_BIN" enable --now dockflow-branch-hygiene.timer >/dev/null 2>&1 || true
}


# Origin only: scheme + host[:port], optional single trailing slash.
# A path/query/fragment/credential here breaks OAuth callbacks and
# cookie origin derivation downstream, so name it at setup time.
public_url_is_origin() {
  public_url_rest=${DOCKFLOW_PUBLIC_URL#http://}
  public_url_rest=${public_url_rest#https://}
  public_url_rest=${public_url_rest%/}
  case "$DOCKFLOW_PUBLIC_URL" in
    http://*|https://*) ;;
    *) return 1 ;;
  esac
  case "$public_url_rest" in
    ""|*/*|*\?*|*\#*|*@*|*" "*) return 1 ;;
  esac
  case "$public_url_rest" in
    *:*)
      public_url_port=${public_url_rest##*:}
      case "$public_url_port" in
        ""|*[!0-9]*) return 1 ;;
      esac ;;
  esac
}

# Production origin: https anywhere, plain http only for a loopback
# host (exact host, so http://localhost.example.com does not pass).
production_origin_ok() {
  case "$DOCKFLOW_PUBLIC_URL" in
    https://*|http://127.0.0.1|http://127.0.0.1:*|http://127.0.0.1/|http://localhost|http://localhost:*|http://localhost/) ;;
    *) return 1 ;;
  esac
  public_url_is_origin
}

# Fail closed before rendering or installing production units: auth
# cookies/callbacks bind to the public origin, and a production host
# without a valid one would silently derive a wrong origin. --check
# naming it is not enough if install/render proceed anyway.
assert_production_origin() {
  if [ "$DOCKFLOW_SERVING_MODE" != production ] || production_origin_ok; then
    return 0
  fi
  echo "missing: production serving requires DOCKFLOW_PUBLIC_URL=https://<origin> (http://127.0.0.1… only for a local-only host); refusing to $1" >&2
  return 1
}

# Setup check (anyone programme): name everything missing or invalid
# for this deployment instead of failing later inside a unit.
setup_check() {
  missing=0
  for pair in "DOCKFLOW_HOME:$DOCKFLOW_HOME" "DOCKFLOW_PROJECT_DIR:$PROJECT"; do
    name=${pair%%:*}; value=${pair#*:}
    if [ ! -d "$value" ]; then echo "missing: $name directory $value"; missing=1; fi
  done
  if [ "$DOCKFLOW_HOME" = "/root" ]; then
    echo "missing: DOCKFLOW_HOME must name the checkout owner, not /root (set it explicitly when running as root)"
    missing=1
  fi
  if [ ! -x "$DOCKFLOW_BUN_BIN" ]; then
    echo "missing: bun executable $DOCKFLOW_BUN_BIN (install bun or set DOCKFLOW_BUN_BIN)"
    missing=1
  fi
  if [ ! -f "$DOCKFLOW_ENV_FILE" ]; then
    echo "missing: env file $DOCKFLOW_ENV_FILE (copy .env.example and fill it in)"
    missing=1
  fi
  if [ -n "$DOCKFLOW_PUBLIC_URL" ] && ! public_url_is_origin; then
    echo "invalid: DOCKFLOW_PUBLIC_URL must be an http(s) origin (no path, query, fragment or credentials), got $DOCKFLOW_PUBLIC_URL"
    missing=1
  fi
  case "$DOCKFLOW_PITR_RETENTION_DAYS" in
    ''|*[!0-9]*)
      echo "invalid: DOCKFLOW_PITR_RETENTION_DAYS must be a positive integer"; missing=1 ;;
    *[!0]*) ;;
    *) echo "invalid: DOCKFLOW_PITR_RETENTION_DAYS must be a positive integer"; missing=1 ;;
  esac
  # Tunnel target port is rendered into the tunnel unit; an invalid
  # value would only fail inside ssh at runtime, so name it here.
  case "$DOCKFLOW_TUNNEL_LOCAL_PORT" in
    ''|*[!0-9]*)
      echo "invalid: DOCKFLOW_TUNNEL_LOCAL_PORT must be a port number 1-65535, got $DOCKFLOW_TUNNEL_LOCAL_PORT"; missing=1 ;;
    *)
      if [ "$DOCKFLOW_TUNNEL_LOCAL_PORT" -lt 1 ] || [ "$DOCKFLOW_TUNNEL_LOCAL_PORT" -gt 65535 ]; then
        echo "invalid: DOCKFLOW_TUNNEL_LOCAL_PORT must be a port number 1-65535, got $DOCKFLOW_TUNNEL_LOCAL_PORT"; missing=1
      fi ;;
  esac
  case "$DOCKFLOW_SERVING_MODE" in
    dev) ;;
    production)
      # Auth cookies/callbacks bind to the public origin; a production
      # host without one would silently derive a wrong origin. The
      # origin must reach the API port (it serves the client too),
      # not the dev client port.
      if ! production_origin_ok; then
        echo "missing: production serving requires DOCKFLOW_PUBLIC_URL=https://<origin> (http://127.0.0.1… only for a local-only host)"
        missing=1
      fi
      if [ "$DOCKFLOW_TUNNEL_LOCAL_PORT" = 5173 ]; then
        echo "note: tunnel local port is explicitly 5173 (dev client); production serves from the API port, unset DOCKFLOW_TUNNEL_LOCAL_PORT to forward to it"
      fi
      ;;
    *) echo "invalid: DOCKFLOW_SERVING_MODE must be dev or production, got $DOCKFLOW_SERVING_MODE"; missing=1 ;;
  esac
  if [ "$missing" -ne 0 ]; then
    echo "setup check FAILED: fix the items above, then re-run"
    return 1
  fi
  echo "setup check ok: home=$DOCKFLOW_HOME project=$PROJECT bun=$DOCKFLOW_BUN_BIN mode=$DOCKFLOW_SERVING_MODE origin=${DOCKFLOW_PUBLIC_URL:-derived}"
}

if [ "${1:-}" = "--check" ]; then
  setup_check
  exit $?
fi

if [ "${1:-}" = "--hygiene-only" ]; then
  install_branch_timers
  echo "branch sync/hygiene timers installed + enabled (stack untouched)"
  exit 0
fi

if [ "${1:-}" = "--render-only" ]; then
  case "$DOCKFLOW_SERVING_MODE" in
    dev|production) ;;
    *) echo "invalid: DOCKFLOW_SERVING_MODE must be dev or production, got $DOCKFLOW_SERVING_MODE" >&2; exit 1 ;;
  esac
  assert_production_origin render || exit 1
  out=${2:?usage: ensure-stack.sh --render-only DIR}
  mkdir -p "$out"
  for unit in $UNITS; do
    render_unit "$OPS_DIR/systemd/$unit.service" > "$out/$unit.service"
    assert_rendered "$out/$unit.service"
  done
  for unit in dockflow-branch-sync.service dockflow-branch-sync.timer \
    dockflow-branch-hygiene.service dockflow-branch-hygiene.timer \
    dockflow-capacity.service dockflow-capacity.timer; do
    render_unit "$OPS_DIR/systemd/$unit" > "$out/$unit"
    assert_rendered "$out/$unit"
  done
  for unit in dockflow-backup.service dockflow-backup.timer dockflow-pitr.service dockflow-pitr.timer dockflow-restore-drill.service dockflow-restore-drill.timer; do
    render_unit "$OPS_DIR/backup/$unit" > "$out/$unit"
    assert_rendered "$out/$unit"
  done
  echo "rendered units to $out (project=$PROJECT home=$DOCKFLOW_HOME mode=$DOCKFLOW_SERVING_MODE tunnel=$DOCKFLOW_TUNNEL_HOST)"
  exit 0
fi

case "$DOCKFLOW_SERVING_MODE" in
  dev|production) ;;
  *) echo "invalid: DOCKFLOW_SERVING_MODE must be dev or production, got $DOCKFLOW_SERVING_MODE" >&2; exit 1 ;;
esac
# Before the build and before any unit is touched, so a production
# install with no/invalid public origin leaves the stack as it was.
assert_production_origin install || exit 1

# Production serving (PLAN row 26): build the client before touching
# any unit, so a failed build leaves the running stack exactly as it
# was. The API server then serves dist/ same-origin
# (packages/server/src/serve-web-client.ts); there is no separate
# production client server and no Rsbuild preview in the stack.
if [ "$DOCKFLOW_SERVING_MODE" = production ]; then
  echo "production serving: building client (bun run build)"
  (cd "$PROJECT" && "$DOCKFLOW_BUN_BIN" run build)
  if [ ! -f "$PROJECT/dist/index.html" ]; then
    echo "production build produced no dist/index.html; stack untouched" >&2
    exit 1
  fi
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
  assert_rendered "$tmp"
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
if [ "$DOCKFLOW_SERVING_MODE" = production ]; then
  # Stop a dev client left over from a dev-mode install so 5173 does
  # not keep serving HMR beside the production API, and restart the
  # API so the rebuilt dist/ and current server code are what serve
  # even when no unit file changed.
  "$DOCKFLOW_SYSTEMCTL_BIN" disable --now dockflow-dev.service >/dev/null 2>&1 || true
  "$DOCKFLOW_SYSTEMCTL_BIN" restart dockflow-api.service
fi

# Local=remote enforcement + automatic branch hygiene timers;
# see install_branch_timers above.
install_branch_timers

# Daily PostgreSQL backup (TODO row 65, #341): render/install the
# backup service+timer from .dev/ops/backup/ like the sync/hygiene timers,
# create the destination, and enable the timer. The service pins
# DOCKFLOW_BACKUP_DIR from defaults.sh and takes DATABASE_URL from the
# project .env; .dev/scripts/backup.ts still refuses a missing source.
mkdir -p "$DOCKFLOW_BACKUP_DIR" "$DOCKFLOW_PITR_DIR/wal"
backup_changed=0
for unit in dockflow-backup.service dockflow-backup.timer dockflow-pitr.service dockflow-pitr.timer dockflow-restore-drill.service dockflow-restore-drill.timer; do
  tmp=$(mktemp)
  render_unit "$OPS_DIR/backup/$unit" > "$tmp"
  assert_rendered "$tmp"
  if ! cmp -s "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit"; then
    cp "$tmp" "$DOCKFLOW_SYSTEMD_DIR/$unit"
    backup_changed=1
  fi
  rm -f "$tmp"
done
if [ "$backup_changed" = 1 ]; then "$DOCKFLOW_SYSTEMCTL_BIN" daemon-reload; fi
# Production data safety: a backup/PITR timer that failed to enable
# must fail this script loudly, never report a healthy stack with
# backups silently off.
"$DOCKFLOW_SYSTEMCTL_BIN" enable --now dockflow-backup.timer dockflow-pitr.timer dockflow-restore-drill.timer
for timer in dockflow-backup.timer dockflow-pitr.timer dockflow-restore-drill.timer; do
  if ! "$DOCKFLOW_SYSTEMCTL_BIN" is-enabled "$timer" >/dev/null 2>&1; then
    echo "invalid: $timer is not enabled; backups would not run" >&2
    exit 1
  fi
done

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

# Music acquisition tools (TODO row 64): yt-dlp standalone binary at
# $YT_DLP_BIN (the path packages/server/src/music/yt-dlp-path.ts resolves) and
# aria2 .debs extracted under $TOOLS/aria2 with a wrapper at $ARIA2_BIN
# (packages/server/src/music/aria2-path.ts prefers it over a PATH aria2c).
# Fail-soft like typst/pandoc/ngspice: the stack runs without them.
if [ ! -x "$YT_DLP_BIN" ]; then
  mkdir -p "$(dirname "$YT_DLP_BIN")"
  if curl -fsSL "https://github.com/yt-dlp/yt-dlp/releases/latest/download/$DOCKFLOW_YT_DLP_ASSET" \
      -o "$YT_DLP_BIN.tmp"; then
    chmod +x "$YT_DLP_BIN.tmp" && mv "$YT_DLP_BIN.tmp" "$YT_DLP_BIN"
  else
    rm -f "$YT_DLP_BIN.tmp"
    echo "yt-dlp download failed (music/video acquisition unavailable)"
  fi
fi
if [ ! -x "$ARIA2_BIN" ] && ! command -v aria2c >/dev/null 2>&1; then
  aria2_tmp=$(mktemp -d)
  if (cd "$aria2_tmp" && apt-get download aria2 libaria2-0 >/dev/null 2>&1); then
    mkdir -p "$TOOLS/aria2"
    for deb in "$aria2_tmp"/*.deb; do dpkg-deb -x "$deb" "$TOOLS/aria2"; done
    # Extracted aria2c needs its libaria2 from the same tree.
    cat > "$ARIA2_BIN" <<'WRAPPER'
#!/bin/sh
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
LD_LIBRARY_PATH="$here/usr/lib/x86_64-linux-gnu:$here/usr/lib/aarch64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" \
  exec "$here/usr/bin/aria2c" "$@"
WRAPPER
    chmod +x "$ARIA2_BIN"
  else
    echo "aria2 download failed (magnet acquisition unavailable)"
  fi
  rm -rf "$aria2_tmp"
fi

# CAD kernel venv (TODO row 64): packages/server/src/cad/kernel.py runs in
# $DOCKFLOW_CAD_VENV_DIR (packages/server/src/cad-kernel.ts). Rebuild only when
# the interpreter is missing or OCP no longer imports (VM replacement,
# python upgrade); the pip install is large, so this is the one
# ensure-stack step that can take minutes — and only when broken.
if [ "${DOCKFLOW_SKIP_CAD_VENV:-}" != 1 ] && \
   ! "$DOCKFLOW_CAD_VENV_DIR/bin/python" -c 'import OCP' >/dev/null 2>&1; then
  if command -v "$DOCKFLOW_PYTHON_BIN" >/dev/null 2>&1; then
    echo "rebuilding CAD kernel venv at $DOCKFLOW_CAD_VENV_DIR"
    "$DOCKFLOW_PYTHON_BIN" -m venv "$DOCKFLOW_CAD_VENV_DIR" && \
      "$DOCKFLOW_CAD_VENV_DIR/bin/pip" install --quiet "$DOCKFLOW_CAD_OCP_PACKAGE" || \
      echo "CAD venv rebuild failed (CAD recompute unavailable)"
  else
    echo "$DOCKFLOW_PYTHON_BIN not found: CAD kernel venv not rebuilt"
  fi
fi

# GitHub device-flow login spawns the GitHub CLI (GH_BIN) from the API
# server. It is a system package, not installed here; warn only, the
# rest of the stack works without it.
command -v gh >/dev/null 2>&1 || [ -x "$GH_BIN" ] || \
  echo "gh (GitHub CLI) not found: Connect GitHub device flow unavailable (set GH_BIN)"

# shellcheck disable=SC2086
"$DOCKFLOW_SYSTEMCTL_BIN" is-active $UNITS
