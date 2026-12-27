/**
 * KiCad footprint editor engine (slice 13, docs/plans/kicad-editor.md §4):
 * editable model over `.kicad_mod` definitions — SMD/QFN/BGA/through-hole
 * wizards (QFN exposed pad + thermal vias, BGA depopulation), pad arrays,
 * courtyard/silkscreen generators, import from board, copy between
 * libraries, `.pretty` export/import. Checker/IPC-7351/pin-pad mapping in
 * footprint-checks, tree/search in footprint-library-tree, pad table in
 * footprint-pad-table (all re-exported). Pure; server exposes
 * `kicad.footprint.*` (auto-MCP), panel renders the same model.
 * Dimensions mm, KiCad convention (x right, y down).
 */
import type { FootprintInstance } from './board';
import { footprintBounds } from './footprint-bounds';
import {
  type FootprintDef,
  type FootprintGraphicDef,
  type FootprintModelDef,
  type FootprintPadDef,
  parseFootprint,
  parsePrettyLibrary,
  serializeFootprint,
  serializePrettyLibrary,
} from './library-files';
import { bgaRowLetter } from './symbol-editor';

export { footprintBounds } from './footprint-bounds';
export {
  checkFootprint,
  ipc7351Name,
  pinPadMapping,
} from './footprint-checks';
export {
  footprintLibraryTree,
  searchFootprints,
} from './footprint-library-tree';
export { applyPadTable, padTableTsv } from './footprint-pad-table';

export const PAD_TYPES = ['smd', 'thru_hole', 'np_thru_hole', 'connect'] as const;
export type PadType = (typeof PAD_TYPES)[number];
export const PAD_SHAPES = ['rect', 'circle', 'oval', 'roundrect', 'trapezoid', 'custom'] as const;
export type PadShape = (typeof PAD_SHAPES)[number];
export interface EditorPad extends FootprintPadDef {
  type: PadType;
  shape: PadShape;
}

export interface EditableFootprint {
  libId: string; // "Library:Name"
  name: string;
  library: string;
  layer: string;
  description: string;
  keywords: string;
  /** smd | through_hole — mirrors the KiCad `attr` type flag. */
  type: 'smd' | 'through_hole';
  excludeFromBom: boolean;
  excludeFromPosFiles: boolean;
  boardOnly: boolean;
  dnp: boolean;
  pads: EditorPad[];
  graphics: FootprintGraphicDef[];
  models: FootprintModelDef[];
  courtyardClearance: number;
}

const round = (value: number, places = 4) => {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};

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

/* ------------------------------------------------------------------ */
/* Construction helpers                                                */
/* ------------------------------------------------------------------ */

