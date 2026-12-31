import { childList } from '@dockflow/lib/pcb/child-list';
import { childLists } from '@dockflow/lib/pcb/child-lists';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import type { SList } from '@dockflow/lib/pcb/sexpr';
import type {
  PinElectricalType,
  SymbolDef,
  SymbolGraphic,
  SymbolPin,
} from '@dockflow/lib/pcb/symbol-library/symbol-library-types';

export function parseSymbolDef(node: SList): SymbolDef {
  const libId = scalarAt(node, 1) ?? 'Unknown';
  const name = libId.includes(':') ? (libId.split(':').pop() as string) : libId;
  const properties = new Map<string, string>();
  for (const property of childLists(node, 'property')) {
    const key = scalarAt(property, 1);
    const value = scalarAt(property, 2);
    if (key && value !== null) properties.set(key, value);
  }
  const pins: SymbolPin[] = [];
  const graphics: SymbolGraphic[] = [];
  const walk = (scope: SList, unit = 0, bodyStyle: 1 | 2 = 1) => {
    for (const child of scope.items) {
      if (child.kind !== 'list') continue;
      const head = child.items[0]?.kind === 'atom' ? child.items[0].value : null;
      if (head === 'pin') {
        const at = childList(child, 'at');
        const nameNode = childList(child, 'name');
        const numberNode = childList(child, 'number');
        const alternates = childLists(child, 'alternate')
          .map((alternate) => scalarAt(alternate, 1))
          .filter((name): name is string => Boolean(name));
        pins.push({
          number: numberNode ? (scalarAt(numberNode, 1) ?? '') : '',
          name: nameNode ? (scalarAt(nameNode, 1) ?? '~') : '~',
          x: Number(at ? scalarAt(at, 1) : 0) || 0,
          y: Number(at ? scalarAt(at, 2) : 0) || 0,
          angle: Number(at ? scalarAt(at, 3) : 0) || 0,
          length: Number(scalarAt(childList(child, 'length') ?? child, 1)) || 2.54,
          electricalType: (scalarAt(child, 1) as PinElectricalType) || 'passive',
          ...(unit ? { unit } : {}),
          ...(bodyStyle === 2 ? { bodyStyle } : {}),
          ...(scalarAt(child, 2) && scalarAt(child, 2) !== 'line'
            ? { graphicStyle: scalarAt(child, 2) as string }
            : {}),
          ...(childList(child, 'hide') ? { hidden: true } : {}),
          ...(alternates.length ? { alternates } : {}),
        });
      } else if (head === 'rectangle') {
        const start = childList(child, 'start');
        const end = childList(child, 'end');
        graphics.push({
          ...(unit ? { unit } : {}),
          ...(bodyStyle === 2 ? { bodyStyle } : {}),
          type: 'rectangle',
          x1: Number(start && scalarAt(start, 1)) || 0,
          y1: Number(start && scalarAt(start, 2)) || 0,
          x2: Number(end && scalarAt(end, 1)) || 0,
          y2: Number(end && scalarAt(end, 2)) || 0,
        });
      } else if (head === 'polyline') {
        const pts = childList(child, 'pts');
        const points = (pts ? childLists(pts, 'xy') : []).map(
          (xy) => [Number(scalarAt(xy, 1)) || 0, Number(scalarAt(xy, 2)) || 0] as [number, number],
        );
        if (points.length > 1)
          graphics.push({
            type: 'line',
            points,
            ...(unit ? { unit } : {}),
            ...(bodyStyle === 2 ? { bodyStyle } : {}),
          });
      } else if (head === 'circle') {
        const center = childList(child, 'center');
        graphics.push({
          ...(unit ? { unit } : {}),
          ...(bodyStyle === 2 ? { bodyStyle } : {}),
          type: 'circle',
          x: Number(center && scalarAt(center, 1)) || 0,
          y: Number(center && scalarAt(center, 2)) || 0,
          radius: Number(scalarAt(childList(child, 'radius') ?? child, 1)) || 1,
        });
      } else if (head === 'symbol') {
        // Unit sub-symbol: `Name_<unit>_<bodyStyle>` (unit 0 = common).
        const suffix = /_(\d+)_(\d+)$/.exec(scalarAt(child, 1) ?? '');
        walk(child, suffix ? Number(suffix[1]) : unit, suffix && Number(suffix[2]) === 2 ? 2 : 1);
      }
    }
  };
  walk(node);
  return {
    libId,
    name,
    referencePrefix: properties.get('Reference') ?? 'U',
    description: properties.get('Description') ?? '',
    keywords: properties.get('ki_keywords') ?? '',
    footprint: properties.get('Footprint') ?? '',
    ...(properties.get('Datasheet') && properties.get('Datasheet') !== '~'
      ? { datasheet: properties.get('Datasheet') }
      : {}),
    ...(properties.get('ki_fp_filters')
      ? {
          footprintFilters: (properties.get('ki_fp_filters') as string)
            .split(/\s+/)
            .filter(Boolean),
        }
      : {}),
    pins,
    graphics,
  };
}
