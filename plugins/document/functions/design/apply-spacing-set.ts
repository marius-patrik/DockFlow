import type { DocumentDesign } from '@dockflow/lib/document-types';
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
