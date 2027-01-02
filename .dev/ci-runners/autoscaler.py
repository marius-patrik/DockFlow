#!/usr/bin/env python3
"""Autoscaling ephemeral GitHub Actions runners. No fixed runner count:
poll queued jobs for the dockflow-ci label, spawn one ephemeral runner
(one job, auto-deregister) per queued job up to machine capacity, kill
idle ephemerals after timeout. Idle machine runs zero runners.

Capacity is dynamic per poll, never a fixed cap: reserve first
(VM: agents — Patrik's app is not on the VM; desktop: Patrik's
app/server + user; Mac: user session), CI uses remaining whole
CPU. One runner per queued job bounded by cpu-reserveCpu, RAM
above reserve at runtime-measured runner-tree RSS (no estimated
budget; one probe runner before first measurement), and load.
Runners spawn below-normal priority so reserved work preempts CI. A fixed cap of 3
on the desktop was removed 2026-12-31: queued=11, running=3/3,
avail=4.7 GiB, cpu 20% — the cap, not the machine, was the limit;
the rate-limit root was API polling, fixed by bounded scans and
backoff below. Measured 2026-12-30 (PR #1576):
capacity = cpu count spawned 4 heavy jobs on the 4-cpu / 8 GiB agent
VM alongside agent load, available RAM fell under 0.7 GiB, load1
passed 30, Verify (static) took 15.5m and Typecheck was killed by
its 15m job timeout. A queued job costs no timeout (the clock
starts at job start) and another enrolled host can take it, so
queueing beats thrashing every running job into a timeout.

Env: DOCKFLOW_RUNNER_TEMPLATE (dir
with runner binaries), DOCKFLOW_AUTOSCALER_HOST (name prefix),
GH_TOKEN or gh CLI auth."""
import json, os, pathlib, random, shutil, signal, socket, stat, subprocess, sys, threading, time, uuid

_cfg = {}
try:
    _cfg = json.loads((pathlib.Path(__file__).parent / "config.json").read_text())
except Exception:
    pass
REPO = _cfg.get("repo", "marius-patrik/DockFlow")
LABEL = _cfg.get("label", "dockflow-ci")
TEMPLATE = os.environ.get("DOCKFLOW_RUNNER_TEMPLATE", os.path.expanduser("~/workspace/actions-runner"))
HOST = os.environ.get("DOCKFLOW_AUTOSCALER_HOST", socket.gethostname().split(".")[0])
POLL = int(os.environ.get("DOCKFLOW_AUTOSCALER_POLL", "10"))
IDLE_TIMEOUT = int(os.environ.get("DOCKFLOW_AUTOSCALER_IDLE", "180"))
# Orphan instance dirs (autoscaler crashed/restarted, or a delete
# failed) are swept once older than this and not registered online.
ORPHAN_AGE = int(os.environ.get("DOCKFLOW_AUTOSCALER_ORPHAN_AGE",
                                _cfg.get("orphanAgeSeconds", 300)))
# Cleanup is automatic or it is a leak: leaked instance dirs
# reached 149 on desktop (1 online) and 67 on Mac (8 online)
# 2027-01-01 because deletes aborted on ENOENT, the orphan
# sweep waited 3600s, and spawning never checked the delete
# backlog. Canonical knobs: config.json cleanup{} here and
# dynamic.minFreeDiskGb for the disk gate (one disk floor,
# no per-host duplicate). Spawn stops while the delete
# backlog exceeds maxPendingDeletes so cleanup drains
# instead of competing with new spawns.
MAX_PENDING_DELETES = int(_cfg.get("cleanup", {}).get("maxPendingDeletes", 8))
# API economy (2027-01-01): three hosts polling runners + live
# runs + jobs-per-run every poll on one shared token triggered
# GitHub secondary rate limit (403); the old fixed 120s sleep
# then stranded an idle Mac (81% idle, 0 runners) while desktop
# disk saturated. Canonical knobs live in config.json api{}:
# exponential backoff honouring Retry-After / rate-limit reset,
# per-run queued-job cache keyed by run updated_at, ETag
# conditional runners list, and bounded spawn-on-stale from the
# last known queue deficit (idle ephemerals self-exit, so a
# rate-limit window must not strand a host).
_api_cfg = _cfg.get("api", {})
BACKOFF_BASE = float(_api_cfg.get("backoffBaseSeconds", 15))
BACKOFF_CAP = float(_api_cfg.get("backoffCapSeconds", 900))
STALE_MAX_AGE = float(_api_cfg.get("staleSpawnMaxAgeSeconds", 900))
RUN_JOB_CACHE_TTL = float(_api_cfg.get("runJobCacheTtlSeconds", 120))
WINDOWS = os.name == "nt"
os.environ.setdefault("RUNNER_ALLOW_RUNASROOT", "1")
children = {}  # name -> (proc, spawned_at, dir)
pending_deletes = set()  # instance dirs whose delete has not succeeded yet
_deleting = set()  # dirs with a delete thread already running
_delete_lock = threading.Lock()
# A dir locked by a live process (desktop 2027-01-01: an ephemeral
# _work dir held open, WinError 32) cannot be deleted by retrying
# harder: 5 attempts every poll grew the desktop log 753KB->1.7MB
# in ~30min and burned autoscaler CPU. Pending deletes therefore
# back off exponentially (30s doubling, cap 300s) and retries make
# one attempt, not five. The record is still never dropped.
_delete_failures = {}  # dest -> consecutive failed delete cycles
_delete_next_try = {}  # dest -> earliest retry time
_offline_seen = {}  # own-prefix runner name -> first seen offline
# Bounded file-heavy concurrency: unbounded delete threads plus
# parallel copytree spawns exhaust the fd limit and thrash the
# disk (Mac 2027-01-01: EMFILE on every spawn/delete, autoscaler
# itself at 80% CPU). Four deletes, four spawns at a time: two
# deletes could not drain a backlog spawning kept refilling.
_delete_sem = threading.Semaphore(4)
_spawning = set()  # names between copytree and children registration
_spawn_sem = threading.Semaphore(4)


