import {
  resolveTangentPlane,
  solidTangentPlaneCatalogue,
} from '@dockflow/plugin-cad/functions/solid-tangent-plane';
import { z } from 'zod';
import { num, vec3 } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Tangent construction plane procedures (Fusion parity §4):
 * catalogue and cylindrical-face frame resolution. The kernel
 * re-derives the identical frame at recompute. Auto-MCP
 * (dockflow_cad_tangentPlane_*).
 */

export const cadTangentPlaneRouter = t.router({
  catalogue: protectedProcedure.query(() => solidTangentPlaneCatalogue()),
  resolve: protectedProcedure
    .input(
      z.object({
        centre: vec3.optional(),
        axis: vec3.optional(),
        radius: num.optional(),
        angleDeg: num.optional(),
        flip: z.boolean().optional(),
      }),
    )
    .query(({ input }) => resolveTangentPlane(input)),
});
