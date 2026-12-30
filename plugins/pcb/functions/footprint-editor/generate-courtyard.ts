import { footprintBounds } from '../footprint-bounds';
import type { FootprintGraphicDef } from '../library-files';
import type { EditableFootprint } from './footprint-editor-types';
import { round } from './round';

/** Courtyard rectangle around pads+fab/silk with the given clearance. */
export function generateCourtyard(
  footprint: EditableFootprint,
  clearance = footprint.courtyardClearance,
): EditableFootprint {
  const bounds = footprintBounds({
    ...footprint,
    graphics: footprint.graphics.filter((g) => !g.layer.endsWith('.CrtYd')),
  });
  const courtyard: FootprintGraphicDef = {
    kind: 'fp_rect',
    layer: footprint.layer.startsWith('B.') ? 'B.CrtYd' : 'F.CrtYd',
    width: 0.05,
    start: [round(bounds.minX - clearance), round(bounds.minY - clearance)],
    end: [round(bounds.maxX + clearance), round(bounds.maxY + clearance)],
    fill: 'none',
  };
  return {
    ...footprint,
    courtyardClearance: clearance,
    graphics: [...footprint.graphics.filter((g) => !g.layer.endsWith('.CrtYd')), courtyard],
  };
}
