import { resolveEmboss, solidEmbossCatalogue } from '@dockflow/plugin-cad/functions/solid-emboss';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Emboss / deboss procedures (Fusion parity §4): catalogue and
 * cylindrical-face resolution. The kernel re-derives the same
 * radii at recompute. Auto-MCP (dockflow_cad_emboss_*).
 */

export const cadEmbossRouter = t.router({
  catalogue: protectedProcedure.query(() => solidEmbossCatalogue()),
  resolve: protectedProcedure
    .input(
      z.object({
        mode: z.enum(['emboss', 'deboss']).optional(),
        depth: num.optional(),
        taperAngle: num.optional(),
        centre: z.tuple([num, num]).optional(),
        radius: num.optional(),
        angleDeg: num.optional(),
        profileWidth: num.optional(),
        profileHeight: num.optional(),
      }),
    )
    .query(({ input }) => resolveEmboss(input)),
});
