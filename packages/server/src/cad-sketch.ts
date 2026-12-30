import { autoDimension } from '@dockflow/client/lib/cad/auto-dimension';
import { centrelineAxes } from '@dockflow/client/lib/cad/centreline-axes';
import { constraintGlyphs } from '@dockflow/client/lib/cad/constraint-glyphs';
import { dimensionFromExpression } from '@dockflow/client/lib/cad/dimension-from-expression';
import { dimensionPlacement } from '@dockflow/client/lib/cad/dimension-placement';
import { explodeSketchText } from '@dockflow/client/lib/cad/explode-sketch-text';
import { importCurvesIntoSketch } from '@dockflow/client/lib/cad/import-curves-into-sketch';
import { inferConstraints } from '@dockflow/client/lib/cad/infer-constraints';
import { intersectMeshWithSketch } from '@dockflow/client/lib/cad/intersect-mesh-with-sketch';
import { measureDimensions } from '@dockflow/client/lib/cad/measure-dimensions';
import { ordinateDimensions } from '@dockflow/client/lib/cad/ordinate-dimensions';
import { projectToSketch } from '@dockflow/client/lib/cad/project-to-sketch';
import { resolveSketchFrame } from '@dockflow/client/lib/cad/resolve-sketch-frame';
import { setEntityRole } from '@dockflow/client/lib/cad/set-entity-role';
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
} from '@dockflow/client/lib/cad/sketch-geometry';
import {
  type SketchHistoryAction,
  type SketchHistoryState,
  sketchEditHistory,
} from '@dockflow/client/lib/cad/sketch-history';
import { inferenceGuides } from '@dockflow/client/lib/cad/sketch-inference';
import { sketchLifecycle } from '@dockflow/client/lib/cad/sketch-lifecycle';
import { sketchesByComponent } from '@dockflow/client/lib/cad/sketches-by-component';
import { toggleRadiusDiameter } from '@dockflow/client/lib/cad/toggle-radius-diameter';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { constraintInput, designInput, entityInput, num, sketchHostInput } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Sketch geometry procedures (Fusion parity §3, slice 25; contract
 * .agents/notes/requirements/cad-sketch-geometry.md): builders, editing transforms,
 * health analysis and snap candidates over line/arc/circle entities.
 * Auto-MCP (dockflow_cad_sketch_*). Slice 26 adds hosts/lifecycle,
 * entity roles, sketch text, projection/section and DXF/SVG curve
 * import (.agents/notes/requirements/cad-sketch-planes.md); smooth/curvature
 * join engine (`curvatureJoin`); 3D sketch mode and the tangent
 * constraint stay status-only.
 */

const pt = z.tuple([num, num]);
const entities = z.array(entityInput).max(10000);

/** Zod optionals carry explicit `undefined`; lib entities omit the key. */
const cleanEntities = (list: z.infer<typeof entities>) =>
  list.map((entity) => omitUndefined(entity));
const cleanConstraints = (list: Array<z.infer<typeof constraintInput>>) =>
  list.map((constraint) => omitUndefined(constraint));

/** Sketch-session undo/redo state (cad.sketch.history); the engine
 * JSON-clones entries, dropping zod's explicit `undefined` optionals. */
const historySnapshot = z.object({
  entities,
  constraints: z.array(constraintInput).max(10000),
});
const historyEntry = historySnapshot.extend({
  label: z.string().max(128),
  coalesceKey: z.string().max(128).optional(),
  atMs: num.optional(),
});
const cleanHistoryState = (state: {
  past: Array<z.infer<typeof historyEntry>>;
  present: z.infer<typeof historyEntry>;
  future: Array<z.infer<typeof historyEntry>>;
}) => ({
  past: state.past.map((entry) => omitUndefined(entry)),
  present: omitUndefined(state.present),
  future: state.future.map((entry) => omitUndefined(entry)),
});

