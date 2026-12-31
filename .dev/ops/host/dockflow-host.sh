#!/bin/sh
# Dockflow host supervisor/updater for macOS/Linux.
# Usage: .dev/ops/host/dockflow-host.sh <install|start|stop|restart|status|update|supervise|autostart|no-autostart> [branch]
#        .dev/ops/host/dockflow-host.sh seed-e2e --apply [--confirm-live-host]
# seed-e2e: explicit operator seeding only (never automatic); flags forward
#   to .dev/scripts/ci-seed-e2e.ts, whose guard refuses anything else.
# install: deps + .env (generated secrets stay local) + db schema. Does not start.
# autostart: macOS LaunchAgent (written + loaded only on explicit autostart) /
#            Linux systemd user units. Update loop: ff-only branch every 5 min.
set -u
# Fail closed on the command before creating log dirs or touching the
# stack: an unknown command must never fall through to status.
usage() {
  echo "usage: dockflow-host.sh <install|start|stop|restart|status|update|supervise|autostart|no-autostart> [branch] | seed-e2e --apply [--confirm-live-host]" >&2
}
case ${1-status} in
  install|start|stop|restart|status|update|supervise|autostart|no-autostart)
    if [ $# -gt 2 ]; then
      echo "unknown arguments: $*" >&2; usage; exit 2
    fi ;;
  seed-e2e) ;;
  *) echo "unknown command: $1" >&2; usage; exit 2 ;;
esac
if [ "${1:-}" != seed-e2e ] && [ $# -eq 2 ] && [ -z "$2" ]; then
  echo "empty branch argument" >&2; usage; exit 2
fi
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../../.." && pwd)
cd "$ROOT"
BRANCH=${2:-dev}
LOGDIR="$ROOT/data/host-logs"; mkdir -p "$LOGDIR"
BUN=$(command -v bun || echo "$HOME/.bun/bin/bun")
log() { echo "$(date -Iseconds 2>/dev/null || date) $*" | tee -a "$LOGDIR/host.log"; }
ensure_env() {
  [ -f .env ] && return
  secret=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
  cat > .env <<EOF
DATABASE_URL=postgres://dockflow:dockflow@127.0.0.1:5432/dockflow
API_PORT=3001
BETTER_AUTH_SECRET=$secret
BETTER_AUTH_URL=http://127.0.0.1:5173
BETTER_AUTH_TRUSTED_ORIGINS=http://127.0.0.1:5173
EOF
  log "generated .env"
}
ensure_tools() {
  # Image/CAD decoder binaries: distro packages provide them on
  # macOS/Linux; verify + name the missing package, fail-soft like
  # the Windows scaffold (decoders report plainly in-product).
  for tool in heif-convert ffmpeg dcraw_emu dwg2dxf; do command -v "$tool" >/dev/null 2>&1 || { "$BUN" run .dev/scripts/provision-tools.ts --check || log "provision-tools: decoder tools missing (see above)"; return; }; done
}
start_one() { # name args...
  name=$1; shift
  if [ -f "$LOGDIR/$name.pid" ] && kill -0 "$(cat "$LOGDIR/$name.pid")" 2>/dev/null; then return; fi
  nohup "$BUN" "$@" >"$LOGDIR/$name.out.log" 2>"$LOGDIR/$name.err.log" &
  echo $! > "$LOGDIR/$name.pid"; log "started $name pid $!"
}
stop_one() { # kill children first: bun run dev spawns rsbuild/node holding 5173
  if [ -f "$LOGDIR/$1.pid" ]; then pid=$(cat "$LOGDIR/$1.pid"); pkill -TERM -P "$pid" 2>/dev/null; kill "$pid" 2>/dev/null; fi
  rm -f "$LOGDIR/$1.pid"
}
clear_bundler_cache() { rm -rf "$ROOT/node_modules/.cache/rspack"; }
start_stack() { ensure_env; ensure_tools; start_one db run .dev/scripts/db-embedded.ts; sleep 5; start_one api run packages/server/src/index.ts; start_one dev run dev; }
stop_stack() { stop_one dev; stop_one api; stop_one db; }
case "${1:-status}" in
  install) ensure_env; ensure_tools; "$BUN" install; start_one db run .dev/scripts/db-embedded.ts; sleep 8; "$BUN" run db:push; stop_one db; log "install done (not running)" ;;
  start) start_stack ;;
  stop) stop_stack ;;
  restart) stop_stack; clear_bundler_cache; sleep 2; start_stack ;;
  # health-check.ts requires 2xx + ok:true + database connected and a
  # parseable client entry bundle, so a
  # rolled-back server (200/ok:true, database unreachable) restarts too;
  # the current server's 503/ok:false fails the same probe.
  # Three consecutive failures before restarting: a fresh dev compile
  # outlasts one 20s probe and must not restart-loop.
  supervise) failures=0; while :; do start_stack; sleep 20
    if health=$("$BUN" run .dev/scripts/health-check.ts http://127.0.0.1:5173/api/health); then failures=0
    else failures=$((failures+1)); log "health failed ($failures/3): $health"
      if [ "$failures" -ge 3 ]; then log restarting; stop_stack; clear_bundler_cache; sleep 5; failures=0; fi
    fi; done ;;
  update)
    # Restart only what changed (.dev/scripts/classify-update.ts): client-only
    # merges ff under the running Rsbuild dev server and apply via HMR —
    # page/session untouched. API restart only server/db/deps, batched
    # max 1/10min; db:push only schema.
    before=$(git rev-parse HEAD); git fetch origin "$BRANCH"; after=$(git rev-parse "origin/$BRANCH")
    if [ "$before" = "$after" ]; then log "already at latest"; else
      class=$(git diff --name-only "$before..$after" | "$BUN" run .dev/scripts/classify-update.ts)
      stamp="$LOGDIR/last-api-restart"
      case "$class" in *'"apiRestart":true'*)
        if [ -f "$stamp" ] && [ $(( $(date +%s) - $(date -r "$stamp" +%s 2>/dev/null || stat -f %m "$stamp") )) -lt 600 ]; then log "update pending (api restart batched)"; exit 0; fi ;;
      esac
      git checkout "$BRANCH"; git merge --ff-only "origin/$BRANCH"; log "updated $before -> $after $class"
      case "$class" in *'"install":true'*) "$BUN" install ;; esac
      case "$class" in *'"dbPush":true'*) start_one db run .dev/scripts/db-embedded.ts; sleep 5; "$BUN" run db:push ;; esac
      case "$class" in *'"devRestart":true'*) stop_one dev ;; esac
      case "$class" in *'"apiRestart":true'*) stop_one api; touch "$stamp" ;; esac
      start_stack
    fi ;;
  autostart)
    if [ "$(uname)" = Darwin ]; then
      plist="$HOME/Library/LaunchAgents/com.dockflow.host.plist"
      cat > "$plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>com.dockflow.host</string>
