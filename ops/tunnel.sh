#!/bin/sh
# Reverse SSH tunnel: Patrik's Mac 127.0.0.1:5173 -> this VM's Dockflow dev server.
# Loops forever so Mac sleep/wake and network drops heal themselves:
# ssh exits within ~30s of the Mac sleeping (ServerAlive), then we retry
# every 10s until the Mac is reachable again. No manual restart needed.
export HTTPS_PROXY="${HTTPS_PROXY:-http://hatch-egress-proxy:3128}"
while true; do
  ssh -F /home/hatch/.ssh/config -N \
    -o ExitOnForwardFailure=yes \
    -o ServerAliveInterval=15 \
    -o ServerAliveCountMax=2 \
    -o ConnectTimeout=10 \
    -o TCPKeepAlive=yes \
    -R 127.0.0.1:5173:127.0.0.1:5173 patrik-mac
  echo "tunnel exited ($?), retrying in 10s"
  sleep 10
done
