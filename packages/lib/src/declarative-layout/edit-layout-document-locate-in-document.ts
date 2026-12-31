import { locate } from '@dockflow/lib/declarative-layout/edit-layout-document-locate';
import type { LayoutDocument } from '@dockflow/lib/declarative-layout/types';
import type { Located } from '@dockflow/lib/layout/declarative-layout/edit-layout-document';

export function locateInDocument(document: LayoutDocument, id: string): Located {
  const found = locate(document.root, '$.root', null, -1, id);
  if (!found) throw new Error(`layout edit: no node with id "${id}"`);
  return found;
}
