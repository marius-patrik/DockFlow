import type { VectorNode } from './model';

export function nodeAlt(node: VectorNode): string {
  return 'altText' in node && typeof node.altText === 'string' ? node.altText.trim() : '';
}