def instances_dir():
    return os.path.join(os.path.dirname(TEMPLATE.rstrip("/\\")), "runner-instances")


def raise_nofile(target=8192):
    """Raise the open-file soft limit (returns the new soft limit).

    launchd gives agents/daemons a 256 soft limit; parallel
    copytree spawns + delete threads then fail every spawn and
    delete with EMFILE — measured on the Mac 2027-01-01: 0
    runners online, 138 instance dirs, autoscaler at 80% CPU
    retrying deletes. The plist also sets SoftResourceLimits;
    this covers systemd/shell launches with a low limit too."""
    if WINDOWS:
        return None
    try:
        import resource
        soft, hard = resource.getrlimit(resource.RLIMIT_NOFILE)
        want = min(target, hard) if hard > 0 else target
        if soft < want:
            resource.setrlimit(resource.RLIMIT_NOFILE, (want, hard))
            soft = want
        return soft
    except Exception:
        return None


def _chmod_and_retry(func, path, exc):
    # Windows read-only files (git objects) refuse unlink until the
    # read-only bit is cleared. Only unlink-family funcs can be
    # retried as func(path): pre-3.12 rmtree also reports os.open /
    # os.listdir failures here, and calling those with one arg
    # raised TypeError ("open() missing required argument 'flags'",
    # Mac log 2027-01-01) masking the real error. For those, clear
    # the bit and re-raise the original so delete_instance retries
    # the whole tree.
    # Already gone is deleted. Files vanish mid-rmtree (job
    # children exiting, bun hardlink trees); treating ENOENT as
    # failure aborted the whole tree delete and restarted it
    # 5x, so delete throughput collapsed behind spawn rate —
    # 149 leaked dirs desktop / 67 Mac, 2027-01-01, every
    # attempt failing ENOENT on a different already-gone file.
    if isinstance(exc, FileNotFoundError):
        return True
    try:
        os.chmod(path, stat.S_IRWXU)
    except OSError:
        pass
    if func in (os.remove, os.rmdir, getattr(os, "unlink", None)):
        try:
            func(path)
        except FileNotFoundError:
            pass
        return True
    if exc is not None:
        raise exc
    return False


def delete_instance(dest, attempts=5, delay=1.0):
    """Delete an instance dir, verified gone. Never silently partial.

    Root cause of the 109 stale dirs (2026-12-31): a single
    rmtree(ignore_errors=True) aborted partway — files vanishing
    under it as job children exited (FileNotFoundError mid-unlink,
    reproduced on the VM), Windows locks held by surviving
    Runner.Worker children, read-only git objects — and the caller
    dropped the only record of the dir, so nothing ever retried.
    Retry with backoff, clear read-only bits, and report success
    only when the dir is gone.
    """
    # Windows MAX_PATH: node_modules trees exceed 260 chars and
    # plain rmtree fails partway; extended-length prefix opts out.
    target = dest
    if WINDOWS and not dest.startswith("\\\\?\\"):
        target = "\\\\?\\" + os.path.abspath(dest)
    for attempt in range(attempts):
        if not os.path.lexists(dest):
            return True
        try:
            if os.path.islink(dest):
                os.unlink(dest)
                return True
            # onexc is Python 3.12+; Mac system python3 is older
            # and every delete failed with TypeError, leaking
            # instance dirs (measured in Mac autoscaler log
            # 2027-01-01). onerror is the pre-3.12 spelling.
            if sys.version_info >= (3, 12):
                shutil.rmtree(target, onexc=_chmod_and_retry)
            else:
                shutil.rmtree(target, onerror=lambda f, p, e: _chmod_and_retry(f, p, e[1]))
        except Exception as e:
            # One line per delete cycle, on the last attempt only:
            # per-attempt lines from a locked dir flooded the log.
            if attempt + 1 == attempts:
                print(f"delete {dest} failed after {attempts} attempt(s): {e}",
                      flush=True)
        if not os.path.lexists(dest):
            return True
        if attempt + 1 < attempts:
            time.sleep(delay * (attempt + 1))
    return not os.path.lexists(dest)


def delete_retry_delay(failures):
    """Seconds before the next pending-delete retry (pure)."""
    return min(300.0, 30.0 * (2 ** max(0, failures - 1)))


