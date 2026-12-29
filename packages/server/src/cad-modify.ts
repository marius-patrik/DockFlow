import {
  modifyCatalogue,
  resolveAlign,
  resolveCombine,
  resolveDraft,
  resolveMove,
} from '@dockflow/client/lib/cad/modify';
import { z } from 'zod';
import { num } from './cad-input';
import { protectedProcedure, t } from './procedure';

/**
 * Draft / combine / move / align procedures (Fusion parity §4,
 * slice 31; contract .agents/notes/plans/cad-draft-combine.md): catalogue
 * and feature resolution. Auto-MCP (dockflow_cad_modify_*).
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
});
