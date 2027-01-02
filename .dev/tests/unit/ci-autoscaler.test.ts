import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Regression (PR #1576, 2026-12-30): autoscaler capacity was the
 * cpu count with no headroom gate, so 4 heavy portable jobs spawned
 * on the 4-cpu / 8 GiB agent VM, available RAM fell under 0.7 GiB,
 * Verify (static) took 15.5m and Typecheck was killed by its job
 * timeout. Capacity is dynamic per queued job and spawning is headroom-gated;
 * excess jobs queue for another host.
 */
const autoscaler = path.join(import.meta.dir, '../../ops/ci-autoscaler.py');

function evaluate(expression: string): unknown {
  return evaluateProgram(`print(json.dumps(${expression}))`);
}

function evaluateProgram(body: string): unknown {
  const program = [
    'import importlib.util, json',
    `spec = importlib.util.spec_from_file_location("autoscaler", ${JSON.stringify(autoscaler)})`,
    'mod = importlib.util.module_from_spec(spec)',
    'spec.loader.exec_module(mod)',
    body,
  ].join('\n');
  const proc = Bun.spawnSync(['python3', '-c', program]);
  expect(proc.exitCode).toBe(0);
  return JSON.parse(proc.stdout.toString());
}

describe('ci autoscaler dynamic capacity', () => {
  test('reserve agents/app first, CI remaining whole CPU, measured RAM', () => {
    // queued, idle, running, avail, load1, cpu, measured_ram, reserve_cpu, reserve_ram
    const budget = (args: string) => evaluate(`mod.spawn_budget(${args})`);
    // Desktop reserve app/server: 12cpu-2 reserve, measured runner
    // tree 0.35GiB, avail 4.7 reserveRam 4 -> RAM slots 2.
    expect(budget('11, 0, 3, 4.7, None, 12, 0.35, 2, 1')).toBe(10);
    // Idle desktop takes queue up to 2x remaining CPU (20).
    expect(budget('11, 0, 0, 14, None, 12, 0.35, 2, 1')).toBe(11);
    expect(budget('40, 0, 0, 40, None, 12, 0.35, 2, 1')).toBe(20);
    // VM reserve agents: load1 49/4cpu saturates, CI spawns none.
    expect(budget('9, 0, 0, 1.9, 49, 4, 0.35, 2, 1.5')).toBe(0);
    // VM quiet: 2*(4cpu-2 agent reserve) = 4 CI slots.
    expect(budget('9, 0, 0, 6, 1, 4, 0.35, 2, 1.5')).toBe(4);
    // Unmeasured RAM: one probe runner only, no estimated budget.
    expect(budget('9, 0, 0, 14, None, 12, None, 2, 1')).toBe(1);
    expect(budget('9, 0, 1, 14, None, 12, None, 2, 1')).toBe(0);
    // Reserve RAM never spent.
    expect(budget('7, 0, 1, 0.9, 1, 12, 0.35, 2, 1')).toBe(0);
    // Disk gate (desktop C: full 2027-01-01): no spawn at or
    // below the free-disk floor even with CPU/RAM headroom;
    // above the floor and unmeasurable (None) spawn normally.
    expect(budget('11, 0, 0, 14, None, 12, 0.35, 2, 1, disk_free_gb=5, min_free_disk_gb=20')).toBe(
      0,
    );
    expect(budget('11, 0, 0, 14, None, 12, 0.35, 2, 1, disk_free_gb=20, min_free_disk_gb=20')).toBe(
      0,
    );
    expect(
      budget('11, 0, 0, 14, None, 12, 0.35, 2, 1, disk_free_gb=200, min_free_disk_gb=20'),
    ).toBe(11);
    expect(budget('11, 0, 0, 14, None, 12, 0.35, 2, 1, disk_free_gb=None')).toBe(11);
    // Stale-spawn path honours the same disk floor.
    expect(evaluate('mod.stale_spawn_budget(14, 0, 0, 40, None, 12, 0.35, disk_free_gb=1)')).toBe(
      0,
    );
    // Idle runners cover queue.
    expect(budget('2, 2, 0, 20, 1, 4, 0.35, 2, 1.5')).toBe(0);
    // Mac same as desktop (2027-01-01): macOS load1 19-62 at 68%
    // CPU idle blocked every spawn; load signal is Linux-only, so
    // 8cpu-2 reserve, avail 10.18, reserveRam 2, measured 0.91
    // gives RAM slots 8, queue 7 spawns 7.
    expect(evaluate("mod.load_signal('darwin')")).toBeNull();
    expect(evaluate("mod.load_signal('win32')")).toBeNull();
    expect(budget('7, 0, 0, 10.18, None, 8, 0.91, 2, 2')).toBe(7);
    // macOS avail from vm_stat: (100000+500000+10000+40000) pages
    // at 16384 B = 9.92 GiB; canonical mem_gb read /proc only, so
    // Mac avail was None and RAM reserve never enforced.
    const vmStat =
      "'Mach Virtual Memory Statistics: (page size of 16384 bytes)\\n" +
      'Pages free: 100000.\\nPages inactive: 500000.\\n' +
      'Pages speculative: 10000.\\nPages purgeable: 40000.\\n' +
      "Pages active: 300000.'";
    expect(evaluate(`round(mod.parse_vm_stat_gb(${vmStat}), 2)`)).toBe(9.92);
  });

  test('reap kills only a runner proven idle, never unknown state', () => {
    // Regression (PR #1576, 2026-12-30): docs/static/Typecheck on
    // annie-vm ephemerals failed "runner lost communication",
    // declared exactly 10m after job start with no step done. The
    // old reap treated a runner absent from the list (e.g. the
    // list call itself failed) as not busy and killed it mid-job.
    const reap = (args: string) => evaluate(`mod.should_reap(${args})`);
    const idle = "{'status': 'online', 'busy': False}";
    const busy = "{'status': 'online', 'busy': True}";
    // Proven idle past the timeout reaps; young runners stay.
    expect(reap(`10000, ${idle}`)).toBe(true);
    expect(reap(`10, ${idle}`)).toBe(false);
    // Busy, absent, offline, and busy-unknown all survive.
    expect(reap(`10000, ${busy}`)).toBe(false);
    expect(reap('10000, None')).toBe(false);
    expect(reap("10000, {'status': 'offline', 'busy': False}")).toBe(false);
    expect(reap("10000, {'status': 'online'}")).toBe(false);
  });

  test('orphan sweep only takes old, untracked, not-online dirs', () => {
    // Regression (2026-12-31): 109 stale instance dirs on desktop,
    // 25 on the VM. One rmtree(ignore_errors=True) aborted partway
    // and the dir record was dropped, so nothing retried; dirs
    // from crashed/restarted autoscalers were never swept at all.
    const sweep = (args: string) => evaluate(`mod.should_sweep(${args})`);
    const old = 'mod.ORPHAN_AGE + 1';
    expect(sweep(`${old}, None, False`)).toBe(true);
    expect(sweep(`${old}, {'status': 'offline'}, False`)).toBe(true);
    // Young, tracked, or still registered online: never swept.
    expect(sweep('10, None, False')).toBe(false);
    expect(sweep(`${old}, None, True`)).toBe(false);
    expect(sweep(`${old}, {'status': 'online', 'busy': True}, False`)).toBe(false);
    expect(sweep(`${old}, {'status': 'online', 'busy': False}, False`)).toBe(false);
  });

  test('delete_instance removes read-only trees and verifies gone', () => {
    const program = [
      'import importlib.util, json, os, pathlib, stat, tempfile',
      `spec = importlib.util.spec_from_file_location("autoscaler", ${JSON.stringify(autoscaler)})`,
      'mod = importlib.util.module_from_spec(spec)',
      'spec.loader.exec_module(mod)',
      "d = tempfile.mkdtemp(prefix='eph-del-')",
      "p = pathlib.Path(d) / 'obj'",
      "p.write_text('x')",
      'p.chmod(stat.S_IRUSR)',
      'ok = mod.delete_instance(d, attempts=3, delay=0)',
      'print(json.dumps([ok, os.path.exists(d)]))',
    ].join('\n');
    const proc = Bun.spawnSync(['python3', '-c', program]);
    expect(proc.exitCode).toBe(0);
    expect(JSON.parse(proc.stdout.toString())).toEqual([true, false]);
  });

  test('queued_jobs paginates runs and jobs exactly, dedupes transitioned runs', () => {
    // 101 queued runs (past one page) + run 100 also reported
    // in_progress (transitioned between queries); run 100 alone has
    // 102 jobs (past one page), 101 of them queued dockflow-ci.
    // The old per_page=10/100 first-page reads capped both counts.
    const result = evaluateProgram(
      [
        'def fake_gh(path):',
        '    if "runs?status=queued" in path:',
        '        if path.endswith("&page=1"):',
        '            return {"total_count": 101, "workflow_runs": [{"id": i} for i in range(100)]}',
        '        return {"total_count": 101, "workflow_runs": [{"id": 100}]}',
        '    if "runs?status=in_progress" in path:',
        '        return {"total_count": 1, "workflow_runs": [{"id": 100}]}',
        '    if "/runs/100/jobs" in path:',
        '        if path.endswith("&page=1"):',
        '            return {"total_count": 102, "jobs": [{"status": "queued", "labels": ["dockflow-ci"]}] * 100}',
        '        return {"total_count": 102, "jobs": [{"status": "queued", "labels": ["dockflow-ci"]}, {"status": "queued", "labels": ["ubuntu-24.04"]}]}',
        '    return {"total_count": 0, "jobs": []}',
        'mod.gh = fake_gh',
        'mod._mod.gh = fake_gh',
        'print(json.dumps(mod.queued_jobs()))',
      ].join('\n'),
    );
    expect(result).toBe(101);
  });

  test('backoff honours Retry-After and rate reset, else exponential capped', () => {
    // Regression (2027-01-01): fixed 120s sleep after a 403
    // stranded an idle Mac (81% idle, 0 runners) while desktop
    // disk saturated; three hosts on one token must back off
    // per server hints with jitter, not retry in lockstep.
    const backoff = (args: string) => evaluate(`mod.backoff_seconds(${args})`);
    expect(backoff('1, 300, None, 1000, 15, 900, 0')).toBe(300);
    expect(backoff('1, None, 1600, 1000, 15, 900, 0')).toBe(600);
    expect(backoff('1, None, None, 1000, 15, 900, 0')).toBe(15);
    expect(backoff('3, None, None, 1000, 15, 900, 0')).toBe(60);
    expect(backoff('20, None, None, 1000, 15, 900, 0')).toBe(900);
    expect(backoff('1, 5, None, 1000, 15, 900, 2')).toBe(17);
  });

  test('parse_gh_response extracts status, retry and etag headers', () => {
    const parsed = evaluateProgram(
      [
        'text = \'HTTP/2.0 403 Forbidden\\r\\nRetry-After: 120\\r\\nETag: W/"abc"\\r\\n\\r\\n{"message":"rate"}\'',
        'status, headers, body = mod.parse_gh_response(text)',
        'print(json.dumps([status, headers.get("retry-after"), headers.get("etag"), body]))',
      ].join('\n'),
    );
    expect(parsed).toEqual([403, '120', 'W/"abc"', '{"message":"rate"}']);
  });

  test('stale spawn is bounded by last known deficit and capacity', () => {
    // API down, last known queued=14 idle=0: Mac 8cpu-2 reserve
    // density 2 = 12 slots, RAM avail 10.18 reserve 3 (default
    // host class) measured 0.91 = 7 slots, never unbounded.
    const stale = (args: string) => evaluate(`mod.stale_spawn_budget(${args})`);
    expect(stale('14, 0, 0, 10.18, None, 8, 0.91')).toBe(7);
    expect(stale('0, 0, 0, 10.18, None, 8, 0.91')).toBe(0);
    expect(stale('None, 0, 0, 10.18, None, 8, 0.91')).toBe(0);
    // Already at capacity: no stale spawn on top.
    expect(stale('14, 0, 12, 40, None, 8, 0.35')).toBe(0);
  });

  test('queued_jobs reuses per-run cache keyed by updated_at', () => {
    // Second poll with unchanged updated_at must not re-list
    // jobs (the polling volume behind the secondary limit);
    // a changed updated_at re-lists exactly that run.
    const result = evaluateProgram(
      [
        'calls = {"jobs": 0}',
        'state = {"updated": "t1"}',
        'def fake_gh(path):',
        '    if "runs?status=queued" in path:',
        '        return {"total_count": 1, "workflow_runs": [{"id": 7, "updated_at": state["updated"]}]}',
        '    if "runs?status=in_progress" in path:',
        '        return {"total_count": 0, "workflow_runs": []}',
        '    calls["jobs"] += 1',
        '    return {"total_count": 2, "jobs": [{"status": "queued", "labels": ["dockflow-ci"]}] * 2}',
        'mod.gh = fake_gh',
        'mod._mod.gh = fake_gh',
        'first = mod.queued_jobs()',
        'second = mod.queued_jobs()',
        'state["updated"] = "t2"',
        'third = mod.queued_jobs()',
        'print(json.dumps([first, second, third, calls["jobs"]]))',
      ].join('\n'),
    );
    expect(result).toEqual([2, 2, 2, 2]);
  });

  test('delete retry never calls non-unlink funcs with one arg; nofile raised', () => {
    // Regression (Mac 2027-01-01): launchd soft limit 256 made
    // every parallel spawn/delete fail EMFILE (0 Mac runners, 138
    // instance dirs), and pre-3.12 rmtree reporting os.open
    // failures made _chmod_and_retry raise TypeError masking the
    // real error. Non-unlink funcs re-raise the original error.
    const result = evaluateProgram(
      [
        'import os, tempfile',
        'd = tempfile.mkdtemp(prefix="eph-chmod-")',
        'try:',
        '    mod._chmod_and_retry(os.open, d, OSError(24, "Too many open files"))',
        '    outcome = "no-raise"',
        'except OSError as e:',
        '    outcome = e.errno',
        'print(json.dumps([outcome, mod.raise_nofile() >= 1024]))',
      ].join('\n'),
    );
    expect(result).toEqual([24, true]);
  });

  test('caffeinate held exactly while Mac runners run; poll is economical', () => {
    // Patrik: Mac used automatically when on (caffeine/open) —
    // idle-sleep held only while children run, never as a power
    // policy. Poll 30s/host (was 15s on three hosts, secondary
    // rate limit) with cache+ETag doing the rest.
    const want = (args: string) => evaluate(`mod.want_caffeinate(${args})`);
    expect(want("'darwin', 3")).toBe(true);
    expect(want("'darwin', 0")).toBe(false);
    expect(want("'linux', 3")).toBe(false);
    const cfg = JSON.parse(
      readFileSync(path.join(import.meta.dir, '../../ci-runners/config.json'), 'utf8'),
    );
    for (const host of Object.values(cfg.hosts) as { pollSeconds: number }[]) {
      expect(host.pollSeconds).toBeGreaterThanOrEqual(30);
    }
    expect(cfg.dynamic.runnersPerRemainingCpu).toBe(2);
  });

  test('singleton lock: live holder blocks, stale/reused-pid lock is taken over', () => {
    // Regression (desktop 2027-01-01): stopping the Scheduled
    // Task killed the PowerShell launcher, orphaned its python
    // child, and two autoscalers polled/spawned on one host.
    // Regression (VM 2027-01-02): after a VM replacement the pid
    // in a stale lock was reused by apt's https method and the
    // autoscaler crash-looped against its own lock, because a
    // live pid alone counted as a holder. The holder's command
    // line must actually be an autoscaler (Linux /proc; where
    // /proc is absent the check stays conservative and blocks).
    const result = evaluateProgram(
      [
        'import os, pathlib, subprocess, sys, tempfile, time',
        'tmp = tempfile.mkdtemp(prefix="eph-lock-")',
        'lock = os.path.join(tmp, ".autoscaler.lock")',
        'holder_py = os.path.join(tmp, "autoscaler-holder.py")',
        'pathlib.Path(holder_py).write_text("import time; time.sleep(60)")',
        'holder = subprocess.Popen([sys.executable, holder_py])',
        'reused = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"])',
        'try:',
        '    first = mod.acquire_singleton(lock)',
        '    pathlib.Path(lock).write_text(str(holder.pid))',
        '    blocked = mod.acquire_singleton(lock)',
        '    pathlib.Path(lock).write_text(str(reused.pid))',
        '    reused_takeover = mod.acquire_singleton(lock)',
        '    pathlib.Path(lock).write_text("999999")',
        '    stale = mod.acquire_singleton(lock)',
        '    print(json.dumps([first, blocked, reused_takeover, stale, sys.platform.startswith("linux")]))',
        'finally:',
        '    holder.terminate(); reused.terminate()',
      ].join('\n'),
    );
    const [first, blocked, reusedTakeover, stale, linux] = result as boolean[];
    expect([first, blocked, stale]).toEqual([true, false, true]);
    expect(reusedTakeover).toBe(linux);
  });

  test('queued_jobs is unknown (None), never partial, when a page fails', () => {
    const result = evaluateProgram(
      [
        'def fake_gh(path):',
        '    if "runs?status=" in path:',
        '        if "status=queued" in path:',
        '            return {"total_count": 1, "workflow_runs": [{"id": 7}]}',
        '        return {"total_count": 0, "workflow_runs": []}',
        '    if path.endswith("&page=1"):',
        '        return {"total_count": 101, "jobs": [{"status": "queued", "labels": ["dockflow-ci"]}] * 100}',
        '    return None',
        'mod.gh = fake_gh',
        'mod._mod.gh = fake_gh',
        'print(json.dumps(mod.queued_jobs()))',
      ].join('\n'),
    );
    expect(result).toBeNull();
  });

  test('cleanup: ENOENT mid-delete is success; backlog gate stops spawn', () => {
    // Regression (2027-01-01): 149 leaked instance dirs desktop
    // (1 online), 67 Mac (8 online), 2 VM (0 online); desktop disk
    // filled. rmtree aborted the whole tree on ENOENT for
    // already-gone files and restarted 5x; orphan sweep waited
    // 3600s; spawn never checked the delete backlog (disk floor
    // dynamic.minFreeDiskGb already landed separately).
    const result = evaluateProgram(
      [
        'import os, tempfile, pathlib',
        'gone = os.path.join(tempfile.mkdtemp(prefix="eph-enoent-"), "missing")',
        'enoent_ok = mod._chmod_and_retry(os.remove, gone, FileNotFoundError(2, "gone"))',
        'enoent_listdir = mod._chmod_and_retry(os.listdir, gone, FileNotFoundError(3, "gone"))',
        'd = tempfile.mkdtemp(prefix="eph-tree-")',
        'pathlib.Path(d, "a.txt").write_text("x")',
        'tree_ok = mod.delete_instance(d, attempts=2, delay=0)',
        'link_parent = tempfile.mkdtemp(prefix="eph-link-")',
        'real = os.path.join(link_parent, "real"); os.mkdir(real)',
        'pathlib.Path(real, "keep.txt").write_text("x")',
        'link = os.path.join(link_parent, "host-eph-link")',
        'os.symlink(real, link)',
        'link_ok = mod.delete_instance(link, attempts=2, delay=0)',
        'kept = os.path.exists(os.path.join(real, "keep.txt"))',
        // Backlog above maxPendingDeletes stops spawn (and stale
        // spawn); at the bound spawning proceeds.
        'backlog_gate = mod.spawn_budget(9, 0, 0, 14, None, 12, 0.35, 2, 1, backlog=9, max_pending_deletes=8)',
        'at_bound = mod.spawn_budget(9, 0, 0, 14, None, 12, 0.35, 2, 1, backlog=8, max_pending_deletes=8)',
        'stale_gate = mod.stale_spawn_budget(9, 0, 0, 14, None, 12, 0.35, backlog=99)',
        'print(json.dumps([enoent_ok, enoent_listdir, tree_ok, link_ok, kept, backlog_gate, at_bound, stale_gate, mod.ORPHAN_AGE, mod.MAX_PENDING_DELETES]))',
      ].join('\n'),
    );
    expect(result).toEqual([true, true, true, true, true, 0, 9, 0, 300, 8]);
    const cfg = JSON.parse(
      readFileSync(path.join(import.meta.dir, '../../ci-runners/config.json'), 'utf8'),
    );
    expect(cfg.orphanAgeSeconds).toBeLessThanOrEqual(300);
    expect(cfg.cleanup.maxPendingDeletes).toBe(8);
    // One canonical disk floor; no per-host duplicate knob.
    expect(cfg.dynamic.minFreeDiskGb).toBe(20);
    for (const host of Object.values(cfg.hosts) as Record<string, unknown>[]) {
      expect(host.reserveDiskGb).toBeUndefined();
    }
  });

  test('spawn failure queues its dir; born stamp ages orphans; spawning protected', () => {
    // Regression (2027-01-01): an uncaught spawn failure leaked
    // its instance dir with no delete record, and copytree
    // template mtimes made dir age lie. Any spawn failure now
    // queues the dir, .autoscaler-born stamps true age, and the
    // spawning registry keeps the 300s orphan sweep off
    // in-flight spawns.
    const result = evaluateProgram(
      [
        'import contextlib, io, os, pathlib, tempfile, time',
        'base = tempfile.mkdtemp(prefix="eph-spawn-")',
        'template = os.path.join(base, "template"); os.mkdir(template)',
        'pathlib.Path(template, "bin.txt").write_text("x")',
        'mod._mod.TEMPLATE = template',
        'mod._mod.free_disk_gb = lambda: 100.0',
        'mod._mod.gh = lambda *a: {"token": "test-token"}',
        'queued = []',
        'mod._mod.queue_delete = queued.append',
        // No config.sh in the template: _spawn_inner raises after
        // copytree; the wrapper must queue the dir for delete.
        'with contextlib.redirect_stdout(io.StringIO()): mod.spawn()',
        'instances = os.path.join(base, "runner-instances")',
        'names = os.listdir(instances)',
        'born = os.path.exists(os.path.join(instances, names[0], ".autoscaler-born"))',
        'spawn_queued = len(queued) == 1 and queued[0].endswith(names[0])',
        // Orphan aged by born stamp (mtime is fresh): swept.
        'pathlib.Path(instances, names[0], ".autoscaler-born").write_text(str(time.time() - 1000))',
        'queued.clear()',
        'with contextlib.redirect_stdout(io.StringIO()): mod.sweep_orphans([])',
        'swept = len(queued) == 1',
        // Same old dir while spawning: never swept.
        'queued.clear()',
        'mod._mod._spawning.add(names[0])',
        'with contextlib.redirect_stdout(io.StringIO()): mod.sweep_orphans([])',
        'protected = queued == []',
        'print(json.dumps([born, spawn_queued, swept, protected]))',
      ].join('\n'),
    );
    expect(result).toEqual([true, true, true, true]);
  });

  test('pending-delete retry backs off exponentially, capped', () => {
    // Deployed on all hosts 2027-01-01 (locked _work dir, WinError
    // 32, flooded the desktop log); canonical must carry it so a
    // reinstall from .dev does not regress cleanup.
    const delay = (n: number) => evaluate(`mod.delete_retry_delay(${n})`);
    expect(delay(1)).toBe(30);
    expect(delay(2)).toBe(60);
    expect(delay(3)).toBe(120);
    expect(delay(10)).toBe(300);
  });

  test('stale offline own-prefix registrations deregister after 600s', () => {
    const result = evaluateProgram(
      [
        'import contextlib, io, json',
        'deleted = []',
        'mod._mod.gh = lambda *a: deleted.append(a)',
        'mod._mod.HOST = "desktop"',
        'runners = [{"name": "desktop-eph-1", "status": "offline", "id": 7},',
        '           {"name": "other-1", "status": "offline", "id": 8},',
        '           {"name": "desktop-eph-2", "status": "online", "id": 9}]',
        'with contextlib.redirect_stdout(io.StringIO()):',
        '    mod.sweep_offline_registrations(runners, now=1000.0)',
        '    early = list(deleted)',
        '    mod.sweep_offline_registrations(runners, now=1700.0)',
        'print(json.dumps([early, deleted]))',
      ].join('\n'),
    );
    expect(result).toEqual([
      [],
      [['-X', 'DELETE', 'repos/marius-patrik/DockFlow/actions/runners/7']],
    ]);
  });
});
