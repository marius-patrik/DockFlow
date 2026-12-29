import { patternCatalogue, resolveMirror, resolvePattern } from '@dockflow/client/lib/cad/patterns';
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
});
