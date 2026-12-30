import {
  type JointOriginSnapCandidate,
  jointOriginSnap,
} from '@dockflow/client/lib/cad/joint-origin-snap';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Joint origin placement (Fusion parity §8): snap resolution to face
 * centre, edge midpoint, vertex or hole axis over the pure engine in
 * lib/cad/joint-origin-snap. Auto-MCP (dockflow_cad_jointOrigin_*).
 * Viewport snap picking remains panel work.
 */

const vec3 = z.tuple([num, num, num]);
const id = z.string().min(1).max(200);

const candidateInput = z.discriminatedUnion('kind', [
  z.object({ id, kind: z.literal('face'), corners: z.array(vec3).min(3).max(1000) }),
  z.object({ id, kind: z.literal('edge'), from: vec3, to: vec3 }),
  z.object({ id, kind: z.literal('vertex'), point: vec3 }),
  z.object({
    id,
    kind: z.literal('hole'),
    center: vec3,
    axis: vec3,
    depthRange: z.tuple([num, num]).optional(),
  }),
]);

export const cadJointOriginRouter = t.router({
  snap: protectedProcedure
    .input(
      z.object({
        cursor: vec3,
        candidates: z.array(candidateInput).max(10000),
        snapTolerance: num.positive().max(1000).optional(),
        enabledKinds: z
          .array(z.enum(['face', 'edge', 'vertex', 'hole']))
          .max(4)
          .optional(),
        planarityTolerance: num.min(0).max(100).optional(),
      }),
    )
    .mutation(({ input }) =>
      jointOriginSnap({
        cursor: input.cursor,
        candidates: input.candidates as JointOriginSnapCandidate[],
        snapTolerance: input.snapTolerance,
        enabledKinds: input.enabledKinds,
        planarityTolerance: input.planarityTolerance,
      }),
    ),
});
