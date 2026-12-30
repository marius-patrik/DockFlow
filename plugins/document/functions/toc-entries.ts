import type { TiptapNode } from '@dockflow/lib/document-types';
import { documentNodeText } from './document-node-text';
import type { TocEntry, TocOptions } from './references';
import { clamp } from './references-clamp';
import { str } from './references-str';
import { slugify } from './slugify';
import { walkNodes } from './walk-nodes';

export function tocEntries(doc: TiptapNode, options: TocOptions): TocEntry[] {
  const entries: TocEntry[] = [];
  walkNodes(doc, (node) => {
    if (node.type === 'heading') {
      const level = Math.round(clamp(node.attrs?.level, 1, 6, 1));
      const text = documentNodeText(node).trim();
      if (text && level <= options.levels) {
        entries.push({ level, text, slug: slugify(text), source: 'heading' });
      }
    } else if (node.type === 'tocEntryMark') {
      const level = Math.round(clamp(node.attrs?.level, 1, 9, 1));
      const text = str(node.attrs?.text, 500).trim();
      if (text && level <= options.levels) {
        entries.push({ level, text, slug: slugify(text), source: 'tc' });
      }
    } else if (
      options.useOutlineLevels &&
      node.type === 'paragraph' &&
      typeof node.attrs?.outlineLevel === 'number'
    ) {
      const level = Math.round(clamp(node.attrs.outlineLevel, 1, 9, 1));
      const text = documentNodeText(node).trim();
      if (text && level <= options.levels) {
        entries.push({ level, text, slug: slugify(text), source: 'outline' });
      }
    }
  });
  return entries;
}
