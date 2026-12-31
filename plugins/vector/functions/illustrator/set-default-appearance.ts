import { cloneAppearance } from './clone-appearance';
import type { Appearance, VectorDocument } from './model';

export function setDefaultAppearance(
  doc: VectorDocument,
  appearance: Appearance | null,
): VectorDocument {
  return { ...doc, defaultAppearance: appearance ? cloneAppearance(appearance) : undefined };
}
