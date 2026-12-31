#!/usr/bin/env python3
"""Autoscaling ephemeral GitHub Actions runners. No fixed runner count:
poll queued jobs for the dockflow-ci label, spawn one ephemeral runner
(one job, auto-deregister) per queued job up to machine capacity, kill
idle ephemerals after timeout. Idle machine runs zero runners.

Capacity is machine-derived, never a fixed pool: min(cpu count,
total RAM / 4 GiB), because one heavy portable job (full-program tsc,
verify static) peaks above 2 GiB RSS before the runner, checkout and
bun install are counted. Spawning is also headroom-gated per poll:
a new runner only starts while >= 3 GiB RAM is available for it and
load1 is at most 2x cpu count. Measured 2026-12-30 (PR #1576):
capacity = cpu count spawned 4 heavy jobs on the 4-cpu / 8 GiB agent
VM alongside agent load, available RAM fell under 0.7 GiB, load1
passed 30, Verify (static) took 15.5m and Typecheck was killed by
its 15m job timeout. A queued job costs no timeout (the clock
starts at job start) and another enrolled host can take it, so
queueing beats thrashing every running job into a timeout.

Env: DOCKFLOW_AUTOSCALER_CAPACITY (override the derived capacity;
the headroom gate still applies), DOCKFLOW_RUNNER_TEMPLATE (dir
with runner binaries), DOCKFLOW_AUTOSCALER_HOST (name prefix),
GH_TOKEN or gh CLI auth."""
import json, os, shutil, socket, subprocess, sys, time, uuid

REPO = "marius-patrik/DockFlow"
LABEL = "dockflow-ci"
TEMPLATE = os.environ.get("DOCKFLOW_RUNNER_TEMPLATE", os.path.expanduser("~/workspace/actions-runner"))
HOST = os.environ.get("DOCKFLOW_AUTOSCALER_HOST", socket.gethostname().split(".")[0])
POLL = int(os.environ.get("DOCKFLOW_AUTOSCALER_POLL", "10"))
IDLE_TIMEOUT = int(os.environ.get("DOCKFLOW_AUTOSCALER_IDLE", "180"))
WINDOWS = os.name == "nt"
os.environ.setdefault("RUNNER_ALLOW_RUNASROOT", "1")
children = {}  # name -> (proc, spawned_at, dir)

# GiB of total RAM budgeted per concurrent runner, and GiB of
# available RAM required before spawning one more (see docstring).
RAM_PER_RUNNER_GB = 4
AVAIL_PER_SPAWN_GB = 3
MAX_LOAD_PER_CPU = 2


def mem_gb():
    """(total, available) GiB, or (None, None) when unmeasurable."""
    if WINDOWS:
        try:
            import ctypes

            class MemoryStatus(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong),
                    ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong),
                    ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong),
                    ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]

            status = MemoryStatus()
            status.dwLength = ctypes.sizeof(MemoryStatus)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status)):
                gib = 1024**3
                return status.ullTotalPhys / gib, status.ullAvailPhys / gib
        except Exception:
            pass
        return None, None
    try:
        fields = {}
        with open("/proc/meminfo") as fh:
            for line in fh:
                key, _, rest = line.partition(":")
                fields[key] = int(rest.split()[0])  # KiB
        kib_per_gib = 1024**2
        return fields["MemTotal"] / kib_per_gib, fields["MemAvailable"] / kib_per_gib
    except Exception:
        return None, None


