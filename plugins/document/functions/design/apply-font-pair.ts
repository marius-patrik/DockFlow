import type { DocumentDesign } from '@dockflow/lib/document-types';
import type { FontPair } from './design-catalogue';

export function applyFontPair(design: DocumentDesign, pair: FontPair): DocumentDesign {
  return {
    ...design,
    themeId: 'custom',
    fonts: { heading: pair.heading, body: pair.body },
    defaults: { ...design.defaults, fontFamily: pair.body },
  };
}
