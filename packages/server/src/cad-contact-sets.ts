import { solveContactSets } from '@dockflow/plugin-cad/functions/contact-sets';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Contact sets (Fusion parity §8): push-apart solving over the pure
 * engine in lib/cad/contact-sets — pairs sharing an enabled set
 * collide and separate by inverse mass, grounded components never
 * move, a dragged component pushes others kinematically and reports
 * what blocked it. Auto-MCP (dockflow_cad_contactSets_*). Viewport
 * drag wiring remains panel work.
 */

const vec3 = z.tuple([num, num, num]);
const id = z.string().min(1).max(200);

export const cadContactSetsRouter = t.router({
  solve: protectedProcedure
    .input(
      z.object({
        components: z
          .array(
            z.object({
              id,
              bounds: z.object({ min: vec3, max: vec3 }),
              grounded: z.boolean().optional(),
              mass: num.positive().max(1e9).optional(),
              velocity: vec3.optional(),
            }),
          )
          .min(1)
          .max(1000),
        contactSets: z
          .array(
            z.object({
              id,
              componentIds: z.array(id).max(1000),
              enabled: z.boolean().optional(),
            }),
          )
          .max(100),
        drag: z.object({ componentId: id, delta: vec3 }).optional(),
        tolerance: num.min(0).max(1000).optional(),
        maxIterations: z.number().int().min(1).max(1024).optional(),
        restitution: num.min(0).max(1).optional(),
      }),
    )
    .query(({ input }) => solveContactSets(input)),
});
