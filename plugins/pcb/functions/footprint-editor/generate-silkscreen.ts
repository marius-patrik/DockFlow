import { footprintBounds } from '../footprint-bounds';
import type { FootprintGraphicDef } from '../library-files';
import type { EditableFootprint } from './footprint-editor-types';
import { round } from './round';

/** Silkscreen body outline + pin-1 dot at the first pad. */
export function generateSilkscreen(footprint: EditableFootprint): EditableFootprint {
  const bounds = footprintBounds({
    ...footprint,
    graphics: footprint.graphics.filter((g) => g.layer.endsWith('.Fab')),
  });
  const silk = footprint.layer.startsWith('B.') ? 'B.SilkS' : 'F.SilkS';
  const outline: FootprintGraphicDef = {
    kind: 'fp_rect',
    layer: silk,
    width: 0.12,
    start: [round(bounds.minX - 0.1), round(bounds.minY - 0.1)],
    end: [round(bounds.maxX + 0.1), round(bounds.maxY + 0.1)],
    fill: 'none',
  };
  const first = footprint.pads.find((pad) => pad.number === '1') ?? footprint.pads[0];
  const marker: FootprintGraphicDef[] = first
    ? [
        {
          kind: 'fp_circle',
          layer: silk,
          width: 0.12,
          start: [round(first.x), round(bounds.minY - 0.45)],
          end: [round(first.x + 0.25), round(bounds.minY - 0.45)],
          fill: 'solid',
        },
      ]
    : [];
  return {
    ...footprint,
    graphics: [
      ...footprint.graphics.filter((g) => !(g.layer === silk && g.kind !== 'fp_text')),
      outline,
      ...marker,
    ],
  };
}
