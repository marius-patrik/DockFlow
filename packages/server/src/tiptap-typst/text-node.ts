import type { TiptapNode } from '@dockflow/client/lib/document-types';

export function textNode(text: string, marks?: TiptapNode['marks']): TiptapNode {
  return marks?.length ? { type: 'text', text, marks } : { type: 'text', text };
}
