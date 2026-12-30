import { normalizeEquationGallery } from './normalize-equation-gallery';
import type { EquationPreset } from './symbols';

export function removeEquationFromGallery(gallery: unknown, id: string): EquationPreset[] {
  return normalizeEquationGallery(gallery).filter((entry) => entry.id !== id);
}
