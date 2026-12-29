#!/bin/sh
# Reverse SSH tunnel: remote host's 127.0.0.1:5173 -> this host's
# Dockflow dev server, so the client machine reaches Dockflow at its
# own localhost. Loops forever so remote sleep/wake and network drops
# heal themselves: ssh exits within ~30s of the remote sleeping
# (ServerAlive), then we retry until it is reachable again.
# Host/ports/ssh config are env vars with current defaults — see
# .dev/ops/defaults.sh and .dev/ops/README.md.
# In-process only: keep an already-exported HTTPS_PROXY (may be
# credentialed; never rendered into a unit) unless explicitly set.
if [ -z "${DOCKFLOW_EGRESS_PROXY+x}" ] && [ -n "${HTTPS_PROXY:-}" ]; then
  DOCKFLOW_EGRESS_PROXY=$HTTPS_PROXY
fi
OPS_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
# shellcheck source=.dev/ops/defaults.sh
. "$OPS_DIR/defaults.sh"

if [ -n "$DOCKFLOW_EGRESS_PROXY" ]; then
  HTTPS_PROXY=$DOCKFLOW_EGRESS_PROXY
  export HTTPS_PROXY
fi
while true; do
  "$DOCKFLOW_SSH_BIN" -F "$DOCKFLOW_SSH_CONFIG" -N \
    -o ExitOnForwardFailure=yes \
    -o ServerAliveInterval="$DOCKFLOW_TUNNEL_ALIVE_INTERVAL" \
    -o ServerAliveCountMax="$DOCKFLOW_TUNNEL_ALIVE_COUNT" \
    -o ConnectTimeout="$DOCKFLOW_TUNNEL_CONNECT_TIMEOUT" \
    -o TCPKeepAlive=yes \
    -R "$DOCKFLOW_TUNNEL_REMOTE_BIND:$DOCKFLOW_TUNNEL_REMOTE_PORT:$DOCKFLOW_TUNNEL_LOCAL_BIND:$DOCKFLOW_TUNNEL_LOCAL_PORT" \
    "$DOCKFLOW_TUNNEL_HOST"
  echo "tunnel exited ($?), retrying in ${DOCKFLOW_TUNNEL_RETRY_SEC}s"
  sleep "$DOCKFLOW_TUNNEL_RETRY_SEC"
done
