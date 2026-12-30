import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';
import {
  normalizeWorkspaces,
  WORKSPACES_CATALOGUE,
  workspacesReadout,
} from '@dockflow/plugin-3d/functions/workspaces';
import { applyWorkspacesOperator } from '@dockflow/plugin-3d/functions/workspaces-operators';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Workspaces procedures (slice 37), spread into the blender router
 * so they auto-project as MCP tools. Layout/preference edits are
 * applied server-side; the client only renders state. */

const sceneRef = z.object({ sceneId: z.number().int() });
const id = z.string().max(100);

export const workspacesInput = z.object({
  workspaces: z.array(z.unknown()).max(64),
  activeWorkspaceId: z.string().max(100),
  preferences: z.unknown(),
  theme: z.unknown(),
  studioLights: z.array(z.unknown()).max(128),
  quickFavourites: z.record(z.string().max(40), z.array(z.string().max(100)).max(64)),
  favouritesMode: z.string().max(40),
  status: z.record(z.string().max(64), z.unknown()),
  history: z.record(z.string().max(64), z.unknown()),
  panels: z.array(z.unknown()).max(64),
  revision: z.number().int().min(0),
  layoutVersion: z.number().int().min(0),
  lastSavedAt: z.number().finite(),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeWorkspaces(document);
  return document;
}

export const workspacesProcedures = {
  workspaces: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return { workspaces: document.workspaces, catalogue: WORKSPACES_CATALOGUE };
  }),
  workspacesEvaluate: protectedProcedure
    .input(
      sceneRef.extend({
        query: z.string().max(200).optional(),
        activeObjectId: id.optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      return {
        evaluation: workspacesReadout(document, input.query ?? '', input.activeObjectId ?? ''),
      };
    }),
  workspacesOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum(WORKSPACES_CATALOGUE.operators),
        workspaceId: id.optional(),
        areaId: id.optional(),
        otherAreaId: id.optional(),
        name: z.string().max(200).optional(),
        editorType: z.string().max(50).optional(),
        region: z.string().max(50).optional(),
        direction: z.string().max(50).optional(),
        tab: z.string().max(50).optional(),
        key: z.string().max(200).optional(),
        value: z.union([z.string().max(500), z.number().finite(), z.boolean()]).optional(),
        source: z.string().max(2_000_000).optional(),
        format: z.string().max(20).optional(),
        mode: z.string().max(50).optional(),
        pie: z.string().max(50).optional(),
        item: z.string().max(100).optional(),
        panelId: id.optional(),
        query: z.string().max(200).optional(),
        index: z.number().int().min(0).max(1000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyWorkspacesOperator>;
      try {
        const { sceneId: _sceneId, ...options } = input;
        result = applyWorkspacesOperator(document, options);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Workspaces operator failed',
        });
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        output: result.output,
        evaluation: workspacesReadout(document),
        workspaces: document.workspaces,
        catalogue: WORKSPACES_CATALOGUE,
      };
    }),
};
