import { describe, expect, test } from 'bun:test';
import path from 'node:path';

/**
 * Regression (PR #1576, 2026-12-30): autoscaler capacity was the
 * cpu count with no headroom gate, so 4 heavy portable jobs spawned
 * on the 4-cpu / 8 GiB agent VM, available RAM fell under 0.7 GiB,
 * Verify (static) took 15.5m and Typecheck was killed by its job
 * timeout. Capacity is RAM-derived and spawning is headroom-gated;
 * excess jobs queue for another host.
 */
const autoscaler = path.join(import.meta.dir, '../../ops/ci-autoscaler.py');

function evaluate(expression: string): unknown {
  const program = [
    'import importlib.util, json',
    `spec = importlib.util.spec_from_file_location("autoscaler", ${JSON.stringify(autoscaler)})`,
    'mod = importlib.util.module_from_spec(spec)',
    'spec.loader.exec_module(mod)',
    `print(json.dumps(${expression}))`,
  ].join('\n');
  const proc = Bun.spawnSync(['python3', '-c', program]);
  expect(proc.exitCode).toBe(0);
  return JSON.parse(proc.stdout.toString());
}

describe('ci autoscaler capacity', () => {
  test('capacity is bounded by RAM as well as cpu', () => {
    // 4-cpu / 7.8 GiB agent VM: 1 runner, not 4.
    expect(evaluate('mod.capacity_for(4, 7.8)')).toBe(1);
    expect(evaluate('mod.capacity_for(4, 8)')).toBe(2);
    // Large host stays cpu-bound; tiny host still runs one.
    expect(evaluate('mod.capacity_for(16, 64)')).toBe(16);
    expect(evaluate('mod.capacity_for(8, 2)')).toBe(1);
    expect(evaluate('mod.capacity_for(4, None)')).toBe(4);
  });

  test('spawn budget queues jobs when RAM or load headroom is gone', () => {
    // queued, idle, running, capacity, avail_gb, load1, cpu_count
    const budget = (args: string) => evaluate(`mod.spawn_budget(${args})`);
    // Healthy host spawns up to capacity.
    expect(budget('7, 0, 0, 2, 20, 1, 4')).toBe(2);
    // Idle runners already cover the queue.
    expect(budget('2, 2, 0, 2, 20, 1, 4')).toBe(0);
    // PR #1576 VM state: under 1 GiB available, load far past cpu.
    expect(budget('7, 0, 0, 2, 0.6, 30, 4')).toBe(0);
    // RAM for exactly one more runner.
    expect(budget('7, 0, 0, 2, 4, 1, 4')).toBe(1);
    // Load alone gates spawning even with RAM free.
    expect(budget('7, 0, 0, 2, 20, 9, 4')).toBe(0);
    // At capacity nothing spawns.
    expect(budget('7, 0, 2, 2, 20, 1, 4')).toBe(0);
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
});
