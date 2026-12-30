import type { CadSketchEntity } from '../../cad-types';
import { capSketch } from './cap-sketch';
import type { CadImportUnit } from './import-types';
import { type CadImportedSketch, DXF_INSUNITS } from './sketch-import-types';

/** DXF ASCII: ENTITIES section, layers preserved, $INSUNITS read. */
export function parseDxf(text: string): CadImportedSketch {
  const lines = text.split(/\r?\n/);
  const pairs: Array<[number, string]> = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number((lines[i] ?? '').trim());
    if (Number.isFinite(code)) pairs.push([code, (lines[i + 1] ?? '').trim()]);
  }
  const layers = new Map<string, CadSketchEntity[]>();
  const warnings: string[] = [];
  let declaredUnit: CadImportUnit | undefined;
  const add = (layer: string, entity: CadSketchEntity) => {
    const list = layers.get(layer) ?? [];
    list.push(entity);
    layers.set(layer, list);
  };
  let index = 0;
  const readEntity = (): { type: string; groups: Map<number, string[]> } | null => {
    while (index < pairs.length && pairs[index]?.[0] !== 0) index++;
    if (index >= pairs.length) return null;
    const type = pairs[index]?.[1] ?? '';
    index++;
    const groups = new Map<number, string[]>();
    while (index < pairs.length && pairs[index]?.[0] !== 0) {
      const pair = pairs[index];
      if (pair) {
        const list = groups.get(pair[0]) ?? [];
        list.push(pair[1]);
        groups.set(pair[0], list);
      }
      index++;
    }
    return { type, groups };
  };
  // Header variables first ($INSUNITS), then entities in file order.
  for (let i = 0; i + 1 < pairs.length; i++) {
    if (pairs[i]?.[1] === '$INSUNITS') {
      const value = Number(pairs[i + 1]?.[1]);
      declaredUnit = DXF_INSUNITS[value];
    }
  }
  const num = (groups: Map<number, string[]>, code: number, occurrence = 0) =>
    Number(groups.get(code)?.[occurrence] ?? Number.NaN);
  let polyline: { layer: string; points: Array<[number, number]>; closed: boolean } | null = null;
  const flushPolyline = () => {
    if (!polyline) return;
    const { layer, points, closed } = polyline;
    const count = closed ? points.length : points.length - 1;
    for (let i = 0; i < count; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (a && b) add(layer, { type: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
    }
    polyline = null;
  };
  let entity = readEntity();
  while (entity) {
    const { type, groups } = entity;
    const layer = groups.get(8)?.[0] ?? '0';
    if (type === 'LINE') {
      add(layer, {
        type: 'line',
        x1: num(groups, 10),
        y1: num(groups, 20),
        x2: num(groups, 11),
        y2: num(groups, 21),
      });
    } else if (type === 'CIRCLE') {
      add(layer, { type: 'circle', cx: num(groups, 10), cy: num(groups, 20), r: num(groups, 40) });
    } else if (type === 'ARC') {
      const cx = num(groups, 10);
      const cy = num(groups, 20);
      const r = num(groups, 40);
      const start = (num(groups, 50) * Math.PI) / 180;
      const end = (num(groups, 51) * Math.PI) / 180;
      const mid = start + ((end - start + Math.PI * 2) % (Math.PI * 2)) / 2;
      add(layer, {
        type: 'arc',
        x1: cx + r * Math.cos(start),
        y1: cy + r * Math.sin(start),
        xm: cx + r * Math.cos(mid),
        ym: cy + r * Math.sin(mid),
        x2: cx + r * Math.cos(end),
        y2: cy + r * Math.sin(end),
      });
    } else if (type === 'LWPOLYLINE') {
      const xs = groups.get(10) ?? [];
      const ys = groups.get(20) ?? [];
      const points = xs.map((x, i) => [Number(x), Number(ys[i] ?? 0)] as [number, number]);
      polyline = { layer, points, closed: (num(groups, 70) & 1) === 1 };
      flushPolyline();
    } else if (type === 'POLYLINE') {
      polyline = { layer, points: [], closed: (num(groups, 70) & 1) === 1 };
    } else if (type === 'VERTEX' && polyline) {
      polyline.points.push([num(groups, 10), num(groups, 20)]);
    } else if (type === 'SEQEND') {
      flushPolyline();
    } else if (type === 'ELLIPSE' || type === 'SPLINE') {
      // Flatten control/fit points to a polyline; stated, not hidden.
      const xs = groups.get(10) ?? [];
      const ys = groups.get(20) ?? [];
      const points = xs.map((x, i) => [Number(x), Number(ys[i] ?? 0)] as [number, number]);
      if (type === 'ELLIPSE' && points.length >= 1) {
        const centre = points[0] ?? [0, 0];
        const major = points[1] ?? [num(groups, 40) || 10, 0];
        const ratio = num(groups, 40) || 1;
        const radius = Math.hypot(major[0], major[1]);
        const angle = Math.atan2(major[1], major[0]);
        const flattened: Array<[number, number]> = [];
        for (let i = 0; i <= 36; i++) {
          const t = (i / 36) * Math.PI * 2;
          const localX = radius * Math.cos(t);
          const localY = radius * ratio * Math.sin(t);
          flattened.push([
            centre[0] + localX * Math.cos(angle) - localY * Math.sin(angle),
            centre[1] + localX * Math.sin(angle) + localY * Math.cos(angle),
          ]);
        }
        polyline = { layer, points: flattened, closed: true };
        flushPolyline();
      } else if (points.length >= 2) {
        polyline = { layer, points, closed: false };
        flushPolyline();
        warnings.push('SPLINE flattened through its control points.');
      }
    }
    entity = readEntity();
  }
  flushPolyline();
  const sketch: CadImportedSketch = {
    layers: [...layers.entries()].map(([name, entities]) => ({
      name,
      entities: entities.filter((entry) =>
        Object.values(entry).every((value) => typeof value !== 'number' || Number.isFinite(value)),
      ),
    })),
    ...(declaredUnit ? { declaredUnit } : {}),
    warnings,
  };
  return capSketch(sketch);
}
