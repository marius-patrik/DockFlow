import { DOCUMENT_STYLES, type DocumentStyle } from '@dockflow/lib/document/styles/document-styles';
import { headingStyleId } from '@dockflow/lib/document/styles/heading-style-id';
import { normalizeStyleId } from '@dockflow/lib/document/styles/normalize-style-id';
import type { StyleDocNode } from '@dockflow/lib/document/styles/style-shortcut-types';

/** Style ids used anywhere in a Tiptap JSON document (Styles pane "in use"). */
export function stylesInUse(
  doc: unknown,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): Set<string> {
  const used = new Set<string>();
  const walk = (node: StyleDocNode | null | undefined) => {
    if (!node || typeof node !== 'object') return;
    const paragraphStyleId = normalizeStyleId(node.attrs?.styleId, 'paragraph', catalogue);
    if (paragraphStyleId) used.add(paragraphStyleId);
    if (node.type === 'heading') {
      used.add(headingStyleId(Number(node.attrs?.level ?? 1)));
    }
    for (const mark of node.marks ?? []) {
      if (mark.type === 'characterStyle') {
        const id = normalizeStyleId(mark.attrs?.styleId, 'character', catalogue);
        if (id) used.add(id);
      }
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk(doc as StyleDocNode);
  return used;
}
