import type { DocumentDesign } from '@dockflow/lib/document-types';
import { SPACING_SETS, type SpacingSet } from './design-catalogue';

export function spacingSetOf(design: DocumentDesign): SpacingSet {
  return SPACING_SETS.find((set) => set.id === design.spacing) ?? SPACING_SETS[3]!;
}
