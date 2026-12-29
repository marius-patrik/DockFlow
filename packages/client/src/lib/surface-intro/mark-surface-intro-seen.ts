import { SURFACE_INTRO_IDS, type SurfaceIntroId } from './surface-intro-ids';

/**
 * Return a new seen list with `id` added, deduped and in canonical
 * order. The input list is never mutated.
 */
export function markSurfaceIntroSeen(
  seen: readonly SurfaceIntroId[],
  id: SurfaceIntroId,
): SurfaceIntroId[] {
  const next = new Set<SurfaceIntroId>(seen);
  next.add(id);
  return SURFACE_INTRO_IDS.filter((candidate) => next.has(candidate));
}
