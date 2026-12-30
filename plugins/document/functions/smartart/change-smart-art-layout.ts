import { normalizeSmartArt } from './normalize-smart-art';
import type { DocumentSmartArt } from './smartart-model';

/** Change layout / colours / style, keeping every item (Word behaviour). */
export function changeSmartArtLayout(
  graphic: DocumentSmartArt,
  layoutId: string,
): DocumentSmartArt {
  return normalizeSmartArt({ ...graphic, layoutId });
}
