import type { CadSketchEntity } from '../cad-types';
import { arcSweep } from './arc-sweep';
import { circleThrough } from './circle-through';
import { entityEndpoints } from './entity-endpoints';
import { entityLength } from './entity-length';
import { keyOf } from './key-of';
import type { SketchHealth, SketchPoint, SketchProfile } from './part-01';
import { pointInPolygon } from './point-in-polygon';

/**
 * Sketch health: profiles, open ends, tiny/duplicate entities,
 * self-intersections, total length. Runs on every panel render, so
 * every pass is indexed/swept rather than pairwise: duplicates hash
 * by geometry, intersections sweep by x-interval, nesting depth
 * precomputes each profile polygon + bbox once. On the 776-entity
 * panel-grown sketch the pairwise form cost >1s per render
 * (300k pairs, JSON.stringify on both sides of each).
 */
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

  const endpoints = entities.map((e) => entityEndpoints(e));
  const endpointKeys = endpoints.map((points) => points.map((p) => keyOf(p)));
  const endpointCounts = new Map<string, number>();
  for (const keys of endpointKeys)
    for (const k of keys) endpointCounts.set(k, (endpointCounts.get(k) ?? 0) + 1);
  const openEnds: SketchPoint[] = [];
  endpoints.forEach((points, i) => {
    points.forEach((p, k) => {
      if ((endpointCounts.get(endpointKeys[i]?.[k] as string) ?? 0) < 2) openEnds.push(p);
    });
  });

  // Connected components by shared endpoints (circles stand alone, closed)
  const parent = entities.map((_, i) => i);
  const find = (i: number): number => {
    if (parent[i] === i) return i;
    const root = find(parent[i] as number);
    parent[i] = root;
    return root;
  };
  const byEndpoint = new Map<string, number>();
  endpointKeys.forEach((keys, i) => {
    for (const k of keys) {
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
      (endpointKeys[i] ?? []).some((k) => (endpointCounts.get(k) ?? 0) < 2),
    );
    const closed = !hasOpen;
    let area = 0;
    if (closed) {
      const only = indexes.length === 1 ? entities[indexes[0] as number] : null;
      if (only?.type === 'circle') area = Math.PI * only.r * only.r;
      else {
        // Walk the loop ordering endpoints greedily. Candidates per
        // endpoint key are indexed once, in profile order, so the
        // walk picks exactly the entity the linear scan picked.
        const byKey = new Map<string, number[]>();
        for (const i of indexes)
          for (const k of endpointKeys[i] ?? []) {
            const list = byKey.get(k);
            if (list) {
              if (list[list.length - 1] !== i) list.push(i);
            } else byKey.set(k, [i]);
          }
        const pts: SketchPoint[] = [];
        const used = new Set<number>();
        let current = endpoints[indexes[0] as number]?.[0] as SketchPoint;
        for (let step = 0; step < indexes.length; step++) {
          const next = (byKey.get(keyOf(current)) ?? []).find((i) => !used.has(i));
          if (next === undefined) break;
          used.add(next);
          const e = entities[next] as CadSketchEntity;
          const [s, end] = endpoints[next] as [SketchPoint, SketchPoint];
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

  // Nesting depth by containment of a profile point in larger profiles.
  // Polygon + bbox per closed profile are computed once; the bbox
  // rejects most pairs before the point-in-polygon walk.
  const profilePoint = (profile: SketchProfile): SketchPoint => {
    const e = entities[profile.entityIndexes[0] as number] as CadSketchEntity;
    return e.type === 'circle'
      ? [e.cx + e.r, e.cy]
      : (endpoints[profile.entityIndexes[0] as number]?.[0] as SketchPoint);
  };
  const closedShapes = profiles
    .filter((profile) => profile.closed)
    .map((profile) => {
      const polygon = profile.entityIndexes.flatMap((i) => {
        const e = entities[i] as CadSketchEntity;
        return e.type === 'circle'
          ? Array.from({ length: 16 }, (_, k) => {
              const ang = (k * Math.PI) / 8;
              return [e.cx + e.r * Math.cos(ang), e.cy + e.r * Math.sin(ang)] as SketchPoint;
            })
          : (endpoints[i] as SketchPoint[]);
      });
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const [x, y] of polygon) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
      return { profile, polygon, minX, minY, maxX, maxY };
    });
  for (const { profile } of closedShapes) {
    const point = profilePoint(profile);
    profile.depth = closedShapes.filter(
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

  const lengths = entities.map((e) => entityLength(e));
  const tinyEntities = lengths
    .map((length, i) => (length < tinyThreshold ? i : -1))
    .filter((i) => i >= 0);

  // Duplicate geometry: hash each entity once, pair within a bucket.
  const byGeometry = new Map<string, number[]>();
  entities.forEach((entity, i) => {
    const key = JSON.stringify(entity);
    const bucket = byGeometry.get(key);
    if (bucket) bucket.push(i);
    else byGeometry.set(key, [i]);
  });
  const duplicatePairs: Array<[number, number]> = [];
  for (const bucket of byGeometry.values())
    for (let a = 0; a < bucket.length; a++)
      for (let b = a + 1; b < bucket.length; b++)
        duplicatePairs.push([bucket[a] as number, bucket[b] as number]);
  duplicatePairs.sort((x, y) => x[0] - y[0] || x[1] - y[1]);

  // Self-intersections: sweep lines by x-interval so only lines whose
  // x-ranges (then y-ranges) overlap reach the segment test.
  const lines = entities
    .map((entity, i) => ({ entity, i }))
    .filter(
      (entry): entry is { entity: Extract<CadSketchEntity, { type: 'line' }>; i: number } =>
        entry.entity.type === 'line',
    )
    .map(({ entity, i }) => ({
      i,
      entity,
      minX: Math.min(entity.x1, entity.x2),
      maxX: Math.max(entity.x1, entity.x2),
      minY: Math.min(entity.y1, entity.y2),
      maxY: Math.max(entity.y1, entity.y2),
    }))
    .sort((a, b) => a.minX - b.minX);
  const selfIntersections: SketchHealth['selfIntersections'] = [];
  const active: typeof lines = [];
  for (const line of lines) {
    for (let k = active.length - 1; k >= 0; k--) {
      const other = active[k] as (typeof lines)[number];
      if (other.maxX < line.minX) {
        active.splice(k, 1);
        continue;
      }
      if (other.maxY < line.minY || line.maxY < other.minY) continue;
      const a = other.entity;
      const b = line.entity;
      // segmentIntersection inlined (same arithmetic): the tuple
      // allocations per candidate pair dominate on large sketches.
      const rx = a.x2 - a.x1;
      const ry = a.y2 - a.y1;
      const sx = b.x2 - b.x1;
      const sy = b.y2 - b.y1;
      const denom = rx * sy - ry * sx;
      if (Math.abs(denom) < 1e-12) continue;
      const cx = b.x1 - a.x1;
      const cy = b.y1 - a.y1;
      const t = (cx * sy - cy * sx) / denom;
      const u = (cx * ry - cy * rx) / denom;
      if (t <= 1e-9 || t >= 1 - 1e-9 || u <= 1e-9 || u >= 1 - 1e-9) continue;
      selfIntersections.push({
        a: Math.min(other.i, line.i),
        b: Math.max(other.i, line.i),
        point: [a.x1 + rx * t, a.y1 + ry * t],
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
    totalLength: lengths.reduce((sum, length) => sum + length, 0),
  };
}
