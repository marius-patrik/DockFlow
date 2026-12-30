# shellcheck shell=sh
# Shared ops configuration: every host/user/path/port/origin the systemd
# units, tunnel and stack installer need, as environment variables whose
# defaults derive from the deployment itself (HOME, PATH tool discovery,
# direct outbound) — no operator, machine or origin is baked in. Sourced
# by .dev/ops/tunnel.sh and
# .dev/ops/ensure-stack.sh (which renders .dev/ops/systemd/*.service templates).
# Override any variable in the environment before running those scripts;
# see .dev/ops/README.md for the full table. Defaults preserve today's stack.

# Home of the user that owns the checkout/tools. systemd services run as
# root with HOME=/root, so units pin HOME to this instead.
DOCKFLOW_HOME=${DOCKFLOW_HOME:-${HOME:-}}
if [ -z "$DOCKFLOW_HOME" ]; then
  echo "defaults.sh: set DOCKFLOW_HOME (or HOME) to the checkout owner's home" >&2
  DOCKFLOW_HOME=/nonexistent
fi
# Checkout root. ensure-stack.sh defaults this to the repo containing it;
# set it explicitly when rendering units for a checkout elsewhere.
# DOCKFLOW_PROJECT_DIR=
# Downloaded tool binaries (typst/pandoc/ngspice/…).
DOCKFLOW_TOOLS_DIR=${DOCKFLOW_TOOLS_DIR:-$DOCKFLOW_HOME/workspace/tools}
if [ -z "${DOCKFLOW_BUN_BIN:-}" ]; then
  DOCKFLOW_BUN_BIN=$(command -v bun || printf '%s' "$DOCKFLOW_HOME/.bun/bin/bun")
fi
# PATH for systemd units (bun dir first, /usr/sbin for useradd).
if [ -z "${DOCKFLOW_PATH:-}" ]; then
  DOCKFLOW_PATH="$(dirname -- "$DOCKFLOW_BUN_BIN"):/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
fi
DOCKFLOW_SYSTEMD_DIR=${DOCKFLOW_SYSTEMD_DIR:-/etc/systemd/system}
DOCKFLOW_SYSTEMCTL_BIN=${DOCKFLOW_SYSTEMCTL_BIN:-systemctl}
# Dedicated worktree (pinned to origin/dev) the branch-hygiene timer
# runs from; ensure-stack.sh bootstraps it if missing.
DOCKFLOW_BRANCH_HYGIENE_RUNNER=${DOCKFLOW_BRANCH_HYGIENE_RUNNER:-$DOCKFLOW_HOME/workspace/projects/dockflow-wt/branch-hygiene-runner}
# Daily PostgreSQL backup destination (dockflow-backup.timer, #341).
# Rendered into the backup unit; ensure-stack creates the directory.
DOCKFLOW_BACKUP_DIR=${DOCKFLOW_BACKUP_DIR:-$DOCKFLOW_HOME/workspace/backups/dockflow}
# Env file the LiteLLM unit loads (default: $DOCKFLOW_PROJECT_DIR/.env,
# filled in by ensure-stack.sh once the project dir is known).
# DOCKFLOW_ENV_FILE=

# Outbound egress proxy for systemd services (they inherit no proxy env).
# Set DOCKFLOW_EGRESS_PROXY= (empty) on hosts with direct outbound access.
# Default is direct outbound; hosts behind an egress proxy set this.
# Deliberately NOT inherited from HTTPS_PROXY: interactive shells may
# carry a credentialed proxy URL, and rendered units persist on disk.
DOCKFLOW_EGRESS_PROXY=${DOCKFLOW_EGRESS_PROXY-}
DOCKFLOW_NO_PROXY=${DOCKFLOW_NO_PROXY:-127.0.0.1,localhost,::1}
# LiteLLM/httpx crashes on bracketed IPv6 NO_PROXY entries; keep minimal.
DOCKFLOW_LITELLM_NO_PROXY=${DOCKFLOW_LITELLM_NO_PROXY:-127.0.0.1,localhost}

