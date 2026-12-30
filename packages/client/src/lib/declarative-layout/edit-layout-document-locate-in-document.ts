import type { Located } from '@dockflow/plugin-layout/functions/declarative-layout/edit-layout-document';
import { locate } from './edit-layout-document-locate';
import type { LayoutDocument } from './types';

export function locateInDocument(document: LayoutDocument, id: string): Located {
  const found = locate(document.root, '$.root', null, -1, id);
  if (!found) throw new Error(`layout edit: no node with id "${id}"`);
  return found;
}
