import {
  MAX_REPEAT_ITERATIONS,
  type RepeatZoneResult,
  type ZoneState,
  type ZoneStateItem,
} from './simulation-repeat-zones';
import { copyState } from './simulation-repeat-zones-copy-state';
import { validateZoneState } from './validate-zone-state';

/**
 * Repeat zone: run `step` `iterations` times, threading the typed
 * state through. The step receives the 0-based iteration index and
 * the current state and returns the next state. Every intermediate
 * state is snapshotted for inspection; a step that breaks the
 * declared state shape stops the zone at that iteration with the
 * named issue, keeping the snapshots gathered so far.
 */
export function runRepeatZone(input: {
  items: readonly ZoneStateItem[];
  initial: ZoneState;
  iterations: number;
  step: (iteration: number, state: ZoneState) => ZoneState;
}): RepeatZoneResult {
  const intermediate: ZoneState[] = [];
  if (
    !Number.isInteger(input.iterations) ||
    input.iterations < 0 ||
    input.iterations > MAX_REPEAT_ITERATIONS
  ) {
    return {
      ok: false,
      issues: [
        {
          code: 'iterations-out-of-range',
          message: `Repeat iterations must be an integer in [0, ${MAX_REPEAT_ITERATIONS}], got ${input.iterations}.`,
        },
      ],
      state: copyState(input.initial),
      iterationsRun: 0,
      intermediate,
    };
  }
  const initialIssues = validateZoneState(input.items, input.initial);
  if (initialIssues.length > 0) {
    return {
      ok: false,
      issues: initialIssues,
      state: copyState(input.initial),
      iterationsRun: 0,
      intermediate,
    };
  }
  let state = copyState(input.initial);
  for (let iteration = 0; iteration < input.iterations; iteration++) {
    const next = input.step(iteration, copyState(state));
    const issues = validateZoneState(input.items, next);
    if (issues.length > 0) {
      return { ok: false, issues, state, iterationsRun: iteration, intermediate };
    }
    state = copyState(next);
    intermediate.push(copyState(state));
  }
  return { ok: true, issues: [], state, iterationsRun: input.iterations, intermediate };
}
