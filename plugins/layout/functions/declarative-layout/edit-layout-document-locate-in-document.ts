import type { Located } from '@dockflow/lib/declarative-layout/edit-layout-document';
import type { LayoutDocument } from '@dockflow/lib/declarative-layout/types';
import { locate } from './edit-layout-document-locate';

export function locateInDocument(document: LayoutDocument, id: string): Located {
  const found = locate(document.root, '$.root', null, -1, id);
  if (!found) throw new Error(`layout edit: no node with id "${id}"`);
  return found;
}