# Document/PCB tool binaries + versions ensure-stack.sh installs.
DOCKFLOW_TYPST_VERSION=${DOCKFLOW_TYPST_VERSION:-0.15.1}
DOCKFLOW_TYPST_TARGET=${DOCKFLOW_TYPST_TARGET:-x86_64-unknown-linux-musl}
DOCKFLOW_PANDOC_VERSION=${DOCKFLOW_PANDOC_VERSION:-3.8.2.1}
DOCKFLOW_PANDOC_ARCH=${DOCKFLOW_PANDOC_ARCH:-linux-amd64}
PANDOC_BIN=${PANDOC_BIN:-$DOCKFLOW_TOOLS_DIR/pandoc-$DOCKFLOW_PANDOC_VERSION/bin/pandoc}
TYPST_BIN=${TYPST_BIN:-$DOCKFLOW_TOOLS_DIR/typst-$DOCKFLOW_TYPST_TARGET/typst}
DOCKFLOW_NGSPICE_BIN=${DOCKFLOW_NGSPICE_BIN:-$DOCKFLOW_TOOLS_DIR/ngspice/usr/bin/ngspice}
if [ -z "${GH_BIN:-}" ]; then
  GH_BIN=$(command -v gh || printf '%s' /usr/bin/gh)
fi
# Music acquisition tools ensure-stack.sh reinstalls after a VM
# replacement (TODO row 64): yt-dlp standalone release binary, aria2
# Ubuntu .debs extracted with an LD_LIBRARY_PATH wrapper.
YT_DLP_BIN=${YT_DLP_BIN:-$DOCKFLOW_TOOLS_DIR/music/yt-dlp}
DOCKFLOW_YT_DLP_ASSET=${DOCKFLOW_YT_DLP_ASSET:-yt-dlp_linux}
ARIA2_BIN=${ARIA2_BIN:-$DOCKFLOW_TOOLS_DIR/aria2/aria2c}
# CAD kernel venv (OCP/OpenCascade) ensure-stack.sh rebuilds when
# missing or import-broken; DOCKFLOW_SKIP_CAD_VENV=1 opts out (the
# pip install is large and only needed for CAD recompute).
DOCKFLOW_CAD_VENV_DIR=${DOCKFLOW_CAD_VENV_DIR:-$DOCKFLOW_TOOLS_DIR/cad-venv}
DOCKFLOW_CAD_OCP_PACKAGE=${DOCKFLOW_CAD_OCP_PACKAGE:-cadquery-ocp==8.0.1.2.0}
DOCKFLOW_PYTHON_BIN=${DOCKFLOW_PYTHON_BIN:-python3}

# Reverse SSH tunnel (.dev/ops/tunnel.sh): remote host's
# $DOCKFLOW_TUNNEL_REMOTE_BIND:$DOCKFLOW_TUNNEL_REMOTE_PORT forwards to
# this host's $DOCKFLOW_TUNNEL_LOCAL_BIND:$DOCKFLOW_TUNNEL_LOCAL_PORT
# (the Rsbuild dev server). Host is an ssh_config alias or user@host.
DOCKFLOW_TUNNEL_HOST=${DOCKFLOW_TUNNEL_HOST:-dockflow-host}
DOCKFLOW_SSH_BIN=${DOCKFLOW_SSH_BIN:-ssh}
DOCKFLOW_SSH_CONFIG=${DOCKFLOW_SSH_CONFIG:-$DOCKFLOW_HOME/.ssh/config}
DOCKFLOW_TUNNEL_REMOTE_BIND=${DOCKFLOW_TUNNEL_REMOTE_BIND:-127.0.0.1}
DOCKFLOW_TUNNEL_REMOTE_PORT=${DOCKFLOW_TUNNEL_REMOTE_PORT:-5173}
DOCKFLOW_TUNNEL_LOCAL_BIND=${DOCKFLOW_TUNNEL_LOCAL_BIND:-127.0.0.1}
# Local port default depends on the serving mode (dev client 5173 vs
# production API port), so it is derived at the end of this file;
# empty here means "not set explicitly".
DOCKFLOW_TUNNEL_LOCAL_PORT=${DOCKFLOW_TUNNEL_LOCAL_PORT-}
DOCKFLOW_TUNNEL_RETRY_SEC=${DOCKFLOW_TUNNEL_RETRY_SEC:-10}
DOCKFLOW_TUNNEL_ALIVE_INTERVAL=${DOCKFLOW_TUNNEL_ALIVE_INTERVAL:-15}
DOCKFLOW_TUNNEL_ALIVE_COUNT=${DOCKFLOW_TUNNEL_ALIVE_COUNT:-2}
DOCKFLOW_TUNNEL_CONNECT_TIMEOUT=${DOCKFLOW_TUNNEL_CONNECT_TIMEOUT:-10}

