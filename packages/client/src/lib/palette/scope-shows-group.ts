import { PALETTE_SCOPE_GROUPS, type PaletteGroup, type PaletteScope } from './palette-scope';

export function scopeShowsGroup(scope: PaletteScope, group: PaletteGroup): boolean {
  return scope === 'all' || PALETTE_SCOPE_GROUPS[scope].includes(group);
}
