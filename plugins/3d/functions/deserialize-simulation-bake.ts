import {
  MAX_SIMULATION_FRAMES,
  MAX_SIMULATION_SUBSTEPS,
  type SimulationZoneResult,
  type ZoneIssue,
  type ZoneState,
  type ZoneStateItem,
} from './simulation-repeat-zones';
import { copyState } from './simulation-repeat-zones-copy-state';
import { validateZoneState } from './validate-zone-state';

function recordIssue(message: string): ZoneIssue {
  return { code: 'bake-record-invalid', message };
}

/**
 * Restore a persisted bake. Junk-tolerant about unknown keys,
 * fail-closed about everything the playback path trusts: version,
 * frame span and substeps in range, exactly one entry per frame
 * in the span, and every state revalidated against the declared
 * items. Any defect refuses the whole record — a partially
 * restored bake would scrub as if it were complete.
 */

/**
 * Restore a persisted bake. Junk-tolerant about unknown keys,
 * fail-closed about everything the playback path trusts: version,
 * frame span and substeps in range, exactly one entry per frame
 * in the span, and every state revalidated against the declared
 * items. Any defect refuses the whole record — a partially
 * restored bake would scrub as if it were complete.
 */
export function deserializeSimulationBake(
  items: readonly ZoneStateItem[],
  record: unknown,
): SimulationZoneResult {
  const refuse = (issues: ZoneIssue[]): SimulationZoneResult => ({
    ok: false,
    issues,
    bake: undefined,
  });
  if (typeof record !== 'object' || record === null || Array.isArray(record)) {
    return refuse([recordIssue('Bake record is not an object.')]);
  }
  const raw = record as Record<string, unknown>;
  if (raw.version !== 1) {
    return refuse([recordIssue(`Unsupported bake record version ${JSON.stringify(raw.version)}.`)]);
  }
  if (typeof raw.inputKey !== 'string') {
    return refuse([recordIssue('Bake record inputKey is not a string.')]);
  }
  const { startFrame, endFrame, substeps } = raw;
  if (
    !Number.isInteger(startFrame) ||
    !Number.isInteger(endFrame) ||
    (endFrame as number) - (startFrame as number) + 1 < 1 ||
    (endFrame as number) - (startFrame as number) + 1 > MAX_SIMULATION_FRAMES
  ) {
    return refuse([
      recordIssue(`Bake record frame span ${String(startFrame)}..${String(endFrame)} is invalid.`),
    ]);
  }
  if (
    !Number.isInteger(substeps) ||
    (substeps as number) < 1 ||
    (substeps as number) > MAX_SIMULATION_SUBSTEPS
  ) {
    return refuse([recordIssue(`Bake record substeps ${String(substeps)} are invalid.`)]);
  }
  const span = (endFrame as number) - (startFrame as number) + 1;
  if (!Array.isArray(raw.frames) || raw.frames.length !== span) {
    return refuse([
      recordIssue(
        `Bake record must carry exactly ${span} frames, got ${Array.isArray(raw.frames) ? raw.frames.length : 'none'}.`,
      ),
    ]);
  }
  const frames = new Map<number, ZoneState>();
  for (const entry of raw.frames as unknown[]) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      return refuse([recordIssue('Bake record frame entry is not an object.')]);
    }
    const { frame, state } = entry as Record<string, unknown>;
    if (
      !Number.isInteger(frame) ||
      (frame as number) < (startFrame as number) ||
      (frame as number) > (endFrame as number) ||
      frames.has(frame as number)
    ) {
      return refuse([
        recordIssue(`Bake record frame ${String(frame)} is out of span or duplicated.`),
      ]);
    }
    if (typeof state !== 'object' || state === null || Array.isArray(state)) {
      return refuse([recordIssue(`Bake record frame ${String(frame)} state is not an object.`)]);
    }
    const issues = validateZoneState(items, state as ZoneState);
    if (issues.length > 0) return refuse(issues);
    frames.set(frame as number, copyState(state as ZoneState));
  }
  return {
    ok: true,
    issues: [],
    bake: {
      inputKey: raw.inputKey,
      startFrame: startFrame as number,
      endFrame: endFrame as number,
      substeps: substeps as number,
      frames,
    },
  };
}

/**
 * Scrub a bake at a fractional frame (subframe interpolation):
 * float/vector items lerp between the bracketing frames, int
 * items lerp then round, bool items hold the earlier frame until
 * the next. Refuses stale inputs and frames outside the bake,
 * exactly like `bakedFrame`.
 */
