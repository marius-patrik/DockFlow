#!/bin/bash
# Install DockFlow CI autoscaler (ephemeral runners) on Annie VM.
# Re-run after VM replacement: /etc/systemd/system does not persist,
# this script + autoscaler.py live in ~/workspace (persistent).
# Proxy env is taken from the current shell env (egress proxy rotates
# per boot) and written to a root-only EnvironmentFile; never printed.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE=/etc/dockflow-ci-autoscaler.env
UNIT=/etc/systemd/system/dockflow-ci-autoscaler.service

python3 - "$ENV_FILE" <<'PY'
import os, sys
from urllib.parse import urlsplit, urlunsplit
keys = ["http_proxy","https_proxy","all_proxy","no_proxy",
        "HTTP_PROXY","HTTPS_PROXY","ALL_PROXY","NO_PROXY","NODE_USE_ENV_PROXY"]
def strip_auth(v):
    # Egress proxy credentials in shell env rotate per exec invocation and
    # fail with Proxy Authentication Required from systemd. The fixed
    # runner's .env used the unauthenticated host:port form, which works.
    try:
        p = urlsplit(v)
        if p.hostname:
            netloc = p.hostname + (f":{p.port}" if p.port else "")
            return urlunsplit((p.scheme, netloc, p.path, "", ""))
    except Exception:
        pass
    return v
lines = [f"{k}={strip_auth(os.environ[k]) if 'proxy' in k.lower() and 'no_' not in k.lower() else os.environ[k]}"
         for k in keys if os.environ.get(k)]
if not any(k.lower() == "https_proxy" for k in os.environ if os.environ.get(k)):
    sys.exit("no https_proxy in env; refusing to install autoscaler without egress proxy")
with open(sys.argv[1], "w") as f:
    f.write("\n".join(lines) + "\n")
os.chmod(sys.argv[1], 0o600)
print(f"wrote {sys.argv[1]} ({len(lines)} vars, mode 600)")
PY

cat > "$UNIT" <<EOF
[Unit]
Description=Dockflow CI autoscaler (ephemeral runners, scale to zero)
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/usr/bin/python3 $DIR/autoscaler.py
Restart=always
RestartSec=10
LimitNOFILE=8192
# Restarting the autoscaler must not kill busy ephemeral runners
# (systemd default cgroup kill took 2 busy VM runners 2027-01-01);
# orphans finish their one job and exit, dirs swept by age.
KillMode=process
Environment=HOME=/home/hatch
Environment=PATH=/opt/hatch/bin:/opt/hatch-image/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
Environment=DOCKFLOW_AUTOSCALER_HOST=annie-vm
Environment=DOCKFLOW_AUTOSCALER_HOST_CLASS=linux-vm
Environment=DOCKFLOW_RUNNER_TEMPLATE=/home/hatch/actions-runner-dockflow
Environment=DOCKFLOW_AUTOSCALER_POLL=$(python3 -c "import json;print(json.load(open('$DIR/config.json'))['hosts']['linux-vm']['pollSeconds'])")
Environment=RUNNER_ALLOW_RUNASROOT=1
EnvironmentFile=$ENV_FILE

[Install]
WantedBy=default.target
EOF

# Fixed runner stays stopped: no fixed service, autoscaler only.
systemctl disable --now actions.runner.marius-patrik-DockFlow.annie-vm-dockflow.service 2>/dev/null || true
systemctl daemon-reload
systemctl enable dockflow-ci-autoscaler.service
systemctl restart dockflow-ci-autoscaler.service
systemctl --no-pager --full status dockflow-ci-autoscaler.service | head -n 20
