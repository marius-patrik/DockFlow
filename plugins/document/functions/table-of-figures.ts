import type { TiptapNode } from '@dockflow/lib/document-types';
import { collectCaptions } from './collect-captions';
import type { TocEntry } from './references';
import { slugify } from './slugify';

/** Table of figures entries for one caption label. */
export function tableOfFigures(doc: TiptapNode, label = 'Figure'): TocEntry[] {
  return collectCaptions(doc)
    .filter((caption) => caption.label === label)
    .map((caption) => ({
      level: 1,
      text: caption.display,
      slug: slugify(caption.display),
      source: 'tc' as const,
    }));
}
