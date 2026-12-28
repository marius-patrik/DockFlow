/** Part 1 of 4 — split from ../cad-input.ts; entry re-exports all parts. */
import { z } from 'zod';

// 16 MB: imported base features carry source bytes / mesh binary
// (parity §1) inside the document; ordinary designs stay far below.
export const MAX_DOCUMENT_BYTES = 16 * 1024 * 1024;

export const num = z.number().finite().min(-1e6).max(1e6);
export const entityRole = z.enum(['normal', 'construction', 'centreline', 'reference']).optional();
export const entityInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('line'), x1: num, y1: num, x2: num, y2: num, role: entityRole }),
  z.object({
    type: z.literal('arc'),
    x1: num,
    y1: num,
    xm: num,
    ym: num,
    x2: num,
    y2: num,
    role: entityRole,
  }),
  z.object({ type: z.literal('circle'), cx: num, cy: num, r: num.positive(), role: entityRole }),
]);
export const sketchHostInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('origin'), plane: z.enum(['XY', 'XZ', 'YZ']) }),
  z.object({ kind: z.literal('construction'), planeId: z.string().min(1).max(100) }),
  z.object({
    kind: z.literal('planar-face'),
    face: z.enum(['top', 'bottom']),
    offset: num,
  }),
  z.object({
    kind: z.literal('tangent-cylinder'),
    centre: z.tuple([num, num]),
    radius: num.positive(),
    angleDeg: num,
  }),
]);
export const pointRefInput = z.object({
  entity: z.number().int().min(0).max(9999),
  point: z.enum(['start', 'end', 'mid', 'center']),
});
export const entityIndex = z.number().int().min(0).max(9999);
export const constraintId = z.string().min(1).max(100);
export const driven = z.boolean().optional();
export const constraintInput = z.discriminatedUnion('kind', [
  z.object({ id: constraintId, kind: z.literal('coincident'), a: pointRefInput, b: pointRefInput }),
  z.object({
    id: constraintId,
    kind: z.literal('pointOnObject'),
    point: pointRefInput,
    entity: entityIndex,
  }),
  z.object({ id: constraintId, kind: z.literal('collinear'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('concentric'), a: entityIndex, b: entityIndex }),
  z.object({
    id: constraintId,
    kind: z.literal('midpoint'),
    point: pointRefInput,
    entity: entityIndex,
  }),
  z.object({ id: constraintId, kind: z.literal('tangent'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('equal'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('parallel'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('perpendicular'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('horizontal'), entity: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('vertical'), entity: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('fix'), point: pointRefInput, x: num, y: num }),
  z.object({
    id: constraintId,
    kind: z.literal('symmetry'),
    a: pointRefInput,
    b: pointRefInput,
    axis: entityIndex,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('distance'),
    a: pointRefInput,
    b: pointRefInput,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('distanceX'),
    a: pointRefInput,
    b: pointRefInput,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('distanceY'),
    a: pointRefInput,
    b: pointRefInput,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('length'),
    entity: entityIndex,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('radius'),
    entity: entityIndex,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('diameter'),
    entity: entityIndex,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('angle'),
    a: entityIndex,
    b: entityIndex,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('pointLineDistance'),
    point: pointRefInput,
    entity: entityIndex,
    value: num,
    driven,
  }),
]);
export const featureId = z.string().min(1).max(100);
export const featureName = z.string().trim().min(1).max(200);
export const operation = z.enum(['new', 'join', 'cut', 'intersect']);
export const edgeSelector = z.enum(['all', 'vertical', 'horizontal']);
export const vec3 = z.tuple([num, num, num]);
export const solidBase = {
  id: featureId,
  name: featureName,
  componentId: featureId.optional(),
  suppressed: z.boolean().optional(),
  expressions: z.record(z.string().max(50), z.string().max(500)).optional(),
};
export const sheetEdge = z.enum(['north', 'south', 'east', 'west']);
export const threadSpecInput = z.object({
  standard: z.enum(['iso-metric', 'unc', 'unf', 'bsp', 'npt']),
  size: z.string().min(1).max(30),
  class: z.string().min(1).max(10).optional(),
  handedness: z.enum(['right', 'left']).optional(),
  modelled: z.boolean().optional(),
});
