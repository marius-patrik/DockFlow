import type { ProbeInput } from '../../packages/client/src/lib/geometry-probe/probe-types';
import { evaluateProfileGeometry } from './evaluate-profile-geometry';

export function reportResult(passId: string, input: ProbeInput, shot: string): boolean {
  const result = evaluateProfileGeometry(passId, input);
  for (const m of result.measurements.filter((m) => m.status === 'fail' || m.status === 'warn'))
    console.log(
      `geometry-probe ${passId}: ${m.status.toUpperCase()} [${m.kind}] ${m.label}: ${m.value} (expected ${m.expected})`,
    );
  for (const problem of result.problems) console.log(`geometry-probe ${passId}: FAIL ${problem}`);
  console.log(
    `geometry-probe ${passId}: ${result.summary.counts.pass} pass, ${result.summary.counts.warn} warn, ${result.summary.counts.fail} fail, ${result.summary.counts.info} info (${result.measurements.length} measurements, spacing ${input.spacing}px, pinned ${input.pinned?.kind ?? 'none'}) screenshot ${shot}`,
  );
  return result.ok;
}
