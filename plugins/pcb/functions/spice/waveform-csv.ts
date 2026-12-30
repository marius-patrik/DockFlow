import type { SimulationResult } from './spice-types';

export function waveformCsv(result: SimulationResult): string {
  const header = [result.sweep.name, ...result.traces.map((trace) => trace.name)].join(',');
  const rows = result.sweep.values.map((sweepValue, index) =>
    [sweepValue, ...result.traces.map((trace) => trace.values[index] ?? '')].join(','),
  );
  return `${header}\n${rows.join('\n')}\n`;
}
