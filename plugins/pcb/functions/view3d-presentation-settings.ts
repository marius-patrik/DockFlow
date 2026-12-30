import { normalizePresentation, type View3dPresentation } from '@/lib/kicad/view3d';

/** Validate an unknown synced/mirrored 3D presentation; null when unusable. */
export function parseView3dPresentation(value: unknown): View3dPresentation | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return normalizePresentation(value);
}
