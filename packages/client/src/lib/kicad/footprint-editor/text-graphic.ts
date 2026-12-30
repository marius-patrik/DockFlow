import type { FootprintGraphicDef } from '../library-files';

export const textGraphic = (
  textKind: 'reference' | 'value',
  text: string,
  y: number,
): FootprintGraphicDef => ({
  kind: 'fp_text',
  layer: textKind === 'reference' ? 'F.SilkS' : 'F.Fab',
  width: 0.15,
  start: [0, y],
  end: [0, y],
  text,
  textKind,
});
