import type { PreviewNode } from './templates';

export function previewNodeText(node: PreviewNode): string {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(previewNodeText).join('');
}
