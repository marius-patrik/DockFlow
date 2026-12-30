import { resolveLoft, solidLoftCatalogue } from '@dockflow/client/lib/cad/solid-loft';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Solid loft procedures (Fusion parity §4): guide rails, centreline
 * and tangent/smooth end conditions — catalogue and station
 * resolution. Auto-MCP (dockflow_cad_loft_*).
 */

const vec3 = z.tuple([num, num, num]);
const endCondition = z.enum(['free', 'tangent', 'smooth']);

export const cadLoftRouter = t.router({
  catalogue: protectedProcedure.query(() => solidLoftCatalogue()),
  resolve: protectedProcedure
    .input(
      z.object({
        sections: z
          .array(z.object({ sketchId: z.string().min(1).max(200), z: num, scale: num.optional() }))
          .min(2)
          .max(100),
        guideRails: z
          .array(z.object({ points: z.array(vec3).min(2).max(1000) }))
          .max(16)
          .optional(),
        centreline: z.array(vec3).min(2).max(1000).optional(),
        startCondition: endCondition.optional(),
        endCondition: endCondition.optional(),
        startMagnitude: num.optional(),
        endMagnitude: num.optional(),
        ruled: z.boolean().optional(),
      }),
    )
    .query(({ input }) => resolveLoft(input)),
});
