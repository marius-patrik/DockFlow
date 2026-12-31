import { atom } from '@dockflow/lib/pcb/atom';
import type {
  FootprintDef,
  FootprintGraphicDef,
  FootprintModelDef,
  FootprintPadDef,
} from '@dockflow/lib/pcb/footprint-file';
import { formatNumber } from '@dockflow/lib/pcb/format-number';
import { list } from '@dockflow/lib/pcb/list';
import { serializeSexpr } from '@dockflow/lib/pcb/serialize-sexpr';
import type { SList } from '@dockflow/lib/pcb/sexpr';
import { str } from '@dockflow/lib/pcb/str';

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
