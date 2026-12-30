import type { CreateFootprintOptions, EditableFootprint } from './footprint-editor-types';
import { generateCourtyard } from './generate-courtyard';
import { textGraphic } from './text-graphic';

export function createFootprint(options: CreateFootprintOptions): EditableFootprint {
  const library = options.library ?? 'User';
  const base: EditableFootprint = {
    libId: `${library}:${options.name}`,
    name: options.name,
    library,
    layer: 'F.Cu',
    description: options.description ?? '',
    keywords: options.keywords ?? '',
    type: options.type ?? 'smd',
    excludeFromBom: false,
    excludeFromPosFiles: false,
    boardOnly: false,
    dnp: false,
    pads: [],
    graphics: [textGraphic('reference', 'REF**', -1.5), textGraphic('value', options.name, 1.5)],
    models: [],
    courtyardClearance: 0.25,
  };
  return generateCourtyard(base);
}
