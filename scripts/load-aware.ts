/**
 * Load-aware gate helper (TODO row 112): is this machine quiet enough
 * to start a heavy command (typecheck/build/e2e)?
 *
 * Verified 2026-12-28: scripts/heavy-gate.ts self-gates only on its
 * slot semaphore (DOCKFLOW_HEAVY_SLOTS) — it never looks at system
 * load or memory, so two "allowed" heavy commands can still start on
 * a box already at load 30 with no memory headroom. This helper is
 * the missing check, standalone: wiring it into heavy-gate.ts (wait
 * for load before taking a slot) edits a tier-3 gate file
 * (scripts/risk-tier.ts) and needs human approval. Proposed wiring:
 * in heavy-gate.ts, `await waitForLoad({ timeoutMs })` before
 * acquire(), exit 75 on timeout exactly like a busy slot.
 *
 *   bun scripts/load-aware.ts            report + exit 0 ok / 75 overloaded
 *   bun scripts/load-aware.ts --wait 600 poll until ok or 600s elapse
 *   bun scripts/load-aware.ts --json
 *
 * Thresholds (env, all adjustable; invalid values are a config error,
 * exit 64 — a gate must fail closed, not silently use defaults):
 *   DOCKFLOW_LOAD_GATE=0                  disable the check entirely
 *   DOCKFLOW_LOAD_MAX_LOAD1_PER_CPU=1.5   1-min loadavg per CPU ceiling
 *   DOCKFLOW_LOAD_MAX_LOAD1=<n>           absolute 1-min loadavg ceiling
 *                                         (wins over the per-CPU value)
 *   DOCKFLOW_LOAD_MIN_AVAILABLE_MEM_PCT=10  available-memory floor, % of total
 *   DOCKFLOW_LOAD_MIN_AVAILABLE_MEM_MB=<n>  available-memory floor, MB
 *                                         (both floors must pass if set)
 *   DOCKFLOW_LOAD_POLL_MS=5000            --wait poll interval
 *
 * Available memory is MemAvailable from /proc/meminfo on Linux (what
 * can actually be allocated without swapping), falling back to
 * os.freemem() elsewhere. loadavg is [0,0,0] on Windows, so there
 * only the memory floor applies.
 */
import { readFileSync } from 'node:fs';
import os from 'node:os';

export interface LoadSample {
  load1: number;
  load5: number;
  load15: number;
  cpuCount: number;
  totalMemBytes: number;
  availableMemBytes: number;
}

export interface LoadThresholds {
  enabled: boolean;
  maxLoad1PerCpu: number;
  /** Absolute ceiling; null = derive from maxLoad1PerCpu * cpuCount. */
  maxLoad1: number | null;
  minAvailableMemPct: number;
  /** Absolute floor in bytes; 0 = unset. */
  minAvailableMemBytes: number;
  pollMs: number;
}

export interface LoadEvaluation {
  ok: boolean;
  reasons: string[];
  maxLoad1: number;
  load1PerCpu: number;
  availableMemPct: number;
}

const DEFAULTS: LoadThresholds = {
  enabled: true,
  maxLoad1PerCpu: 1.5,
  maxLoad1: null,
  minAvailableMemPct: 10,
  minAvailableMemBytes: 0,
  pollMs: 5000,
};

function parseEnvNumber(env: Record<string, string | undefined>, name: string): number | null {
  const raw = env[name];
  if (raw === undefined || raw === '') return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0)
    throw new Error(`${name}=${JSON.stringify(raw)} is not a non-negative number`);
  return value;
}

export function parseLoadThresholds(
  env: Record<string, string | undefined> = process.env,
): LoadThresholds {
  const gate = env.DOCKFLOW_LOAD_GATE?.toLowerCase();
  const maxLoad1 = parseEnvNumber(env, 'DOCKFLOW_LOAD_MAX_LOAD1');
  const minMemMb = parseEnvNumber(env, 'DOCKFLOW_LOAD_MIN_AVAILABLE_MEM_MB');
  return {
    enabled: !(gate === '0' || gate === 'off' || gate === 'false'),
    maxLoad1PerCpu:
      parseEnvNumber(env, 'DOCKFLOW_LOAD_MAX_LOAD1_PER_CPU') ?? DEFAULTS.maxLoad1PerCpu,
    maxLoad1,
    minAvailableMemPct:
      parseEnvNumber(env, 'DOCKFLOW_LOAD_MIN_AVAILABLE_MEM_PCT') ?? DEFAULTS.minAvailableMemPct,
    minAvailableMemBytes: minMemMb === null ? 0 : minMemMb * 1024 * 1024,
    pollMs: parseEnvNumber(env, 'DOCKFLOW_LOAD_POLL_MS') ?? DEFAULTS.pollMs,
  };
}