def queue_delete(dest):
    """Delete in a background thread; if it does not go, keep it
    pending and retry with exponential backoff until it does. The
    record is never dropped early. Threaded because deleting a
    job's node_modules takes minutes under load and must not block
    the poll loop from reaping/spawning (observed 2026-12-31)."""
    with _delete_lock:
        if dest in _deleting:
            return
        if time.time() < _delete_next_try.get(dest, 0):
            return
        _deleting.add(dest)
        pending_deletes.add(dest)
        failures = _delete_failures.get(dest, 0)

    def run():
        try:
            with _delete_sem:
                # First cycle retries in-process (children still
                # exiting); backed-off retries get one attempt.
                deleted = delete_instance(dest, attempts=5 if failures == 0 else 1)
            if deleted:
                with _delete_lock:
                    pending_deletes.discard(dest)
                    _delete_failures.pop(dest, None)
                    _delete_next_try.pop(dest, None)
                print(f"deleted instance dir {dest}", flush=True)
            else:
                with _delete_lock:
                    n = _delete_failures.get(dest, 0) + 1
                    _delete_failures[dest] = n
                    _delete_next_try[dest] = time.time() + delete_retry_delay(n)
                print(f"instance dir pending delete (retry in "
                      f"{delete_retry_delay(n):.0f}s, failures={n}): {dest}",
                      flush=True)
        finally:
            with _delete_lock:
                _deleting.discard(dest)

    threading.Thread(target=run, daemon=True).start()


def retry_pending_deletes():
    for dest in list(pending_deletes):
        queue_delete(dest)


def sweep_offline_registrations(all_runners, now=None):
    """Deregister own-prefix ephemerals offline for >=600s.

    Ephemeral runners auto-deregister after their one job, but a
    killed/timed-out config or listener leaves an offline
    registration forever (31 desktop-eph-* offline, 0 online,
    2027-01-01). Only this host's prefix, never a tracked child
    or in-flight spawn, and only after 600s continuously offline
    so a runner still connecting is never swept."""
    now = time.time() if now is None else now
    seen = set()
    for r in all_runners:
        name = r.get("name", "")
        if not name.startswith(f"{HOST}-eph-"):
            continue
        seen.add(name)
        if r.get("status") != "offline" or name in children or name in _spawning:
            _offline_seen.pop(name, None)
            continue
        first = _offline_seen.setdefault(name, now)
        if now - first >= 600:
            print(f"deregistering stale offline runner {name} "
                  f"(offline {int(now - first)}s)", flush=True)
            gh("-X", "DELETE", f"repos/{REPO}/actions/runners/{r['id']}")
            _offline_seen.pop(name, None)
    for name in list(_offline_seen):
        if name not in seen:
            _offline_seen.pop(name, None)


def should_sweep(age_seconds, record, tracked):
    """Sweep an orphan instance dir (pure; unit-tested).

    Only dirs this process does not track, older than ORPHAN_AGE,
    whose runner is absent from GitHub or offline. An online record
    means a live runner from before a restart owns the dir. Unknown
    state never reaches here: main skips the poll when the runner
    list is unavailable.
    """
    if tracked or age_seconds <= ORPHAN_AGE:
        return False
    if record is None:
        return True
    return record.get("status") == "offline"


def sweep_orphans(all_runners, now=None):
    by_name = {r["name"]: r for r in all_runners}
    tracked = {dest for _proc, _born, dest in children.values()}
    try:
        names = os.listdir(instances_dir())
    except OSError:
        return
    for name in names:
        if "-eph-" not in name:
            continue
        dest = os.path.join(instances_dir(), name)
        if dest in pending_deletes or not os.path.isdir(dest):
            continue
        if name in _spawning:
            continue
        try:
            # Age from the spawn birth stamp when present:
            # copytree preserves template mtimes, so dir mtime
            # can lie in either direction.
            born_file = os.path.join(dest, ".autoscaler-born")
            born = float(pathlib.Path(born_file).read_text()) \
                if os.path.exists(born_file) else os.path.getmtime(dest)
            age = (now or time.time()) - born
        except (OSError, ValueError):
            continue
        if should_sweep(age, by_name.get(name), dest in tracked):
            print(f"sweeping orphan instance dir {dest} age={int(age)}s", flush=True)
            queue_delete(dest)


def kill_tree(proc):
    """Kill the runner and its children. proc.kill() alone kills
    only run.cmd/run.sh; Runner.Listener/Worker and job children
    survive on Windows holding instance files locked, which is
    what made the subsequent rmtree fail."""
    try:
        if WINDOWS:
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc.pid)],
                           capture_output=True, timeout=30)
        else:
            os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass
    try:
        proc.wait(timeout=30)
    except Exception:
        pass

