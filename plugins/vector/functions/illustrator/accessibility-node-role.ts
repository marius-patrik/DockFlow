import type { A11yRole } from './accessibility';
import { nodeDecorative } from './accessibility-node-decorative';
import type { VectorNode } from './model';

export function nodeRole(node: VectorNode): A11yRole {
  if (nodeDecorative(node)) return 'presentation';
  if ('hyperlink' in node && node.hyperlink) return 'link';
  if (node.kind === 'group') return 'group';
  if (node.kind === 'text') return 'text';
  return 'img';
}
