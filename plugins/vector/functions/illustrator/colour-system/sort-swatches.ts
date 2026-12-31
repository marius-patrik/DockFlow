import type { Swatch } from '../model';

// --- Swatch operations ------------------------------------------------------
export function sortSwatches(swatches: Swatch[], sort: 'name' | 'kind' | 'none'): Swatch[] {
  if (sort === 'name') return [...swatches].sort((a, b) => a.name.localeCompare(b.name));
  if (sort === 'kind') {
    const rank = { process: 0, spot: 1, gradient: 2, pattern: 3 } as const;
    return [...swatches].sort(
      (a, b) => rank[a.kind] - rank[b.kind] || a.name.localeCompare(b.name),
    );
  }
  return swatches;
}
