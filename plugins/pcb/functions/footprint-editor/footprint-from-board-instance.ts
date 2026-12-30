import type { FootprintInstance } from '../board';
import type { EditableFootprint } from './footprint-editor-types';
import { generateCourtyard } from './generate-courtyard';
import { round } from './round';
import { textGraphic } from './text-graphic';

/** Import a placed board footprint back into the editor model. */
export function footprintFromBoardInstance(instance: FootprintInstance): EditableFootprint {
  const [library, ...rest] = instance.libId.split(':');
  const name = rest.join(':') || instance.libId;
  const footprint: EditableFootprint = {
    libId: instance.libId,
    name,
    library: library ?? 'User',
    layer: instance.layer,
    description: '',
    keywords: '',
    type: instance.pads.some((pad) => pad.drill) ? 'through_hole' : 'smd',
    excludeFromBom: false,
    excludeFromPosFiles: false,
    boardOnly: false,
    dnp: false,
    pads: instance.pads.map((pad) => ({
      number: pad.number,
      type: pad.drill ? 'thru_hole' : 'smd',
      shape: 'rect',
      // Board pads are footprint-local already (padPosition applies placement).
      x: round(pad.x),
      y: round(pad.y),
      angle: 0,
      width: pad.width,
      height: pad.height,
      ...(pad.drill ? { drill: pad.drill } : {}),
      layers: pad.layers,
    })),
    graphics: [
      textGraphic('reference', 'REF**', -instance.courtyardHeight / 2 - 0.8),
      textGraphic('value', name, instance.courtyardHeight / 2 + 0.8),
    ],
    models: [],
    courtyardClearance: 0.25,
  };
  return generateCourtyard(footprint);
}
