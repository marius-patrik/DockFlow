import { dressUpCatalogue, resolveChamfer, resolveFillet } from '@dockflow/client/lib/cad/dress-up';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Fillet + chamfer dress-up procedures (Fusion parity §4, slice 29;
 * contract .agents/notes/plans/cad-dress-up.md): mode catalogue and feature
 * resolution. Auto-MCP (dockflow_cad_dressUp_*).
 */

const edgeSelector = z.enum(['all', 'vertical', 'horizontal']);

export const cadDressUpRouter = t.router({
  catalogue: protectedProcedure.query(() => dressUpCatalogue()),
  resolveFillet: protectedProcedure
    .input(
      z.object({
        radius: num,
        edges: edgeSelector.optional(),
        mode: z.enum(['constant', 'variable', 'chord', 'face', 'full-round']).optional(),
        radiusEnd: num.optional(),
        stations: z
          .array(z.object({ at: num, radius: num }))
          .max(16)
          .optional(),
        chordLength: num.optional(),
        dihedralDeg: num.optional(),
        faceSet: z.enum(['top', 'bottom', 'side']).optional(),
        cornerSetback: num.optional(),
        setbackRadius: num.optional(),
        tangentChain: z.boolean().optional(),
        continuity: z.enum(['tangent', 'curvature']).optional(),
      }),
    )
    .query(({ input }) => resolveFillet({ edges: 'all', ...input })),
  resolveChamfer: protectedProcedure
    .input(
      z.object({
        distance: num,
        edges: edgeSelector.optional(),
        distance2: num.optional(),
        mode: z.enum(['equal', 'two-distance', 'distance-angle']).optional(),
        angleDeg: num.optional(),
        flip: z.boolean().optional(),
        tangentChain: z.boolean().optional(),
      }),
    )
    .query(({ input }) => resolveChamfer({ edges: 'all', ...input })),
});
