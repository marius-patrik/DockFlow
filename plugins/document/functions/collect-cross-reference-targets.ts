import type { TiptapNode } from '@dockflow/lib/document-types';
import { collectBookmarks } from './collect-bookmarks';
import { collectHeadings } from './collect-headings';
import { documentNodeText } from './document-node-text';
import { type CrossReferenceTarget, type CrossReferenceType, NUMBERED_LABELS } from './links';
import { walk } from './links-walk';

export function collectCrossReferenceTargets(doc: TiptapNode): CrossReferenceTarget[] {
  const out: CrossReferenceTarget[] = [];
  const counters = new Map<CrossReferenceType, number>();
  const nextNumber = (type: CrossReferenceType) => {
    const value = (counters.get(type) ?? 0) + 1;
    counters.set(type, value);
    return value;
  };
  for (const heading of collectHeadings(doc)) {
    out.push({
      id: heading.slug,
      type: 'heading',
      label: heading.text || heading.slug,
      text: heading.text,
      number: null,
      order: heading.order,
    });
  }
  for (const bookmark of collectBookmarks(doc)) {
    out.push({
      id: bookmark.name,
      type: 'bookmark',
      label: bookmark.name,
      text: bookmark.name,
      number: null,
      order: bookmark.order,
    });
  }
  const visitNumbered = (node: TiptapNode, order: number, type: CrossReferenceType) => {
    const number = nextNumber(type);
    const text =
      type === 'figure'
        ? String(node.attrs?.alt ?? '').trim()
        : documentNodeText(node).trim().slice(0, 120);
    out.push({
      id: `${type}-${number}`,
      type,
      label: `${NUMBERED_LABELS[type]} ${number}`,
      text,
      number,
      order,
    });
  };
  walk(doc, { order: 0 }, (node, order) => {
    if (node.type === 'image') visitNumbered(node, order, 'figure');
    else if (node.type === 'table') visitNumbered(node, order, 'table');
    else if (node.type === 'footnote') visitNumbered(node, order, 'footnote');
    else if (node.type === 'endnote') visitNumbered(node, order, 'endnote');
    else if (node.type === 'equation') visitNumbered(node, order, 'equation');
    else if (node.type === 'orderedList') {
      let itemNumber = Math.max(1, Number(node.attrs?.start ?? 1));
      for (const item of node.content ?? []) {
        if (item.type !== 'listItem') continue;
        const text = documentNodeText(item).trim().slice(0, 120);
        out.push({
          id: `numbered-item-${order}-${itemNumber}`,
          type: 'numbered-item',
          label: `${itemNumber}.`,
          text,
          number: itemNumber,
          order,
        });
        itemNumber += 1;
      }
    }
  });
  return out.sort((a, b) => a.order - b.order);
}