const textGraphic = (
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

const rectGraphic = (
  layer: string,
  halfWidth: number,
  halfHeight: number,
  width = 0.12,
): FootprintGraphicDef => ({
  kind: 'fp_rect',
  layer,
  width,
  start: [-halfWidth, -halfHeight],
  end: [halfWidth, halfHeight],
  fill: 'none',
});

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

export interface CreateFootprintOptions {
  name: string;
  library?: string | undefined;
  type?: 'smd' | 'through_hole' | undefined;
  description?: string | undefined;
  keywords?: string | undefined;
}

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

/* ------------------------------------------------------------------ */
/* Wizards                                                             */
/* ------------------------------------------------------------------ */

export type FootprintWizardKind = 'chip' | 'soic' | 'qfp' | 'qfn' | 'bga' | 'dip' | 'header';
export interface FootprintWizardOptions {
  kind: FootprintWizardKind;
  name: string;
  library?: string | undefined;
  pinCount?: number | undefined;
  rows?: number | undefined;
  cols?: number | undefined;
  pitch?: number | undefined;
  bodyWidth?: number | undefined;
  bodyLength?: number | undefined;
  padWidth?: number | undefined;
  padLength?: number | undefined;
  /** QFN exposed-pad size (square, mm); 0 disables. Default bodyWidth-1. */
  exposedPad?: number | undefined;
  /** Thermal vias in the exposed pad, grid edge count. Default 3. */
  thermalVias?: number | undefined;
  /** BGA balls to omit, e.g. ["A1", "H8"]. */
  depopulate?: string[] | undefined;
}

const smdPad = (
  number: string,
  x: number,
  y: number,
  width: number,
  height: number,
  angle = 0,
): EditorPad => ({
  number,
  type: 'smd',
  shape: 'roundrect',
  x: round(x),
  y: round(y),
  angle,
  width: round(width),
  height: round(height),
  layers: ['F.Cu', 'F.Paste', 'F.Mask'],
  roundrectRatio: 0.25,
});

const thtPad = (
  number: string,
  x: number,
  y: number,
  size: number,
  drill: number,
  shape: PadShape = 'circle',
): EditorPad => ({
  number,
  type: 'thru_hole',
  shape,
  x: round(x),
  y: round(y),
  angle: 0,
  width: round(size),
  height: round(size),
  drill: round(drill),
  layers: ['*.Cu', '*.Mask'],
});

/** Dual-row pads (SOIC/DIP numbering: left top-down, right bottom-up). */
function dualRowPads(options: {
  pinCount: number;
  pitch: number;
  rowSpacing: number;
  make: (number: string, x: number, y: number) => EditorPad;
}): EditorPad[] {
  const perSide = Math.ceil(options.pinCount / 2);
  const pads: EditorPad[] = [];
  for (let index = 0; index < perSide; index++) {
    const y = (index - (perSide - 1) / 2) * options.pitch;
    pads.push(options.make(String(index + 1), -options.rowSpacing / 2, y));
    const rightNumber = options.pinCount - index;
    if (rightNumber > perSide) {
      pads.push(options.make(String(rightNumber), options.rowSpacing / 2, y));
    }
  }
  return pads.sort((a, b) => Number(a.number) - Number(b.number));
}

/** Quad pads (QFP/QFN numbering counter-clockwise from left-top). */
function quadPads(options: {
  pinCount: number;
  pitch: number;
  span: number;
  padWidth: number;
  padLength: number;
}): EditorPad[] {
  const perSide = Math.max(1, Math.floor(options.pinCount / 4));
  const pads: EditorPad[] = [];
  let number = 1;
  const offsets = Array.from(
    { length: perSide },
    (_, index) => (index - (perSide - 1) / 2) * options.pitch,
  );
  // Left side top→bottom, bottom left→right, right bottom→top, top right→left.
  for (const offset of offsets) {
    pads.push(
      smdPad(String(number++), -options.span / 2, offset, options.padLength, options.padWidth),
    );
  }
  for (const offset of offsets) {
    pads.push(
      smdPad(String(number++), offset, options.span / 2, options.padWidth, options.padLength),
    );
  }
  for (const offset of [...offsets].reverse()) {
    pads.push(
      smdPad(String(number++), options.span / 2, offset, options.padLength, options.padWidth),
    );
  }
  for (const offset of [...offsets].reverse()) {
    pads.push(
      smdPad(String(number++), offset, -options.span / 2, options.padWidth, options.padLength),
    );
  }
  return pads;
}

export function wizardFootprint(options: FootprintWizardOptions): EditableFootprint {
  const pinCount = options.pinCount ?? 8;
  const pitch = options.pitch ?? (options.kind === 'dip' || options.kind === 'header' ? 2.54 : 0.5);
  let footprint = createFootprint({
    name: options.name,
    library: options.library,
    type: options.kind === 'dip' || options.kind === 'header' ? 'through_hole' : 'smd',
    description: `${options.kind.toUpperCase()} footprint generated by Dockflow wizard`,
    keywords: options.kind,
  });
  const fab = (halfWidth: number, halfHeight: number) =>
    rectGraphic('F.Fab', halfWidth, halfHeight, 0.1);

  switch (options.kind) {
    case 'chip': {
      const bodyLength = options.bodyLength ?? 1.6;
      const bodyWidth = options.bodyWidth ?? 0.8;
      const padLength = options.padLength ?? 0.8;
      const gap = options.pitch ?? 0.8;
      footprint.pads = [
        smdPad('1', -(gap / 2 + padLength / 2), 0, padLength, bodyWidth),
        smdPad('2', gap / 2 + padLength / 2, 0, padLength, bodyWidth),
      ];
      footprint.graphics.push(fab(bodyLength / 2, bodyWidth / 2));
      break;
    }
    case 'soic': {
      const bodyWidth = options.bodyWidth ?? 3.9;
      const padLength = options.padLength ?? 1.2;
      const padWidth = options.padWidth ?? 0.6;
      const span = bodyWidth + padLength - 0.4;
      footprint.pads = dualRowPads({
        pinCount,
        pitch: options.pitch ?? 1.27,
        rowSpacing: span,
        make: (number, x, y) => smdPad(number, x, y, padLength, padWidth),
      });
      const perSide = Math.ceil(pinCount / 2);
      footprint.graphics.push(
        fab(bodyWidth / 2, ((perSide - 1) * (options.pitch ?? 1.27)) / 2 + 0.65),
      );
      break;
    }
    case 'qfp':
    case 'qfn': {
      const body = options.bodyWidth ?? 7;
      const padLength = options.padLength ?? (options.kind === 'qfn' ? 0.8 : 1.2);
      const padWidth = options.padWidth ?? 0.3;
      const span = options.kind === 'qfn' ? body - padLength / 2 : body + padLength - 0.4;
      footprint.pads = quadPads({ pinCount, pitch, span, padWidth, padLength });
      footprint.graphics.push(fab(body / 2, body / 2));
      if (options.kind === 'qfn') {
        const exposed = options.exposedPad ?? Math.max(0, body - 2.4);
        if (exposed > 0) {
          footprint.pads.push({
            ...smdPad('EP', 0, 0, exposed, exposed),
            shape: 'rect',
            solderPasteRatio: 0.5,
            zoneConnection: 'solid',
          });
          const vias = options.thermalVias ?? 3;
          if (vias > 0) {
            const viaPitch = exposed / (vias + 1);
            for (let row = 0; row < vias; row++) {
              for (let col = 0; col < vias; col++) {
                footprint.pads.push({
                  number: 'EP',
                  type: 'thru_hole',
                  shape: 'circle',
                  x: round((col - (vias - 1) / 2) * viaPitch),
                  y: round((row - (vias - 1) / 2) * viaPitch),
                  angle: 0,
                  width: 0.6,
                  height: 0.6,
                  drill: 0.3,
                  layers: ['*.Cu', '*.Mask'],
                  zoneConnection: 'solid',
                });
              }
            }
          }
        }
      }
      break;
    }
    case 'bga': {
      const rows = options.rows ?? 8;
      const cols = options.cols ?? 8;
      const ballPitch = options.pitch ?? 0.8;
      const ball = options.padWidth ?? 0.4;
      const omit = new Set((options.depopulate ?? []).map((entry) => entry.toUpperCase()));
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const number = `${bgaRowLetter(row)}${col + 1}`;
          if (omit.has(number)) continue;
          footprint.pads.push({
            ...smdPad(
              number,
              (col - (cols - 1) / 2) * ballPitch,
              (row - (rows - 1) / 2) * ballPitch,
              ball,
              ball,
            ),
            shape: 'circle',
          });
        }
      }
      footprint.graphics.push(
        fab(
          ((cols - 1) * ballPitch) / 2 + ballPitch / 2,
          ((rows - 1) * ballPitch) / 2 + ballPitch / 2,
        ),
      );
      break;
    }
    case 'dip': {
      const rowSpacing = options.bodyWidth ?? 7.62;
      footprint.pads = dualRowPads({
        pinCount,
        pitch,
        rowSpacing,
        make: (number, x, y) => thtPad(number, x, y, 1.6, 0.8, number === '1' ? 'rect' : 'circle'),
      });
      const perSide = Math.ceil(pinCount / 2);
      footprint.graphics.push(fab(rowSpacing / 2 - 1.27, ((perSide - 1) * pitch) / 2 + 1.27));
      break;
    }
    case 'header': {
      const rows = options.rows ?? 1;
      const cols = options.cols ?? pinCount;
      let number = 1;
      for (let col = 0; col < cols; col++) {
        for (let row = 0; row < rows; row++) {
          footprint.pads.push(
            thtPad(
              String(number),
              (col - (cols - 1) / 2) * pitch,
              (row - (rows - 1) / 2) * pitch,
              1.7,
              1,
              number === 1 ? 'rect' : 'circle',
            ),
          );
          number++;
        }
      }
      footprint.graphics.push(fab((cols * pitch) / 2, (rows * pitch) / 2));
      break;
    }
  }
  footprint = generateSilkscreen(footprint);
  footprint = generateCourtyard(footprint);
  // Reference/value text clear of the courtyard.
  const bounds = footprintBounds(footprint);
  footprint.graphics = footprint.graphics.map((graphic) =>
    graphic.kind === 'fp_text' && graphic.textKind === 'reference'
      ? { ...graphic, start: [0, round(bounds.minY - 0.8)], end: [0, round(bounds.minY - 0.8)] }
      : graphic.kind === 'fp_text' && graphic.textKind === 'value'
        ? { ...graphic, start: [0, round(bounds.maxY + 0.8)], end: [0, round(bounds.maxY + 0.8)] }
        : graphic,
  );
  return footprint;
}

