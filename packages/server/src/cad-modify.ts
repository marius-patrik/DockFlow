import { modifyCatalogue } from '@dockflow/client/lib/cad/modify-catalogue';
import { resolveAlign } from '@dockflow/client/lib/cad/resolve-align';
import { resolveCombine } from '@dockflow/client/lib/cad/resolve-combine';
import { resolveDraft } from '@dockflow/client/lib/cad/resolve-draft';
import { resolveMove } from '@dockflow/client/lib/cad/resolve-move';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Draft / combine / move / align procedures (Fusion parity §4,
 * slice 31; contract .agents/notes/plans/cad-draft-combine.md): catalogue
 * and feature resolution, plus press-pull direct-edit resolution
 * (face offset / fillet radius / hole diameter). Auto-MCP
 * (dockflow_cad_modify_*).
 */

const vec3 = z.tuple([num, num, num]);
const axis = z.enum(['x', 'y', 'z']);
const bbox = z.object({ min: vec3, max: vec3 });

export const cadModifyRouter = t.router({
  catalogue: protectedProcedure.query(() => modifyCatalogue()),
  resolveDraft: protectedProcedure
    .input(
      z.object({
        angle: num,
        pullAxis: axis.optional(),
        flip: z.boolean().optional(),
        partingOffset: num.optional(),
        split: z.boolean().optional(),
        angle2: num.optional(),
        bbox: bbox.optional(),
      }),
    )
    .query(({ input }) => resolveDraft(input, input.bbox)),
  resolveMove: protectedProcedure
    .input(
      z.object({
        translation: vec3.optional(),
        fromPoint: vec3.optional(),
        toPoint: vec3.optional(),
        rotationAxis: axis.optional(),
        rotationAngle: num.optional(),
        rotationPoint: vec3.optional(),
        copy: z.boolean().optional(),
      }),
    )
    .query(({ input }) => resolveMove(input)),
  resolveAlign: protectedProcedure
    .input(
      z.object({
        axis,
        face: z.enum(['min', 'max', 'centre']),
        target: num,
        bbox: bbox.optional(),
      }),
    )
    .query(({ input }) => resolveAlign(input, input.bbox)),
  resolveCombine: protectedProcedure
    .input(
      z.object({
        operation: z.enum(['join', 'cut', 'intersect']),
        toolShape: z.enum(['box', 'cylinder', 'sphere', 'cone', 'torus']),
        toolSize: vec3,
        toolOrigin: vec3,
        keepTool: z.boolean().optional(),
      }),
    )
    .query(({ input }) => resolveCombine(input)),

  pressPullCatalogue: protectedProcedure.query(() => pressPullCatalogue()),
  pressPull: protectedProcedure
    .input(
      z.object({
        target: z.enum(['face', 'fillet', 'hole']),
        current: num,
        drag: num.optional(),
        value: num.optional(),
        face: z.enum(['top', 'bottom']).optional(),
        thickness: num.optional(),
        adjacentWidths: z.array(num).max(64).optional(),
        minEdgeDistance: num.optional(),
        counterboreDiameter: num.optional(),
        fit: z.enum(['none', 'clearance', 'tapped', 'threaded']).optional(),
        snap: num.optional(),
      }),
    )
    .query(({ input }) => resolvePressPull(input)),
});