<key>ProgramArguments</key><array><string>/bin/sh</string><string>$ROOT/.dev/ops/host/dockflow-host.sh</string><string>supervise</string></array>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>StandardOutPath</key><string>$LOGDIR/launchd.out.log</string>
<key>StandardErrorPath</key><string>$LOGDIR/launchd.err.log</string>
</dict></plist>
EOF
      launchctl unload "$plist" 2>/dev/null; launchctl load "$plist"; log "LaunchAgent loaded: $plist"
    else
      mkdir -p "$HOME/.config/systemd/user"
      cat > "$HOME/.config/systemd/user/dockflow-host.service" <<EOF
[Unit]
Description=Dockflow host
[Service]
ExecStart=/bin/sh $ROOT/.dev/ops/host/dockflow-host.sh supervise
Restart=always
[Install]
WantedBy=default.target
EOF
      systemctl --user daemon-reload; systemctl --user enable --now dockflow-host.service; log "systemd user unit enabled"
    fi ;;
  no-autostart)
    if [ "$(uname)" = Darwin ]; then launchctl unload "$HOME/Library/LaunchAgents/com.dockflow.host.plist" 2>/dev/null; else systemctl --user disable --now dockflow-host.service; fi ;;
  seed-e2e) shift; exec "$BUN" run .dev/scripts/ci-seed-e2e.ts "$@" ;;
  status) git status -sb; git log --oneline -1; "$BUN" run .dev/scripts/health-check.ts http://127.0.0.1:5173/api/health; echo ;;
  *) echo "unknown command: $1" >&2; usage; exit 2 ;;
esac
