import type { LoadEvaluation, LoadSample, LoadThresholds } from './load-aware';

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
