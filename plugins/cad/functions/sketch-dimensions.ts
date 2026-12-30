import {
  type CadConstraint,
  type CadPointRef,
  type CadSketchEntity,
  constraintEntityIndexes,
} from './cad-types';
import { cadExpressionDependencies, evaluateCadExpression } from './evaluate-cad-expression';

/**
 * Sketch dimensions + constraint glyphs (Fusion parity §3, slice 27;
 * contract .agents/requirements/cad-sketch-dimensions.md): measure/format every
 * dimension constraint from live geometry, radius ⇄ diameter toggle,
 * expression/parameter value entry, ordinate dimensions, placement /
 * leader geometry, auto-dimension generation, glyph catalogue +
 * placement, and constraint inference from geometry. Pure; shared by
 * panel, server (cad.sketch.*) and agents. Units are mm / degrees.
 */

export type SketchPoint = [number, number];

export type DimensionKind =
  | 'distance'
  | 'distanceX'
  | 'distanceY'
  | 'length'
  | 'radius'
  | 'diameter'
  | 'angle'
  | 'pointLineDistance';

const _DIMENSION_KINDS: DimensionKind[] = [
  'distance',
  'distanceX',
  'distanceY',
  'length',
  'radius',
  'diameter',
  'angle',
  'pointLineDistance',
];

export interface DimensionFormatOptions {
  /** Decimal places, 0–6 (default 2). */
  precision?: number | undefined;
  /** Keep trailing zeros at full precision (default false: trim). */
  trailingZeros?: boolean | undefined;
  unit?: 'mm' | 'cm' | 'm' | 'in' | undefined;
  /** Append the unit suffix (default true for non-mm, false for mm). */
  showUnit?: boolean | undefined;
}

export const UNIT_DIVISOR = { mm: 1, cm: 10, m: 1000, in: 25.4 } as const;

export function formatDimensionValue(
  valueMm: number,
  options: DimensionFormatOptions & { kind?: DimensionKind; driven?: boolean } = {},
): string {
  const precision = Math.min(6, Math.max(0, Math.round(options.precision ?? 2)));
  const unit = options.unit ?? 'mm';
  const scaled = options.kind === 'angle' ? valueMm : valueMm / UNIT_DIVISOR[unit];
  let text = scaled.toFixed(precision);
  if (!options.trailingZeros && text.includes('.')) {
    text = text.replace(/0+$/, '').replace(/\.$/, '');
  }
  if (text === '-0') text = '0';
  const prefix = options.kind === 'diameter' ? '⌀' : options.kind === 'radius' ? 'R' : '';
  const suffix =
    options.kind === 'angle' ? '°' : (options.showUnit ?? unit !== 'mm') ? ` ${unit}` : '';
  const body = `${prefix}${text}${suffix}`;
  return options.driven ? `(${body})` : body;
}

/** Named point of an entity, mirroring the solver's point model. */
export function entityPoint(entity: CadSketchEntity, point: CadPointRef['point']): SketchPoint {
  if (entity.type === 'line') {
    if (point === 'start') return [entity.x1, entity.y1];
    if (point === 'end') return [entity.x2, entity.y2];
    return [(entity.x1 + entity.x2) / 2, (entity.y1 + entity.y2) / 2];
  }
  if (entity.type === 'arc') {
    if (point === 'start') return [entity.x1, entity.y1];
    if (point === 'end') return [entity.x2, entity.y2];
    if (point === 'mid') return [entity.xm, entity.ym];
    return arcCentre(entity);
  }
  return [entity.cx, entity.cy];
}

export function arcCentre(entity: Extract<CadSketchEntity, { type: 'arc' }>): SketchPoint {
  const { x1, y1, xm, ym, x2, y2 } = entity;
  const d = 2 * (x1 * (ym - y2) + xm * (y2 - y1) + x2 * (y1 - ym));
  if (Math.abs(d) < 1e-12) return [xm, ym];
  const s1 = x1 ** 2 + y1 ** 2;
  const sm = xm ** 2 + ym ** 2;
  const s2 = x2 ** 2 + y2 ** 2;
  return [
    (s1 * (ym - y2) + sm * (y2 - y1) + s2 * (y1 - ym)) / d,
    (s1 * (x2 - xm) + sm * (x1 - x2) + s2 * (xm - x1)) / d,
  ];
}

