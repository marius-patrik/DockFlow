import { canonicalSerialize } from './canonical-serialize';
import { contentHash } from './content-hash';
import {
  CATEGORY_KEYS,
  ROUND_TRIP_CATEGORIES,
  type RoundTripCategory,
  type RoundTripDiff,
} from './format-fidelity';
import { nodeKinds } from './format-fidelity-node-kinds';

function categorySlice(doc: Record<string, unknown>, category: RoundTripCategory): unknown {
  if (category === 'paths') return nodeKinds(doc, ['path', 'shape', 'group']);
  if (category === 'type')
    return { styles: CATEGORY_KEYS.type.map((k) => doc[k]), text: nodeKinds(doc, ['text']) };
  if (category === 'placed') return nodeKinds(doc, ['image', 'placed']);
  if (category === 'masks') return nodeKinds(doc, ['mask', 'clip']);
  if (
    category === 'gradients' ||
    category === 'patterns' ||
    category === 'appearance' ||
    category === 'effects'
  ) {
    const text = canonicalSerialize(doc.nodes ?? []);
    const needle =
      category === 'gradients'
        ? 'gradient'
        : category === 'patterns'
          ? 'pattern'
          : category === 'appearance'
            ? 'appearance'
            : 'effect';
    return { occurrences: text.split(needle).length - 1, hash: contentHash(text) };
  }
  return CATEGORY_KEYS[category].map((k) => doc[k]);
}

/** Structural before/after comparison: every changed category named. */
export function roundTripDiff(before: unknown, after: unknown): RoundTripDiff {
  const a = (before ?? {}) as Record<string, unknown>;
  const b = (after ?? {}) as Record<string, unknown>;
  const categories = ROUND_TRIP_CATEGORIES.map((category) => {
    const left = canonicalSerialize(categorySlice(a, category));
    const right = canonicalSerialize(categorySlice(b, category));
    const changed = left !== right;
    return {
      category,
      changed,
      detail: changed
        ? `${category}: ${contentHash(left)} → ${contentHash(right)}`
        : `${category}: identical`,
    };
  });
  const changedCount = categories.filter((c) => c.changed).length;
  return {
    identical: changedCount === 0,
    fidelityScore: Math.round(((categories.length - changedCount) / categories.length) * 100),
    categories,
    changes: categories.filter((c) => c.changed).map((c) => c.detail),
  };
}
