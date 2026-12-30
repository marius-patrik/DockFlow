import { copyNodes } from './copy-nodes';
import { deleteNodes } from './delete-nodes';
import type { VectorDocument } from './model';
import type { ClipboardPayload } from './selection';

/** Cut: copy payload + document without the cut nodes. */
export function cutNodes(
  doc: VectorDocument,
  ids: string[],
): { document: VectorDocument; clipboard: ClipboardPayload } {
  return { document: deleteNodes(doc, ids), clipboard: copyNodes(doc, ids) };
}
