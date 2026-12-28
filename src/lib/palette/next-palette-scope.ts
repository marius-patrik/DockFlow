import { PALETTE_SCOPES, type PaletteScope } from './palette-scope';

/** Tab / Shift+Tab cycle through the chips, wrapping at both ends. */
export function nextPaletteScope(scope: PaletteScope, direction: 1 | -1): PaletteScope {
  const index = PALETTE_SCOPES.indexOf(scope);
  const next = (index + direction + PALETTE_SCOPES.length) % PALETTE_SCOPES.length;
  return PALETTE_SCOPES[next] ?? 'all';
}
