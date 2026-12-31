/**
 * Sketch hosts, lifecycle, entity roles, sketch text, projection
 * and section curves (Fusion parity §3, slice 26; contract
 * .agents/requirements/cad-sketch-planes.md). Pure: design/entities in, new
 * values out, inputs never mutated. Text explodes through a
 * built-in single-stroke vector font — profile geometry for
 * extrude/engrave, stated plainly, not a TrueType outline.
 */
import type {
  CadDesign,
  CadSketchEntity,
  CadSketchEntityRole,
  CadSketchFeature,
  CadSketchHost,
  CadSketchPoint,
  CadSketchReference3d,
  CadSketchText,
} from './cad-types';
import { importUnitScale, parseDxf, parseSvg, scaleSketch } from './import';
import { circleThrough, entityLength, type SketchPoint } from './sketch-geometry';

export type Vec3 = [number, number, number];

export interface SketchFrame {
  origin: Vec3;
  xAxis: Vec3;
  yAxis: Vec3;
  normal: Vec3;
  hostKind: CadSketchHost['kind'];
}

/** Right-handed base frames: x cross y = normal (kernel BASE_FRAMES). */
export const ORIGIN_FRAMES: Record<'XY' | 'XZ' | 'YZ', Omit<SketchFrame, 'origin' | 'hostKind'>> = {
  XY: { xAxis: [1, 0, 0], yAxis: [0, 1, 0], normal: [0, 0, 1] },
  XZ: { xAxis: [1, 0, 0], yAxis: [0, 0, -1], normal: [0, 1, 0] },
  YZ: { xAxis: [0, 1, 0], yAxis: [0, 0, 1], normal: [1, 0, 0] },
};

const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm3 = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const finite = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/**
 * Resolve a sketch's frame. `constructionFrames` maps construction
 * plane feature id → frame (from recompute reference geometry);
 * an unknown host or missing construction frame falls back to the
 * origin plane so junk input never crashes a solve.
 */
export function resolveSketchFrame(
  sketch: Pick<CadSketchFeature, 'plane'> & {
    planeId?: string | undefined;
    host?: CadSketchFeature['host'] | undefined;
    orientation?: { flipNormal?: boolean | undefined; swapAxes?: boolean | undefined } | undefined;
  },
  constructionFrames: Record<string, SketchFrame> = {},
): SketchFrame {
  const host: CadSketchHost =
    sketch.planeId !== undefined
      ? { kind: 'construction', planeId: sketch.planeId }
      : (sketch.host ?? { kind: 'origin', plane: sketch.plane ?? 'XY' });
  let frame: SketchFrame;
  switch (host.kind) {
    case 'construction': {
      const found = constructionFrames[host.planeId];
      frame = found
        ? { ...found, hostKind: 'construction' }
        : { origin: [0, 0, 0], ...ORIGIN_FRAMES.XY, hostKind: 'construction' };
      break;
    }
    case 'planar-face': {
      const offset = finite(host.offset, 0);
      frame =
        host.face === 'bottom'
          ? {
              origin: [0, 0, offset],
              xAxis: [1, 0, 0],
              yAxis: [0, -1, 0],
              normal: [0, 0, -1],
              hostKind: host.kind,
            }
          : { origin: [0, 0, offset], ...ORIGIN_FRAMES.XY, hostKind: host.kind };
      break;
    }
    case 'tangent-cylinder': {
      const radius = Math.max(0.001, finite(host.radius, 10));
      const a = (finite(host.angleDeg, 0) * Math.PI) / 180;
      const cx = finite(host.centre?.[0], 0);
      const cy = finite(host.centre?.[1], 0);
      const normal: Vec3 = [Math.cos(a), Math.sin(a), 0];
      frame = {
        origin: [cx + radius * normal[0], cy + radius * normal[1], 0],
        xAxis: [-Math.sin(a), Math.cos(a), 0],
        yAxis: [0, 0, 1],
        normal,
        hostKind: host.kind,
      };
      break;
    }
    default: {
      const plane = host.plane === 'XZ' || host.plane === 'YZ' ? host.plane : 'XY';
      frame = { origin: [0, 0, 0], ...ORIGIN_FRAMES[plane], hostKind: 'origin' };
    }
  }
  const orientation = sketch.orientation ?? {};
  let { xAxis, yAxis, normal } = frame;
  if (orientation.swapAxes) {
    [xAxis, yAxis] = [yAxis, xAxis];
    normal = norm3(cross3(xAxis, yAxis));
  }
  if (orientation.flipNormal) {
    const neg = (v: Vec3): Vec3 => v.map((c) => (c === 0 ? 0 : -c)) as Vec3;
    yAxis = neg(yAxis);
    normal = neg(normal);
  }
  return { ...frame, xAxis, yAxis, normal };
}

