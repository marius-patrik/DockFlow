import { defaultSmartArt } from './default-smart-art';
import type { DocumentSmartArt } from './smartart-model';

export function resetSmartArt(graphic: DocumentSmartArt): DocumentSmartArt {
  return defaultSmartArt(graphic.layoutId);
}
