import type { TiptapNode } from '@dockflow/lib/document-types';

export function cloneDoc(doc: TiptapNode): TiptapNode {
  return JSON.parse(JSON.stringify(doc)) as TiptapNode;
}