/** Sketch-local 2D point → world 3D on the frame. */
export function sketchPointToWorld(frame: SketchFrame, p: SketchPoint): Vec3 {
  return [
    frame.origin[0] + frame.xAxis[0] * p[0] + frame.yAxis[0] * p[1],
    frame.origin[1] + frame.xAxis[1] * p[0] + frame.yAxis[1] * p[1],
    frame.origin[2] + frame.xAxis[2] * p[0] + frame.yAxis[2] * p[1],
  ];
}

/** World 3D point → sketch-local 2D (orthogonal projection). */
export function worldPointToSketch(frame: SketchFrame, p: Vec3): SketchPoint {
  const d = sub3(p, frame.origin);
  return [dot3(d, frame.xAxis), dot3(d, frame.yAxis)];
}

export type SketchLifecycleOp =
  | {
      op: 'create';
      id: string;
      name: string;
      host: CadSketchHost;
      componentId?: string | undefined;
    }
  | { op: 'rename'; sketchId: string; name: string }
  | { op: 'redefine-host'; sketchId: string; host: CadSketchHost }
  | {
      op: 'orientation';
      sketchId: string;
      flipNormal?: boolean | undefined;
      swapAxes?: boolean | undefined;
    }
  | { op: 'visibility'; sketchId: string; visible: boolean }
  | { op: 'auto-hide-consumed' };

const planeOfHost = (host: CadSketchHost): 'XY' | 'XZ' | 'YZ' =>
  host.kind === 'origin' ? host.plane : 'XY';

/**
 * Sketch lifecycle over a design (create on any host, rename,
 * redefine host with geometry following, orientation, visibility,
 * auto-hide sketches a solid feature consumes). Returns a new
 * design; unknown sketch ids are a no-op copy.
 */
export function sketchLifecycle(design: CadDesign, action: SketchLifecycleOp): CadDesign {
  if (action.op === 'create') {
    const sketch: CadSketchFeature = {
      id: action.id,
      kind: 'sketch',
      name: action.name.trim() || 'Sketch',
      plane: planeOfHost(action.host),
      host: action.host,
      ...(action.host.kind === 'construction' ? { planeId: action.host.planeId } : {}),
      ...(action.componentId ? { componentId: action.componentId } : {}),
      visible: true,
      entities: [],
    };
    return { ...design, features: [...design.features, sketch] };
  }
  if (action.op === 'auto-hide-consumed') {
    const consumed = new Set<string>();
    for (const f of design.features) {
      if ('sketchId' in f && typeof f.sketchId === 'string') consumed.add(f.sketchId);
      if (f.kind === 'loft' || f.kind === 'surfaceLoft')
        for (const s of f.sections) consumed.add(s.sketchId);
    }
    return {
      ...design,
      features: design.features.map((f) =>
        f.kind === 'sketch' && consumed.has(f.id) ? { ...f, visible: false } : f,
      ),
    };
  }
  return {
    ...design,
    features: design.features.map((f) => {
      if (f.kind !== 'sketch' || f.id !== action.sketchId) return f;
      switch (action.op) {
        case 'rename':
          return { ...f, name: action.name.trim() || f.name };
        case 'redefine-host': {
          const { planeId: _dropped, ...rest } = f;
          return {
            ...rest,
            plane: planeOfHost(action.host),
            host: action.host,
            ...(action.host.kind === 'construction' ? { planeId: action.host.planeId } : {}),
          };
        }
        case 'orientation':
          return {
            ...f,
            orientation: {
              ...(action.flipNormal === undefined ? {} : { flipNormal: action.flipNormal }),
              ...(action.swapAxes === undefined ? {} : { swapAxes: action.swapAxes }),
            },
          };
        case 'visibility':
          return { ...f, visible: action.visible };
        default:
          return f;
      }
    }),
  };
}

