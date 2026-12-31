import type { SectionStartType, TiptapNode } from '@dockflow/lib/document-types';
import { normalizeStartType } from './normalize-start-type';
import { blocks } from './sections-blocks';
import { breakPositions } from './sections-break-positions';
import { withDoc } from './sections-with-doc';

/** Change how the section after the nth break starts; content unmoved. */
export function setSectionStartType(
  doc: unknown,
  breakIndex: number,
  startType: SectionStartType,
): TiptapNode {
  const content = [...blocks(doc)];
  const at = breakPositions(content)[breakIndex];
  if (at === undefined) return withDoc(doc, content);
  const node = content[at] as TiptapNode;
  content[at] = {
    ...node,
    attrs: { ...node.attrs, startType: normalizeStartType(startType) },
  };
  return withDoc(doc, content);
}
