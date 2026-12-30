import { TAG_LABELS } from './video-metadata';

/** Normalised tag rows for display: known labels first in a stable
 * order, remaining tags alphabetical, empties dropped. */
export function normalizeTags(
  tags: Record<string, string>,
): Array<{ key: string; label: string; value: string }> {
  const order = Object.keys(TAG_LABELS);
  const rows = Object.entries(tags)
    .filter(([, value]) => value.trim().length > 0)
    .map(([rawKey, value]) => {
      const key = rawKey.toLowerCase();
      return { key, label: TAG_LABELS[key] ?? rawKey, value: value.trim() };
    });
  rows.sort((a, b) => {
    const ai = order.indexOf(a.key);
    const bi = order.indexOf(b.key);
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    return a.label.localeCompare(b.label);
  });
  return rows;
}
