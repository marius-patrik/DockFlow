import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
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
  } catch (error) {
    ignoreCaughtError(
      'parse seen surface intros',
      error,
      'a corrupt seen list re-shows intros rather than breaking a surface',
    );
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set(parsed.filter((entry): entry is string => typeof entry === 'string'));
  return SURFACE_INTRO_IDS.filter((id) => seen.has(id));
}
