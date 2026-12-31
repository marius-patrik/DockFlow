import { parseLoadThresholds } from './parse-load-thresholds';
import { waitForLoad } from './wait-for-load';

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

export const DEFAULTS: LoadThresholds = {
  enabled: true,
  maxLoad1PerCpu: 1.5,
  maxLoad1: null,
  minAvailableMemPct: 10,
  minAvailableMemBytes: 0,
  pollMs: 5000,
};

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
