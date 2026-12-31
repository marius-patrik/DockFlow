import type { SimulationBake, SimulationBakeRecord, ZoneIssue } from './simulation-repeat-zones';
import { copyState } from './simulation-repeat-zones-copy-state';

export function serializeSimulationBake(bake: SimulationBake): SimulationBakeRecord {
  return {
    version: 1,
    inputKey: bake.inputKey,
    startFrame: bake.startFrame,
    endFrame: bake.endFrame,
    substeps: bake.substeps,
    frames: [...bake.frames.entries()]
      .sort(([a], [b]) => a - b)
      .map(([frame, state]) => ({ frame, state: copyState(state) })),
  };
}

function _recordIssue(message: string): ZoneIssue {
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
