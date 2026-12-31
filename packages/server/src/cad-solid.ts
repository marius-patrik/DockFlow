import { resolveSweep, solidSweepCatalogue } from '@dockflow/plugin-cad/functions/solid-sweep';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Solid modelling procedures (Fusion parity §4): sweep orientation /
 * twist / scale catalogue and station resolution. The kernel
 * re-derives the same stations at recompute. Auto-MCP
 * (dockflow_cad_solid_*).
 */

const vec3 = z.tuple([num, num, num]);

export const cadSolidRouter = t.router({
  sweepCatalogue: protectedProcedure.query(() => solidSweepCatalogue()),
  resolveSweep: protectedProcedure
    .input(
      z.object({
        path: z.array(vec3).min(2).max(1000),
        orientation: z.enum(['perpendicular', 'parallel', 'fixed-twist']).optional(),
        twistAngle: num.optional(),
        scaleEnd: num.optional(),
        profileX: vec3.optional(),
        profileY: vec3.optional(),
        profileNormal: vec3.optional(),
      }),
    )
    .query(({ input }) => resolveSweep(input)),
});
