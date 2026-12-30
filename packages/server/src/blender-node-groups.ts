import {
  applyNodeGroupOperator,
  exportNodeGroup,
  nodeGroupUsers,
  normalizeNodeGroups,
} from '@dockflow/client/lib/blender/node-groups';
import { normalizeMaterials } from '@dockflow/client/lib/blender/normalize-materials';
import type { BlenderSceneDocument, Vec3 } from '@dockflow/client/lib/blender/scene-types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Shader node group procedures (slice 25), spread into the
 * blender router so they auto-project as MCP tools. */

const sceneRef = z.object({ sceneId: z.number().int() });
const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeMaterials(document);
  return document;
}

function groupSummary(document: BlenderSceneDocument) {
  const users = nodeGroupUsers(document);
  return (document.nodeGroups ?? []).map((group) => ({
    ...group,
    users: users.get(group.id) ?? 0,
  }));
}

export const nodeGroupProcedures = {
  nodeGroups: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return { groups: groupSummary(document) };
  }),
  nodeGroupExport: protectedProcedure
    .input(sceneRef.extend({ groupId: z.string().min(1).max(100) }))
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      try {
        return { asset: exportNodeGroup(document, input.groupId) };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Node group export failed',
        });
      }
    }),
  nodeGroupOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum([
          'createFromSelection',
          'createEmpty',
          'addInstance',
          'ungroup',
          'duplicate',
          'makeSingleUser',
          'rename',
          'delete',
          'purgeUnused',
          'toggleFakeUser',
          'makeLocal',
          'interface',
          'treeOperator',
          'import',
        ]),
        groupId: z.string().max(100).optional(),
        materialId: z.string().max(100).optional(),
        nodeId: z.string().max(100).optional(),
        nodeIds: z.array(z.string().max(100)).max(512).optional(),
        name: z.string().max(200).optional(),
        x: z.number().finite().optional(),
        y: z.number().finite().optional(),
        side: z.enum(['inputs', 'outputs']).optional(),
        action: z.enum(['add', 'remove', 'rename', 'move', 'update']).optional(),
        socket: z.string().max(100).optional(),
        socketType: z.enum(['shader', 'color', 'float', 'vector']).optional(),
        newName: z.string().max(100).optional(),
        direction: z.union([z.literal(-1), z.literal(1)]).optional(),
        defaultValue: z.union([z.number().finite(), vec3]).optional(),
        tooltip: z.string().max(500).optional(),
        panel: z.string().max(100).optional(),
        min: z.number().finite().optional(),
        max: z.number().finite().optional(),
        treeOperator: z
          .enum([
            'add',
            'remove',
            'duplicate',
            'toggleMute',
            'link',
            'unlink',
            'setInput',
            'setProp',
            'setStops',
            'move',
            'rename',
            'autoLayout',
            'reset',
          ])
          .optional(),
        treeOptions: z
          .object({
            nodeId: z.string().max(100).optional(),
            nodeType: z.string().max(100).optional(),
            groupId: z.string().max(100).optional(),
            x: z.number().finite().optional(),
            y: z.number().finite().optional(),
            name: z.string().max(100).optional(),
            socket: z.string().max(100).optional(),
            value: z.union([z.number().finite(), vec3]).optional(),
            prop: z.string().max(100).optional(),
            propValue: z.union([z.string().max(500), z.number().finite(), z.boolean()]).optional(),
            stops: z
              .array(z.object({ position: z.number().min(0).max(1), color: vec3 }))
              .min(2)
              .max(32)
              .optional(),
            link: z
              .object({
                fromNode: z.string().max(100),
                fromSocket: z.string().max(100),
                toNode: z.string().max(100),
                toSocket: z.string().max(100),
              })
              .optional(),
            linkId: z.string().max(100).optional(),
          })
          .optional(),
        asset: z.unknown().optional(),
        importMode: z.enum(['append', 'link']).optional(),
        source: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyNodeGroupOperator>;
      try {
        result = applyNodeGroupOperator(document, input.operator, {
          ...(input.groupId ? { groupId: input.groupId } : {}),
          ...(input.materialId ? { materialId: input.materialId } : {}),
          ...(input.nodeId ? { nodeId: input.nodeId } : {}),
          ...(input.nodeIds ? { nodeIds: input.nodeIds } : {}),
          ...(input.name ? { name: input.name } : {}),
          ...(input.x !== undefined ? { x: input.x } : {}),
          ...(input.y !== undefined ? { y: input.y } : {}),
          ...(input.side ? { side: input.side } : {}),
          ...(input.action ? { action: input.action } : {}),
          ...(input.socket ? { socket: input.socket } : {}),
          ...(input.socketType ? { socketType: input.socketType } : {}),
          ...(input.newName ? { newName: input.newName } : {}),
          ...(input.direction ? { direction: input.direction } : {}),
          ...(input.defaultValue !== undefined
            ? { defaultValue: input.defaultValue as number | Vec3 }
            : {}),
          ...(input.tooltip !== undefined ? { tooltip: input.tooltip } : {}),
          ...(input.panel !== undefined ? { panel: input.panel } : {}),
          ...(input.min !== undefined ? { min: input.min } : {}),
          ...(input.max !== undefined ? { max: input.max } : {}),
          ...(input.treeOperator ? { treeOperator: input.treeOperator } : {}),
          ...(input.treeOptions
            ? {
                treeOptions: {
                  ...input.treeOptions,
                  ...(input.treeOptions.value !== undefined
                    ? { value: input.treeOptions.value as number | Vec3 }
                    : {}),
                  ...(input.treeOptions.stops
                    ? {
                        stops: input.treeOptions.stops as Array<{
                          position: number;
                          color: Vec3;
                        }>,
                      }
                    : {}),
                },
              }
            : {}),
          ...(input.asset !== undefined ? { asset: input.asset } : {}),
          ...(input.importMode ? { importMode: input.importMode } : {}),
          ...(input.source ? { source: input.source } : {}),
        });
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Node group operator failed',
        });
      }
      normalizeNodeGroups(document);
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        group: result.group ?? null,
        groups: groupSummary(document),
      };
    }),
};
