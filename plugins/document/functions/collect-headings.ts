import type { TiptapNode } from '@dockflow/lib/document-types';
import { documentNodeText } from './document-node-text';
import { headingSlug } from './heading-slug';
import type { HeadingEntry } from './links';
import { walk } from './links-walk';

export function collectHeadings(doc: TiptapNode): HeadingEntry[] {
  const out: HeadingEntry[] = [];
  const seen = new Map<string, number>();
  walk(doc, { order: 0 }, (node, order) => {
    if (node.type !== 'heading') return;
    const text = documentNodeText(node).trim();
    const base = headingSlug(text);
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    out.push({
      level: Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1))),
      text,
      slug: count === 1 ? base : `${base}-${count}`,
      order,
    });
  });
  return out;
}
