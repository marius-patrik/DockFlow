import type { TiptapNode } from '@dockflow/lib/document-types';
import type { NoteKind } from './references';
import { cloneDoc } from './references-clone-doc';
import { str } from './references-str';
import { walkNodes } from './walk-nodes';

/** Convert notes between footnote/endnote (all, or the given ids). */
export function convertNotes(
  doc: TiptapNode,
  to: NoteKind,
  ids?: string[],
): { doc: TiptapNode; converted: number } {
  const next = cloneDoc(doc);
  let converted = 0;
  walkNodes(next, (node) => {
    if (node.type !== 'footnoteReference') return;
    if (ids && !ids.includes(str(node.attrs?.id, 100))) return;
    node.attrs = { ...(node.attrs ?? {}), kind: to };
    converted += 1;
  });
  return { doc: next, converted };
}
