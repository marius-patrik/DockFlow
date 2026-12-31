import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';
import {
  normalizeScripting,
  SCRIPTING_CATALOGUE,
  scriptingReadout,
} from '@dockflow/plugin-3d/functions/scripting';
import { applyScriptingOperator } from '@dockflow/plugin-3d/functions/scripting-operators';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Scripting procedures (slice 36), spread into the blender router
 * so they auto-project as MCP tools. Scripts execute server-side in
 * the sandboxed interpreter; the client only edits text. */

const sceneRef = z.object({ sceneId: z.number().int() });
const id = z.string().max(100);

export const scriptingInput = z.object({
  texts: z.array(z.unknown()).max(256),
  activeTextId: z.string().max(100),
  frameCurrent: z.number().finite(),
  registered: z.array(z.unknown()).max(512),
  handlers: z.array(z.unknown()).max(256),
  timers: z.array(z.unknown()).max(256),
  keymaps: z.array(z.unknown()).max(128),
  addons: z.array(z.unknown()).max(512),
  repositories: z.array(z.unknown()).max(32),
  driverFunctions: z.array(z.unknown()).max(256),
  customProperties: z.record(z.string().max(100), z.unknown()),
  consoleHistory: z.array(z.string().max(2000)).max(200),
  consoleVars: z.record(z.string().max(100), z.unknown()),
  trust: z.record(z.string().max(64), z.unknown()),
  limits: z.record(z.string().max(64), z.unknown()),
  infoLog: z.array(z.unknown()).max(500),
  jobs: z.array(z.unknown()).max(100),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeScripting(document);
  return document;
}

export const scriptingProcedures = {
  scripting: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return { scripting: document.scripting, catalogue: SCRIPTING_CATALOGUE };
  }),
  scriptingEvaluate: protectedProcedure
    .input(sceneRef.extend({ query: z.string().max(200).optional() }))
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      return { evaluation: scriptingReadout(document, input.query ?? '') };
    }),
  scriptingOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum(SCRIPTING_CATALOGUE.operators),
        textId: id.optional(),
        name: z.string().max(200).optional(),
        source: z.string().max(200000).optional(),
        template: z.string().max(50).optional(),
        find: z.string().max(1000).optional(),
        replace: z.string().max(1000).optional(),
        addonId: id.optional(),
        manifest: z.string().max(20000).optional(),
        event: z.string().max(50).optional(),
        nodeOp: z.string().max(50).optional(),
        nodeId: id.optional(),
        expression: z.string().max(2000).optional(),
        value: z.number().finite().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyScriptingOperator>;
      try {
        const { sceneId: _sceneId, ...options } = input;
        result = applyScriptingOperator(document, options);
      } catch (error) {
        // Persist the info log even when a script fails.
        await saveDocument(ctx.session.user.id, input.sceneId, document).catch(() => null);
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Scripting operator failed',
        });
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        output: result.output,
        evaluation: scriptingReadout(document),
        scripting: document.scripting,
        catalogue: SCRIPTING_CATALOGUE,
      };
    }),
};
