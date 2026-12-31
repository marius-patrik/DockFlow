import type { FootprintInstance } from '../board';
import type { EditableFootprint } from './footprint-editor-types';

/** Seed the footprint editor from a board footprint (slice 37 edit-from-board). */
export function editableFromBoardFootprint(fp: FootprintInstance): EditableFootprint {
  const [library, ...rest] = fp.libId.split(':');
  const name = rest.join(':') || fp.libId;
  return {
    libId: fp.libId,
    name,
    library: rest.length ? (library as string) : 'Board',
    layer: fp.layer,
    description: '',
    keywords: '',
    type: fp.pads.some((pad) => pad.type === 'thru_hole') ? 'through_hole' : 'smd',
    excludeFromBom: Boolean(fp.excludeFromBom),
    excludeFromPosFiles: Boolean(fp.excludeFromPos),
    boardOnly: Boolean(fp.boardOnly),
    dnp: Boolean(fp.dnp),
    pads: fp.pads.map((pad) => ({
      number: pad.number,
      type: pad.type,
      shape: pad.shape,
      x: pad.x,
      y: pad.y,
      angle: 0,
      width: pad.width,
      height: pad.height,
      ...(pad.drill ? { drill: pad.drill } : {}),
      layers: [...pad.layers],
    })),
    graphics: [],
    models: [],
    courtyardClearance: 0.25,
  };
}
