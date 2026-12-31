import { nodeAlt } from './accessibility-node-alt';
import type { VectorNode } from './model';

export function accessibleName(node: VectorNode): string {
  const alt = nodeAlt(node);
  if (alt) return alt;
  if (node.kind === 'text' && 'text' in node && typeof node.text === 'string' && node.text.trim())
    return node.text.trim().slice(0, 80);
  return node.name?.trim() || node.kind;
}