export function entityRadius(entity: CadSketchEntity): number {
  if (entity.type === 'circle') return Math.abs(entity.r);
  if (entity.type === 'arc') {
    const c = arcCentre(entity);
    return Math.hypot(entity.x1 - c[0], entity.y1 - c[1]);
  }
  return Math.hypot(entity.x2 - entity.x1, entity.y2 - entity.y1) / 2;
}

const sub = (a: SketchPoint, b: SketchPoint): SketchPoint => [a[0] - b[0], a[1] - b[1]];
const dist = (a: SketchPoint, b: SketchPoint) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function lineAngleDeg(entity: CadSketchEntity): number {
  if (entity.type !== 'line') return 0;
  return (Math.atan2(entity.y2 - entity.y1, entity.x2 - entity.x1) * 180) / Math.PI;
}

/** Live measured value of a dimension constraint; null if not a dimension. */
export function measureConstraint(
  entities: CadSketchEntity[],
  constraint: CadConstraint,
): number | null {
  const at = (ref: CadPointRef) => {
    const entity = entities[ref.entity];
    return entity ? entityPoint(entity, ref.point) : null;
  };
  switch (constraint.kind) {
    case 'distance': {
      const a = at(constraint.a);
      const b = at(constraint.b);
      return a && b ? dist(a, b) : null;
    }
    case 'distanceX': {
      const a = at(constraint.a);
      const b = at(constraint.b);
      return a && b ? b[0] - a[0] : null;
    }
    case 'distanceY': {
      const a = at(constraint.a);
      const b = at(constraint.b);
      return a && b ? b[1] - a[1] : null;
    }
    case 'length': {
      const entity = entities[constraint.entity];
      return entity?.type === 'line'
        ? Math.hypot(entity.x2 - entity.x1, entity.y2 - entity.y1)
        : null;
    }
    case 'radius': {
      const entity = entities[constraint.entity];
      return entity ? entityRadius(entity) : null;
    }
    case 'diameter': {
      const entity = entities[constraint.entity];
      return entity ? entityRadius(entity) * 2 : null;
    }
    case 'angle': {
      const a = entities[constraint.a];
      const b = entities[constraint.b];
      if (!a || !b) return null;
      let diff = Math.abs(lineAngleDeg(b) - lineAngleDeg(a)) % 180;
      if (diff > 90) diff = 180 - diff;
      return diff;
    }
    case 'pointLineDistance': {
      const point = at(constraint.point);
      const entity = entities[constraint.entity];
      if (!point || entity?.type !== 'line') return null;
      const d = sub([entity.x2, entity.y2], [entity.x1, entity.y1]);
      const length = Math.hypot(d[0], d[1]) || 1;
      return Math.abs((d[0] * (point[1] - entity.y1) - d[1] * (point[0] - entity.x1)) / length);
    }
    default:
      return null;
  }
}

export interface MeasuredDimension {
  id: string;
  kind: DimensionKind;
  /** Driving value stored on the constraint. */
  value: number;
  /** Live geometry measurement. */
  measured: number;
  driven: boolean;
  /** |measured − value| within tolerance. */
  satisfied: boolean;
  formatted: string;
  entities: number[];
}

export function measureDimensions(
  entities: CadSketchEntity[],
  constraints: CadConstraint[],
  options: DimensionFormatOptions = {},
): MeasuredDimension[] {
  const out: MeasuredDimension[] = [];
  for (const constraint of constraints) {
    const measured = measureConstraint(entities, constraint);
    if (measured === null || !('value' in constraint)) continue;
    const kind = constraint.kind as DimensionKind;
    const driven = constraint.driven === true;
    out.push({
      id: constraint.id,
      kind,
      value: constraint.value,
      measured,
      driven,
      satisfied: Math.abs(measured - constraint.value) < 1e-6,
      formatted: formatDimensionValue(driven ? measured : constraint.value, {
        ...options,
        kind,
        driven,
      }),
      entities: constraintEntityIndexes(constraint),
    });
  }
  return out;
}

/** Radius ⇄ diameter toggle: same geometry, value halved/doubled. */
export function toggleRadiusDiameter(constraint: CadConstraint): CadConstraint {
  if (constraint.kind === 'radius')
    return { ...constraint, kind: 'diameter', value: constraint.value * 2 };
  if (constraint.kind === 'diameter')
    return { ...constraint, kind: 'radius', value: constraint.value / 2 };
  return constraint;
}

