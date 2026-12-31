import { normalizeSmartArt } from './normalize-smart-art';
import type { DocumentSmartArt } from './smartart-model';

/** Convert to text: the indented text-pane outline. */
export function smartArtToText(graphic: DocumentSmartArt): string {
  return normalizeSmartArt(graphic)
    .items.map((item) => `${'\t'.repeat(item.level)}${item.text}`)
    .join('\n');
}
