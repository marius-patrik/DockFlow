import type { DocumentDesign } from '../../document-types';
import type { ColourSet } from './design-catalogue';

export function applyColourSet(design: DocumentDesign, set: ColourSet): DocumentDesign {
  return { ...design, themeId: 'custom', colours: { ...set.colours } };
}
