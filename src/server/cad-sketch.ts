import { z } from 'zod';
import {
  breakEntity,
  buildArc,
  buildCircle,
  buildConic,
  buildEllipse,
  buildLineChain,
  buildPolygon,
  buildRectangle,
  buildSlot,
  buildSpline,
  CAD_SKETCH_BUILDERS,
  CAD_SKETCH_TRANSFORMS,
  chamferCorner,
  circularPattern,
  filletCorner,
  mirrorEntities,
  moveCopyEntities,
  offsetEntities,
  rectangularPattern,
  rotateEntities,
  type SketchPoint,
  scaleEntities,
  sketchHealth,
  snapCandidates,
  trimExtendLine,
} from '../lib/cad/sketch-geometry';
import { entityInput, num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Sketch geometry procedures (Fusion parity §3, slice 25; contract
 * docs/plans/cad-sketch-geometry.md): builders, editing transforms,
 * health analysis and snap candidates over line/arc/circle entities.
 * Auto-MCP (dockflow_cad_sketch_*). Text/project/3D-sketch are
 * status-only in the catalogue, never faked.
 */

const pt = z.tuple([num, num]);
const entities = z.array(entityInput).max(10000);

export const cadSketchRouter = t.router({
  catalogue: protectedProcedure.query(() => ({
    builders: CAD_SKETCH_BUILDERS,
    transforms: CAD_SKETCH_TRANSFORMS,
    status: [
      {
        feature: 'Text in sketch / text on path / explode',
        note: 'Font-outline dependency decision for Patrik; document text today.',
      },
      {
        feature: 'Project / intersect geometry from bodies',
        note: 'Kernel section-curve work; DXF/SVG import into sketch today.',
      },
      {
        feature: '3D sketch mode',
        note: 'Planar sketches on origin/construction planes today.',
      },
      {
        feature: 'Tangent / smooth / curvature constraints',
        note: 'Solver follow-up; tangent arc builder ships in this slice.',
      },
    ],
  })),

  build: protectedProcedure
    .input(
      z.object({
        builder: z.enum(CAD_SKETCH_BUILDERS),
        points: z.array(pt).min(1).max(200),
        sides: z.number().int().min(3).max(64).optional(),
        width: num.positive().optional(),
        radiusX: num.positive().optional(),
        radiusY: num.positive().optional(),
        rho: z.number().min(0.01).max(0.99).optional(),
        close: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => {
      const [a, b, c] = input.points as [SketchPoint, SketchPoint, SketchPoint | undefined];
      const bb = b ?? a;
      switch (input.builder) {
        case 'line-chain':
          return { entities: buildLineChain(input.points as SketchPoint[], input.close) };
        case 'rectangle-corner':
          return { entities: buildRectangle('corner', a, bb) };
        case 'rectangle-centre':
          return { entities: buildRectangle('centre', a, bb) };
        case 'rectangle-three-point':
          return { entities: buildRectangle('three-point', a, bb, c) };
        case 'circle-centre-diameter':
          return { entities: buildCircle('centre-diameter', a, bb) };
        case 'circle-two-point':
          return { entities: buildCircle('two-point', a, bb) };
        case 'circle-three-point':
          return { entities: buildCircle('three-point', a, bb, c) };
        case 'arc-three-point':
          return { entities: buildArc('three-point', a, bb, c) };
        case 'arc-centre-point':
          return { entities: buildArc('centre-point', a, bb, c) };
        case 'arc-tangent':
          return { entities: buildArc('tangent', a, bb, c) };
        case 'ellipse':
          return {
            entities: buildEllipse(a, input.radiusX ?? 10, input.radiusY ?? 5),
          };
        case 'polygon-circumscribed':
          return { entities: buildPolygon('circumscribed', input.sides ?? 6, a, bb) };
        case 'polygon-inscribed':
          return { entities: buildPolygon('inscribed', input.sides ?? 6, a, bb) };
        case 'polygon-edge':
          return { entities: buildPolygon('edge', input.sides ?? 6, a, bb) };
        case 'slot-centre-to-centre':
          return { entities: buildSlot('centre-to-centre', a, bb, input.width ?? 10) };
        case 'slot-overall':
          return { entities: buildSlot('overall', a, bb, input.width ?? 10) };
        case 'slot-centre-point':
          return { entities: buildSlot('centre-point', a, bb, input.width ?? 10) };
        case 'slot-three-point-arc':
          return { entities: buildSlot('three-point-arc', a, bb, input.width ?? 10, c) };
        case 'spline-control':
          return { entities: buildSpline('control', input.points as SketchPoint[]) };
        case 'spline-fit':
          return { entities: buildSpline('fit', input.points as SketchPoint[]) };
        case 'conic':
          return { entities: buildConic(a, bb, c ?? bb, input.rho ?? 0.5) };
      }
    }),

  transform: protectedProcedure
    .input(
      z.object({
        transform: z.enum(CAD_SKETCH_TRANSFORMS),
        entities,
        axisA: pt.optional(),
        axisB: pt.optional(),
        centre: pt.optional(),
        delta: pt.optional(),
        spacing: pt.optional(),
        count: z.number().int().min(1).max(360).optional(),
        columns: z.number().int().min(1).max(100).optional(),
        rows: z.number().int().min(1).max(100).optional(),
        angleDeg: num.optional(),
        distance: num.optional(),
        factor: num.optional(),
        from: num.optional(),
        to: num.optional(),
        at: num.optional(),
        index: z.number().int().min(0).max(9999).optional(),
        flip: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => {
      const ents = input.entities;
      const centre = (input.centre ?? [0, 0]) as SketchPoint;
      switch (input.transform) {
        case 'mirror':
          return {
            entities: mirrorEntities(
              ents,
              (input.axisA ?? [0, 0]) as SketchPoint,
              (input.axisB ?? [0, 1]) as SketchPoint,
            ),
          };
        case 'circular-pattern':
          return {
            entities: circularPattern(ents, centre, input.count ?? 4, input.angleDeg ?? 360),
          };
        case 'rectangular-pattern':
          return {
            entities: rectangularPattern(
              ents,
              input.columns ?? 2,
              input.rows ?? 2,
              (input.spacing ?? [20, 20]) as SketchPoint,
            ),
          };
        case 'offset':
          return { entities: offsetEntities(ents, input.distance ?? 2, input.flip) };
        case 'scale':
          return { entities: scaleEntities(ents, centre, input.factor ?? 1) };
        case 'move-copy':
          return {
            entities: moveCopyEntities(
              ents,
              (input.delta ?? [10, 0]) as SketchPoint,
              input.count ?? 1,
            ),
          };
        case 'rotate':
          return { entities: rotateEntities(ents, centre, input.angleDeg ?? 90) };
        case 'trim-extend': {
          const target = ents[input.index ?? 0];
          return {
            entities: target
              ? ents.flatMap((e, i) =>
                  i === (input.index ?? 0)
                    ? trimExtendLine(e, input.from ?? 0, input.to ?? 1)
                    : [e],
                )
              : ents,
          };
        }
        case 'break':
          return {
            entities: ents.flatMap((e, i) =>
              i === (input.index ?? 0) ? breakEntity(e, input.at ?? 0.5) : [e],
            ),
          };
        case 'fillet-corner': {
          const i = input.index ?? 0;
          const [first, second] = [ents[i], ents[i + 1]];
          return {
            entities:
              first && second
                ? [
                    ...ents.slice(0, i),
                    ...filletCorner(first, second, input.distance ?? 2),
                    ...ents.slice(i + 2),
                  ]
                : ents,
          };
        }
        case 'chamfer-corner': {
          const i = input.index ?? 0;
          const [first, second] = [ents[i], ents[i + 1]];
          return {
            entities:
              first && second
                ? [
                    ...ents.slice(0, i),
                    ...chamferCorner(
                      first,
                      second,
                      input.distance ?? 2,
                      input.to ?? input.distance ?? 2,
                    ),
                    ...ents.slice(i + 2),
                  ]
                : ents,
          };
        }
      }
    }),

  health: protectedProcedure
    .input(z.object({ entities, tinyThreshold: num.positive().optional() }))
    .query(({ input }) => sketchHealth(input.entities, input.tinyThreshold)),

  snap: protectedProcedure
    .input(
      z.object({
        entities,
        cursor: pt,
        gridSpacing: num.positive().optional(),
        angleIncrementDeg: num.positive().optional(),
        origin: pt.optional(),
      }),
    )
    .query(({ input }) => ({
      candidates: snapCandidates(input.entities, input.cursor as SketchPoint, {
        ...(input.gridSpacing === undefined ? {} : { gridSpacing: input.gridSpacing }),
        ...(input.angleIncrementDeg === undefined
          ? {}
          : { angleIncrementDeg: input.angleIncrementDeg }),
        ...(input.origin === undefined ? {} : { origin: input.origin as SketchPoint }),
      }).slice(0, 50),
    })),
});
