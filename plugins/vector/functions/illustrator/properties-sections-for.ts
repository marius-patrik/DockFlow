import type { VectorNode } from './model';

/** Properties panel contextual sections per object type (§23). */
export function propertiesSectionsFor(node: VectorNode | null): string[] {
  if (!node) return ['document', 'artboards', 'rulers-guides'];
  const common = ['transform', 'appearance', 'align'];
  switch (node.kind) {
    case 'text':
      return ['character', 'paragraph', ...common, 'type-on-path'];
    case 'image':
      return ['image', 'links', 'trace', ...common];
    case 'symbol':
      return ['symbol', 'symbolism', ...common];
    case 'group':
      return ['group', 'envelope-blend-repeat', 'masks', ...common];
    case 'shape':
      return ['shape', ...common, 'pathfinder'];
    default:
      return ['path', ...common, 'pathfinder'];
  }
}