/** BGA ball map: every grid position with populated/depopulated state. */
export function bgaBallMap(
  footprint: EditableFootprint,
  rows: number,
  cols: number,
): Array<{ number: string; populated: boolean }> {
  const present = new Set(footprint.pads.map((pad) => pad.number.toUpperCase()));
  const map: Array<{ number: string; populated: boolean }> = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const number = `${bgaRowLetter(row)}${col + 1}`;
      map.push({ number, populated: present.has(number) });
    }
  }
  return map;
}

/** Remove (depopulate) or restore BGA balls by number. */
export function depopulateBalls(
  footprint: EditableFootprint,
  numbers: string[],
): EditableFootprint {
  const omit = new Set(numbers.map((entry) => entry.toUpperCase()));
  return {
    ...footprint,
    pads: footprint.pads.filter((pad) => !omit.has(pad.number.toUpperCase())),
  };
}

/* ------------------------------------------------------------------ */
/* Pad arrays                                                          */
/* ------------------------------------------------------------------ */

export interface PadArrayOptions {
  kind: 'grid' | 'linear' | 'circular';
  rows?: number | undefined;
  cols?: number | undefined;
  count?: number | undefined;
  pitchX?: number | undefined;
  pitchY?: number | undefined;
  radius?: number | undefined;
  startAngle?: number | undefined;
  numbering: 'row' | 'column' | 'serpentine' | 'alphanumeric';
  template: EditorPad;
  originX?: number | undefined;
  originY?: number | undefined;
}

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
