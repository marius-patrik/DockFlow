import {
  PALETTE_SCOPE_GROUPS,
  PALETTE_SCOPES,
  type PaletteGroup,
  type PaletteScope,
} from './palette-scope';

/** Per-chip result counts for the current query (previews at a glance). */
export function paletteScopeCounts(
  groupCounts: Partial<Record<PaletteGroup, number>>,
): Record<PaletteScope, number> {
  const counts = {} as Record<PaletteScope, number>;
  for (const scope of PALETTE_SCOPES) {
    counts[scope] =
      scope === 'all'
        ? Object.values(groupCounts).reduce((sum, count) => sum + (count ?? 0), 0)
        : PALETTE_SCOPE_GROUPS[scope].reduce((sum, group) => sum + (groupCounts[group] ?? 0), 0);
  }
  return counts;
}
