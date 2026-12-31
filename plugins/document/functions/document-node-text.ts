import type { TiptapNode } from '@dockflow/lib/document-types';

export function documentNodeText(node: TiptapNode): string {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(documentNodeText).join('');
}