export function evaluateLoad(sample: LoadSample, thresholds: LoadThresholds): LoadEvaluation {
  const cpuCount = Math.max(1, sample.cpuCount);
  const maxLoad1 = thresholds.maxLoad1 ?? thresholds.maxLoad1PerCpu * cpuCount;
  const availableMemPct =
    sample.totalMemBytes > 0 ? (sample.availableMemBytes / sample.totalMemBytes) * 100 : 0;
  const reasons: string[] = [];
  if (!thresholds.enabled) reasons.push('load gate disabled (DOCKFLOW_LOAD_GATE=0)');
  else {
    if (sample.load1 > maxLoad1)
      reasons.push(
        `load1 ${sample.load1.toFixed(2)} > ceiling ${maxLoad1.toFixed(2)} ` +
          `(${(sample.load1 / cpuCount).toFixed(2)}/cpu, ${cpuCount} cpus)`,
      );
    if (availableMemPct < thresholds.minAvailableMemPct)
      reasons.push(
        `available memory ${availableMemPct.toFixed(1)}% < floor ${thresholds.minAvailableMemPct}%`,
      );
    if (sample.availableMemBytes < thresholds.minAvailableMemBytes)
      reasons.push(
        `available memory ${Math.round(sample.availableMemBytes / 1024 / 1024)} MB < floor ` +
          `${Math.round(thresholds.minAvailableMemBytes / 1024 / 1024)} MB`,
      );
  }
  return {
    ok: !thresholds.enabled || reasons.length === 0,
    reasons,
    maxLoad1,
    load1PerCpu: sample.load1 / cpuCount,
    availableMemPct,
  };
}

/** MemAvailable (kB in /proc/meminfo) as bytes; null when absent. */
export function parseMemAvailableBytes(meminfo: string): number | null {
  const match = /^MemAvailable:\s+(\d+)\s+kB$/m.exec(meminfo);
  return match ? Number(match[1]) * 1024 : null;
}

export function readLoadSample(): LoadSample {
  const [load1, load5, load15] = os.loadavg();
  let availableMemBytes = os.freemem();
  try {
    availableMemBytes =
      parseMemAvailableBytes(readFileSync('/proc/meminfo', 'utf8')) ?? availableMemBytes;
  } catch {
    /* not Linux / no procfs: freemem fallback stands */
  }
  return {
    load1,
    load5,
    load15,
    cpuCount: os.cpus().length || 1,
    totalMemBytes: os.totalmem(),
    availableMemBytes,
  };
}

export interface WaitForLoadOptions {
  timeoutMs: number;
  thresholds?: LoadThresholds;
  sample?: () => LoadSample;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  onWait?: (evaluation: LoadEvaluation, sample: LoadSample) => void;
}

export interface WaitForLoadResult {
  ok: boolean;
  waitedMs: number;
  sample: LoadSample;
  evaluation: LoadEvaluation;
}

/** Poll until the load check passes or the timeout elapses. */
export async function waitForLoad(options: WaitForLoadOptions): Promise<WaitForLoadResult> {
  const thresholds = options.thresholds ?? parseLoadThresholds();
  const sampleFn = options.sample ?? readLoadSample;
  const sleep = options.sleep ?? ((ms: number) => Bun.sleep(ms));
  const now = options.now ?? Date.now;
  const started = now();
  let announced = false;
  for (;;) {
    const sample = sampleFn();
    const evaluation = evaluateLoad(sample, thresholds);
    const waitedMs = now() - started;
    if (evaluation.ok || waitedMs >= options.timeoutMs)
      return { ok: evaluation.ok, waitedMs, sample, evaluation };
    if (!announced) {
      options.onWait?.(evaluation, sample);
      announced = true;
    }
    await sleep(Math.min(Math.max(1, thresholds.pollMs), options.timeoutMs - waitedMs));
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const waitAt = args.indexOf('--wait');
  let waitSec = 0;
  if (waitAt !== -1) {
    waitSec = Number(args[waitAt + 1]);
    if (!Number.isFinite(waitSec) || waitSec < 0) {
      console.error('usage: load-aware.ts [--json] [--wait <sec>]');
      process.exit(64);
    }
  }
  let thresholds: LoadThresholds;
  try {
    thresholds = parseLoadThresholds();
  } catch (error) {
    console.error(`load-aware: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(64);
  }
  const result = await waitForLoad({
    timeoutMs: waitSec * 1000,
    thresholds,
    onWait: (evaluation) => console.error(`load-aware: waiting — ${evaluation.reasons.join('; ')}`),
  });
  const { sample, evaluation } = result;
  if (asJson) {
    console.log(
      JSON.stringify(
        { ok: result.ok, waitedMs: result.waitedMs, sample, thresholds, evaluation },
        null,
        2,
      ),
    );
  } else {
    console.log(
      `load-aware: ${result.ok ? 'ok' : 'overloaded'} — load1 ${sample.load1.toFixed(2)} ` +
        `(ceiling ${evaluation.maxLoad1.toFixed(2)}, ${sample.cpuCount} cpus), ` +
        `available memory ${evaluation.availableMemPct.toFixed(1)}% ` +
        `(${Math.round(sample.availableMemBytes / 1024 / 1024)} MB)` +
        (evaluation.reasons.length ? ` — ${evaluation.reasons.join('; ')}` : ''),
    );
  }
  process.exit(result.ok ? 0 : 75); // EX_TEMPFAIL, same as heavy-gate busy
}
