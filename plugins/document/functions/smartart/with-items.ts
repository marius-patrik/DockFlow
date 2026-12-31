import { normalizeSmartArt } from './normalize-smart-art';
import type { DocumentSmartArt, SmartArtItem } from './smartart-model';

export function withItems(graphic: DocumentSmartArt, items: SmartArtItem[]): DocumentSmartArt {
  return normalizeSmartArt({ ...graphic, items });
}