/** Sketches grouped by owning component (absent componentId = root). */
export function sketchesByComponent(
  design: CadDesign,
): Array<{ componentId: string | null; sketches: CadSketchFeature[] }> {
  const groups = new Map<string | null, CadSketchFeature[]>();
  for (const f of design.features) {
    if (f.kind !== 'sketch') continue;
    const key = f.componentId ?? null;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  return [...groups.entries()].map(([componentId, sketches]) => ({ componentId, sketches }));
}

/** Set the role of the given entity indexes (all when omitted). */
export function setEntityRole(
  entities: CadSketchEntity[],
  role: CadSketchEntityRole,
  indexes?: number[],
): CadSketchEntity[] {
  const wanted = indexes ? new Set(indexes) : null;
  return entities.map((e, i) => {
    if (wanted && !wanted.has(i)) return e;
    if (role === 'normal') {
      const { role: _dropped, ...rest } = e;
      return rest as CadSketchEntity;
    }
    return { ...e, role };
  });
}

/** Profile geometry only — construction/centreline/reference out. */
export function profileEntities(entities: CadSketchEntity[]): CadSketchEntity[] {
  return entities.filter((e) => (e.role ?? 'normal') === 'normal');
}

/** Centreline entities as revolve/pattern axis candidates. */
export function centrelineAxes(
  entities: CadSketchEntity[],
): Array<{ index: number; a: SketchPoint; b: SketchPoint }> {
  const axes: Array<{ index: number; a: SketchPoint; b: SketchPoint }> = [];
  entities.forEach((e, index) => {
    if (e.role === 'centreline' && e.type === 'line')
      axes.push({ index, a: [e.x1, e.y1], b: [e.x2, e.y2] });
  });
  return axes;
}

/**
 * Single-stroke glyphs on a 4×6 grid (x right, y up), polylines
 * separated by ';', points 'x,y'. Diacritics fold to the base
 * letter; unknown characters render as a box.
 */
export const GLYPHS: Record<string, string> = {
  A: '0,0 2,6 4,0;1,2 3,2',
  B: '0,0 0,6 2.6,6 3.4,4.8 2.6,3.4 0,3.4;2.6,3.4 3.6,2 3,0 0,0',
  C: '4,5 2.8,6 1.2,6 0,4.6 0,1.4 1.2,0 2.8,0 4,1',
  D: '0,0 0,6 2.2,6 4,4.4 4,1.6 2.2,0 0,0',
  E: '4,6 0,6 0,0 4,0;0,3 3,3',
  F: '4,6 0,6 0,0;0,3 3,3',
  G: '4,5 2.8,6 1.2,6 0,4.6 0,1.4 1.2,0 3,0 4,1.4 4,2.6 2.4,2.6',
  H: '0,0 0,6;4,0 4,6;0,3 4,3',
  I: '1,6 3,6;2,6 2,0;1,0 3,0',
  J: '4,6 4,1.4 3,0 1,0 0,1.2',
  K: '0,0 0,6;4,6 0.4,2.8;1.2,3.6 4,0',
  L: '0,6 0,0 4,0',
  M: '0,0 0,6 2,3 4,6 4,0',
  N: '0,0 0,6 4,0 4,6',
  O: '1.2,0 0,1.4 0,4.6 1.2,6 2.8,6 4,4.6 4,1.4 2.8,0 1.2,0',
  P: '0,0 0,6 3,6 4,4.8 3,3.4 0,3.4',
  Q: '1.2,0 0,1.4 0,4.6 1.2,6 2.8,6 4,4.6 4,1.4 2.8,0 1.2,0;2.6,1.6 4.2,-0.4',
  R: '0,0 0,6 3,6 4,4.8 3,3.4 0,3.4;2.2,3.4 4,0',
  S: '4,5.2 2.8,6 1.2,6 0.2,4.8 1,3.4 3,2.6 3.8,1.2 2.8,0 1.2,0 0,0.8',
  T: '0,6 4,6;2,6 2,0',
  U: '0,6 0,1.4 1.2,0 2.8,0 4,1.4 4,6',
  V: '0,6 2,0 4,6',
  W: '0,6 1,0 2,3.6 3,0 4,6',
  X: '0,0 4,6;0,6 4,0',
  Y: '0,6 2,3.2 4,6;2,3.2 2,0',
  Z: '0,6 4,6 0,0 4,0',
  '0': '1.2,0 0.4,1.4 0.4,4.6 1.2,6 2.8,6 3.6,4.6 3.6,1.4 2.8,0 1.2,0;0.8,1 3.2,5',
  '1': '1,4.8 2.4,6 2.4,0;1,0 3.6,0',
  '2': '0.4,4.8 1.2,6 2.8,6 3.6,4.6 0.4,0 4,0',
  '3': '0.4,5.2 1.6,6 2.8,6 3.6,4.8 2.6,3.4 1.4,3.4;2.6,3.4 3.6,2 3,0 1.2,0 0.4,0.8',
  '4': '3,0 3,6 0,2 4,2',
  '5': '4,6 0.6,6 0.4,3.6 2.8,3.8 3.8,2.4 3,0 1.2,0 0.2,0.8',
  '6': '3.6,5 2.4,6 1.2,5.4 0.4,3 0.4,1.4 1.4,0 2.8,0 3.8,1.6 3,3.2 1.2,3.2 0.4,2.2',
  '7': '0,6 4,6 2,0',
  '8': '1.4,3.4 0.6,4.6 1.2,6 2.8,6 3.4,4.6 2.6,3.4 1.4,3.4 0.4,1.6 1.2,0 2.8,0 3.6,1.6 2.6,3.4',
  '9': '0.4,1 1.6,0 2.8,0.6 3.6,3 3.6,4.6 2.6,6 1.2,6 0.2,4.4 1,2.8 2.8,2.8 3.6,3.8',
  '.': '1.8,0 2.2,0',
  ',': '2.2,0.6 1.8,-0.6',
  '-': '0.6,3 3.4,3',
  '+': '2,1.4 2,4.6;0.6,3 3.4,3',
  '/': '0.6,0 3.4,6',
  '(': '3,6 1.6,4.6 1.6,1.4 3,0',
  ')': '1,6 2.4,4.6 2.4,1.4 1,0',
  ':': '2,4.4 2,4.8;2,1.2 2,1.6',
  "'": '2,6 1.8,4.8',
  '°': '1.4,5 2,5.8 2.6,5 2,4.2 1.4,5',
  ' ': '',
};
export const FALLBACK_GLYPH = '0,0 4,0 4,6 0,6 0,0';

const foldChar = (ch: string): string => ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** Advance width per character, in grid units (glyph 4 + spacing 1.4). */
export const SKETCH_TEXT_ADVANCE = 5.4;

/**
 * Explode sketch text to profile line entities. Straight text sits
 * on the anchor baseline with align applied; text on a path places
 * glyphs by arc length along a line/arc/circle entity, rotated to
 * the path tangent, baseline on the path. Bold adds an offset
 * double stroke; italic shears. Height is cap height in mm.
 */
export function explodeSketchText(text: CadSketchText, path?: CadSketchEntity): CadSketchEntity[] {
  const height = Math.max(0.1, finite(text.height, 5));
  const unit = height / 6;
  const chars = [...(text.text ?? '')].slice(0, 200);
  const totalWidth = chars.length * SKETCH_TEXT_ADVANCE * unit;
  const startOffset =
    text.align === 'centre' ? -totalWidth / 2 : text.align === 'right' ? -totalWidth : 0;

  const glyphSegments = (ch: string): Array<[SketchPoint, SketchPoint]> => {
    const def = GLYPHS[foldChar(ch)] ?? FALLBACK_GLYPH;
    const segments: Array<[SketchPoint, SketchPoint]> = [];
    for (const polyline of def.split(';')) {
      const pts = polyline
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((pair) => pair.split(',').map(Number) as SketchPoint);
      for (let i = 1; i < pts.length; i++)
        segments.push([pts[i - 1] as SketchPoint, pts[i] as SketchPoint]);
    }
    return segments;
  };

  const place = (
    local: SketchPoint,
    charIndex: number,
  ): { point: SketchPoint; tangent: SketchPoint } => {
    const along = startOffset + (charIndex * SKETCH_TEXT_ADVANCE + local[0]) * unit;
    const shearX = text.italic ? local[1] * unit * 0.25 : 0;
    if (!path) {
      return {
        point: [finite(text.x, 0) + along + shearX, finite(text.y, 0) + local[1] * unit],
        tangent: [1, 0],
      };
    }
    const sample = samplePath(path, along);
    const normal: SketchPoint = [-sample.tangent[1], sample.tangent[0]];
    return {
      point: [
        sample.point[0] + normal[0] * local[1] * unit + sample.tangent[0] * shearX,
        sample.point[1] + normal[1] * local[1] * unit + sample.tangent[1] * shearX,
      ],
      tangent: sample.tangent,
    };
  };

  const entities: CadSketchEntity[] = [];
  chars.forEach((ch, charIndex) => {
    for (const [a, b] of glyphSegments(ch)) {
      const pa = place(a, charIndex).point;
      const pb = place(b, charIndex).point;
      entities.push({ type: 'line', x1: pa[0], y1: pa[1], x2: pb[0], y2: pb[1] });
      if (text.bold) {
        const off = height * 0.06;
        entities.push({
          type: 'line',
          x1: pa[0] + off,
          y1: pa[1],
          x2: pb[0] + off,
          y2: pb[1],
        });
      }
    }
  });
  return entities;
}

/** Point + unit tangent at arc length `s` along a line/arc/circle. */
export function samplePath(
  entity: CadSketchEntity,
  s: number,
): { point: SketchPoint; tangent: SketchPoint } {
  if (entity.type === 'line') {
    const a: SketchPoint = [entity.x1, entity.y1];
    const b: SketchPoint = [entity.x2, entity.y2];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const tangent: SketchPoint = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    return { point: [a[0] + tangent[0] * s, a[1] + tangent[1] * s], tangent };
  }
  const circ =
    entity.type === 'circle'
      ? { cx: entity.cx, cy: entity.cy, r: entity.r }
      : circleThrough([entity.x1, entity.y1], [entity.xm, entity.ym], [entity.x2, entity.y2]);
  if (!circ) return { point: [0, 0], tangent: [1, 0] };
  const startAngle =
    entity.type === 'circle' ? Math.PI / 2 : Math.atan2(entity.y1 - circ.cy, entity.x1 - circ.cx);
  const direction =
    entity.type === 'arc'
      ? Math.sign(
          (entity.xm - circ.cx) * (entity.y2 - entity.y1) -
            (entity.ym - circ.cy) * (entity.x2 - entity.x1),
        ) || 1
      : -1;
  const angle = startAngle + (direction * s) / circ.r;
  const point: SketchPoint = [
    circ.cx + circ.r * Math.cos(angle),
    circ.cy + circ.r * Math.sin(angle),
  ];
  const tangent: SketchPoint = [-direction * Math.sin(angle), direction * Math.cos(angle)];
  return { point, tangent };
}

export interface ProjectedSketchGeometry {
  entities: CadSketchEntity[];
  points: CadSketchPoint[];
}

/**
 * Project included 3D geometry onto the sketch frame: points stay
 * reference points, line/polyline segments become reference-role
 * line entities (project geometry / include 3D geometry, §3).
 */
export function projectToSketch(
  frame: SketchFrame,
  items: CadSketchReference3d[],
): ProjectedSketchGeometry {
  const entities: CadSketchEntity[] = [];
  const points: CadSketchPoint[] = [];
  for (const item of items.slice(0, 1000)) {
    const projected = (item.points ?? [])
      .filter((p) => Array.isArray(p) && p.every((v) => Number.isFinite(v)))
      .map((p) => worldPointToSketch(frame, p as Vec3));
    if (item.kind === 'point') {
      projected.forEach((p, i) => {
        points.push({ id: `${item.id}-${i}`, x: p[0], y: p[1], role: 'reference' });
      });
      continue;
    }
    for (let i = 1; i < projected.length; i++) {
      const a = projected[i - 1] as SketchPoint;
      const b = projected[i] as SketchPoint;
      entities.push({ type: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], role: 'reference' });
    }
  }
  return { entities, points };
}

