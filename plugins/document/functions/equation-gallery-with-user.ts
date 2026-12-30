import { normalizeEquationGallery } from './normalize-equation-gallery';
import { EQUATION_GALLERY, type EquationPreset } from './symbols';

export function equationGalleryWithUser(userGallery: unknown): EquationPreset[] {
  return [...EQUATION_GALLERY, ...normalizeEquationGallery(userGallery)];
}
