import { resolveExtend } from '@dockflow/client/lib/cad/resolve-extend';
import { resolvePatch } from '@dockflow/client/lib/cad/resolve-patch';
import { resolveRuled } from '@dockflow/client/lib/cad/resolve-ruled';
import { resolveSweepSurface } from '@dockflow/client/lib/cad/resolve-sweep-surface';
import { resolveTrim } from '@dockflow/client/lib/cad/resolve-trim';
import { surfaceCatalogue } from '@dockflow/client/lib/cad/surfaces-surface-catalogue';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure } from './procedure';

/**
 * Surface creation + boundary editing procedures (Fusion parity §5,
 * slice 32; contract .agents/notes/plans/cad-surfaces.md): catalogue and
 * feature resolution. Auto-MCP (dockflow_cad_surface_*).
 */

const vec3 = z.tuple([num, num, num]);
const polyline = z.array(vec3).max(1000);
const featureId = z.string().min(1).max(100);

/** Spread into cad.surface (creation half; analysis lives in
 * cad-surface.ts, whose catalogue keeps the plain name). */
export const cadSurfaceCreationProcedures = {
  creationCatalogue: protectedProcedure.query(() => surfaceCatalogue()),
  resolveSweep: protectedProcedure
    .input(
      z.object({
        profile: polyline.optional(),
        sketchId: featureId.optional(),
        path: polyline,
        rails: z.array(polyline).max(2).optional(),
        orientation: z.enum(['tangent', 'fixed']).optional(),
      }),
    )
    .query(({ input }) => resolveSweepSurface(input)),
  // Solid sweep orientation/twist/scale (fusion360 §4): section
  // polylines per path station for the kernel to loft.
  sweepOrientation: protectedProcedure
    .input(
      z.object({
        profile: polyline,
        path: polyline,
        orientation: z.enum(['perpendicular', 'parallel', 'fixed-twist']).optional(),
        twistDeg: num.min(-3600).max(3600).optional(),
        scaleStart: num.positive().max(1000).optional(),
        scaleEnd: num.positive().max(1000).optional(),
        scaleStops: z
          .array(z.object({ t: num.min(0).max(1), scale: num.positive().max(1000) }))
          .max(64)
          .optional(),
        origin: vec3.optional(),
      }),
    )
    .query(({ input }) => orientedSweepSections(input)),
  resolvePatch: protectedProcedure
    .input(
      z.object({
        boundary: polyline.optional(),
        edgeConditions: z
          .array(z.enum(['g0', 'g1', 'g2']))
          .max(1000)
          .optional(),
        guides: z.array(polyline).max(16).optional(),
        guidePoints: polyline.optional(),
      }),
    )
    .query(({ input }) => resolvePatch(input)),
  resolveRuled: protectedProcedure
    .input(
      z.object({
        edgeA: polyline,
        edgeB: polyline,
        directionType: z.enum(['normal', 'tangent', 'sweep']).optional(),
        direction: vec3.optional(),
        distance: num.optional(),
        tangentShift: num.optional(),
      }),
    )
    .query(({ input }) => resolveRuled(input)),
  resolveTrim: protectedProcedure
    .input(
      z.object({
        tool: z.enum(['curve', 'sketch', 'face', 'plane']),
        keepSide: z.enum(['inside', 'outside', 'both']).optional(),
        curve: polyline.optional(),
        sketchId: featureId.optional(),
        z: num.optional(),
        face: z.enum(['top', 'bottom', 'front', 'back', 'left', 'right']).optional(),
        planePoint: vec3.optional(),
        planeNormal: vec3.optional(),
      }),
    )
    .query(({ input }) => resolveTrim(input)),
  resolveExtend: protectedProcedure
    .input(
      z.object({
        edge: z.enum(['north', 'south', 'east', 'west']).optional(),
        edgePoints: polyline.optional(),
        distance: num.optional(),
        toPoint: vec3.optional(),
        extensionType: z.enum(['natural', 'linear']).optional(),
        direction: vec3.optional(),
      }),
    )
    .query(({ input }) => resolveExtend(input)),
};
