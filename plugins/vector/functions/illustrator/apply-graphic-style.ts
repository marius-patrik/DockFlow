import { cloneAppearance } from './clone-appearance';
import { type GraphicStyle, newId, type VectorNode } from './model';

export function applyGraphicStyle(
  node: VectorNode,
  style: GraphicStyle,
  mode: 'replace' | 'add',
): VectorNode {
  const appearance = cloneAppearance(style.appearance);
  appearance.items = appearance.items.map((item) => ({ ...item, id: newId(item.kind) }));
  if (mode === 'replace') return { ...node, appearance };
  return {
    ...node,
    appearance: {
      opacity: node.appearance.opacity,
      items: [...appearance.items, ...node.appearance.items],
    },
  };
}
