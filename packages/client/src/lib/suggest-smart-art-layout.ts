import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { sourceParagraphs } from './slide-paragraph-source-paragraphs';

/** Layout suggestion from the paragraph structure alone: nested text
 * reads as a hierarchy, a short flat list as a vertical box list. */
export function suggestSmartArtLayout(shape: SlideShape): string {
  const paragraphs = sourceParagraphs(shape);
  if (paragraphs.some((p) => p.level > 0)) return 'hierarchy-list';
  if (paragraphs.length <= 5) return 'vertical-list';
  return 'basic-list';
}
