import type { DocumentDesign } from '../../document-types';
import type { SpacingSet } from './design-catalogue';

export function applySpacingSet(design: DocumentDesign, set: SpacingSet): DocumentDesign {
  return {
    ...design,
    spacing: set.id,
    defaults: {
      ...design.defaults,
      spaceAfterPt: set.spaceAfterPt,
      lineSpacing: set.lineSpacing,
    },
  };
}
