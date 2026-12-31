import { childList } from '@dockflow/lib/pcb/child-list';
import { childLists } from '@dockflow/lib/pcb/child-lists';
import {
  type FootprintDef,
  type FootprintGraphicDef,
  type FootprintModelDef,
  type FootprintPadDef,
  GRAPHIC_HEADS,
} from '@dockflow/lib/pcb/footprint-file';
import { num } from '@dockflow/lib/pcb/footprint-file-num';
import { headOf } from '@dockflow/lib/pcb/head-of';
import { parseSexpr } from '@dockflow/lib/pcb/parse-sexpr';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import type { SList } from '@dockflow/lib/pcb/sexpr';

const point = (node: SList | undefined): [number, number] => [num(node, 1), num(node, 2)];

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
