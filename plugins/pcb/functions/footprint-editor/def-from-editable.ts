import type { FootprintDef } from '../library-files';
import type { EditableFootprint } from './footprint-editor-types';

export function defFromEditable(footprint: EditableFootprint): FootprintDef {
  const attributes = [
    footprint.type,
    ...(footprint.boardOnly ? ['board_only'] : []),
    ...(footprint.excludeFromPosFiles ? ['exclude_from_pos_files'] : []),
    ...(footprint.excludeFromBom ? ['exclude_from_bom'] : []),
    ...(footprint.dnp ? ['dnp'] : []),
  ];
  return {
    name: footprint.name,
    layer: footprint.layer,
    description: footprint.description,
    tags: footprint.keywords,
    attributes,
    pads: footprint.pads.map((pad) => ({ ...pad })),
    graphics: footprint.graphics.map((graphic) => ({ ...graphic })),
    models: footprint.models.map((model) => model.path),
    modelDefs: footprint.models.map((model) => ({ ...model })),
    preserved: [],
  };
}
