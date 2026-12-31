import type { TiptapNode } from '@dockflow/lib/document-types';
import { blocks } from './sections-blocks';
import { breakPositions } from './sections-break-positions';
import { withDoc } from './sections-with-doc';

/**
 * Delete the nth section break (Word semantics): the two sections
 * merge and the preceding text takes the following section's
 * formatting — i.e. the break and its stored properties go away, the
 * following section's properties now govern the merged section.
 */
export function deleteSectionBreak(doc: unknown, breakIndex: number): TiptapNode {
  const content = [...blocks(doc)];
  const at = breakPositions(content)[breakIndex];
  if (at === undefined) return withDoc(doc, content);
  content.splice(at, 1);
  return withDoc(doc, content);
}
