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
});
