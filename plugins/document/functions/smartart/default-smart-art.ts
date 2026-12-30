import { normalizeSmartArt } from './normalize-smart-art';
import { sampleSmartArtItems } from './sample-smart-art-items';
import type { DocumentSmartArt } from './smartart-model';

export function defaultSmartArt(layoutId = 'vertical-list'): DocumentSmartArt {
  return normalizeSmartArt({ layoutId, items: sampleSmartArtItems(layoutId) });
}
