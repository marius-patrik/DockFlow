import {
  applyUvEditOperator,
  applyUvMapOperator,
  applyUvSeamOperator,
  generatedCoordinates,
  unwrapMesh,
  uvLayoutSvg,
  uvStatistics,
  uvTestGridSvg,
} from '@dockflow/plugin-3d/functions/uv-unwrap';
import { z } from 'zod';
import { objectRef } from './blender-sculpt';
import {
  uvEditOperatorInput,
  uvEditOptionsInput,
  uvMapOperatorInput,
  uvSeamOperatorInput,
  uvUnwrapMethodInput,
  uvUnwrapOptionsInput,
} from './blender-uv-input';
import { editableMesh } from './editable-mesh';
import { loadObject } from './load-object';
import { mutateMesh } from './mutate-mesh';
import { protectedProcedure } from './procedure';

/** UV procedures (slice 20), spread into the blender router so they
 * auto-project as MCP tools. Unwrapping/editing runs server-side on
 * the editable mesh, exactly like sculpt and paint. */

export const uvProcedures = {
  uvUnwrap: protectedProcedure
    .input(
      objectRef.extend({
        method: uvUnwrapMethodInput,
        ...uvUnwrapOptionsInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { method, sceneId, objectId, ...options } = input;
      return mutateMesh(ctx.session.user.id, sceneId, objectId, (mesh) =>
        unwrapMesh(mesh, method, options),
      );
    }),
  uvMap: protectedProcedure
    .input(
      objectRef.extend({
        operator: uvMapOperatorInput,
        name: z.string().trim().min(1).max(100).optional(),
        index: z.number().int().min(0).max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applyUvMapOperator(mesh, input.operator, { name: input.name, index: input.index }),
      ),
    ),
  uvSeams: protectedProcedure
    .input(
      objectRef.extend({
        operator: uvSeamOperatorInput,
        edges: z
          .array(z.tuple([z.number().int().min(0), z.number().int().min(0)]))
          .max(200000)
          .optional(),
        angleLimitDeg: z.number().finite().min(0).max(180).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applyUvSeamOperator(mesh, input.operator, {
          edges: input.edges,
          angleLimitDeg: input.angleLimitDeg,
        }),
      ),
    ),
  uvOperator: protectedProcedure
    .input(
      objectRef.extend({
        operator: uvEditOperatorInput,
        ...uvEditOptionsInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { operator, sceneId, objectId, ...options } = input;
      return mutateMesh(ctx.session.user.id, sceneId, objectId, (mesh) =>
        applyUvEditOperator(mesh, operator, options),
      );
    }),
  uvStatistics: protectedProcedure.input(objectRef).query(async ({ ctx, input }) => {
    const { object } = await loadObject(ctx.session.user.id, input.sceneId, input.objectId);
    const mesh = editableMesh(object);
    return { ...uvStatistics(mesh), generated: generatedCoordinates(mesh) };
  }),
  uvLayout: protectedProcedure
    .input(
      objectRef.extend({
        kind: z.enum(['layout', 'testGrid', 'colorGrid']).default('layout'),
        size: z.number().int().min(64).max(4096).default(1024),
        cells: z.number().int().min(2).max(64).default(8),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { object } = await loadObject(ctx.session.user.id, input.sceneId, input.objectId);
      const mesh = editableMesh(object);
      const svg =
        input.kind === 'layout'
          ? uvLayoutSvg(mesh, input.size)
          : uvTestGridSvg(input.size, input.cells, input.kind === 'colorGrid');
      return { kind: input.kind, size: input.size, svg };
    }),
};
