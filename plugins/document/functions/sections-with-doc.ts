import type { TiptapNode } from '@dockflow/lib/document-types';

export function withDoc(doc: unknown, content: TiptapNode[]): TiptapNode {
  const base = doc && typeof doc === 'object' ? (doc as TiptapNode) : { type: 'doc' };
  return { ...base, type: 'doc', content };
}
