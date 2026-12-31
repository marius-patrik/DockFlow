#!/usr/bin/env python3
"""Autoscaling ephemeral GitHub Actions runners. No fixed runner count:
poll queued jobs for the dockflow-ci label, spawn one ephemeral runner
(one job, auto-deregister) per queued job up to machine capacity, kill
idle ephemerals after timeout. Idle machine runs zero runners.
Env: DOCKFLOW_AUTOSCALER_CAPACITY (default cpu count),
DOCKFLOW_RUNNER_TEMPLATE (dir with runner binaries),
DOCKFLOW_AUTOSCALER_HOST (name prefix), GH_TOKEN or gh CLI auth."""
import json, os, shutil, socket, subprocess, sys, time, uuid

import pathlib
_cfg = {}
try:
    _cfg = json.loads((pathlib.Path(__file__).parent / "config.json").read_text())
except Exception:
    pass
REPO = _cfg.get("repo", "marius-patrik/DockFlow")
LABEL = _cfg.get("label", "dockflow-ci")
CAPACITY = int(os.environ.get("DOCKFLOW_AUTOSCALER_CAPACITY", os.cpu_count() or 2))
TEMPLATE = os.environ.get("DOCKFLOW_RUNNER_TEMPLATE", os.path.expanduser("~/workspace/actions-runner"))
HOST = os.environ.get("DOCKFLOW_AUTOSCALER_HOST", socket.gethostname().split(".")[0])
POLL = int(os.environ.get("DOCKFLOW_AUTOSCALER_POLL", "10"))
IDLE_TIMEOUT = int(os.environ.get("DOCKFLOW_AUTOSCALER_IDLE", "180"))
WINDOWS = os.name == "nt"
os.environ.setdefault("RUNNER_ALLOW_RUNASROOT", "1")
children = {}  # name -> (proc, spawned_at, dir)

def gh(*args):
    r = subprocess.run(["gh", "api", *args], capture_output=True, text=True, timeout=30)
    return json.loads(r.stdout) if r.returncode == 0 and r.stdout.strip() else None

def queued_jobs():
    # Parallel per-run job fetch: serial polling misses the queued window
    # when API latency is high.
    from concurrent.futures import ThreadPoolExecutor
    runs = gh(f"repos/{REPO}/actions/workflows/ci.yml/runs?per_page=10") or {}
    active = [r for r in runs.get("workflow_runs", []) if r["status"] in ("queued", "in_progress")]
    def count(run):
        jobs = gh(f"repos/{REPO}/actions/runs/{run['id']}/jobs?per_page=100") or {}
        return sum(1 for j in jobs.get("jobs", []) if j["status"] == "queued" and LABEL in j.get("labels", []))
    if not active:
        return 0
    with ThreadPoolExecutor(max_workers=len(active)) as ex:
        return sum(ex.map(count, active))

def idle_runners():
    data = gh(f"repos/{REPO}/actions/runners?per_page=100") or {}
    return sum(1 for r in data.get("runners", []) if r["status"] == "online" and not r["busy"]
               and LABEL in [l["name"] for l in r["labels"]])

def spawn():
    name = f"{HOST}-eph-{uuid.uuid4().hex[:8]}"
    token = (gh("-X", "POST", f"repos/{REPO}/actions/runners/registration-token") or {}).get("token")
    if not token:
        print("no registration token", flush=True); return
    dest = os.path.join(os.path.dirname(TEMPLATE.rstrip("/\\")), "runner-instances", name)
    shutil.copytree(TEMPLATE, dest, ignore=shutil.ignore_patterns(
        "_work", "_diag", ".credentials*", ".runner", ".env", "runner-instances"))
    for f in os.listdir(dest):
        if f.startswith((".runner", ".credentials")): os.remove(os.path.join(dest, f))
    cfg = os.path.join(dest, "config.cmd") if WINDOWS else "./config.sh"
    r = subprocess.run([cfg, "--unattended", "--ephemeral", "--url", f"https://github.com/{REPO}",
                        "--token", token, "--name", name, "--labels", LABEL, "--replace"],
                       cwd=dest, capture_output=True, text=True, timeout=120)
    if r.returncode != 0:
        print(f"config failed {name}: {r.stdout[-300:]} {r.stderr[-300:]}", flush=True)
        shutil.rmtree(dest, ignore_errors=True); return
    run = os.path.join(dest, "run.cmd") if WINDOWS else "./run.sh"
    proc = subprocess.Popen([run], cwd=dest, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    children[name] = (proc, time.time(), dest)
    print(f"spawned {name} pid={proc.pid} running={len(children)}/{CAPACITY}", flush=True)

def reap():
    data = gh(f"repos/{REPO}/actions/runners?per_page=100") or {}
    by_name = {r["name"]: r for r in data.get("runners", [])}
    for name, (proc, born, dest) in list(children.items()):
        if proc.poll() is not None:
            print(f"finished {name} rc={proc.returncode}", flush=True)
            shutil.rmtree(dest, ignore_errors=True); del children[name]
        elif time.time() - born > IDLE_TIMEOUT and not by_name.get(name, {}).get("busy"):
            print(f"idle timeout {name}, deregistering", flush=True)
            proc.kill()
            if name in by_name:
                gh("-X", "DELETE", f"repos/{REPO}/actions/runners/{by_name[name]['id']}")
            shutil.rmtree(dest, ignore_errors=True); del children[name]

def main():
    print(f"autoscaler host={HOST} capacity={CAPACITY} label={LABEL} template={TEMPLATE}", flush=True)
    while True:
        try:
            reap()
            q = queued_jobs()
            want = min(q - idle_runners(), CAPACITY - len(children))
            if True:
                print(f"queued={q} running={len(children)} spawn={max(want,0)}", flush=True)
            import threading
            ts=[threading.Thread(target=spawn) for _ in range(max(want,0))]
            [t.start() for t in ts]; [t.join() for t in ts]
        except Exception as e:
            print(f"error {e}", flush=True)
        time.sleep(POLL)

if __name__ == "__main__":
    main()
