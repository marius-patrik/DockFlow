import { normalizeLiveShape } from '../normalize-live-shape';
import type { VectorNode } from './model-entities';
import { normalizeAppearance } from './normalize-appearance';
import { normalizeCompoundShape } from './normalize-compound-shape';
import { normalizeLivePaint } from './normalize-live-paint';

export function normalizeNode(node: VectorNode): VectorNode {
  const base = { ...node, appearance: normalizeAppearance(node.appearance) };
  if (base.kind === 'group') {
    return {
      ...base,
      livePaint: normalizeLivePaint(base.livePaint),
      shaper: base.shaper
        ? {
            scribbleWidth: Math.min(200, Math.max(1, Number(base.shaper.scribbleWidth) || 24)),
          }
        : undefined,
      compoundShape: normalizeCompoundShape(base.compoundShape),
      children: (base.children ?? []).map(normalizeNode),
      opacityMask: base.opacityMask
        ? { ...base.opacityMask, nodes: (base.opacityMask.nodes ?? []).map(normalizeNode) }
        : undefined,
    };
  }
  if (base.kind === 'shape') return { ...base, live: normalizeLiveShape(base.live) };
  return base;
}
