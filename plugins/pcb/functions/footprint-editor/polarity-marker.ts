import type { EditableFootprint } from './footprint-editor-types';
import { round } from './round';

/** Polarity marker: `+` silk text beside pad 1 (or the named pad). */
export function polarityMarker(
  footprint: EditableFootprint,
  padNumber = '1',
  symbol = '+',
): EditableFootprint {
  const pad = footprint.pads.find((entry) => entry.number === padNumber) ?? footprint.pads[0];
  if (!pad) return footprint;
  const silk = footprint.layer.startsWith('B.') ? 'B.SilkS' : 'F.SilkS';
  return {
    ...footprint,
    graphics: [
      ...footprint.graphics.filter((g) => !(g.kind === 'fp_text' && g.text === symbol)),
      {
        kind: 'fp_text',
        layer: silk,
        width: 0.15,
        start: [round(pad.x - pad.width / 2 - 0.6), round(pad.y)],
        end: [round(pad.x - pad.width / 2 - 0.6), round(pad.y)],
        text: symbol,
        textKind: 'user',
      },
    ],
  };
}
