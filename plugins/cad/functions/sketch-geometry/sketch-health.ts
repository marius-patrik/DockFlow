import type { CadSketchEntity } from '../../cad-types';
import { arcSweep } from './arc-sweep';
import { circleThrough } from './circle-through';
import { entityEndpoints } from './entity-endpoints';
import { entityLength } from './entity-length';
import { keyOf } from './key-of';
import type { SketchHealth, SketchPoint, SketchProfile } from './part-01';
import { pointInPolygon } from './point-in-polygon';
import { segmentIntersection } from './segment-intersection';

export function sketchHealth(entities: CadSketchEntity[], tinyThreshold = 0.01): SketchHealth {
  // Construction/centreline/reference entities never form profiles
  // (parity §3 slice 26): analyse profile geometry, remap indexes.
  if (entities.some((e) => (e.role ?? 'normal') !== 'normal')) {
    const indexes = entities
      .map((e, i) => ((e.role ?? 'normal') === 'normal' ? i : -1))
      .filter((i) => i >= 0);
    const inner = sketchHealth(
      indexes.map((i) => entities[i] as CadSketchEntity),
      tinyThreshold,
    );
    const remap = (i: number) => indexes[i] as number;
    return {
      profiles: inner.profiles.map((p) => ({ ...p, entityIndexes: p.entityIndexes.map(remap) })),
      openEnds: inner.openEnds,
      tinyEntities: inner.tinyEntities.map(remap),
      duplicatePairs: inner.duplicatePairs.map(([a, b]) => [remap(a), remap(b)]),
      selfIntersections: inner.selfIntersections.map((s) => ({
        a: remap(s.a),
        b: remap(s.b),
        point: s.point,
      })),
      totalLength: inner.totalLength,
    };
  }
  const endpointCounts = new Map<string, number>();
  for (const e of entities) {
    for (const p of entityEndpoints(e))
      endpointCounts.set(keyOf(p), (endpointCounts.get(keyOf(p)) ?? 0) + 1);
  }
  const openEnds: SketchPoint[] = [];
  for (const e of entities) {
    for (const p of entityEndpoints(e)) {
      if ((endpointCounts.get(keyOf(p)) ?? 0) < 2) openEnds.push(p);
    }
  }
  // Connected components by shared endpoints (circles stand alone, closed)
  const parent = entities.map((_, i) => i);
  const find = (i: number): number => {
    if (parent[i] === i) return i;
    const root = find(parent[i] as number);
    parent[i] = root;
    return root;
  };
  const byEndpoint = new Map<string, number>();
  entities.forEach((e, i) => {
    for (const p of entityEndpoints(e)) {
      const k = keyOf(p);
      const other = byEndpoint.get(k);
      if (other === undefined) byEndpoint.set(k, i);
      else parent[find(i)] = find(other);
    }
  });
  const groups = new Map<number, number[]>();
  entities.forEach((_, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), i]);
  });
  const profiles: SketchProfile[] = [...groups.values()].map((indexes) => {
    const hasOpen = indexes.some((i) =>
      entityEndpoints(entities[i] as CadSketchEntity).some(
        (p) => (endpointCounts.get(keyOf(p)) ?? 0) < 2,
      ),
    );
    const closed = !hasOpen;
    let area = 0;
    if (closed) {
      const only = indexes.length === 1 ? entities[indexes[0] as number] : null;
      if (only?.type === 'circle') area = Math.PI * only.r * only.r;
      else {
        // Walk the loop ordering endpoints greedily
        const pts: SketchPoint[] = [];
        const used = new Set<number>();
        let current = entityEndpoints(
          entities[indexes[0] as number] as CadSketchEntity,
        )[0] as SketchPoint;
        for (let step = 0; step < indexes.length; step++) {
          const next = indexes.find(
            (i) =>
              !used.has(i) &&
              entityEndpoints(entities[i] as CadSketchEntity).some(
                (p) => keyOf(p) === keyOf(current),
              ),
          );
          if (next === undefined) break;
          used.add(next);
          const e = entities[next] as CadSketchEntity;
          const [s, end] = entityEndpoints(e) as [SketchPoint, SketchPoint];
          const forward = keyOf(s) === keyOf(current);
          pts.push(current);
          if (e.type === 'arc') {
            // Sample the arc so shoelace area tracks the curve
            const circ = circleThrough([e.x1, e.y1], [e.xm, e.ym], [e.x2, e.y2]);
            if (circ) {
              const centre: SketchPoint = [circ.cx, circ.cy];
              const ang = (q: SketchPoint) => Math.atan2(q[1] - centre[1], q[0] - centre[0]);
              const [a0, am, a1] = [ang([e.x1, e.y1]), ang([e.xm, e.ym]), ang([e.x2, e.y2])];
              const sweep = arcSweep(a0, am, a1);
              for (let k = 1; k < 16; k++) {
                const f = forward ? k / 16 : 1 - k / 16;
                pts.push([
                  centre[0] + circ.r * Math.cos(a0 + sweep * f),
                  centre[1] + circ.r * Math.sin(a0 + sweep * f),
                ]);
              }
            } else pts.push([e.xm, e.ym]);
          }
          current = forward ? end : s;
        }
        for (let i = 0; i < pts.length; i++) {
          const [x1, y1] = pts[i] as SketchPoint;
          const [x2, y2] = pts[(i + 1) % pts.length] as SketchPoint;
          area += x1 * y2 - x2 * y1;
        }
        area /= 2;
      }
    }
    return { entityIndexes: indexes, closed, area, depth: 0 };
  });
  // Nesting depth by containment of a profile point in larger profiles
  const profilePoint = (profile: SketchProfile): SketchPoint => {
    const e = entities[profile.entityIndexes[0] as number] as CadSketchEntity;
    return e.type === 'circle' ? [e.cx + e.r, e.cy] : (entityEndpoints(e)[0] as SketchPoint);
  };
  const profilePolygon = (profile: SketchProfile): SketchPoint[] =>
    profile.entityIndexes.flatMap((i) => {
      const e = entities[i] as CadSketchEntity;
      return e.type === 'circle'
        ? Array.from({ length: 16 }, (_, k) => {
            const ang = (k * Math.PI) / 8;
            return [e.cx + e.r * Math.cos(ang), e.cy + e.r * Math.sin(ang)] as SketchPoint;
          })
        : entityEndpoints(e);
    });
  for (const profile of profiles) {
    if (!profile.closed) continue;
    profile.depth = profiles.filter(
      (other) =>
        other !== profile &&
        other.closed &&
        Math.abs(other.area) > Math.abs(profile.area) &&
        pointInPolygon(profilePoint(profile), profilePolygon(other)),
    ).length;
  }
  const tinyEntities = entities
    .map((e, i) => (entityLength(e) < tinyThreshold ? i : -1))
    .filter((i) => i >= 0);
  const duplicatePairs: Array<[number, number]> = [];
  for (let i = 0; i < entities.length; i++) {
    for (let j = i + 1; j < entities.length; j++) {
      if (JSON.stringify(entities[i]) === JSON.stringify(entities[j])) duplicatePairs.push([i, j]);
    }
  }
  const selfIntersections: SketchHealth['selfIntersections'] = [];
  for (let i = 0; i < entities.length; i++) {
    for (let j = i + 1; j < entities.length; j++) {
      const [a, b] = [entities[i], entities[j]] as [CadSketchEntity, CadSketchEntity];
      if (a.type !== 'line' || b.type !== 'line') continue;
      const point = segmentIntersection([a.x1, a.y1], [a.x2, a.y2], [b.x1, b.y1], [b.x2, b.y2]);
      if (point) selfIntersections.push({ a: i, b: j, point });
    }
  }
  return {
    profiles,
    openEnds,
    tinyEntities,
    duplicatePairs,
    selfIntersections,
    totalLength: entities.reduce((sum, e) => sum + entityLength(e), 0),
  };
}
