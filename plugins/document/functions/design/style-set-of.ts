import type { DocumentDesign } from '@dockflow/lib/document-types';
import { STYLE_SETS, type StyleSet } from './design-catalogue';

export function styleSetOf(design: DocumentDesign): StyleSet {
  return STYLE_SETS.find((set) => set.id === design.styleSet) ?? STYLE_SETS[0]!;
}
