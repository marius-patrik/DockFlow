import {
  applyGeometryNodeOperator,
  evaluateGeometryGroup,
  GEOMETRY_NODE_CATALOGUE,
  geometryNodeGroupUsers,
  normalizeGeometryNodeGroups,
} from '@dockflow/plugin-3d/functions/geometry-nodes';
import { primitiveMesh } from '@dockflow/plugin-3d/functions/primitive-mesh';
import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Geometry Nodes procedures (slice 27), spread into the blender
 * router so they auto-project as MCP tools. */

const sceneRef = z.object({ sceneId: z.number().int() });
const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const socketValue = z.union([z.number().finite(), vec3, z.boolean(), z.string().max(500)]);
const socketType = z.enum([
  'geometry',
  'float',
  'int',
  'bool',
  'vector',
  'color',
  'string',
  'material',
  'object',
]);

export const geometryNodeGroupInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  fakeUser: z.boolean(),
  interface: z.object({
    inputs: z
      .array(
        z.object({
          name: z.string().min(1).max(100),
          type: socketType,
          default: socketValue.optional(),
          tooltip: z.string().max(500).optional(),
        }),
      )
      .max(64),
    outputs: z
      .array(
        z.object({
          name: z.string().min(1).max(100),
          type: socketType,
          default: socketValue.optional(),
          tooltip: z.string().max(500).optional(),
        }),
      )
      .max(64),
  }),
  nodes: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        type: z.string().min(1).max(100),
        name: z.string().max(200),
        x: z.number().finite(),
        y: z.number().finite(),
        muted: z.boolean().optional(),
        inputs: z.record(z.string().max(100), socketValue),
        props: z.record(
          z.string().max(100),
          z.union([z.string().max(500), z.number().finite(), z.boolean()]),
        ),
      }),
    )
    .max(1024),
  links: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        fromNode: z.string().max(100),
        fromSocket: z.string().max(100),
        toNode: z.string().max(100),
        toSocket: z.string().max(100),
      }),
    )
    .max(4096),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeGeometryNodeGroups(document);
  return document;
}

function summary(document: BlenderSceneDocument) {
  return {
    groups: (document.geometryNodeGroups ?? []).map((group) => ({
      ...group,
      users: geometryNodeGroupUsers(document, group.id),
    })),
    catalogue: GEOMETRY_NODE_CATALOGUE,
  };
}

function badRequest(error: unknown): TRPCError {
  return new TRPCError({
    code: 'BAD_REQUEST',
    message: error instanceof Error ? error.message : 'Geometry node operator failed',
  });
}

export const geometryNodeProcedures = {
  geometryNodeGroups: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return summary(document);
  }),
  geometryNodeEvaluate: protectedProcedure
    .input(
      sceneRef.extend({
        groupId: z.string().max(100).optional(),
        objectId: z.string().max(100).optional(),
        inputs: z.record(z.string().max(100), socketValue).optional(),
        frame: z.number().finite().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      const group =
        document.geometryNodeGroups?.find((g) => g.id === input.groupId) ??
        document.geometryNodeGroups?.[0];
      if (!group) throw badRequest(new Error('Geometry node group not found'));
      const object =
        document.objects.find((o) => o.id === input.objectId) ??
        document.objects.find((o) =>
          o.modifiers?.some((m) => m.type === 'geometryNodes' && m.groupId === group.id),
        ) ??
        document.objects[0] ??
        null;
      const modifier = object?.modifiers?.find(
        (m) => m.type === 'geometryNodes' && m.groupId === group.id,
      );
      const baseMesh =
        object?.mesh ??
        (object?.primitive ? primitiveMesh(object.primitive) : { vertices: [], faces: [] });
      const evaluation = evaluateGeometryGroup(document, group, baseMesh, {
        object,
        inputs: input.inputs ?? (modifier?.type === 'geometryNodes' ? modifier.inputs : {}),
        ...(input.frame !== undefined ? { frame: input.frame } : {}),
      });
      return {
        groupId: group.id,
        objectId: object?.id ?? null,
        vertices: evaluation.mesh.vertices.length,
        faces: evaluation.mesh.faces.length,
        instances: evaluation.geometry.instances.length,
        warnings: evaluation.warnings,
        nodeCounts: evaluation.nodeCounts,
        spreadsheet: evaluation.spreadsheet,
        mesh: evaluation.mesh,
      };
    }),
  geometryNodeOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum([
          'create',
          'duplicate',
          'rename',
          'delete',
          'toggleFakeUser',
          'purgeUnused',
          'addNode',
          'removeNode',
          'duplicateNode',
          'toggleMute',
          'link',
          'unlink',
          'setInput',
          'setProp',
          'moveNode',
          'autoLayout',
          'addInterfaceSocket',
          'removeInterfaceSocket',
          'renameInterfaceSocket',
        ]),
        groupId: z.string().max(100).optional(),
        name: z.string().max(200).optional(),
        nodeId: z.string().max(100).optional(),
        nodeType: z.string().max(100).optional(),
        x: z.number().finite().optional(),
        y: z.number().finite().optional(),
        socket: z.string().max(100).optional(),
        value: socketValue.optional(),
        prop: z.string().max(100).optional(),
        propValue: z.union([z.string().max(500), z.number().finite(), z.boolean()]).optional(),
        link: z
          .object({
            fromNode: z.string().max(100),
            fromSocket: z.string().max(100),
            toNode: z.string().max(100),
            toSocket: z.string().max(100),
          })
          .optional(),
        linkId: z.string().max(100).optional(),
        socketType: socketType.optional(),
        direction: z.enum(['inputs', 'outputs']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyGeometryNodeOperator>;
      try {
        result = applyGeometryNodeOperator(document, input.operator, {
          ...(input.groupId ? { groupId: input.groupId } : {}),
          ...(input.name ? { name: input.name } : {}),
          ...(input.nodeId ? { nodeId: input.nodeId } : {}),
          ...(input.nodeType ? { nodeType: input.nodeType } : {}),
          ...(input.x !== undefined ? { x: input.x } : {}),
          ...(input.y !== undefined ? { y: input.y } : {}),
          ...(input.socket ? { socket: input.socket } : {}),
          ...(input.value !== undefined ? { value: input.value } : {}),
          ...(input.prop ? { prop: input.prop } : {}),
          ...(input.propValue !== undefined ? { propValue: input.propValue } : {}),
          ...(input.link ? { link: input.link } : {}),
          ...(input.linkId ? { linkId: input.linkId } : {}),
          ...(input.socketType ? { socketType: input.socketType } : {}),
          ...(input.direction ? { direction: input.direction } : {}),
        });
      } catch (error) {
        throw badRequest(error);
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { scene, group: result.group, ...summary(document) };
    }),
};
