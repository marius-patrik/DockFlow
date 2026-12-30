import type { TiptapNode } from '@dockflow/lib/document-types';
import { NOTE_KINDS } from './references';
import { cloneDoc } from './references-clone-doc';
import { oneOf } from './references-one-of';
import { walkNodes } from './walk-nodes';

/** Swap every footnote to endnote and vice versa. */
export function swapNotes(doc: TiptapNode): TiptapNode {
  const next = cloneDoc(doc);
  walkNodes(next, (node) => {
    if (node.type !== 'footnoteReference') return;
    const kind = oneOf(node.attrs?.kind, NOTE_KINDS, 'footnote');
    node.attrs = { ...(node.attrs ?? {}), kind: kind === 'footnote' ? 'endnote' : 'footnote' };
  });
  return next;
}