/**
 * Intersect a triangle mesh with the sketch plane: section
 * segments in sketch coordinates, reference role (§3 intersect
 * geometry). Degenerate/coplanar triangles contribute nothing.
 */
export function intersectMeshWithSketch(
  frame: SketchFrame,
  positions: number[],
  indices: number[],
): CadSketchEntity[] {
  const entities: CadSketchEntity[] = [];
  const vertex = (index: number): Vec3 => [
    positions[index * 3] ?? 0,
    positions[index * 3 + 1] ?? 0,
    positions[index * 3 + 2] ?? 0,
  ];
  const triangles = Math.min(Math.floor(indices.length / 3), 200_000);
  for (let t = 0; t < triangles; t++) {
    const verts = [0, 1, 2].map((k) => vertex(indices[t * 3 + k] ?? 0));
    const distances = verts.map((v) => dot3(sub3(v, frame.origin), frame.normal));
    const crossings: SketchPoint[] = [];
    for (let e = 0; e < 3; e++) {
      const a = verts[e] as Vec3;
      const b = verts[(e + 1) % 3] as Vec3;
      const da = distances[e] as number;
      const db = distances[(e + 1) % 3] as number;
      if ((da < 0 && db < 0) || (da > 0 && db > 0) || da === db) continue;
      const f = da / (da - db);
      const hit: Vec3 = [
        a[0] + (b[0] - a[0]) * f,
        a[1] + (b[1] - a[1]) * f,
        a[2] + (b[2] - a[2]) * f,
      ];
      crossings.push(worldPointToSketch(frame, hit));
    }
    if (crossings.length === 2) {
      const [a, b] = crossings as [SketchPoint, SketchPoint];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9)
        entities.push({ type: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], role: 'reference' });
    }
  }
  return entities;
}

/**
 * Import DXF/SVG curves into the active sketch (§3): existing
 * parsers, declared units scaled to mm, layers flattened with
 * names kept in the report.
 */
export function importCurvesIntoSketch(
  format: 'dxf' | 'svg',
  text: string,
): { entities: CadSketchEntity[]; layers: string[]; warnings: string[] } {
  const parsed = format === 'dxf' ? parseDxf(text) : parseSvg(text);
  const scaled = parsed.declaredUnit
    ? scaleSketch(parsed, importUnitScale(parsed.declaredUnit))
    : parsed;
  return {
    entities: scaled.layers.flatMap((layer) => layer.entities),
    layers: scaled.layers.map((layer) => layer.name),
    warnings: scaled.warnings,
  };
}

/** Total profile length, for panel readouts. */
function _profileLength(entities: CadSketchEntity[]): number {
  return profileEntities(entities).reduce((sum, e) => sum + entityLength(e), 0);
}