# LiteLLM gateway unit. Bin defaults to $DOCKFLOW_PROJECT_DIR/.venv-litellm/bin/litellm
# (filled in by ensure-stack.sh). Keep LITELLM_BASE_URL in .env in sync
# with host/port if you change them.
DOCKFLOW_LITELLM_HOST=${DOCKFLOW_LITELLM_HOST:-127.0.0.1}
DOCKFLOW_LITELLM_PORT=${DOCKFLOW_LITELLM_PORT:-4000}
# DOCKFLOW_LITELLM_BIN=

# Public origin users' browsers use (rendered into the api unit as
# PUBLIC_URL; empty = server derives it from HOST/PORT). Set this to
# the real origin for any LAN/tailnet/reverse-proxy deployment, e.g.
# DOCKFLOW_PUBLIC_URL=https://dockflow.example.ts.net:8443
DOCKFLOW_PUBLIC_URL=${DOCKFLOW_PUBLIC_URL:-${PUBLIC_URL:-}}
# PITR (WAL archiving, .dev/ops/backup.md): base backups + WAL archive.
DOCKFLOW_PITR_DIR=${DOCKFLOW_PITR_DIR:-$DOCKFLOW_HOME/workspace/backups/dockflow-pitr}
DOCKFLOW_PITR_RETENTION_DAYS=${DOCKFLOW_PITR_RETENTION_DAYS:-14}

# Serving mode (PLAN row 26): dev (default) runs the Rsbuild dev
# server with HMR on 5173, which is how the auto-updating live host
# serves today; production builds the client once in ensure-stack.sh
# and the API server serves dist/ same-origin (serve-web-client.ts)
# under NODE_ENV=production, with no dev client unit in the stack.
# Any other value is refused by ensure-stack.sh (--check,
# --render-only and install all fail closed); the derivation below
# only picks the dev shape so sourcing defaults never breaks
# unrelated tooling (tunnel.sh) before that validation runs.
DOCKFLOW_SERVING_MODE=${DOCKFLOW_SERVING_MODE:-dev}
case "$DOCKFLOW_SERVING_MODE" in
  production) DOCKFLOW_NODE_ENV=production ;;
  *) DOCKFLOW_NODE_ENV=development ;;
esac

# Tunnel local target: dev forwards to the Rsbuild dev server (5173);
# production has no dev client, so an unset local port forwards to the
# API port instead of a dead 5173. DOCKFLOW_API_PORT mirrors a custom
# PORT/API_PORT in .env (server default 3001,
# packages/server/src/resolve-server-config.ts). An explicitly set
# DOCKFLOW_TUNNEL_LOCAL_PORT always wins.
DOCKFLOW_API_PORT=${DOCKFLOW_API_PORT:-3001}
if [ -z "$DOCKFLOW_TUNNEL_LOCAL_PORT" ]; then
  case "$DOCKFLOW_SERVING_MODE" in
    production) DOCKFLOW_TUNNEL_LOCAL_PORT=$DOCKFLOW_API_PORT ;;
    *) DOCKFLOW_TUNNEL_LOCAL_PORT=5173 ;;
  esac
fi
