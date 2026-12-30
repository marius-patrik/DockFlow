import type { TiptapNode } from '@dockflow/lib/document-types';
import { classifyHref } from './classify-href';
import type { HyperlinkEntry } from './links';
import { walk } from './links-walk';

export function collectHyperlinks(doc: TiptapNode): HyperlinkEntry[] {
  const out: HyperlinkEntry[] = [];
  walk(doc, { order: 0 }, (node, order) => {
    if (node.type !== 'text') return;
    const link = (node.marks ?? []).find((mark) => mark.type === 'link');
    const href = String(link?.attrs?.href ?? '');
    if (!link || !href) return;
    out.push({
      href,
      kind: classifyHref(href),
      text: node.text ?? '',
      tooltip: typeof link.attrs?.title === 'string' ? link.attrs.title : null,
      target: typeof link.attrs?.target === 'string' ? link.attrs.target : null,
      order,
    });
  });
  return out;
}
