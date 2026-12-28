/** Part 2 of 2 — split from ../footprint-editor.ts; entry re-exports all parts. */
import type { FootprintInstance } from '../board';
import {
  parseFootprint,
  parsePrettyLibrary,
  serializeFootprint,
  serializePrettyLibrary,
} from '../library-files';
import { bgaRowLetter } from '../symbol-editor';
import type { EditableFootprint, EditorPad, PadArrayOptions } from './part-01';
import {
  defFromEditable,
  editableFromDef,
  generateCourtyard,
  round,
  textGraphic,
  wizardFootprint,
} from './part-01';

export function padArrayPads(options: PadArrayOptions): EditorPad[] {
  const pads: EditorPad[] = [];
  const originX = options.originX ?? 0;
  const originY = options.originY ?? 0;
  const numberFor = (row: number, col: number, rows: number, cols: number): string => {
    switch (options.numbering) {
      case 'alphanumeric':
        return `${bgaRowLetter(row)}${col + 1}`;
      case 'column':
        return String(col * rows + row + 1);
      case 'serpentine':
        return String(row * cols + (row % 2 === 0 ? col : cols - 1 - col) + 1);
      default:
        return String(row * cols + col + 1);
    }
  };
  if (options.kind === 'circular') {
    const count = options.count ?? 8;
    const radius = options.radius ?? 5;
    for (let index = 0; index < count; index++) {
      const angle = ((options.startAngle ?? -90) + (index * 360) / count) * (Math.PI / 180);
      pads.push({
        ...options.template,
        number: String(index + 1),
        x: round(originX + Math.cos(angle) * radius),
        y: round(originY + Math.sin(angle) * radius),
        angle: round(((angle * 180) / Math.PI + 90) % 360),
      });
    }
    return pads;
  }
  const rows = options.kind === 'linear' ? 1 : (options.rows ?? 2);
  const cols = options.kind === 'linear' ? (options.count ?? 8) : (options.cols ?? 8);
  const pitchX = options.pitchX ?? 2.54;
  const pitchY = options.pitchY ?? 2.54;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      pads.push({
        ...options.template,
        number: numberFor(row, col, rows, cols),
        x: round(originX + (col - (cols - 1) / 2) * pitchX),
        y: round(originY + (row - (rows - 1) / 2) * pitchY),
      });
    }
  }
  return pads;
}

export function applyPadArray(
  footprint: EditableFootprint,
  options: PadArrayOptions,
): EditableFootprint {
  return generateCourtyard({ ...footprint, pads: padArrayPads(options) });
}

/* ------------------------------------------------------------------ */
/* Library tree / search / copy / import-export                        */
/* ------------------------------------------------------------------ */

export function builtinEditableFootprints(): EditableFootprint[] {
  return [
    wizardFootprint({ kind: 'chip', name: 'R_0603_1608Metric', library: 'Resistor_SMD' }),
    wizardFootprint({
      kind: 'chip',
      name: 'C_0805_2012Metric',
      library: 'Capacitor_SMD',
      bodyLength: 2,
      bodyWidth: 1.25,
      padLength: 1,
      pitch: 1,
    }),
    wizardFootprint({
      kind: 'soic',
      name: 'SOIC-8_3.9x4.9mm_P1.27mm',
      library: 'Package_SO',
      pinCount: 8,
    }),
    wizardFootprint({
      kind: 'qfp',
      name: 'LQFP-32_7x7mm_P0.8mm',
      library: 'Package_QFP',
      pinCount: 32,
      pitch: 0.8,
    }),
    wizardFootprint({
      kind: 'qfn',
      name: 'QFN-32_5x5mm_P0.5mm_EP3.1x3.1mm',
      library: 'Package_DFN_QFN',
      pinCount: 32,
      bodyWidth: 5,
      exposedPad: 3.1,
    }),
    wizardFootprint({
      kind: 'bga',
      name: 'BGA-64_8x8mm_P0.8mm',
      library: 'Package_BGA',
      rows: 8,
      cols: 8,
    }),
    wizardFootprint({ kind: 'dip', name: 'DIP-8_W7.62mm', library: 'Package_DIP', pinCount: 8 }),
    wizardFootprint({
      kind: 'header',
      name: 'PinHeader_1x08_P2.54mm_Vertical',
      library: 'Connector_PinHeader_2.54mm',
      pinCount: 8,
    }),
  ].map((footprint) => ({
    ...footprint,
    models: [
      { path: `\${KICAD9_3DMODEL_DIR}/${footprint.library}.3dshapes/${footprint.name}.step` },
    ],
  }));
}

export function copyFootprintToLibrary(
  footprint: EditableFootprint,
  library: string,
): EditableFootprint {
  return { ...footprint, library, libId: `${library}:${footprint.name}` };
}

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

export function exportFootprint(footprint: EditableFootprint): string {
  return serializeFootprint(defFromEditable(footprint));
}

export function importFootprint(text: string, library = 'User'): EditableFootprint {
  return editableFromDef(parseFootprint(text), library);
}

/** `.pretty` library export: one `.kicad_mod` file per footprint. */
export function exportFootprintLibrary(
  footprints: EditableFootprint[],
): Array<{ path: string; text: string }> {
  return serializePrettyLibrary(footprints.map(defFromEditable));
}

export function importFootprintLibrary(
  files: Array<{ path: string; text: string }>,
  library = 'User',
): { footprints: EditableFootprint[]; errors: Array<{ path: string; message: string }> } {
  const result = parsePrettyLibrary(files);
  return {
    footprints: result.footprints.map((def) => editableFromDef(def, library)),
    errors: result.errors,
  };
}
