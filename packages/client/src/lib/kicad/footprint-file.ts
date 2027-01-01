/**
 * KiCad `.kicad_mod` footprint + `.pretty` library file format (slices 8/13,
 * .agents/requirements/kicad-editor.md §4): pads with margins/clearance/zone
 * connection/custom primitives, graphics, and 3D model assignments with
 * offset/scale/rotate. Unknown s-expression nodes are preserved verbatim.
 * Re-exported from library-files for existing importers.
 */
import {
  atom,
  childList,
  childLists,
  formatNumber,
  headOf,
  list,
  parseSexpr,
  type SExpr,
  type SList,
  scalarAt,
  serializeSexpr,
  str,
} from './sexpr';

const num = (node: SList | undefined, index: number, fallback = 0): number => {
  const value = node ? Number(scalarAt(node, index)) : Number.NaN;
  return Number.isFinite(value) ? value : fallback;
};
const point = (node: SList | undefined): [number, number] => [num(node, 1), num(node, 2)];

/* ------------------------------------------------------------------ */
/* .kicad_mod / .pretty                                                */
/* ------------------------------------------------------------------ */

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

const GRAPHIC_HEADS = new Set(['fp_line', 'fp_rect', 'fp_circle', 'fp_arc', 'fp_poly', 'fp_text']);

export function parseFootprint(text: string): FootprintDef {
  const root = parseSexpr(text);
  if (headOf(root) !== 'footprint') {
    throw new Error('Not a .kicad_mod file: root node must be footprint');
  }
  const def: FootprintDef = {
    name: scalarAt(root, 1) ?? 'Untitled',
    layer: 'F.Cu',
    description: '',
    tags: '',
    attributes: [],
    pads: [],
    graphics: [],
    models: [],
    preserved: [],
  };
  for (const child of root.items.slice(2)) {
    const head = headOf(child);
    if (child.kind !== 'list' || !head) continue;
    switch (head) {
      case 'version':
      case 'generator':
      case 'generator_version':
      case 'embedded_fonts':
        break;
      case 'layer':
        def.layer = scalarAt(child, 1) ?? def.layer;
        break;
      case 'descr':
        def.description = scalarAt(child, 1) ?? '';
        break;
      case 'tags':
        def.tags = scalarAt(child, 1) ?? '';
        break;
      case 'attr':
        def.attributes = child.items.slice(1).flatMap((i) => (i.kind === 'atom' ? [i.value] : []));
        break;
      case 'model': {
        const path = scalarAt(child, 1);
        if (path) {
          def.models.push(path);
          const xyz = (head: string): [number, number, number] | undefined => {
            const node = childList(childList(child, head) ?? child, 'xyz');
            return node ? [num(node, 1), num(node, 2), num(node, 3)] : undefined;
          };
          const model: FootprintModelDef = { path };
          const offset = xyz('offset');
          const scale = xyz('scale');
          const rotate = xyz('rotate');
          if (offset) model.offset = offset;
          if (scale) model.scale = scale;
          if (rotate) model.rotate = rotate;
          def.modelDefs = [...(def.modelDefs ?? []), model];
        }
        break;
      }
      case 'pad': {
        const at = childList(child, 'at');
        const size = childList(child, 'size');
        const drill = childList(child, 'drill');
        const layers = childList(child, 'layers');
        const pad: FootprintPadDef = {
          number: scalarAt(child, 1) ?? '',
          type: scalarAt(child, 2) ?? 'smd',
          shape: scalarAt(child, 3) ?? 'rect',
          x: num(at, 1),
          y: num(at, 2),
          angle: num(at, 3),
          width: num(size, 1, 1),
          height: num(size, 2, 1),
          layers: layers
            ? layers.items.slice(1).flatMap((i) => (i.kind !== 'list' ? [i.value] : []))
            : ['F.Cu'],
        };
        if (drill) {
          if (scalarAt(drill, 1) === 'oval') pad.drillOval = [num(drill, 2), num(drill, 3)];
          else pad.drill = num(drill, 1);
        }
        const rr = childList(child, 'roundrect_rratio');
        if (rr) pad.roundrectRatio = num(rr, 1);
        const trapezoid = childList(child, 'rect_delta');
        if (trapezoid) pad.trapezoidDelta = [num(trapezoid, 1), num(trapezoid, 2)];
        const clearance = childList(child, 'clearance');
        if (clearance) pad.clearance = num(clearance, 1);
        const maskMargin = childList(child, 'solder_mask_margin');
        if (maskMargin) pad.solderMaskMargin = num(maskMargin, 1);
        const pasteMargin = childList(child, 'solder_paste_margin');
        if (pasteMargin) pad.solderPasteMargin = num(pasteMargin, 1);
        const pasteRatio = childList(child, 'solder_paste_margin_ratio');
        if (pasteRatio) pad.solderPasteRatio = num(pasteRatio, 1);
        const zone = childList(child, 'zone_connect');
        if (zone) {
          pad.zoneConnection =
            ['inherited', 'none', 'thermal_reliefs', 'solid', 'thermal_reliefs_only_tht'][
              num(zone, 1)
            ] ?? 'inherited';
        }
        const net = childList(child, 'net');
        if (net) pad.net = scalarAt(net, 2) ?? '';
        const primitives = childList(child, 'primitives');
        if (primitives) {
          pad.customPrimitives = childLists(primitives, 'gr_poly').map((poly) => {
            const pts = childList(poly, 'pts');
            return pts ? childLists(pts, 'xy').map((xy) => point(xy)) : [];
          });
        }
        def.pads.push(pad);
        break;
      }
      default: {
        if (GRAPHIC_HEADS.has(head)) {
          const stroke = childList(child, 'stroke');
          const graphic: FootprintGraphicDef = {
            kind: head as FootprintGraphicDef['kind'],
            layer: scalarAt(childList(child, 'layer') ?? child, 1) ?? 'F.SilkS',
            width: num(childList(stroke ?? child, 'width'), 1, 0.12),
            start: point(childList(child, 'start') ?? childList(child, 'center')),
            end: point(childList(child, 'end')),
          };
          const mid = childList(child, 'mid');
          if (mid) graphic.mid = point(mid);
          const pts = childList(child, 'pts');
          if (pts) graphic.points = childLists(pts, 'xy').map((xy) => point(xy));
          if (head === 'fp_text') {
            graphic.textKind = scalarAt(child, 1) ?? 'user';
            graphic.text = scalarAt(child, 2) ?? '';
            graphic.start = point(childList(child, 'at'));
          }
          const fill = childList(child, 'fill');
          if (fill) graphic.fill = scalarAt(fill, 1) ?? 'none';
          def.graphics.push(graphic);
          if (
            graphic.layer.endsWith('.CrtYd') &&
            (head === 'fp_rect' || head === 'fp_line') &&
            !def.courtyard
          ) {
            def.courtyard = {
              width: Math.abs(graphic.end[0] - graphic.start[0]),
              height: Math.abs(graphic.end[1] - graphic.start[1]),
            };
          }
        } else {
          def.preserved.push(child);
        }
      }
    }
  }
  return def;
}

