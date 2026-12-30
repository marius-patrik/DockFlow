import {
  boundaryFillCatalogue,
  classifyBoundaryFillPoint,
  resolveBoundaryFill,
  resolveBoundaryFillCells,
} from '@dockflow/client/lib/cad/boundary-fill';
import {
  projectToSurface,
  projectToSurfaceCatalogue,
} from '@dockflow/client/lib/cad/project-to-surface';
import {
  continuityReport,
  projectCurve,
  resolveSurface,
  silhouetteSplitLine,
  surfaceBrowser,
  surfaceCatalogue,
  wrapCurve,
  zebraPlan,
} from '@dockflow/client/lib/cad/surface';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { num } from './cad-input';
import { cadSurfaceCreationProcedures } from './cad-surfaces';
import { protectedProcedure, t } from './procedure';

/**
 * Surface modelling depth procedures (Fusion parity §5, slice 32;
 * contract .agents/plans/cad-surface-depth.md): catalogue, feature
 * resolution, continuity/zebra/project/wrap/silhouette analysis,
 * surface-body browser. Auto-MCP (dockflow_cad_surface_*).
 */

const vec3 = z.tuple([num, num, num]);
const points = z.array(vec3).max(512);
const boundaryPlane = z.object({
  id: z.string().max(100).optional(),
  point: vec3.optional(),
  normal: vec3,
  offset: num.optional(),
  side: z.enum(['inside-negative', 'inside-positive']).optional(),
});
const boundaryFillInput = z.object({
  boundaries: z.array(boundaryPlane).max(256),
  voids: z.array(z.array(boundaryPlane).max(256)).max(64).optional(),
  toleranceMm: num.optional(),
});

/** Zod optionals carry explicit `undefined`; the engine's optional
 * fields are exact-optional, so strip undefined keys at every level. */
const cleanBoundaryPlanes = (planes: Array<z.infer<typeof boundaryPlane>>) =>
  planes.map((plane) => omitUndefined(plane));
const cleanBoundaryFill = (input: z.infer<typeof boundaryFillInput>) =>
  omitUndefined({
    boundaries: cleanBoundaryPlanes(input.boundaries),
    voids: input.voids?.map((voidPlanes) => cleanBoundaryPlanes(voidPlanes)),
    toleranceMm: input.toleranceMm,
  });

export const cadSurfaceRouter = t.router({
  catalogue: protectedProcedure.query(() => surfaceCatalogue()),
  resolve: protectedProcedure
    .input(z.object({ feature: z.record(z.string(), z.unknown()) }))
    .query(({ input }) => resolveSurface(input.feature)),
  continuity: protectedProcedure
    .input(
      z.object({
        gapMm: num.optional(),
        angleDeg: num.optional(),
        curvatureDelta: num.optional(),
      }),
    )
    .query(({ input }) => continuityReport(input)),
  zebra: protectedProcedure
    .input(
      z.object({
        stripeCount: num.optional(),
        angleDeg: num.optional(),
        combScale: num.optional(),
      }),
    )
    .query(({ input }) => zebraPlan(input)),
  project: protectedProcedure
    .input(
      z.object({
        points,
        plane: z.enum(['XY', 'XZ', 'YZ']).optional(),
        offset: num.optional(),
      }),
    )
    .query(({ input }) => projectCurve(input)),
  wrap: protectedProcedure
    .input(z.object({ points, radius: num.optional() }))
    .query(({ input }) => wrapCurve(input)),
  /** Project to surface (§3): curve onto a plane/cylinder/sphere face,
   * closest-point or along-vector, named per-point refusals. */
  projectToSurfaceCatalogue: protectedProcedure.query(() => projectToSurfaceCatalogue()),
  projectToSurface: protectedProcedure
    .input(
      z.object({
        points,
        face: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('plane'), point: vec3, normal: vec3 }),
          z.object({
            kind: z.literal('cylinder'),
            axisPoint: vec3,
            axisDirection: vec3,
            radiusMm: num,
          }),
          z.object({ kind: z.literal('sphere'), center: vec3, radiusMm: num }),
        ]),
        mode: z
          .discriminatedUnion('kind', [
            z.object({ kind: z.literal('closest') }),
            z.object({
              kind: z.literal('along-vector'),
              direction: vec3,
              hit: z.enum(['nearest', 'farthest']).optional(),
            }),
          ])
          .optional(),
        maxDistanceMm: num.optional(),
        closed: z.boolean().optional(),
      }),
    )
    .query(({ input }) => projectToSurface(input)),
  silhouette: protectedProcedure
    .input(
      z.object({
        samples: z
          .array(z.object({ point: vec3, normal: vec3 }))
          .max(4096)
          .optional(),
        pullDirection: vec3.optional(),
      }),
    )
    .query(({ input }) => silhouetteSplitLine(input)),
  browser: protectedProcedure
    .input(z.object({ features: z.array(z.record(z.string(), z.unknown())).max(4096) }))
    .query(({ input }) => surfaceBrowser(input.features)),
  /** Boundary fill (§4/§5): enclosed planar-boundary cells become a
   * solid — exact volume/centroid/faces, void subtraction, per-cell
   * selection, point classification. Curved boundaries remain kernel
   * work (catalogue states the scope). */
  boundaryFillCatalogue: protectedProcedure.query(() => boundaryFillCatalogue()),
  boundaryFill: protectedProcedure
    .input(boundaryFillInput)
    .query(({ input }) => resolveBoundaryFill(cleanBoundaryFill(input))),
  boundaryFillCells: protectedProcedure
    .input(
      z.object({
        cells: z
          .array(
            boundaryFillInput.extend({
              id: z.string().max(100).optional(),
              selected: z.boolean().optional(),
            }),
          )
          .max(64),
      }),
    )
    .query(({ input }) =>
      resolveBoundaryFillCells(
        input.cells.map((cell) =>
          omitUndefined({ ...cleanBoundaryFill(cell), id: cell.id, selected: cell.selected }),
        ),
      ),
    ),
  boundaryFillClassify: protectedProcedure
    .input(
      z.object({
        boundaries: z.array(boundaryPlane).max(256),
        point: vec3,
        toleranceMm: num.optional(),
      }),
    )
    .query(({ input }) =>
      classifyBoundaryFillPoint(
        cleanBoundaryPlanes(input.boundaries),
        input.point,
        input.toleranceMm,
      ),
    ),
  ...cadSurfaceCreationProcedures,
});
