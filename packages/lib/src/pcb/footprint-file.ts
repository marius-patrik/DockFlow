import { parseFootprint } from '@dockflow/lib/pcb/parse-footprint';
import { serializeFootprint } from '@dockflow/lib/pcb/serialize-footprint';
import type { SExpr } from '@dockflow/lib/pcb/sexpr';

export interface FootprintPadDef {
  number: string;
  type: string; // smd | thru_hole | np_thru_hole | connect
  shape: string; // rect | circle | oval | roundrect | trapezoid | custom
  x: number;
  y: number;
  angle: number;
  width: number;
  height: number;
  drill?: number | undefined;
  drillOval?: [number, number] | undefined;
  layers: string[];
  roundrectRatio?: number | undefined;
  trapezoidDelta?: [number, number] | undefined;
  clearance?: number | undefined;
  solderMaskMargin?: number | undefined;
  solderPasteMargin?: number | undefined;
  solderPasteRatio?: number | undefined;
  zoneConnection?: string | undefined;
  net?: string | undefined;
  /** Custom-shape graphic primitives (polygon point rings). */
  customPrimitives?: Array<Array<[number, number]>> | undefined;
}

export interface FootprintModelDef {
  path: string;
  offset?: [number, number, number] | undefined;
  scale?: [number, number, number] | undefined;
  rotate?: [number, number, number] | undefined;
}

export interface FootprintGraphicDef {
  kind: 'fp_line' | 'fp_rect' | 'fp_circle' | 'fp_arc' | 'fp_poly' | 'fp_text';
  layer: string;
  width: number;
  start: [number, number];
  end: [number, number];
  mid?: [number, number] | undefined;
  points?: Array<[number, number]> | undefined;
  text?: string | undefined;
  textKind?: string | undefined; // reference | value | user
  fill?: string | undefined;
}

export interface FootprintDef {
  name: string;
  layer: string;
  description: string;
  tags: string;
  attributes: string[]; // smd | through_hole | board_only | exclude_from_pos_files | exclude_from_bom | allow_soldermask_bridges
  pads: FootprintPadDef[];
  graphics: FootprintGraphicDef[];
  models: string[];
  modelDefs?: FootprintModelDef[] | undefined;
  courtyard?: { width: number | undefined; height: number };
  preserved: SExpr[];
}

export const GRAPHIC_HEADS = new Set([
  'fp_line',
  'fp_rect',
  'fp_circle',
  'fp_arc',
  'fp_poly',
  'fp_text',
]);

export interface PrettyLibraryResult {
  footprints: FootprintDef[];
  errors: Array<{ path: string; message: string }>;
}

/** Parse a `.pretty` directory given as path/text pairs. */
export function parsePrettyLibrary(
  files: Array<{ path: string; text: string }>,
): PrettyLibraryResult {
  const footprints: FootprintDef[] = [];
  const errors: PrettyLibraryResult['errors'] = [];
  for (const file of files) {
    if (!file.path.toLowerCase().endsWith('.kicad_mod')) continue;
    try {
      footprints.push(parseFootprint(file.text));
    } catch (error) {
      errors.push({
        path: file.path,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  footprints.sort((a, b) => a.name.localeCompare(b.name));
  return { footprints, errors };
}

export function serializePrettyLibrary(
  footprints: FootprintDef[],
): Array<{ path: string; text: string }> {
  return footprints.map((def) => ({
    path: `${def.name.replace(/[^\w.-]+/g, '_')}.kicad_mod`,
    text: serializeFootprint(def),
  }));
}