# Canonical reserve per host class lives in config.json hosts[];
# install scripts set DOCKFLOW_AUTOSCALER_HOST_CLASS. Defaults
# reserve agents/app first if config is unreadable.
HOST_CLASS = os.environ.get("DOCKFLOW_AUTOSCALER_HOST_CLASS", "")
_host_cfg = _cfg.get("hosts", {}).get(HOST_CLASS, {})
RESERVE_CPU = int(_host_cfg.get("reserveCpu", 2))
# Canonical density lives in config.json dynamic; hardcoding it here
# was a second definition that drifted from the documented value.
RUNNERS_PER_CPU = int(_cfg.get("dynamic", {}).get("runnersPerRemainingCpu", 2))
# Disk reserve floor (canonical config dynamic.minFreeDiskGb):
# desktop C: filled to full 2027-01-01 while CPU/RAM gates still
# allowed spawns — each ephemeral copies the template and checks
# out the repo plus node_modules, so free disk is a spawn gate
# of its own, checked per poll and again before each copytree.
MIN_FREE_DISK_GB = float(_cfg.get("dynamic", {}).get("minFreeDiskGb", 20))
RESERVE_RAM_GB = float(_host_cfg.get("reserveRamGb", 3))
RESERVE_FOR = _host_cfg.get("reserveFor", "agents/app")
_STATE = pathlib.Path(__file__).parent / ".measured-runner-ram.json"
def _load_measured():
    try: return float(json.loads(_STATE.read_text())["gb"])
    except Exception: return None
MEASURED_RAM_GB = _load_measured() or _host_cfg.get("measuredRunnerRamGbSeed")


def parse_vm_stat_gb(out):
    """Available GiB from macOS vm_stat output (pure; unit-tested)."""
    page = 16384
    pages = {}
    for line in out.splitlines():
        if "page size of" in line:
            page = int(line.split("page size of")[1].split()[0])
        elif ":" in line:
            key, _, rest = line.partition(":")
            try:
                pages[key.strip()] = int(rest.strip().rstrip("."))
            except ValueError:
                pass
    avail_pages = sum(pages.get(k, 0) for k in (
        "Pages free", "Pages inactive", "Pages speculative",
        "Pages purgeable"))
    return avail_pages * page / 1024**3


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
    if sys.platform == "darwin":
        # Deployed Mac autoscaler measured avail locally while
        # canonical read /proc only, so avail was None and the RAM
        # reserve never enforced on Mac (2027-01-01). vm_stat
        # free+inactive+speculative+purgeable is the available pool.
        try:
            total = int(subprocess.run(
                ["sysctl", "-n", "hw.memsize"], capture_output=True,
                text=True, timeout=10).stdout) / 1024**3
            out = subprocess.run(["vm_stat"], capture_output=True,
                                 text=True, timeout=10).stdout
            return total, parse_vm_stat_gb(out)
        except Exception:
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


def load_signal(platform=None):
    """Load1 only where it measures CPU saturation (pure-ish; tested).

    Linux VM: load1 tracks runnable agents, gate on it. macOS:
    load average counts system-daemon threads (mds/contextstored/
    opendirectoryd) and sat at 19-62 on the 8-cpu Mac at 68% CPU
    idle with 10 GiB available (2027-01-01), so the gate blocked
    every spawn while the desktop (no load signal on Windows)
    scaled dynamically. Mac therefore uses the same formula as
    desktop: slots = 3*(cpu-reserveCpu)-running, RAM above
    reserve at measured runner RSS, below-normal priority.
    """
    platform = sys.platform if platform is None else platform
    if not platform.startswith("linux"):
        return None
    try:
        return os.getloadavg()[0]
    except (AttributeError, OSError):
        return None


def free_disk_gb(path=None):
    """Free GiB on the volume holding runner instances, or None.

    Measured at the instances parent (the volume spawns actually
    fill; desktop C: full 2027-01-01), falling back to the
    template parent before instances exist. None = unmeasurable,
    which does not block (same contract as avail RAM)."""
    target = path or os.path.dirname(instances_dir())
    try:
        return shutil.disk_usage(target).free / 1024**3
    except Exception:
        return None


def delete_backlog():
    """Instance dirs not owned by a live/spawning runner.

    The leak gauge: dirs on disk minus tracked children minus
    in-flight spawns. Above MAX_PENDING_DELETES spawning stops
    (spawn_budget) until cleanup drains it — spawning into an
    undrained backlog is how 149 dirs accumulated."""
    try:
        names = [n for n in os.listdir(instances_dir()) if "-eph-" in n]
    except OSError:
        return 0
    return max(0, len(names) - len(children) - len(_spawning))


