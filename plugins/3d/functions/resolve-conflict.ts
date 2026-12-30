import type { ConflictEdit } from './performance';
import type { BlenderPerformance } from './scene-types';

/** Deterministic conflict resolution: last writer wins; equal
 * timestamps break by actor id so every client agrees. */
export function resolveConflict(state: BlenderPerformance, edits: ConflictEdit[]) {
  const sorted = [...edits].sort((a, b) =>
    state.collaboration.conflictStrategy === 'actorTiebreak'
      ? a.actorId.localeCompare(b.actorId) || a.at - b.at
      : a.at - b.at || a.actorId.localeCompare(b.actorId),
  );
  const winner = sorted[sorted.length - 1] ?? null;
  return { strategy: state.collaboration.conflictStrategy, winner, contenders: edits.length };
}
