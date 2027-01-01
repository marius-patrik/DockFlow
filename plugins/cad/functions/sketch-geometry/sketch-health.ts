import type { CadSketchEntity } from '../cad-types';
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
    const group = groups.get(root);
    if (group) group.push(i);
    else groups.set(root, [i]);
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
        const byEndpointKey = new Map<string, number[]>();
        for (const i of indexes)
          for (const p of entityEndpoints(entities[i] as CadSketchEntity)) {
            const k = keyOf(p);
            const list = byEndpointKey.get(k);
            if (list) list.push(i);
            else byEndpointKey.set(k, [i]);
          }
        let current = entityEndpoints(
          entities[indexes[0] as number] as CadSketchEntity,
        )[0] as SketchPoint;
        for (let step = 0; step < indexes.length; step++) {
          const next = (byEndpointKey.get(keyOf(current)) ?? []).find((i) => !used.has(i));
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
  const closedPolygons = profiles
    .filter((profile) => profile.closed)
    .map((profile) => {
      const polygon = profilePolygon(profile);
      const xs = polygon.map((p) => p[0]);
      const ys = polygon.map((p) => p[1]);
      return {
        profile,
        polygon,
        minX: Math.min(...xs),
        maxX: Math.max(...xs),
        minY: Math.min(...ys),
        maxY: Math.max(...ys),
      };
    });
  for (const profile of profiles) {
    if (!profile.closed) continue;
    const point = profilePoint(profile);
    profile.depth = closedPolygons.filter(
      (other) =>
        other.profile !== profile &&
        Math.abs(other.profile.area) > Math.abs(profile.area) &&
        point[0] >= other.minX &&
        point[0] <= other.maxX &&
        point[1] >= other.minY &&
        point[1] <= other.maxY &&
        pointInPolygon(point, other.polygon),
    ).length;
  }
  const tinyEntities = entities
    .map((e, i) => (entityLength(e) < tinyThreshold ? i : -1))
    .filter((i) => i >= 0);
  // Hash once per entity: pair-wise stringify is O(n^2) serialisations
  // and panel-grown sketches reach thousands of entities.
  const byShape = new Map<string, number[]>();
  entities.forEach((entity, i) => {
    const key = JSON.stringify(entity);
    const list = byShape.get(key);
    if (list) list.push(i);
    else byShape.set(key, [i]);
  });
  const duplicatePairs: Array<[number, number]> = [];
  for (const list of byShape.values())
    for (let a = 0; a < list.length; a++)
      for (let b = a + 1; b < list.length; b++)
        duplicatePairs.push([list[a] as number, list[b] as number]);
  duplicatePairs.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  // Sweep by min-x so separated pattern copies never pair up; only
  // x-overlapping lines reach the exact intersection test.
  const lines = entities
    .map((entity, i) =>
      entity.type === 'line'
        ? {
            i,
            entity,
            minX: Math.min(entity.x1, entity.x2),
            maxX: Math.max(entity.x1, entity.x2),
            minY: Math.min(entity.y1, entity.y2),
            maxY: Math.max(entity.y1, entity.y2),
          }
        : null,
    )
    .filter((line) => line !== null)
    .sort((a, b) => a.minX - b.minX);
  const selfIntersections: SketchHealth['selfIntersections'] = [];
  const active: typeof lines = [];
  for (const line of lines) {
    for (let k = active.length - 1; k >= 0; k--)
      if ((active[k] as (typeof lines)[number]).maxX < line.minX) active.splice(k, 1);
    for (const other of active) {
      if (other.maxY < line.minY || line.maxY < other.minY) continue;
      const a = other.entity;
      const b = line.entity;
      const point = segmentIntersection([a.x1, a.y1], [a.x2, a.y2], [b.x1, b.y1], [b.x2, b.y2]);
      if (point)
        selfIntersections.push({
          a: Math.min(other.i, line.i),
          b: Math.max(other.i, line.i),
          point,
        });
    }
    active.push(line);
  }
  selfIntersections.sort((x, y) => x.a - y.a || x.b - y.b);
  return {
    profiles,
    openEnds,
    tinyEntities,
    duplicatePairs,
    selfIntersections,
    totalLength: entities.reduce((sum, e) => sum + entityLength(e), 0),
  };
}
