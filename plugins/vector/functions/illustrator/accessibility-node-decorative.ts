import type { VectorNode } from './model';

export function nodeDecorative(node: VectorNode): boolean {
  return 'decorative' in node && node.decorative === true;
}
