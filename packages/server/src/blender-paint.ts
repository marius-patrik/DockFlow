import {
  applyPaintOperator,
  applyPaintStroke,
  applyVertexGroupOperator,
  type PaintBrush,
  type PaintOperator,
  paintStatistics,
  samplePaint,
  type VertexGroupOperator,
} from '@dockflow/plugin-3d/functions/paint';
import type { SculptDab } from '@dockflow/plugin-3d/functions/sculpt';
import { z } from 'zod';
import {
  paintBrushInput,
  paintOperatorInput,
  vertexGroupOperatorInput,
} from './blender-paint-input';
import { objectRef } from './blender-sculpt';
import { sculptDabInput } from './blender-sculpt-input';
import { editableMesh } from './editable-mesh';
import { loadObject } from './load-object';
import { mutateMesh } from './mutate-mesh';
import { protectedProcedure } from './procedure';

/** Paint procedures (slice 17), spread into the blender router so
 * they auto-project as MCP tools. Vertex/weight paint strokes and
 * operators run server-side on the editable mesh, exactly like
 * sculpt. */

const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

export const paintProcedures = {
  paintStroke: protectedProcedure
    .input(
      objectRef.extend({
        brush: paintBrushInput,
        points: z.array(sculptDabInput).min(1).max(4000),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applyPaintStroke(mesh, input.brush as PaintBrush, input.points as SculptDab[]),
      ),
    ),
  paintOperator: protectedProcedure
    .input(
      objectRef.extend({
        operator: paintOperatorInput,
        group: z.string().min(1).max(100).optional(),
        color: vec3.optional(),
        iterations: z.number().int().min(1).max(50).optional(),
        threshold: z.number().finite().min(0).max(1).optional(),
        limit: z.number().int().min(1).max(32).optional(),
        weight: z.number().finite().min(0).max(1).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applyPaintOperator(mesh, input.operator as PaintOperator, {
          group: input.group,
          color: input.color,
          iterations: input.iterations,
          threshold: input.threshold,
          limit: input.limit,
          weight: input.weight,
        }),
      ),
    ),
  vertexGroup: protectedProcedure
    .input(
      objectRef.extend({
        operator: vertexGroupOperatorInput,
        name: z.string().min(1).max(100).optional(),
        newName: z.string().min(1).max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applyVertexGroupOperator(mesh, input.operator as VertexGroupOperator, {
          name: input.name,
          newName: input.newName,
        }),
      ),
    ),
  paintSample: protectedProcedure
    .input(objectRef.extend({ point: vec3 }))
    .query(async ({ ctx, input }) => {
      const { object } = await loadObject(ctx.session.user.id, input.sceneId, input.objectId);
      return samplePaint(editableMesh(object), input.point);
    }),
  paintStatistics: protectedProcedure.input(objectRef).query(async ({ ctx, input }) => {
    const { object } = await loadObject(ctx.session.user.id, input.sceneId, input.objectId);
    return paintStatistics(editableMesh(object));
  }),
};
