import { measureGeometry } from '../../packages/client/src/lib/geometry-probe/measure-geometry';
import type { ProbeInput } from '../../packages/client/src/lib/geometry-probe/probe-types';
import { summariseMeasurements } from '../../packages/client/src/lib/geometry-probe/summarise-measurements';
import type { GeometryProfileResult } from './geometry-probe-headless';

/**
 * Engine verdict plus coverage: the named §Y assertions must actually
 * have run for this profile's surfaces, not silently skipped.
 */
export function evaluateProfileGeometry(
  profileId: string,
  input: ProbeInput,
): GeometryProfileResult {
  const measurements = measureGeometry(input);
  const summary = summariseMeasurements(measurements);
  const problems: string[] = [];
  const kinds = new Set(measurements.map((m) => m.kind));
  if (measurements.length === 0) problems.push('no measurements collected');
  if (!kinds.has('region-inset') && !kinds.has('sibling-gap') && !kinds.has('rail-pitch'))
    problems.push('no junction spacing measurement (region inset, sibling gap or rail pitch)');
  if (input.pinned?.kind === 'dock-floating' && !kinds.has('dock-offset'))
    problems.push('floating dock present but no dock-offset measurement');
  if ((input.pinned?.buttons.length ?? 0) >= 2 && !kinds.has('rail-pitch'))
    problems.push('pinned rail present but no rail-pitch measurement');
  return {
    profileId,
    measurements,
    summary,
    problems,
    ok: summary.counts.fail === 0 && problems.length === 0,
  };
}
