import type { CadConstraint, CadPointRef, CadSketchEntity } from '../cad-types';

/**
 * Dockflow sketch -> planegcs (FreeCAD PlaneGCS) primitives.
 * Decision 2026-12-28: adopt planegcs, replace custom LM. This is the
 * pure mapping half; the WASM driver lives server-side. Constraints
 * with no faithful planegcs equivalent are reported unsupported so the
 * caller falls back whole-solve — never silently dropped.
 */
export type PlanegcsPrimitive = Record<string, unknown> & { id: string; type: string };

export interface PlanegcsMapping {
  primitives: PlanegcsPrimitive[];
  unsupportedConstraintIds: string[];
  /** entity index -> point primitive ids */
  points: Array<{ start: string; end: string; center: string }>;
  geometries: string[];
}

function arcCenter(e: Extract<CadSketchEntity, { type: 'arc' }>): [number, number] {
  const d = 2 * (e.x1 * (e.ym - e.y2) + e.xm * (e.y2 - e.y1) + e.x2 * (e.y1 - e.ym));
  if (Math.abs(d) < 1e-12) return [e.xm, e.ym];
  const s1 = e.x1 ** 2 + e.y1 ** 2;
  const sm = e.xm ** 2 + e.ym ** 2;
  const s2 = e.x2 ** 2 + e.y2 ** 2;
  return [
    (s1 * (e.ym - e.y2) + sm * (e.y2 - e.y1) + s2 * (e.y1 - e.ym)) / d,
    (s1 * (e.x2 - e.xm) + sm * (e.x1 - e.x2) + s2 * (e.xm - e.x1)) / d,
  ];
}