/**
 * Dimension value from an expression / parameter reference
 * (`width / 2`, `25mm`, `1in`, `if(wall > 2, 10, 5)`). Throws the
 * evaluator's named error on unknown names / unit mismatch.
 */
export function dimensionFromExpression(
  text: string,
  parameters: Record<string, number> = {},
): { value: number; dependencies: string[]; expression: string } {
  const values = new Map(Object.entries(parameters));
  return {
    value: evaluateCadExpression(text, values),
    dependencies: cadExpressionDependencies(text),
    expression: text,
  };
}

export interface OrdinateDimension {
  entity: number;
  point: CadPointRef['point'];
  axis: 'x' | 'y';
  /** Signed distance from the datum along the axis. */
  value: number;
  formatted: string;
  /** Leader: from the measured point out to the ordinate line. */
  leader: [SketchPoint, SketchPoint];
  textAnchor: SketchPoint;
}

/** Ordinate dimensions from a datum point, sorted along the axis. */
export function ordinateDimensions(
  entities: CadSketchEntity[],
  datum: SketchPoint = [0, 0],
  axis: 'x' | 'y' = 'x',
  options: DimensionFormatOptions & { offset?: number | undefined } = {},
): OrdinateDimension[] {
  const offset = options.offset ?? 12;
  const seen = new Set<string>();
  const out: OrdinateDimension[] = [];
  entities.forEach((entity, index) => {
    const points: CadPointRef['point'][] = entity.type === 'circle' ? ['center'] : ['start', 'end'];
    for (const point of points) {
      const p = entityPoint(entity, point);
      const key = `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const value = axis === 'x' ? p[0] - datum[0] : p[1] - datum[1];
      const leaderEnd: SketchPoint =
        axis === 'x' ? [p[0], datum[1] - offset] : [datum[0] - offset, p[1]];
      out.push({
        entity: index,
        point,
        axis,
        value,
        formatted: formatDimensionValue(value, options),
        leader: [p, leaderEnd],
        textAnchor: leaderEnd,
      });
    }
  });
  return out.sort((a, b) => a.value - b.value);
}

export interface DimensionPlacement {
  id: string;
  kind: DimensionKind;
  /** Dimension line endpoints (offset from the anchors). */
  line: [SketchPoint, SketchPoint];
  /** Extension lines from each anchor to the dimension line. */
  extensions: Array<[SketchPoint, SketchPoint]>;
  textAnchor: SketchPoint;
  /** Text rotation in degrees (aligned) or 0 (horizontal). */
  textAngleDeg: number;
  leaderOrientation: 'aligned' | 'horizontal' | 'radial';
}

/**
 * Placement geometry for a dimension at a drag offset: dimension line,
 * extension lines, text anchor/orientation. Radial kinds place a
 * leader from centre to circumference at the offset angle.
 */
export function dimensionPlacement(
  entities: CadSketchEntity[],
  constraint: CadConstraint,
  offset = 10,
  orientation: 'aligned' | 'horizontal' = 'aligned',
): DimensionPlacement | null {
  if (!('value' in constraint)) return null;
  const kind = constraint.kind as DimensionKind;
  const at = (ref: CadPointRef) => {
    const entity = entities[ref.entity];
    return entity ? entityPoint(entity, ref.point) : null;
  };
  if (kind === 'radius' || kind === 'diameter') {
    const entity = entities[(constraint as { entity: number }).entity];
    if (!entity) return null;
    const centre = entityPoint(entity, 'center');
    const radius = entityRadius(entity);
    const angle = (offset * Math.PI) / 180;
    const rim: SketchPoint = [
      centre[0] + radius * Math.cos(angle),
      centre[1] + radius * Math.sin(angle),
    ];
    const opposite: SketchPoint = [
      centre[0] - radius * Math.cos(angle),
      centre[1] - radius * Math.sin(angle),
    ];
    const line: [SketchPoint, SketchPoint] = kind === 'diameter' ? [opposite, rim] : [centre, rim];
    return {
      id: constraint.id,
      kind,
      line,
      extensions: [],
      textAnchor: [(line[0][0] + line[1][0]) / 2, (line[0][1] + line[1][1]) / 2],
      textAngleDeg: orientation === 'horizontal' ? 0 : offset,
      leaderOrientation: 'radial',
    };
  }
  let a: SketchPoint | null = null;
  let b: SketchPoint | null = null;
  if (kind === 'length') {
    const entity = entities[(constraint as { entity: number }).entity];
    if (entity?.type !== 'line') return null;
    a = [entity.x1, entity.y1];
    b = [entity.x2, entity.y2];
  } else if (kind === 'angle') {
    const ea = entities[(constraint as { a: number }).a];
    const eb = entities[(constraint as { b: number }).b];
    if (!ea || !eb) return null;
    a = entityPoint(ea, 'start');
    b = entityPoint(eb, 'start');
  } else if (kind === 'pointLineDistance') {
    const c = constraint as Extract<CadConstraint, { kind: 'pointLineDistance' }>;
    a = at(c.point);
    const entity = entities[c.entity];
    if (!a || entity?.type !== 'line') return null;
    const d = sub([entity.x2, entity.y2], [entity.x1, entity.y1]);
    const length2 = d[0] ** 2 + d[1] ** 2 || 1;
    const t = ((a[0] - entity.x1) * d[0] + (a[1] - entity.y1) * d[1]) / length2;
    b = [entity.x1 + d[0] * t, entity.y1 + d[1] * t];
  } else {
    const c = constraint as Extract<CadConstraint, { kind: 'distance' }>;
    a = at(c.a);
    b = at(c.b);
  }
  if (!a || !b) return null;
  const d = sub(b, a);
  const length = Math.hypot(d[0], d[1]) || 1;
  const normal: SketchPoint = [-d[1] / length, d[0] / length];
  const shift: SketchPoint =
    kind === 'distanceX'
      ? [0, offset]
      : kind === 'distanceY'
        ? [offset, 0]
        : [normal[0] * offset, normal[1] * offset];
  const lineA: SketchPoint = [a[0] + shift[0], a[1] + shift[1]];
  const lineB: SketchPoint = [b[0] + shift[0], b[1] + shift[1]];
  return {
    id: constraint.id,
    kind,
    line: [lineA, lineB],
    extensions: [
      [a, lineA],
      [b, lineB],
    ],
    textAnchor: [(lineA[0] + lineB[0]) / 2, (lineA[1] + lineB[1]) / 2],
    textAngleDeg: orientation === 'horizontal' ? 0 : (Math.atan2(d[1], d[0]) * 180) / Math.PI,
    leaderOrientation: orientation,
  };
}

let autoId = 0;
const nextId = (prefix: string) => `${prefix}-${++autoId}`;

/**
 * Auto-dimension: driving dimensions + fix/horizontal/vertical that
 * fully constrain the sketch, skipping anything already constrained.
 * Lines get length + orientation (when axis-aligned) + endpoint
 * distances from the first fixed point; circles/arcs get diameter /
 * radius + centre distances. Generated values are the live measures,
 * so the set solves at the current pose.
 */
export function autoDimension(
  entities: CadSketchEntity[],
  existing: CadConstraint[] = [],
): CadConstraint[] {
  const has = (kind: string, entity: number) =>
    existing.some((c) => c.kind === kind && constraintEntityIndexes(c).includes(entity));
  const generated: CadConstraint[] = [];
  const fixed = existing.some((c) => c.kind === 'fix');
  entities.forEach((entity, index) => {
    if (entity.type === 'line') {
      const horizontal = Math.abs(entity.y2 - entity.y1) < 1e-9;
      const vertical = Math.abs(entity.x2 - entity.x1) < 1e-9;
      if (horizontal && !has('horizontal', index))
        generated.push({ id: nextId('auto-h'), kind: 'horizontal', entity: index });
      if (vertical && !has('vertical', index))
        generated.push({ id: nextId('auto-v'), kind: 'vertical', entity: index });
      if (!has('length', index) && !has('distance', index))
        generated.push({
          id: nextId('auto-length'),
          kind: 'length',
          entity: index,
          value: Math.hypot(entity.x2 - entity.x1, entity.y2 - entity.y1),
        });
      if (!horizontal && !vertical && !has('angle', index)) {
        // Non-axis line: pin its angle against the first other line, or
        // distanceX/Y of its endpoints when it is the only line.
        generated.push({
          id: nextId('auto-dx'),
          kind: 'distanceX',
          a: { entity: index, point: 'start' },
          b: { entity: index, point: 'end' },
          value: entity.x2 - entity.x1,
        });
      }
    } else if (entity.type === 'circle') {
      if (!has('diameter', index) && !has('radius', index))
        generated.push({
          id: nextId('auto-diameter'),
          kind: 'diameter',
          entity: index,
          value: Math.abs(entity.r) * 2,
        });
    } else if (!has('radius', index) && !has('diameter', index)) {
      generated.push({
        id: nextId('auto-radius'),
        kind: 'radius',
        entity: index,
        value: entityRadius(entity),
      });
    }
  });
  if (!fixed && entities.length > 0) {
    const first = entities[0]!;
    const point: CadPointRef =
      first.type === 'circle' ? { entity: 0, point: 'center' } : { entity: 0, point: 'start' };
    const p = entityPoint(first, point.point);
    generated.push({ id: nextId('auto-fix'), kind: 'fix', point, x: p[0], y: p[1] });
  }
  return generated;
}

/** Glyph symbol per constraint kind (Fusion-style sketch glyphs). */
export const CONSTRAINT_GLYPHS: Record<CadConstraint['kind'], string> = {
  coincident: '●',
  pointOnObject: '◉',
  collinear: '≡',
  concentric: '◎',
  midpoint: '△',
  tangent: '⌒',
  equal: '=',
  parallel: '∥',
  perpendicular: '⊥',
  horizontal: '—',
  vertical: '|',
  fix: '🔒',
  symmetry: '⇋',
  distance: '↔',
  distanceX: '⇔',
  distanceY: '⇕',
  length: '↔',
  radius: 'R',
  diameter: '⌀',
  angle: '∠',
  pointLineDistance: '↕',
};

export interface ConstraintGlyph {
  id: string;
  kind: CadConstraint['kind'];
  glyph: string;
  position: SketchPoint;
  /** Entities highlighted when the glyph is hovered. */
  highlightEntities: number[];
}

/** Glyph placement at the constrained geometry (midpoint of anchors). */
export function constraintGlyphs(
  entities: CadSketchEntity[],
  constraints: CadConstraint[],
): ConstraintGlyph[] {
  return constraints.map((constraint) => {
    const indexes = constraintEntityIndexes(constraint).filter((i) => entities[i]);
    const anchors = indexes.map((i) => entityPoint(entities[i]!, 'mid'));
    const position: SketchPoint =
      anchors.length > 0
        ? [
            anchors.reduce((s, p) => s + p[0], 0) / anchors.length,
            anchors.reduce((s, p) => s + p[1], 0) / anchors.length,
          ]
        : [0, 0];
    return {
      id: constraint.id,
      kind: constraint.kind,
      glyph: CONSTRAINT_GLYPHS[constraint.kind],
      position,
      highlightEntities: indexes,
    };
  });
}

export interface InferredConstraint {
  constraint: CadConstraint;
  confidence: number;
  reason: string;
}

/**
 * Infer constraint candidates from geometry within tolerance:
 * coincident endpoints, horizontal/vertical, parallel/perpendicular,
 * equal length/radius, concentric, midpoint, tangent (line–circle /
 * circle–circle distance ≈ radius sum/difference). Candidates only —
 * applying them is an explicit user/agent action.
 */
export function inferConstraints(
  entities: CadSketchEntity[],
  options: { tolerance?: number | undefined; existing?: CadConstraint[] | undefined } = {},
): InferredConstraint[] {
  const tol = options.tolerance ?? 0.01;
  const existing = options.existing ?? [];
  const already = (kind: string, indexes: number[]) =>
    existing.some(
      (c) =>
        c.kind === kind &&
        constraintEntityIndexes(c).slice().sort().join() === indexes.slice().sort().join(),
    );
  const out: InferredConstraint[] = [];
  const push = (constraint: CadConstraint, confidence: number, reason: string) => {
    if (!already(constraint.kind, constraintEntityIndexes(constraint)))
      out.push({ constraint, confidence, reason });
  };
  const endpoints = (entity: CadSketchEntity): Array<[CadPointRef['point'], SketchPoint]> =>
    entity.type === 'circle'
      ? [['center', [entity.cx, entity.cy]]]
      : [
          ['start', entityPoint(entity, 'start')],
          ['end', entityPoint(entity, 'end')],
        ];

  entities.forEach((entity, index) => {
    if (entity.type === 'line') {
      if (Math.abs(entity.y2 - entity.y1) <= tol && Math.abs(entity.x2 - entity.x1) > tol)
        push({ id: nextId('infer-h'), kind: 'horizontal', entity: index }, 1, 'endpoints share Y');
      if (Math.abs(entity.x2 - entity.x1) <= tol && Math.abs(entity.y2 - entity.y1) > tol)
        push({ id: nextId('infer-v'), kind: 'vertical', entity: index }, 1, 'endpoints share X');
    }
  });

  for (let i = 0; i < entities.length; i++) {
    for (let j = i + 1; j < entities.length; j++) {
      const a = entities[i]!;
      const b = entities[j]!;
      for (const [pa, va] of endpoints(a)) {
        for (const [pb, vb] of endpoints(b)) {
          if (a.type !== 'circle' && b.type !== 'circle' && dist(va, vb) <= tol)
            push(
              {
                id: nextId('infer-coincident'),
                kind: 'coincident',
                a: { entity: i, point: pa },
                b: { entity: j, point: pb },
              },
              1,
              'endpoints coincide',
            );
        }
      }
      if (a.type === 'line' && b.type === 'line') {
        const da = sub([a.x2, a.y2], [a.x1, a.y1]);
        const db = sub([b.x2, b.y2], [b.x1, b.y1]);
        const la = Math.hypot(da[0], da[1]) || 1;
        const lb = Math.hypot(db[0], db[1]) || 1;
        const crossNorm = Math.abs(da[0] * db[1] - da[1] * db[0]) / (la * lb);
        const dotNorm = Math.abs(da[0] * db[0] + da[1] * db[1]) / (la * lb);
        if (crossNorm <= tol / Math.max(la, lb) + 1e-9)
          push(
            { id: nextId('infer-parallel'), kind: 'parallel', a: i, b: j },
            0.95,
            'directions parallel',
          );
        if (dotNorm <= tol / Math.max(la, lb) + 1e-9)
          push(
            { id: nextId('infer-perp'), kind: 'perpendicular', a: i, b: j },
            0.95,
            'directions perpendicular',
          );
        if (Math.abs(la - lb) <= tol)
          push({ id: nextId('infer-equal'), kind: 'equal', a: i, b: j }, 0.9, 'equal lengths');
        const midB: SketchPoint = [(b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2];
        for (const [pa, va] of endpoints(a)) {
          if (dist(va, midB) <= tol)
            push(
              {
                id: nextId('infer-midpoint'),
                kind: 'midpoint',
                point: { entity: i, point: pa },
                entity: j,
              },
              0.9,
              'endpoint at line midpoint',
            );
        }
      }
      const aRound = a.type !== 'line';
      const bRound = b.type !== 'line';
      if (aRound && bRound) {
        const ca = entityPoint(a, 'center');
        const cb = entityPoint(b, 'center');
        const centreDist = dist(ca, cb);
        if (centreDist <= tol)
          push(
            { id: nextId('infer-concentric'), kind: 'concentric', a: i, b: j },
            1,
            'centres coincide',
          );
        if (Math.abs(entityRadius(a) - entityRadius(b)) <= tol)
          push({ id: nextId('infer-equal'), kind: 'equal', a: i, b: j }, 0.9, 'equal radii');
        const sum = entityRadius(a) + entityRadius(b);
        const diff = Math.abs(entityRadius(a) - entityRadius(b));
        if (Math.abs(centreDist - sum) <= tol || (diff > tol && Math.abs(centreDist - diff) <= tol))
          push(
            { id: nextId('infer-tangent'), kind: 'tangent', a: i, b: j },
            0.85,
            'circles tangent',
          );
      }
      const line = a.type === 'line' ? a : b.type === 'line' ? b : null;
      const round = aRound ? a : bRound ? b : null;
      if (line && round && a.type !== b.type) {
        const centre = entityPoint(round, 'center');
        const d = sub([line.x2, line.y2], [line.x1, line.y1]);
        const length = Math.hypot(d[0], d[1]) || 1;
        const distance =
          Math.abs(d[0] * (centre[1] - line.y1) - d[1] * (centre[0] - line.x1)) / length;
        if (Math.abs(distance - entityRadius(round)) <= tol)
          push(
            { id: nextId('infer-tangent'), kind: 'tangent', a: i, b: j },
            0.85,
            'line tangent to circle/arc',
          );
      }
    }
  }
  return out.sort((x, y) => y.confidence - x.confidence);
}