def spawn_budget(queued, idle, running, avail_gb, load1, cpu_count,
                 measured_ram_gb=None, reserve_cpu=None, reserve_ram_gb=None,
                 disk_free_gb=None, min_free_disk_gb=None,
                 backlog=0, max_pending_deletes=None):
    """Runners to spawn this poll (pure; unit-tested).

    Reserve agents/app first: CI slots = 2*(cpu - reserve_cpu), IO-bound oversubscription.
    No spawn while load1 > cpu (reserved work already saturates
    whole CPU; VM measured load1 ~49/4cpu agents, avail 1.9GiB).
    RAM above reserve at measured runner-tree RSS; unmeasured
    hosts spawn at most one probe runner to measure, never an
    estimated budget. No spawn at or below the free-disk floor
    (desktop C: filled full while CPU/RAM still allowed spawns),
    and none while the delete backlog exceeds the cleanup bound
    (cleanup drains instead of competing with new spawns).
    """
    want = queued - idle
    if want <= 0:
        return 0
    if load1 is not None and load1 > cpu_count:
        return 0
    floor = MIN_FREE_DISK_GB if min_free_disk_gb is None else min_free_disk_gb
    if disk_free_gb is not None and disk_free_gb <= floor:
        return 0
    mp = MAX_PENDING_DELETES if max_pending_deletes is None else max_pending_deletes
    if backlog > mp:
        return 0
    rc = RESERVE_CPU if reserve_cpu is None else reserve_cpu
    rr = RESERVE_RAM_GB if reserve_ram_gb is None else reserve_ram_gb
    # Density from canonical config (2/remaining cpu since
    # 2027-01-01: 3/cpu = 25-30 desktop runners, CPU only 33-67%
    # but disk queue 50-58 and bun install 20-30m — install is
    # metadata-bound hardlinking ~100k files per job, so runner
    # count past disk saturation lengthens every job).
    slots = min(want, RUNNERS_PER_CPU * (cpu_count - rc) - running)
    if slots <= 0:
        return 0
    if avail_gb is not None:
        if avail_gb <= rr:
            return 0
        if not measured_ram_gb:
            return min(slots, 1) if running == 0 else 0
        slots = min(slots, int((avail_gb - rr) // measured_ram_gb))
    return max(0, slots)


def _process_table():
    """{pid: (ppid, rss_gb)} cross-platform, best effort."""
    table = {}
    try:
        if WINDOWS:
            out = subprocess.run(["powershell", "-NoProfile", "-Command",
                "Get-CimInstance Win32_Process | ForEach-Object { \"$($_.ProcessId) $($_.ParentProcessId) $($_.WorkingSetSize)\" }"],
                capture_output=True, text=True, timeout=30).stdout
            for line in out.splitlines():
                a = line.split()
                if len(a) == 3: table[int(a[0])] = (int(a[1]), int(a[2]) / 1024**3)
        else:
            out = subprocess.run(["ps", "-axo", "pid=,ppid=,rss="],
                capture_output=True, text=True, timeout=30).stdout
            for line in out.splitlines():
                a = line.split()
                if len(a) == 3: table[int(a[0])] = (int(a[1]), int(a[2]) / 1024**2)
    except Exception:
        pass
    return table


def measure_runner_ram():
    """Max RSS GiB of a tracked runner tree; persist the max.

    Measured, never estimated: desktop 2026-12-31 runner trees
    ~0.24 GiB each vs the old guessed 2 GiB budget that left CPU
    half idle. Returns current measured value or None."""
    global MEASURED_RAM_GB
    roots = [proc.pid for proc, _b, _d in children.values() if proc.poll() is None]
    peaks = getattr(measure_runner_ram, "_peaks", {})
    if roots:
        table = _process_table()
        kids = {}
        for pid, (ppid, _rss) in table.items(): kids.setdefault(ppid, []).append(pid)
        for root in roots:
            total, stack, seen = 0.0, [root], set()
            while stack:
                pid = stack.pop()
                if pid in seen or pid not in table: continue
                seen.add(pid); total += table[pid][1]; stack += kids.get(pid, [])
            if total > 0:
                peaks[root] = max(peaks.get(root, 0), total)
    measure_runner_ram._peaks = peaks
    if peaks:
        # Mean of per-tree peaks: desktop measured mean ~0.46GiB,
        # single build outlier 1.4GiB would idle the machine.
        MEASURED_RAM_GB = sum(peaks.values()) / len(peaks)
        try: _STATE.write_text(json.dumps({"gb": MEASURED_RAM_GB}))
        except Exception: pass
    return MEASURED_RAM_GB


CPU_COUNT = os.cpu_count() or 2
_total_gb, _ = mem_gb()


_last_gh_error = {}  # status / retry_after / rate_reset of last failure


def parse_gh_response(text):
    """(status, headers, body) from `gh api --include` output (pure).

    Headers carry Retry-After and X-RateLimit-Reset, which the
    backoff honours instead of guessing a fixed sleep; ETag
    enables conditional runners-list polls (304 = unchanged,
    does not count against the rate limit the same way)."""
    head, _, body = text.partition("\r\n\r\n")
    if not body and "\n\n" in text:
        head, _, body = text.partition("\n\n")
    lines = head.splitlines()
    status = None
    if lines and lines[0].startswith("HTTP/"):
        try:
            status = int(lines[0].split()[1])
        except (IndexError, ValueError):
            status = None
    headers = {}
    for line in lines[1:]:
        key, sep, value = line.partition(":")
        if sep:
            headers[key.strip().lower()] = value.strip()
    return status, headers, body


def backoff_seconds(failures, retry_after=None, rate_reset=None, now=None,
                    base=None, cap=None, jitter=0.0):
    """Exponential backoff honouring server hints (pure; tested).

    Retry-After (secondary rate limit) wins, then
    X-RateLimit-Reset (primary limit epoch), else base * 2^n
    capped. Jitter is injected by the caller so three hosts on
    one token do not retry in lockstep."""
    base = BACKOFF_BASE if base is None else base
    cap = BACKOFF_CAP if cap is None else cap
    if retry_after is not None:
        return min(cap, max(base, float(retry_after))) + jitter
    if rate_reset is not None:
        wait = float(rate_reset) - (time.time() if now is None else now)
        if wait > 0:
            return min(cap, max(base, wait)) + jitter
    return min(cap, base * 2 ** max(0, failures - 1)) + jitter


def gh_raw(*args):
    """(status, headers, parsed-json-or-None) for one gh api call."""
    r = subprocess.run(["gh", "api", "--include", *args],
                       capture_output=True, text=True, timeout=30)
    status, headers, body = parse_gh_response(r.stdout)
    if status is None or status >= 400:
        _last_gh_error.clear()
        _last_gh_error.update(
            status=status,
            retry_after=headers.get("retry-after"),
            rate_reset=headers.get("x-ratelimit-reset"),
        )
        print(f"gh api {args[-1]} failed status={status} rc={r.returncode}: "
              f"{(r.stderr or body).strip()[-300:]}", flush=True)
        return status, headers, None
    try:
        return status, headers, json.loads(body) if body.strip() else None
    except ValueError:
        return status, headers, None


def gh(*args):
    _status, _headers, data = gh_raw(*args)
    return data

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


_run_job_cache = {}  # run id -> (updated_at, queued count, fetched_at)


def queued_jobs():
    """Exact queued dockflow-ci jobs across every live CI run.

    Runs are queried per live status (queued, in_progress) so the
    pagination covers exactly the live set, not run history (the
    latest-100 scan hid older queued runs once newer runs flooded
    past them, measured 2026-12-31); runs are deduped by id
    because one can transition queued -> in_progress between the
    two queries. None when any page fails: the count is unknown,
    not zero and not partial.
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
    # Per-run cache keyed by run updated_at: a run whose
    # updated_at is unchanged has unchanged job states, so its
    # queued count is reused instead of re-listing its jobs
    # every poll on every host (the polling volume that hit
    # the secondary rate limit, 2027-01-01). TTL bounds reuse
    # even if updated_at semantics shift; entries for runs no
    # longer live are dropped.
    now = time.time()
    for run_id in list(_run_job_cache):
        if run_id not in runs_by_id:
            del _run_job_cache[run_id]
    n = 0
    for run in runs_by_id.values():
        cached = _run_job_cache.get(run["id"])
        if (cached and run.get("updated_at")
                and cached[0] == run["updated_at"]
                and now - cached[2] <= RUN_JOB_CACHE_TTL):
            n += cached[1]
            continue
        jobs = paginated(f"repos/{REPO}/actions/runs/{run['id']}/jobs", "jobs")
        if jobs is None:
            return None
        count = sum(1 for j in jobs
                    if j["status"] == "queued" and LABEL in j.get("labels", []))
        if run.get("updated_at"):
            _run_job_cache[run["id"]] = (run["updated_at"], count, now)
        n += count
    return n


_runners_etag = {}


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
    # ETag conditional poll: unchanged pool answers 304 and the
    # cached list is reused, cutting the every-poll full list
    # that fed the secondary rate limit (2027-01-01).
    args = [f"repos/{REPO}/actions/runners?per_page=100"]
    if _runners_etag.get("etag"):
        args += ["-H", f"If-None-Match: {_runners_etag['etag']}"]
    status, headers, data = gh_raw(*args)
    if status == 304 and "runners" in _runners_etag:
        return _runners_etag["runners"]
    if data is None:
        return None
    runners_list = data.get("runners", [])
    if headers.get("etag"):
        _runners_etag.update(etag=headers["etag"], runners=runners_list)
    return runners_list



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

def stale_spawn_budget(last_queued, idle, running, avail_gb, load1,
                       cpu_count, measured_ram_gb=None, disk_free_gb=None,
                       backlog=0):
    """Spawn bound from last known queue while API is down (pure).

    Same reserve/density/RAM formula as a live poll, fed the
    last known queued/idle/running: bounded by measured
    capacity, and idle ephemerals self-exit after IDLE_TIMEOUT,
    so spawning through a rate-limit window cannot strand
    runners — not spawning stranded an idle Mac (2027-01-01)."""
    if not last_queued:
        return 0
    return spawn_budget(last_queued, idle, running, avail_gb, load1,
                        cpu_count, measured_ram_gb,
                        disk_free_gb=disk_free_gb, backlog=backlog)


# Last registration token fetched (valid ~1h): stale spawns
# during a rate-limit window reuse it instead of POSTing for a
# new one against the limit that is already refusing calls.
_token_cache = {}


def spawn(use_cached_token=False):
    with _spawn_sem:
        _spawn(use_cached_token)


def _spawn(use_cached_token=False):
    # Per-spawn disk recheck: a batch approved by spawn_budget
    # fills the volume as it copies, so later spawns in the same
    # batch must stop at the floor instead of filling the disk
    # the poll measured as merely low (desktop C: full).
    free = free_disk_gb()
    if free is not None and free <= MIN_FREE_DISK_GB:
        print(f"disk gate: free_disk_gb={free:.1f} <= "
              f"min_free_disk_gb={MIN_FREE_DISK_GB}; not spawning",
              flush=True)
        return
    name = f"{HOST}-eph-{uuid.uuid4().hex[:8]}"
    _spawning.add(name)
    try:
        _spawn_inner(name, use_cached_token)
    except Exception as e:
        # Any spawn failure queues its dir for delete; an
        # uncaught config timeout leaked the dir with no record
        # (desktop 2027-01-01). Log type only: argv carries the
        # registration token.
        print(f"spawn failed {name}: {type(e).__name__}", flush=True)
        queue_delete(os.path.join(instances_dir(), name))
    finally:
        _spawning.discard(name)


def _spawn_inner(name, use_cached_token=False):
    token = None
    if use_cached_token and _token_cache.get("token") \
            and time.time() - _token_cache.get("at", 0) < 3000:
        token = _token_cache["token"]
    if not token:
        token = (gh("-X", "POST", f"repos/{REPO}/actions/runners/registration-token") or {}).get("token")
        if token:
            _token_cache.update(token=token, at=time.time())
    if not token:
        print("no registration token", flush=True); return
    dest = os.path.join(instances_dir(), name)
    try:
        shutil.copytree(TEMPLATE, dest, ignore=shutil.ignore_patterns(
            "_work", "_diag", ".credentials*", ".runner", ".env", "runner-instances"))
        pathlib.Path(dest, ".autoscaler-born").write_text(str(time.time()))
    except Exception as e:
        print(f"copytree failed {name}: {type(e).__name__}", flush=True)
        queue_delete(dest); return
    for f in os.listdir(dest):
        if f.startswith((".runner", ".credentials")): os.remove(os.path.join(dest, f))
    cfg = os.path.join(dest, "config.cmd") if WINDOWS else "./config.sh"
    try:
        r = subprocess.run([cfg, "--unattended", "--ephemeral", "--url", f"https://github.com/{REPO}",
                            "--token", token, "--name", name, "--labels", LABEL, "--replace"],
                           cwd=dest, capture_output=True, text=True, timeout=300)
    except subprocess.TimeoutExpired:
        # Never let the exception repr reach the log: it carries
        # the registration token in argv (desktop log 2027-01-01).
        print(f"config timed out {name} (300s, disk saturation?)", flush=True)
        queue_delete(dest); return
    if r.returncode != 0:
        print(f"config failed {name}: {r.stdout[-300:]} {r.stderr[-300:]}", flush=True)
        queue_delete(dest); return
    run = os.path.join(dest, "run.cmd") if WINDOWS else "./run.sh"
    # Below-normal priority: reserved agents/app preempt CI.
    if WINDOWS:
        popen_kw = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP | 0x00004000}
    else:
        def _preexec():
            os.setsid(); os.nice(10)
        popen_kw = {"preexec_fn": _preexec}
    proc = subprocess.Popen([run], cwd=dest, stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL, **popen_kw)
    children[name] = (proc, time.time(), dest)
    print(f"spawned {name} pid={proc.pid} running={len(children)}", flush=True)

def reap(all_runners):
    by_name = {r["name"]: r for r in all_runners}
    for name, (proc, born, dest) in list(children.items()):
        if proc.poll() is not None:
            print(f"finished {name} rc={proc.returncode}", flush=True)
            queue_delete(dest); del children[name]
        elif should_reap(time.time() - born, by_name.get(name)):
            print(f"idle timeout {name}, deregistering", flush=True)
            kill_tree(proc)
            if name in by_name:
                gh("-X", "DELETE", f"repos/{REPO}/actions/runners/{by_name[name]['id']}")
            queue_delete(dest); del children[name]

_caffeinate = None


def want_caffeinate(platform, running_children):
    """Hold idle-sleep off only while runners work (pure; tested).

    Patrik: the Mac is used automatically when it is on
    (caffeine/open). The autoscaler must not set his power policy
    while idle, but a job must not be slept mid-run when Caffeine
    is closed: caffeinate -i runs exactly while children run."""
    return platform == "darwin" and running_children > 0


def manage_caffeinate():
    global _caffeinate
    running = sum(1 for proc, _b, _d in children.values() if proc.poll() is None)
    if want_caffeinate(sys.platform, running):
        if _caffeinate is None or _caffeinate.poll() is not None:
            try:
                _caffeinate = subprocess.Popen(["caffeinate", "-i"],
                                               stdout=subprocess.DEVNULL,
                                               stderr=subprocess.DEVNULL)
                print(f"caffeinate -i on (children={running})", flush=True)
            except Exception as e:
                print(f"caffeinate failed: {e}", flush=True)
    elif _caffeinate is not None and _caffeinate.poll() is None:
        _caffeinate.terminate()
        _caffeinate = None
        print("caffeinate off (no children)", flush=True)


def pid_alive(pid):
    if not pid or pid == os.getpid():
        return False
    try:
        if WINDOWS:
            import ctypes
            handle = ctypes.windll.kernel32.OpenProcess(0x1000, False, pid)
            if handle:
                ctypes.windll.kernel32.CloseHandle(handle)
                return True
            return False
        os.kill(pid, 0)
        # A live pid is not proof: after a VM replacement the pid in a
        # stale lock is reused by an unrelated process (2027-01-02:
        # pid 1802 became apt's https method and the autoscaler
        # crash-looped against its own stale lock). The holder only
        # counts when its command line is actually an autoscaler.
        try:
            cmdline = pathlib.Path(f"/proc/{pid}/cmdline").read_bytes()
            return b"autoscaler" in cmdline
        except OSError:
            return True
    except OSError:
        return False


def acquire_singleton(lock_path=None):
    """One autoscaler per host, enforced by the autoscaler itself.

    Stopping the desktop Scheduled Task killed the PowerShell
    launcher but orphaned its python child, so two autoscalers
    polled/spawned on one host (2027-01-01). Supervisor semantics
    differ per OS; the lock beside the autoscaler does not.
    Returns True when this process owns the lock."""
    lock_path = lock_path or str(pathlib.Path(__file__).parent / ".autoscaler.lock")
    for _ in range(2):
        try:
            fd = os.open(lock_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            os.write(fd, str(os.getpid()).encode())
            os.close(fd)
            return True
        except FileExistsError:
            try:
                holder = int(pathlib.Path(lock_path).read_text().strip())
            except Exception:
                holder = None
            if pid_alive(holder):
                print(f"another autoscaler holds {lock_path} pid={holder}; exiting",
                      file=sys.stderr, flush=True)
                return False
            try:
                os.remove(lock_path)
            except OSError:
                return False
    return False


def main():
    if not acquire_singleton():
        return
    print(f"nofile soft limit={raise_nofile()}", flush=True)
    print(f"autoscaler host={HOST} class={HOST_CLASS} capacity=dynamic cpu={CPU_COUNT} "
          f"reserve_cpu={RESERVE_CPU} reserve_ram_gb={RESERVE_RAM_GB} reserve_for={RESERVE_FOR} "
          f"measured_ram_gb={MEASURED_RAM_GB} total_ram_gb={_total_gb} label={LABEL}", flush=True)
    failures = 0
    last_known = {}  # queued/idle/running/at from last good poll

    def api_down(reason):
        """Backoff + bounded stale spawn while the API refuses.

        Reap nothing (unknown pool state killed busy runners on
        PR #1576), but spawn up to the last known deficit within
        measured capacity: idle ephemerals self-exit, while
        spawning nothing stranded an idle Mac behind a 403
        (2027-01-01). Sleep honours Retry-After / rate reset."""
        nonlocal failures
        failures += 1
        # Pending deletes retry while the API is down too:
        # cleanup must not wait out a rate-limit window.
        retry_pending_deletes()
        age = time.time() - last_known.get("at", 0)
        if last_known and age <= STALE_MAX_AGE:
            _, avail_gb = mem_gb()
            running = max(len(children), last_known["running"])
            want = stale_spawn_budget(
                last_known["queued"], last_known["idle"], running,
                avail_gb, load_signal(), CPU_COUNT, measure_runner_ram(),
                disk_free_gb=free_disk_gb(), backlog=delete_backlog())
            if want:
                print(f"{reason}; stale spawn={want} "
                      f"(last queued={last_known['queued']} age={int(age)}s)",
                      flush=True)
                ts = [threading.Thread(target=spawn, kwargs={"use_cached_token": True})
                      for _ in range(want)]
                [t.start() for t in ts]; [t.join() for t in ts]
        wait = backoff_seconds(
            failures, _last_gh_error.get("retry_after"),
            _last_gh_error.get("rate_reset"),
            jitter=random.uniform(0, POLL))
        print(f"{reason}; backoff {wait:.0f}s (failures={failures})", flush=True)
        manage_caffeinate()
        time.sleep(wait)

    while True:
        try:
            retry_pending_deletes()
            all_runners = runners()
            if all_runners is None:
                api_down("runner list unavailable")
                continue
            reap(all_runners)
            retry_pending_deletes()
            sweep_orphans(all_runners)
            sweep_offline_registrations(all_runners)
            q = queued_jobs()
            if q is None:
                api_down("queued job count unavailable")
                continue
            failures = 0
            _, avail_gb = mem_gb()
            load1 = load_signal()
            running = max(len(children), host_running(all_runners))
            idle = idle_runners(all_runners)
            last_known = {"queued": q, "idle": idle,
                          "running": running, "at": time.time()}
            measured = measure_runner_ram()
            disk_free = free_disk_gb()
            backlog = delete_backlog()
            want = spawn_budget(q, idle, running,
                                avail_gb, load1, CPU_COUNT, measured,
                                disk_free_gb=disk_free, backlog=backlog)
            print(f"queued={q} running={running} avail_gb={avail_gb} "
                  f"load1={load1} reserve_cpu={RESERVE_CPU} reserve_ram_gb={RESERVE_RAM_GB} "
                  f"free_disk_gb={disk_free} min_free_disk_gb={MIN_FREE_DISK_GB} "
                  f"delete_backlog={backlog} max_pending_deletes={MAX_PENDING_DELETES} "
                  f"pending_deletes={len(pending_deletes)} "
                  f"measured_ram_gb={measured} spawn={want}", flush=True)
            ts=[threading.Thread(target=spawn) for _ in range(want)]
            [t.start() for t in ts]; [t.join() for t in ts]
            manage_caffeinate()
        except Exception as e:
            print(f"error {e}", flush=True)
        # Per-host offset across the whole poll interval: three
        # hosts on one token must not poll in lockstep (the
        # secondary-rate-limit trigger, 2027-01-01).
        time.sleep(POLL + (hash(HOST) % max(1, POLL)))

if __name__ == "__main__":
    main()
