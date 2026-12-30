import {
  flangePatternCatalogue,
  resolveFlangePattern,
} from '@dockflow/client/lib/cad/flange-pattern';
import { patternCatalogue, resolveMirror, resolvePattern } from '@dockflow/client/lib/cad/patterns';
  patternCatalogue,
  resolveMirror,
  resolvePattern,
} from '@dockflow/plugin-cad/functions/patterns';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Patterns & mirror procedures (Fusion parity §4, slice 30;
 * contract .agents/notes/plans/cad-patterns.md): catalogue and feature
 * resolution. Auto-MCP (dockflow_cad_pattern_*).
 */

const vec3 = z.tuple([num, num, num]);
const targetType = z.enum(['feature', 'body', 'component']);

export const cadPatternRouter = t.router({
  catalogue: protectedProcedure.query(() => patternCatalogue()),
  resolveMirror: protectedProcedure
    .input(
      z.object({
        plane: z.enum(['XY', 'XZ', 'YZ']).optional(),
        offset: num.optional(),
        planePoint: vec3.optional(),
        planeNormal: vec3.optional(),
        face: z.enum(['top', 'bottom', 'front', 'back', 'left', 'right']).optional(),
        targetType: targetType.optional(),
      }),
    )
    .query(({ input }) => resolveMirror(input)),
  resolvePattern: protectedProcedure
    .input(
      z.object({
        patternType: z.enum(['rectangular', 'circular', 'path']),
        counts: z.tuple([z.number().int(), z.number().int(), z.number().int()]).optional(),
        spacing: vec3.optional(),
        count: z.number().int().optional(),
        totalAngle: num.optional(),
        axis: z.enum(['x', 'y', 'z']).optional(),
        suppressedInstances: z.array(z.number().int().min(0)).max(10000).optional(),
        spacingType: z.enum(['spacing', 'extent']).optional(),
        extent: vec3.optional(),
        directions: z.tuple([vec3, vec3]).optional(),
        path: z.array(vec3).max(1000).optional(),
        pathSpacing: num.optional(),
        pathExtent: num.optional(),
        orientation: z.enum(['tangent', 'fixed']).optional(),
        targetType: targetType.optional(),
        computeType: z.enum(['optimised', 'identical', 'adjust']).optional(),
      }),
    )
    .query(({ input }) => resolvePattern(input)),
  /** Flange-only mirror/pattern (§7): bend-line copies with leg/tip
   * geometry, bend allowance and relief-side flip on mirror. */
  flangeCatalogue: protectedProcedure.query(() => flangePatternCatalogue()),
  resolveFlangePattern: protectedProcedure
    .input(
      z.object({
        flanges: z
          .array(
            z.object({
              id: z.string().min(1).max(200),
              edgeStart: vec3,
              edgeEnd: vec3,
              outward: vec3,
              bendAngleDeg: num,
              bendRadiusMm: num,
              flangeLengthMm: num,
              thicknessMm: num.optional(),
              kFactor: num.optional(),
              relief: z
                .object({
                  shape: z.enum(['rectangular', 'round', 'tear']),
                  widthMm: num,
                  depthMm: num,
                  side: z.enum(['left', 'right', 'both']).optional(),
                })
                .optional(),
            }),
          )
          .max(200),
        operation: z.discriminatedUnion('kind', [
          z.object({
            kind: z.literal('mirror'),
            planePoint: vec3,
            planeNormal: vec3,
            includeOriginal: z.boolean().optional(),
          }),
          z.object({
            kind: z.literal('rectangular'),
            direction: vec3,
            count: z.number().int(),
            spacingMm: num.optional(),
            extentMm: num.optional(),
            secondDirection: vec3.optional(),
            secondCount: z.number().int().optional(),
            secondSpacingMm: num.optional(),
            secondExtentMm: num.optional(),
          }),
          z.object({
            kind: z.literal('circular'),
            axisPoint: vec3,
            axisDirection: vec3,
            count: z.number().int(),
            totalAngleDeg: num.optional(),
          }),
        ]),
        suppressedInstances: z.array(z.number().int().min(0)).max(1000).optional(),
      }),
    )
    .query(({ input }) => resolveFlangePattern(input)),
});
