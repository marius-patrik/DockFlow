import type { TiptapNode } from '@/lib/document-types';

export function blocks(doc: unknown): TiptapNode[] {
  const content = (doc as TiptapNode | null)?.content;
  return Array.isArray(content) ? content : [];
}