def capacity_for(cpu_count, total_gb):
    """Derived capacity: cpu-bound and RAM-bound, at least one."""
    if total_gb is None:
        return max(1, cpu_count)
    return max(1, min(cpu_count, int(total_gb // RAM_PER_RUNNER_GB)))


def spawn_budget(queued, idle, running, capacity, avail_gb, load1, cpu_count):
    """Runners to spawn this poll (pure; unit-tested).

    Slots are queued jobs no idle runner will take, bounded by
    capacity, by available RAM per new runner, and by load: a host
    already past MAX_LOAD_PER_CPU leaves jobs queued for another
    host instead of slowing every running job.
    """
    slots = min(queued - idle, capacity - running)
    if slots <= 0:
        return 0
    if load1 is not None and load1 > MAX_LOAD_PER_CPU * cpu_count:
        return 0
    if avail_gb is not None:
        slots = min(slots, int(avail_gb // AVAIL_PER_SPAWN_GB))
    return max(0, slots)


CPU_COUNT = os.cpu_count() or 2
_total_gb, _ = mem_gb()
CAPACITY = int(
    os.environ.get("DOCKFLOW_AUTOSCALER_CAPACITY", capacity_for(CPU_COUNT, _total_gb))
)


def gh(*args):
    r = subprocess.run(["gh", "api", *args], capture_output=True, text=True, timeout=30)
    if r.returncode != 0:
        print(f"gh api {args[0]} failed rc={r.returncode}: {r.stderr.strip()[-300:]}", flush=True)
        return None
    return json.loads(r.stdout) if r.stdout.strip() else None

def paginated(path, key):
    """Every item of a list endpoint, all pages, or None on failure.

    Exact or unknown, never a partial first page presented as the
    total: a failed page returns None so the caller spawns nothing
    this poll instead of under-counting the queue (the old
    per_page=10 runs / per_page=100 jobs reads silently capped the
    count, so queued jobs past the cap never spawned a runner).
    """
    items = []
    page = 1
    while True:
        sep = "&" if "?" in path else "?"
        data = gh(f"{path}{sep}per_page=100&page={page}")
        if data is None:
            return None
        batch = data.get(key, [])
        items.extend(batch)
        total = data.get("total_count")
        if total is not None:
            if len(items) >= total:
                return items
        elif len(batch) < 100:
            return items
        if not batch:
            return items
        page += 1


def queued_jobs():
    """Exact queued dockflow-ci jobs across every live CI run.

    Runs are queried per live status (queued, in_progress) so the
    pagination covers exactly the live set, not run history; runs
    are deduped by id because one can transition queued ->
    in_progress between the two queries. None when any page fails:
    the count is unknown, not zero and not partial.
    """
    runs_by_id = {}
    for status in ("queued", "in_progress"):
        runs = paginated(
            f"repos/{REPO}/actions/workflows/ci.yml/runs?status={status}",
            "workflow_runs",
        )
        if runs is None:
            return None
        for run in runs:
            runs_by_id[run["id"]] = run
    n = 0
    for run in runs_by_id.values():
        jobs = paginated(f"repos/{REPO}/actions/runs/{run['id']}/jobs", "jobs")
        if jobs is None:
            return None
        n += sum(1 for j in jobs if j["status"] == "queued" and LABEL in j.get("labels", []))
    return n

def runners():
    # None on API failure, distinct from an empty pool: reap must
    # never treat "could not list runners" as "no runner is busy".
    # Measured 2026-12-30 (PR #1576): Verify (docs), Verify (static)
    # and Typecheck on annie-vm ephemerals died with "self-hosted
    # runner lost communication", declared exactly 10m after job
    # start (GitHub heartbeat timeout) with no step completed —
    # the old reap killed any child older than IDLE_TIMEOUT whose
    # record was absent from the list, so one failed list call
    # reaped busy runners mid-job.
    data = gh(f"repos/{REPO}/actions/runners?per_page=100")
    if data is None:
        return None
    return data.get("runners", [])


def should_reap(age_seconds, record):
    """Idle-kill only a runner proven idle (pure; unit-tested).

    record is the runner's GitHub record or None when absent from
    the list. Absent, offline, or busy-unknown all keep the runner:
    an ephemeral exits by itself after its one job, and proc.poll()
    cleanup handles the finished case, so keeping is safe while
    killing on unknown state destroys a running job.
    """
    if age_seconds <= IDLE_TIMEOUT:
        return False
    if record is None:
        return False
    return record.get("status") == "online" and record.get("busy") is False

def idle_runners(all_runners):
    return sum(1 for r in all_runners if r["status"] == "online" and not r["busy"]
               and LABEL in [l["name"] for l in r["labels"]])

def host_running(all_runners):
    # Online ephemerals this host spawned, counted from GitHub so an
    # autoscaler restart does not spawn a second capacity on top of
    # runners it no longer tracks as children.
    return sum(1 for r in all_runners if r["status"] == "online"
               and r["name"].startswith(f"{HOST}-eph-"))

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

def reap(all_runners):
    by_name = {r["name"]: r for r in all_runners}
    for name, (proc, born, dest) in list(children.items()):
        if proc.poll() is not None:
            print(f"finished {name} rc={proc.returncode}", flush=True)
            shutil.rmtree(dest, ignore_errors=True); del children[name]
        elif should_reap(time.time() - born, by_name.get(name)):
            print(f"idle timeout {name}, deregistering", flush=True)
            proc.kill()
            if name in by_name:
                gh("-X", "DELETE", f"repos/{REPO}/actions/runners/{by_name[name]['id']}")
            shutil.rmtree(dest, ignore_errors=True); del children[name]

def main():
    print(f"autoscaler host={HOST} capacity={CAPACITY} cpu={CPU_COUNT} "
          f"total_ram_gb={_total_gb} label={LABEL} template={TEMPLATE}", flush=True)
    while True:
        try:
            all_runners = runners()
            if all_runners is None:
                # Unknown pool state: reap nothing, spawn nothing,
                # retry next poll. Killing or spawning blind is how
                # busy runners died on PR #1576.
                print("runner list unavailable; skipping poll", flush=True)
                time.sleep(POLL)
                continue
            reap(all_runners)
            q = queued_jobs()
            if q is None:
                # Queue count unknown (a page failed): spawn
                # nothing this poll rather than act on a partial
                # count presented as exact.
                print("queued job count unavailable; skipping spawn", flush=True)
                time.sleep(POLL)
                continue
            _, avail_gb = mem_gb()
            try:
                load1 = os.getloadavg()[0]
            except (AttributeError, OSError):
                load1 = None
            running = max(len(children), host_running(all_runners))
            want = spawn_budget(q, idle_runners(all_runners), running,
                                CAPACITY, avail_gb, load1, CPU_COUNT)
            print(f"queued={q} running={running}/{CAPACITY} avail_gb={avail_gb} "
                  f"load1={load1} spawn={want}", flush=True)
            import threading
            ts=[threading.Thread(target=spawn) for _ in range(want)]
            [t.start() for t in ts]; [t.join() for t in ts]
        except Exception as e:
            print(f"error {e}", flush=True)
        time.sleep(POLL)

if __name__ == "__main__":
    main()
