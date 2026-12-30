import { holeThreadCatalogue } from '@dockflow/client/lib/cad/hole-thread-catalogue';
import { resolveHolePlan } from '@dockflow/client/lib/cad/resolve-hole-plan';
import { resolveThread } from '@dockflow/client/lib/cad/resolve-thread';
import { threadCallout } from '@dockflow/client/lib/cad/thread-callout';
import { z } from 'zod';
import { num, threadSpecInput } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Hole + thread procedures (Fusion parity §4, slice 28; contract
 * .agents/notes/plans/cad-hole-thread.md): thread catalogue, spec resolution
 * and hole planning. Auto-MCP (dockflow_cad_holeThread_*).
 */

export const cadHoleThreadRouter = t.router({
  catalogue: protectedProcedure.query(() => holeThreadCatalogue()),
  resolve: protectedProcedure
    .input(
      z.object({
        thread: threadSpecInput,
        internal: z.boolean().optional(),
        depth: num.optional(),
      }),
    )
    .query(({ input }) => ({
      ...resolveThread(input.thread),
      callout: threadCallout(input.thread, { internal: input.internal, depth: input.depth }),
    })),
  holePlan: protectedProcedure
    .input(
      z.object({
        position: z.tuple([num, num]),
        diameter: num,
        depth: num,
        throughAll: z.boolean().optional(),
        fit: z.enum(['none', 'clearance', 'tapped', 'threaded']).optional(),
        clearanceGrade: z.enum(['close', 'normal', 'free']).optional(),
        thread: threadSpecInput.optional(),
        depthType: z.enum(['distance', 'through-all', 'to-object']).optional(),
        targetZ: num.optional(),
        placements: z
          .array(z.tuple([num, num]))
          .max(512)
          .optional(),
        concentric: z
          .object({
            centre: z.tuple([num, num]),
            radius: num.positive(),
            count: z.number().int().min(1).max(64),
          })
          .optional(),
      }),
    )
    .query(({ input }) => resolveHolePlan(input)),
});
