import { INPUT_CATALOGUE, inputReadout, normalizeInput } from '@dockflow/plugin-3d/functions/input';
import { applyInputOperator } from '@dockflow/plugin-3d/functions/input-operators';
import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Input procedures (slice 38), spread into the blender router so
 * they auto-project as MCP tools. Keymap/preference edits are
 * applied server-side; the client only renders state. */

const sceneRef = z.object({ sceneId: z.number().int() });
const id = z.string().max(100);

export const inputInput = z.object({
  preset: z.string().max(40),
  bindings: z.array(z.unknown()).max(512),
  modalKeymaps: z.array(z.unknown()).max(64),
  preferences: z.unknown(),
  palette: z.array(z.string().max(20)).max(64),
  gammaAwareDisplay: z.boolean(),
  eyedropperSample: z.string().max(20),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeInput(document);
  return document;
}

export const inputProcedures = {
  input: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return { input: document.input, catalogue: INPUT_CATALOGUE };
  }),
  inputEvaluate: protectedProcedure
    .input(
      sceneRef.extend({
        query: z.string().max(200).optional(),
        chord: z.string().max(50).optional(),
        context: z.string().max(50).optional(),
        expression: z.string().max(200).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      return {
        evaluation: inputReadout(document, {
          query: input.query,
          chord: input.chord,
          context: input.context,
          expression: input.expression,
        }),
      };
    }),
  inputOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum(INPUT_CATALOGUE.operators),
        bindingId: id.optional(),
        operatorId: id.optional(),
        label: z.string().max(200).optional(),
        context: z.string().max(50).optional(),
        chord: z.string().max(50).optional(),
        preset: z.string().max(40).optional(),
        key: z.string().max(100).optional(),
        value: z.union([z.string().max(200), z.number().finite(), z.boolean()]).optional(),
        source: z.string().max(2_000_000).optional(),
        color: z.string().max(20).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyInputOperator>;
      try {
        const { sceneId: _sceneId, ...options } = input;
        result = applyInputOperator(document, options);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Input operator failed',
        });
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        output: result.output,
        evaluation: inputReadout(document),
        input: document.input,
        catalogue: INPUT_CATALOGUE,
      };
    }),
};