export const cadSketchRouter = t.router({
  catalogue: protectedProcedure.query(() => ({
    builders: CAD_SKETCH_BUILDERS,
    transforms: CAD_SKETCH_TRANSFORMS,
    status: [
      {
        feature: 'Sketch text font outlines',
        note: 'Stroke-font profile geometry today (cad.sketch.text); TrueType outlines are a font dependency decision.',
      },
      {
        feature: '3D sketch mode',
        note: 'Planar sketches on origin/construction planes today.',
      },
      {
        feature: 'Tangent / smooth / curvature constraints',
        note: 'Continuity engine ships (cad.sketch.continuity: endpoint G0/G1/G2, signed curvature, curve-curve external/internal tangency residuals); solver constraint kinds for smooth/curvature remain.',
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
      const ents = cleanEntities(input.entities);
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
    .query(({ input }) => sketchHealth(cleanEntities(input.entities), input.tinyThreshold)),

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
      candidates: snapCandidates(cleanEntities(input.entities), input.cursor as SketchPoint, {
        ...(input.gridSpacing === undefined ? {} : { gridSpacing: input.gridSpacing }),
        ...(input.angleIncrementDeg === undefined
          ? {}
          : { angleIncrementDeg: input.angleIncrementDeg }),
        ...(input.origin === undefined ? {} : { origin: input.origin as SketchPoint }),
      }).slice(0, 50),
    })),

  frame: protectedProcedure
    .input(
      z.object({
        plane: z.enum(['XY', 'XZ', 'YZ']).default('XY'),
        planeId: z.string().max(100).optional(),
        host: sketchHostInput.optional(),
        orientation: z
          .object({ flipNormal: z.boolean().optional(), swapAxes: z.boolean().optional() })
          .optional(),
      }),
    )
    .query(({ input }) => resolveSketchFrame(input)),

  lifecycle: protectedProcedure
    .input(
      z.object({
        design: designInput,
        action: z.discriminatedUnion('op', [
          z.object({
            op: z.literal('create'),
            id: z.string().min(1).max(100),
            name: z.string().max(200),
            host: sketchHostInput,
            componentId: z.string().max(100).optional(),
          }),
          z.object({
            op: z.literal('rename'),
            sketchId: z.string().max(100),
            name: z.string().max(200),
          }),
          z.object({
            op: z.literal('redefine-host'),
            sketchId: z.string().max(100),
            host: sketchHostInput,
          }),
          z.object({
            op: z.literal('orientation'),
            sketchId: z.string().max(100),
            flipNormal: z.boolean().optional(),
            swapAxes: z.boolean().optional(),
          }),
          z.object({
            op: z.literal('visibility'),
            sketchId: z.string().max(100),
            visible: z.boolean(),
          }),
          z.object({ op: z.literal('auto-hide-consumed') }),
        ]),
      }),
    )
    .mutation(({ input }) => {
      const design = sketchLifecycle(input.design, input.action);
      return { design, byComponent: sketchesByComponent(design) };
    }),

  roles: protectedProcedure
    .input(
      z.object({
        entities,
        role: z.enum(['normal', 'construction', 'centreline', 'reference']),
        indexes: z.array(z.number().int().min(0).max(9999)).max(10000).optional(),
      }),
    )
    .mutation(({ input }) => {
      const next = setEntityRole(cleanEntities(input.entities), input.role, input.indexes);
      return { entities: next, centrelineAxes: centrelineAxes(next) };
    }),

  text: protectedProcedure
    .input(
      z.object({
        text: z.string().max(200),
        x: num.default(0),
        y: num.default(0),
        height: num.positive().default(5),
        font: z.string().max(100).default('stroke'),
        bold: z.boolean().optional(),
        italic: z.boolean().optional(),
        align: z.enum(['left', 'centre', 'right']).default('left'),
        path: entityInput.optional(),
      }),
    )
    .mutation(({ input }) => ({
      entities: explodeSketchText(
        omitUndefined({
          id: 'text',
          text: input.text,
          x: input.x,
          y: input.y,
          height: input.height,
          font: input.font,
          bold: input.bold,
          italic: input.italic,
          align: input.align,
        }),
        input.path ? omitUndefined(input.path) : undefined,
      ),
    })),

  project: protectedProcedure
    .input(
      z.object({
        plane: z.enum(['XY', 'XZ', 'YZ']).default('XY'),
        host: sketchHostInput.optional(),
        items: z
          .array(
            z.object({
              id: z.string().max(100),
              kind: z.enum(['point', 'line', 'polyline']),
              points: z.array(z.tuple([num, num, num])).max(10000),
            }),
          )
          .max(1000),
      }),
    )
    .mutation(({ input }) => projectToSketch(resolveSketchFrame(input), input.items)),

  intersect: protectedProcedure
    .input(
      z.object({
        plane: z.enum(['XY', 'XZ', 'YZ']).default('XY'),
        host: sketchHostInput.optional(),
        positions: z.array(num).max(2_000_000),
        indices: z.array(z.number().int().min(0).max(10_000_000)).max(2_000_000),
      }),
    )
    .mutation(({ input }) => ({
      entities: intersectMeshWithSketch(resolveSketchFrame(input), input.positions, input.indices),
    })),

  importCurves: protectedProcedure
    .input(
      z.object({
        format: z.enum(['dxf', 'svg']),
        text: z.string().max(4_000_000),
      }),
    )
    .mutation(({ input }) => importCurvesIntoSketch(input.format, input.text)),

  dimensions: protectedProcedure
    .input(
      z.object({
        entities,
        constraints: z.array(constraintInput).max(10000),
        precision: z.number().int().min(0).max(6).optional(),
        trailingZeros: z.boolean().optional(),
        unit: z.enum(['mm', 'cm', 'm', 'in']).optional(),
        offset: num.optional(),
        expression: z.string().max(500).optional(),
        parameters: z.record(z.string().max(100), num).optional(),
        toggleId: z.string().max(100).optional(),
      }),
    )
    .mutation(({ input }) => {
      const cleaned = cleanConstraints(input.constraints);
      const constraints = input.toggleId
        ? cleaned.map((c) => (c.id === input.toggleId ? toggleRadiusDiameter(c) : c))
        : cleaned;
      return {
        dimensions: measureDimensions(cleanEntities(input.entities), constraints, input),
        placements: constraints
          .map((c) => dimensionPlacement(cleanEntities(input.entities), c, input.offset ?? 10))
          .filter((p) => p !== null),
        ordinateX: ordinateDimensions(cleanEntities(input.entities), [0, 0], 'x', input),
        ordinateY: ordinateDimensions(cleanEntities(input.entities), [0, 0], 'y', input),
        constraints,
        ...(input.expression
          ? { expression: dimensionFromExpression(input.expression, input.parameters ?? {}) }
          : {}),
      };
    }),

  autoDimension: protectedProcedure
    .input(
      z.object({
        entities,
        constraints: z.array(constraintInput).max(10000).optional(),
      }),
    )
    .mutation(({ input }) => ({
      generated: autoDimension(
        cleanEntities(input.entities),
        cleanConstraints(input.constraints ?? []),
      ),
    })),

  inferConstraints: protectedProcedure
    .input(
      z.object({
        entities,
        tolerance: num.positive().max(10).optional(),
        constraints: z.array(constraintInput).max(10000).optional(),
      }),
    )
    .mutation(({ input }) => ({
      inferred: inferConstraints(cleanEntities(input.entities), {
        tolerance: input.tolerance,
        existing: cleanConstraints(input.constraints ?? []),
      }),
    })),

  glyphs: protectedProcedure
    .input(
      z.object({
        entities,
        constraints: z.array(constraintInput).max(10000),
      }),
    )
    .mutation(({ input }) => ({
      glyphs: constraintGlyphs(cleanEntities(input.entities), cleanConstraints(input.constraints)),
    })),

  inference: protectedProcedure
    .input(
      z.object({
        anchor: pt,
        cursor: pt,
        references: z
          .array(
            z.discriminatedUnion('kind', [
              z.object({ id: z.string().max(128), kind: z.literal('segment'), from: pt, to: pt }),
              z.object({
                id: z.string().max(128),
                kind: z.literal('circle'),
                center: pt,
                radius: num.positive(),
              }),
            ]),
          )
          .max(10000)
          .optional(),
        toleranceDeg: num.positive().max(45).optional(),
      }),
    )
    .mutation(({ input }) => ({ guides: inferenceGuides(input) })),

  continuity: protectedProcedure
    .input(
      z.object({
        a: entityInput,
        b: entityInput,
        gapTolerance: num.positive().max(100).optional(),
        tangentToleranceDeg: num.positive().max(45).optional(),
        curvatureTolerance: num.positive().max(10).optional(),
      }),
    )
    .mutation(({ input }) => ({
      continuity: sketchContinuity({
        a: omitUndefined(input.a),
        b: omitUndefined(input.b),
        gapTolerance: input.gapTolerance,
        tangentToleranceDeg: input.tangentToleranceDeg,
        curvatureTolerance: input.curvatureTolerance,
      }),
    })),

  // Revolve extent resolution incl. to-object (fusion360.md §4):
  // profile in axis-local radius/axial coordinates, target sectors
  // around the same axis; kernel wiring + target picking remain.
  revolveExtent: protectedProcedure
    .input(
      z.object({
        profile: z
          .array(z.object({ radius: num, axial: num }))
          .min(3)
          .max(10000),
        mode: z.enum(['angle', 'full', 'to-object']),
        angleDeg: num.optional(),
        angle2Deg: num.optional(),
        direction: z.enum(['one-side', 'two-sides', 'symmetric']).optional(),
        flip: z.boolean().optional(),
        targets: z
          .array(
            z.object({
              id: z.string().max(128),
              startAngleDeg: num,
              endAngleDeg: num,
              minRadius: num,
              maxRadius: num,
              minAxial: num,
              maxAxial: num,
            }),
          )
          .max(1000)
          .optional(),
        offsetDeg: num.optional(),
        maxAngleDeg: num.optional(),
      }),
    )
    .query(({ input }) => resolveRevolveExtent(input)),

  curvatureJoin: protectedProcedure
    .input(
      z.object({
        left: z.object({ point: pt, derivative: pt, secondDerivative: pt }),
        right: z.object({ point: pt, derivative: pt, secondDerivative: pt }),
        positionTolerance: num.nonnegative().max(1000).optional(),
        angleToleranceDeg: num.nonnegative().max(180).optional(),
        curvatureTolerance: num.nonnegative().max(1000).optional(),
        curvatureRelativeTolerance: num.nonnegative().max(1).optional(),
      }),
    )
    .mutation(({ input }) => ({ report: curvatureJoinReport(input) })),

  history: protectedProcedure
    .input(
      z.object({
        state: z
          .object({
            past: z.array(historyEntry).max(500),
            present: historyEntry,
            future: z.array(historyEntry).max(500),
          })
          .nullable(),
        action: z.discriminatedUnion('kind', [
          z.object({
            kind: z.literal('push'),
            label: z.string().max(128),
            snapshot: historySnapshot,
            coalesceKey: z.string().max(128).optional(),
            atMs: num.optional(),
            coalesceWindowMs: num.positive().max(60000).optional(),
          }),
          z.object({ kind: z.literal('undo') }),
          z.object({ kind: z.literal('redo') }),
          z.object({
            kind: z.literal('reset'),
            label: z.string().max(128),
            snapshot: historySnapshot,
          }),
        ]),
        limit: z.number().int().min(1).max(500).optional(),
      }),
    )
    .mutation(({ input }) =>
      sketchEditHistory(
        input.state === null ? null : (cleanHistoryState(input.state) as SketchHistoryState),
        omitUndefined(input.action) as SketchHistoryAction,
        { limit: input.limit },
      ),
    ),
});
