import type { VectorDocument } from '../model';
import { applyOneEffect } from './apply-one-effect';
import type { Context, EvaluatedNode, LeafNode } from './evaluate-types';
import { withContext } from './with-context';

/**
 * Live-effect stack evaluation (parity §17): geometry effects map the
 * artwork, shadow/glow/feather add silhouette layers, Transform
 * multiplies copies. The result re-enters withContext with effects
 * stripped, so brush strokes and blend modes still compose.
 */
export function applyEffects(
  doc: VectorDocument,
  node: LeafNode,
  ctx: Context,
): EvaluatedNode[] | null {
  const effects = (node.appearance.effects ?? []).filter((effect) => effect.visible);
  if (effects.length === 0) return null;
  let current: LeafNode[] = [{ ...node, appearance: { ...node.appearance, effects: undefined } }];
  for (const effect of effects) {
    const next: LeafNode[] = [];
    for (const item of current) {
      next.push(...applyOneEffect(doc, item, effect));
    }
    current = next;
  }
  return current.flatMap((item) => withContext(doc, item, ctx));
}