export function planegcsPrimitives(
  entities: CadSketchEntity[],
  constraints: CadConstraint[],
): PlanegcsMapping {
  const primitives: PlanegcsPrimitive[] = [];
  const points: PlanegcsMapping['points'] = [];
  const geometries: string[] = [];
  const point = (id: string, x: number, y: number) => {
    primitives.push({ id, type: 'point', x, y, fixed: false });
    return id;
  };
  entities.forEach((entity, i) => {
    const gid = `g${i}`;
    geometries.push(gid);
    if (entity.type === 'line') {
      const start = point(`p${i}s`, entity.x1, entity.y1);
      const end = point(`p${i}e`, entity.x2, entity.y2);
      const center = point(`p${i}c`, (entity.x1 + entity.x2) / 2, (entity.y1 + entity.y2) / 2);
      primitives.push({ id: gid, type: 'line', p1_id: start, p2_id: end });
      primitives.push({
        id: `mid${i}`,
        type: 'p2p_symmetric_ppp',
        p1_id: start,
        p2_id: end,
        p_id: center,
      });
      points.push({ start, end, center });
    } else if (entity.type === 'circle') {
      const center = point(`p${i}c`, entity.cx, entity.cy);
      primitives.push({ id: gid, type: 'circle', c_id: center, radius: entity.r });
      points.push({ start: center, end: center, center });
    } else {
      const [cx, cy] = arcCenter(entity);
      const center = point(`p${i}c`, cx, cy);
      const start = point(`p${i}s`, entity.x1, entity.y1);
      const end = point(`p${i}e`, entity.x2, entity.y2);
      primitives.push({
        id: gid,
        type: 'arc',
        c_id: center,
        start_id: start,
        end_id: end,
        radius: Math.hypot(entity.x1 - cx, entity.y1 - cy),
        start_angle: Math.atan2(entity.y1 - cy, entity.x1 - cx),
        end_angle: Math.atan2(entity.y2 - cy, entity.x2 - cx),
      });
      points.push({ start, end, center });
    }
  });
  const ref = (r: CadPointRef): string | null => {
    const p = points[r.entity];
    if (!p) return null;
    if (r.point === 'mid') return entities[r.entity]?.type === 'line' ? p.center : null;
    return p[r.point];
  };
  const unsupported: string[] = [];
  for (const c of constraints) {
    const id = `c-${c.id}`;
    const driven = 'driven' in c && c.driven;
    if (driven) continue; // reference-only, measured by caller
    switch (c.kind) {
      case 'coincident': {
        const a = ref(c.a);
        const b = ref(c.b);
        if (a && b) primitives.push({ id, type: 'p2p_coincident', p1_id: a, p2_id: b });
        else unsupported.push(c.id);
        break;
      }
      case 'concentric': {
        const a = points[c.a]?.center;
        const b = points[c.b]?.center;
        if (a && b) primitives.push({ id, type: 'p2p_coincident', p1_id: a, p2_id: b });
        else unsupported.push(c.id);
        break;
      }
      case 'horizontal':
        primitives.push({ id, type: 'horizontal_l', l_id: geometries[c.entity] });
        break;
      case 'vertical':
        primitives.push({ id, type: 'vertical_l', l_id: geometries[c.entity] });
        break;
      case 'parallel':
        primitives.push({ id, type: 'parallel', l1_id: geometries[c.a], l2_id: geometries[c.b] });
        break;
      case 'perpendicular':
        primitives.push({
          id,
          type: 'perpendicular_ll',
          l1_id: geometries[c.a],
          l2_id: geometries[c.b],
        });
        break;
      case 'collinear': {
        const p = points[c.b]?.start;
        if (p) {
          primitives.push({ id, type: 'parallel', l1_id: geometries[c.a], l2_id: geometries[c.b] });
          primitives.push({
            id: `${id}-on`,
            type: 'point_on_line_pl',
            p_id: p,
            l_id: geometries[c.a],
          });
        } else unsupported.push(c.id);
        break;
      }
      case 'pointOnObject': {
        const p = ref(c.point);
        const target = entities[c.entity];
        if (p && target?.type === 'line')
          primitives.push({ id, type: 'point_on_line_pl', p_id: p, l_id: geometries[c.entity] });
        else if (p && target?.type === 'circle')
          primitives.push({ id, type: 'point_on_circle', p_id: p, c_id: geometries[c.entity] });
        else if (p && target?.type === 'arc')
          primitives.push({ id, type: 'point_on_arc', p_id: p, a_id: geometries[c.entity] });
        else unsupported.push(c.id);
        break;
      }
      case 'midpoint': {
        const p = ref(c.point);
        if (p && entities[c.entity]?.type === 'line')
          primitives.push({
            id,
            type: 'p2p_coincident',
            p1_id: p,
            p2_id: points[c.entity]?.center,
          });
        else unsupported.push(c.id);
        break;
      }
      case 'fix': {
        const p = ref(c.point);
        if (p) {
          primitives.push({ id: `${id}-x`, type: 'coordinate_x', p_id: p, x: c.x });
          primitives.push({ id: `${id}-y`, type: 'coordinate_y', p_id: p, y: c.y });
        } else unsupported.push(c.id);
        break;
      }
      case 'distance': {
        const a = ref(c.a);
        const b = ref(c.b);
        if (a && b)
          primitives.push({ id, type: 'p2p_distance', p1_id: a, p2_id: b, distance: c.value });
        else unsupported.push(c.id);
        break;
      }
      case 'length': {
        const p = points[c.entity];
        if (p)
          primitives.push({
            id,
            type: 'p2p_distance',
            p1_id: p.start,
            p2_id: p.end,
            distance: c.value,
          });
        else unsupported.push(c.id);
        break;
      }
      case 'radius':
      case 'diameter': {
        const target = entities[c.entity];
        const radius = c.kind === 'diameter' ? c.value / 2 : c.value;
        if (target?.type === 'circle')
          primitives.push({ id, type: 'circle_radius', c_id: geometries[c.entity], radius });
        else if (target?.type === 'arc')
          primitives.push({ id, type: 'arc_radius', a_id: geometries[c.entity], radius });
        else unsupported.push(c.id);
        break;
      }
      case 'angle':
        primitives.push({
          id,
          type: 'l2l_angle_ll',
          l1_id: geometries[c.a],
          l2_id: geometries[c.b],
          angle: (c.value * Math.PI) / 180,
        });
        break;
      case 'pointLineDistance': {
        const p = ref(c.point);
        if (p)
          primitives.push({
            id,
            type: 'p2l_distance',
            p_id: p,
            l_id: geometries[c.entity],
            distance: c.value,
          });
        else unsupported.push(c.id);
        break;
      }
      case 'symmetry': {
        const a = ref(c.a);
        const b = ref(c.b);
        if (a && b)
          primitives.push({
            id,
            type: 'p2p_symmetric_ppl',
            p1_id: a,
            p2_id: b,
            l_id: geometries[c.axis],
          });
        else unsupported.push(c.id);
        break;
      }
      case 'equal': {
        const ta = entities[c.a]?.type;
        const tb = entities[c.b]?.type;
        if (ta === 'line' && tb === 'line')
          primitives.push({
            id,
            type: 'equal_length',
            l1_id: geometries[c.a],
            l2_id: geometries[c.b],
          });
        else if (ta === 'circle' && tb === 'circle')
          primitives.push({
            id,
            type: 'equal_radius_cc',
            c1_id: geometries[c.a],
            c2_id: geometries[c.b],
          });
        else if (ta === 'arc' && tb === 'arc')
          primitives.push({
            id,
            type: 'equal_radius_aa',
            a1_id: geometries[c.a],
            a2_id: geometries[c.b],
          });
        else unsupported.push(c.id);
        break;
      }
      case 'tangent': {
        const ta = entities[c.a]?.type;
        const tb = entities[c.b]?.type;
        if (ta === 'line' && tb === 'circle')
          primitives.push({ id, type: 'tangent_lc', l_id: geometries[c.a], c_id: geometries[c.b] });
        else if (ta === 'circle' && tb === 'line')
          primitives.push({ id, type: 'tangent_lc', l_id: geometries[c.b], c_id: geometries[c.a] });
        else if (ta === 'line' && tb === 'arc')
          primitives.push({ id, type: 'tangent_la', l_id: geometries[c.a], a_id: geometries[c.b] });
        else if (ta === 'arc' && tb === 'line')
          primitives.push({ id, type: 'tangent_la', l_id: geometries[c.b], a_id: geometries[c.a] });
        else if (ta === 'circle' && tb === 'circle')
          primitives.push({
            id,
            type: 'tangent_cc',
            c1_id: geometries[c.a],
            c2_id: geometries[c.b],
          });
        else unsupported.push(c.id);
        break;
      }
      default:
        unsupported.push(c.id);
    }
  }
  return { primitives, unsupportedConstraintIds: unsupported, points, geometries };
}
