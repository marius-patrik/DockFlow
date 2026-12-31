import type { MusicPaletteId } from '@dockflow/lib/music-accessibility';

export function isColourblindPalette(
  palette: MusicPaletteId,
): palette is Exclude<MusicPaletteId, 'artwork' | 'accent'> {
  return palette === 'okabe-ito' || palette === 'tol-bright' || palette === 'monochrome';
}
