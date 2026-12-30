import { isColourblindPalette } from './is-colourblind-palette';
import { COLOURBLIND_PALETTES, type MusicPaletteId } from './music-accessibility';

/** Sample a palette at fraction 0..1 (nearest swatch, clamped). */
export function paletteColourAt(palette: MusicPaletteId, fraction: number): string {
  if (!isColourblindPalette(palette)) return '#888888';
  const colours = COLOURBLIND_PALETTES[palette];
  const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  return colours[Math.min(colours.length - 1, Math.floor(clamped * colours.length))] as string;
}
