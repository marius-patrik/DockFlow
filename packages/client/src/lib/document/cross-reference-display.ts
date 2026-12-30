import type { CrossReferenceMode, CrossReferenceTarget } from './links';

/** Display text for an inserted cross-reference (Word insert-as modes). */
export function crossReferenceDisplay(
  target: CrossReferenceTarget,
  mode: CrossReferenceMode,
  insertOrder?: number,
): string {
  if (mode === 'label-number') return target.label;
  if (mode === 'text-only') return target.text || target.label;
  if (mode === 'above-below') {
    const where =
      insertOrder === undefined ? 'above' : target.order < insertOrder ? 'above' : 'below';
    return `${target.label} ${where}`;
  }
  // full: label + caption/text where they differ
  return target.text && target.text !== target.label
    ? `${target.label} ${target.text}`
    : target.label;
}
