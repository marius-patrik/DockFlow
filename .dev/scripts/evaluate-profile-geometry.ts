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
  // Shell spacing is the assertion: a rail pitch alone (or a dock
  // offset alone) never proves the chrome junctions sit on the token,
  // and a missing main card / main inset means the card junction went
  // unmeasured. Silence on any of these is a failure, not a pass.
  if (!Number.isFinite(input.spacing) || input.spacing <= 0)
    problems.push(`shell spacing token unobserved (${input.spacing}px)`);
  // A profile may hide every chrome region (windows: titlebar,
  // statusbar and sidebar all off); then there is no junction to
  // measure and the main-inset + pinned measurements carry coverage.
  // Regions present but unmeasured is still a failure.
  if (input.regions.length > 0 && !kinds.has('region-inset') && !kinds.has('sibling-gap'))
    problems.push('no shell junction spacing measurement (region inset or sibling gap)');
  // The shell frame must fill the viewport exactly; a reserved root
  // scrollbar gutter once put 10px on the right edge alone while
  // every interior junction stayed exact (issue #1824). Absence is
  // a failure, not a skip: without the root rect the window edges
  // went unmeasured.
  if (!input.shellRoot) problems.push('shell root not collected');
  else if (!kinds.has('shell-inset'))
    problems.push('shell root present but no shell-inset measurement');
  if (!input.mainCard) problems.push('main card not collected');
  else if (!kinds.has('main-inset'))
    problems.push('main card present but no main-inset measurement');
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
