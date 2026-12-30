import {
  cornerSeamCatalogue,
  planCornerSeams,
  resolveCornerSeam,
} from '@dockflow/client/lib/cad/corner-seam';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Sheet-metal corner seam / rip procedures (Fusion parity §7):
 * catalogue, single-corner resolution and whole-part corner plans.
 * Auto-MCP (dockflow_cad_cornerSeam_*).
 */

const cornerSeamInput = z.object({
  seamType: z.enum(['butt', 'miter', 'overlap', 'rip']).optional(),
  thickness: num.optional(),
  bendRadius: num.optional(),
  heightA: num.optional(),
  heightB: num.optional(),
  cornerAngleDeg: num.optional(),
  gap: num.optional(),
  overlapLength: num.optional(),
  ripWidth: num.optional(),
});

export const cadCornerSeamRouter = t.router({
  catalogue: protectedProcedure.query(() => cornerSeamCatalogue()),
  resolve: protectedProcedure
    .input(cornerSeamInput)
    .query(({ input }) => resolveCornerSeam(omitUndefined(input))),
  plan: protectedProcedure
    .input(z.object({ corners: z.array(cornerSeamInput).max(64) }))
    .query(({ input }) => planCornerSeams(input.corners.map((corner) => omitUndefined(corner)))),
});
