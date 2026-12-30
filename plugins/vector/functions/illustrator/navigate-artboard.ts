import type { VectorDocument } from './model';

export function navigateArtboard(
  doc: VectorDocument,
  direction: 'first' | 'prev' | 'next' | 'last',
): VectorDocument {
  const index = doc.artboards.findIndex((b) => b.id === doc.activeArtboardId);
  const target =
    direction === 'first'
      ? 0
      : direction === 'last'
        ? doc.artboards.length - 1
        : Math.max(0, Math.min(doc.artboards.length - 1, index + (direction === 'next' ? 1 : -1)));
  return { ...doc, activeArtboardId: doc.artboards[target]?.id ?? doc.activeArtboardId };
}