export function serializeFootprint(def: FootprintDef): string {
  const xy = (head: string, p: [number, number]) =>
    list(atom(head), atom(formatNumber(p[0])), atom(formatNumber(p[1])));
  const stroke = (width: number) =>
    list(
      atom('stroke'),
      list(atom('width'), atom(formatNumber(width))),
      list(atom('type'), atom('solid')),
    );
  const graphicNode = (g: FootprintGraphicDef): SList => {
    const layer = list(atom('layer'), str(g.layer));
    if (g.kind === 'fp_text') {
      return list(
        atom('fp_text'),
        atom(g.textKind ?? 'user'),
        str(g.text ?? ''),
        list(atom('at'), atom(formatNumber(g.start[0])), atom(formatNumber(g.start[1]))),
        layer,
        list(
          atom('effects'),
          list(
            atom('font'),
            list(atom('size'), atom(1), atom(1)),
            list(atom('thickness'), atom('0.15')),
          ),
        ),
      );
    }
    if (g.kind === 'fp_poly') {
      return list(
        atom('fp_poly'),
        list(atom('pts'), ...(g.points ?? []).map((p) => xy('xy', p))),
        stroke(g.width),
        list(atom('fill'), atom(g.fill ?? 'none')),
        layer,
      );
    }
    if (g.kind === 'fp_circle') {
      return list(
        atom('fp_circle'),
        xy('center', g.start),
        xy('end', g.end),
        stroke(g.width),
        list(atom('fill'), atom(g.fill ?? 'none')),
        layer,
      );
    }
    if (g.kind === 'fp_arc') {
      return list(
        atom('fp_arc'),
        xy('start', g.start),
        xy('mid', g.mid ?? g.start),
        xy('end', g.end),
        stroke(g.width),
        layer,
      );
    }
    return list(
      atom(g.kind),
      xy('start', g.start),
      xy('end', g.end),
      stroke(g.width),
      ...(g.kind === 'fp_rect' ? [list(atom('fill'), atom(g.fill ?? 'none'))] : []),
      layer,
    );
  };
  const padNode = (pad: FootprintPadDef): SList =>
    list(
      atom('pad'),
      str(pad.number),
      atom(pad.type),
      atom(pad.shape),
      list(
        atom('at'),
        atom(formatNumber(pad.x)),
        atom(formatNumber(pad.y)),
        ...(pad.angle ? [atom(formatNumber(pad.angle))] : []),
      ),
      list(atom('size'), atom(formatNumber(pad.width)), atom(formatNumber(pad.height))),
      ...(pad.drillOval
        ? [
            list(
              atom('drill'),
              atom('oval'),
              atom(formatNumber(pad.drillOval[0])),
              atom(formatNumber(pad.drillOval[1])),
            ),
          ]
        : pad.drill
          ? [list(atom('drill'), atom(formatNumber(pad.drill)))]
          : []),
      list(atom('layers'), ...pad.layers.map((l) => str(l))),
      ...(pad.roundrectRatio !== undefined
        ? [list(atom('roundrect_rratio'), atom(formatNumber(pad.roundrectRatio)))]
        : []),
      ...(pad.trapezoidDelta
        ? [
            list(
              atom('rect_delta'),
              atom(formatNumber(pad.trapezoidDelta[0])),
              atom(formatNumber(pad.trapezoidDelta[1])),
            ),
          ]
        : []),
      ...(pad.clearance !== undefined
        ? [list(atom('clearance'), atom(formatNumber(pad.clearance)))]
        : []),
      ...(pad.solderMaskMargin !== undefined
        ? [list(atom('solder_mask_margin'), atom(formatNumber(pad.solderMaskMargin)))]
        : []),
      ...(pad.solderPasteMargin !== undefined
        ? [list(atom('solder_paste_margin'), atom(formatNumber(pad.solderPasteMargin)))]
        : []),
      ...(pad.solderPasteRatio !== undefined
        ? [list(atom('solder_paste_margin_ratio'), atom(formatNumber(pad.solderPasteRatio)))]
        : []),
      ...(pad.zoneConnection && pad.zoneConnection !== 'inherited'
        ? [
            list(
              atom('zone_connect'),
              atom(
                [
                  'inherited',
                  'none',
                  'thermal_reliefs',
                  'solid',
                  'thermal_reliefs_only_tht',
                ].indexOf(pad.zoneConnection),
              ),
            ),
          ]
        : []),
      ...(pad.net ? [list(atom('net'), atom(0), str(pad.net))] : []),
      ...(pad.customPrimitives?.length
        ? [
            list(
              atom('primitives'),
              ...pad.customPrimitives.map((ring) =>
                list(
                  atom('gr_poly'),
                  list(atom('pts'), ...ring.map((p) => xy('xy', p))),
                  list(
                    atom('stroke'),
                    list(atom('width'), atom(0)),
                    list(atom('type'), atom('solid')),
                  ),
                  list(atom('fill'), atom('solid')),
                ),
              ),
            ),
          ]
        : []),
    );
  return `${serializeSexpr(
    list(
      atom('footprint'),
      str(def.name),
      list(atom('version'), atom(20240108)),
      list(atom('generator'), str('dockflow')),
      list(atom('generator_version'), str('9.0')),
      list(atom('layer'), str(def.layer)),
      ...(def.description ? [list(atom('descr'), str(def.description))] : []),
      ...(def.tags ? [list(atom('tags'), str(def.tags))] : []),
      ...(def.attributes.length ? [list(atom('attr'), ...def.attributes.map((a) => atom(a)))] : []),
      ...def.graphics.map(graphicNode),
      ...def.pads.map(padNode),
      ...(def.modelDefs ?? def.models.map((path): FootprintModelDef => ({ path }))).map((model) => {
        const xyz = (head: string, value?: [number, number, number]) =>
          value
            ? [
                list(
                  atom(head),
                  list(
                    atom('xyz'),
                    atom(formatNumber(value[0])),
                    atom(formatNumber(value[1])),
                    atom(formatNumber(value[2])),
                  ),
                ),
              ]
            : [];
        return list(
          atom('model'),
          str(model.path),
          ...xyz('offset', model.offset),
          ...xyz('scale', model.scale),
          ...xyz('rotate', model.rotate),
        );
      }),
      ...def.preserved,
    ),
  )}\n`;
}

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
