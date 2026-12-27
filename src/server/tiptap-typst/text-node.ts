import type { TiptapNode } from '../../lib/document-types';

export function textNode(text: string, marks?: TiptapNode['marks']): TiptapNode {
  return marks?.length ? { type: 'text', text, marks } : { type: 'text', text };
}
