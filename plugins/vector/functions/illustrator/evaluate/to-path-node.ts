import type { Appearance, Subpath } from '../model';
import type { LeafNode } from './evaluate-types';

export function toPathNode(node: LeafNode, subpaths: Subpath[], appearance?: Appearance): LeafNode {
  return {
    kind: 'path',
    id: node.id,
    name: node.name,
    subpaths,
    fillRule: node.kind === 'path' ? node.fillRule : undefined,
    appearance: appearance ?? node.appearance,
    visible: node.visible,
    locked: node.locked,
    altText: node.altText,
    decorative: node.decorative,
    hyperlink: node.hyperlink,
  };
}
