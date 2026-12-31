import { loftSections } from '@dockflow/plugin-cad/functions/loft-sections';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Loft procedures (Fusion parity §4, PLAN 36): guide rails,
 * centreline, tangent/smooth end conditions and closed/ruled section
 * generation over resolved profile polylines. Auto-MCP
 * (dockflow_cad_loft_*). Kernel solid creation from the sections and
 * panel wiring remain.
 */

const vec3 = z.tuple([num, num, num]);
const polyline = z.array(vec3).min(2).max(1000);
const endCondition = z.enum(['free', 'tangent', 'smooth']);

export const cadLoftRouter = t.router({
  sections: protectedProcedure
    .input(
      z.object({
        profiles: z.array(polyline).min(2).max(100),
        closedProfile: z.boolean().optional(),
        closed: z.boolean().optional(),
        ruled: z.boolean().optional(),
        stationsPerSpan: z.number().int().min(0).max(64).optional(),
        startCondition: endCondition.optional(),
        endCondition: endCondition.optional(),
        startTangent: vec3.optional(),
        endTangent: vec3.optional(),
        startTangentMagnitude: num.positive().optional(),
        endTangentMagnitude: num.positive().optional(),
        guideRails: z
          .array(
            z.object({
              id: z.string().max(128),
              points: polyline,
              anchorU: z.number().min(0).max(1),
              falloffPoints: num.nonnegative().optional(),
            }),
          )
          .max(32)
          .optional(),
        centreline: polyline.optional(),
        railTolerance: num.nonnegative().optional(),
      }),
    )
    .mutation(({ input }) => loftSections(input)),
});
