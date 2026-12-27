import { SURFACE_INTRO_IDS, type SurfaceIntroId } from './surface-intro-ids';

/**
 * Parse the persisted seen-intro list. Junk (non-JSON, non-array,
 * unknown or duplicate ids) yields only the known ids, in canonical
 * order — a corrupt value re-shows intros rather than breaking a
 * surface.
 */
export function parseSeenSurfaceIntros(raw: string | null | undefined): SurfaceIntroId[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set(parsed.filter((entry): entry is string => typeof entry === 'string'));
  return SURFACE_INTRO_IDS.filter((id) => seen.has(id));
}
