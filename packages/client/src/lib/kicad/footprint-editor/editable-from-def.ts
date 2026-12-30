import type { FootprintDef } from '../library-files';
import {
  type EditableFootprint,
  PAD_SHAPES,
  PAD_TYPES,
  type PadShape,
  type PadType,
} from './footprint-editor-types';

export function editableFromDef(def: FootprintDef, library = 'User'): EditableFootprint {
  const attributes = new Set(def.attributes);
  return {
    libId: `${library}:${def.name}`,
    name: def.name,
    library,
    layer: def.layer,
    description: def.description,
    keywords: def.tags,
    type: attributes.has('through_hole') ? 'through_hole' : 'smd',
    excludeFromBom: attributes.has('exclude_from_bom'),
    excludeFromPosFiles: attributes.has('exclude_from_pos_files'),
    boardOnly: attributes.has('board_only'),
    dnp: attributes.has('dnp'),
    pads: def.pads.map((pad) => ({
      ...pad,
      type: (PAD_TYPES as readonly string[]).includes(pad.type) ? (pad.type as PadType) : 'smd',
      shape: (PAD_SHAPES as readonly string[]).includes(pad.shape)
        ? (pad.shape as PadShape)
        : 'rect',
    })),
    graphics: def.graphics.map((graphic) => ({ ...graphic })),
    models: (def.modelDefs ?? def.models.map((path) => ({ path }))).map((model) => ({ ...model })),
    courtyardClearance: 0.25,
  };
}
