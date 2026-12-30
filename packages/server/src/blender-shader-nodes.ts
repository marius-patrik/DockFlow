import { applyShaderNodeOperator } from '@dockflow/client/lib/blender/apply-shader-node-operator';
import { defaultShaderTree } from '@dockflow/client/lib/blender/default-shader-tree';
import { evaluateShaderTree } from '@dockflow/client/lib/blender/evaluate-shader-tree';
import { normalizeMaterials } from '@dockflow/client/lib/blender/normalize-materials';
import { normalizeShaderTree } from '@dockflow/client/lib/blender/normalize-shader-tree';
import type {
  BlenderSceneDocument,
  BlenderShaderNodeTree,
  Vec3,
} from '@dockflow/client/lib/blender/scene-types';
import { searchShaderNodes } from '@dockflow/client/lib/blender/search-shader-nodes';
import { SHADER_NODE_CATALOGUE } from '@dockflow/client/lib/blender/shader-nodes';
import { shaderPreviewSvg } from '@dockflow/client/lib/blender/shader-preview-svg';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Shader node procedures (slice 22), spread into the blender
 * router so they auto-project as MCP tools. Graph edits and
 * evaluation run server-side on the scene document. */

const sceneRef = z.object({ sceneId: z.number().int() });
const materialRef = sceneRef.extend({ materialId: z.string().min(1).max(100) });
const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const sampleInput = z
  .object({
    uv: z.tuple([z.number().finite(), z.number().finite()]).optional(),
    position: vec3.optional(),
    normal: vec3.optional(),
    view: vec3.optional(),
    vertexColor: vec3.optional(),
    objectColor: vec3.optional(),
    attributes: z.record(z.string().max(100), vec3).optional(),
    time: z.number().finite().optional(),
  })
  .optional();

async function loadMaterial(userId: string, sceneId: number, materialId: string) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeMaterials(document);
  const material = (document.materials ?? []).find((m) => m.id === materialId);
  if (!material) throw new TRPCError({ code: 'NOT_FOUND', message: 'Material not found' });
  if (material.nodeTree)
    material.nodeTree = normalizeShaderTree(material.nodeTree, document.nodeGroups ?? []);
  return { document, material };
}

export const shaderNodeProcedures = {
  shaderNodeCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).default('') }))
    .query(({ input }) => ({
      nodes: searchShaderNodes(input.query),
      total: SHADER_NODE_CATALOGUE.length,
    })),
  materialNodeTree: protectedProcedure.input(materialRef).query(async ({ ctx, input }) => {
    const { document, material } = await loadMaterial(
      ctx.session.user.id,
      input.sceneId,
      input.materialId,
    );
    return {
      material,
      tree: material.nodeTree ?? defaultShaderTree(material),
      persisted: Boolean(material.nodeTree),
      evaluation: evaluateShaderTree(
        material,
        {},
        document.images ?? [],
        document.nodeGroups ?? [],
      ),
    };
  }),
  materialNodeOperator: protectedProcedure
    .input(
      materialRef.extend({
        operator: z.enum([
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
        ]),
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
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, material } = await loadMaterial(
        ctx.session.user.id,
        input.sceneId,
        input.materialId,
      );
      let tree: BlenderShaderNodeTree;
      try {
        tree = applyShaderNodeOperator(
          material,
          input.operator,
          {
            ...(input.nodeId ? { nodeId: input.nodeId } : {}),
            ...(input.nodeType ? { nodeType: input.nodeType } : {}),
            ...(input.x !== undefined ? { x: input.x } : {}),
            ...(input.y !== undefined ? { y: input.y } : {}),
            ...(input.name ? { name: input.name } : {}),
            ...(input.socket ? { socket: input.socket } : {}),
            ...(input.value !== undefined ? { value: input.value as number | Vec3 } : {}),
            ...(input.prop ? { prop: input.prop } : {}),
            ...(input.propValue !== undefined ? { propValue: input.propValue } : {}),
            ...(input.stops
              ? { stops: input.stops as Array<{ position: number; color: Vec3 }> }
              : {}),
            ...(input.link ? { link: input.link } : {}),
            ...(input.linkId ? { linkId: input.linkId } : {}),
            ...(input.groupId ? { groupId: input.groupId } : {}),
          },
          document.nodeGroups ?? [],
        );
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Shader node operator failed',
        });
      }
      material.useNodes = true;
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        material,
        tree,
        evaluation: evaluateShaderTree(
          material,
          {},
          document.images ?? [],
          document.nodeGroups ?? [],
        ),
      };
    }),
  materialNodeEvaluate: protectedProcedure
    .input(materialRef.extend({ sample: sampleInput }))
    .query(async ({ ctx, input }) => {
      const { document, material } = await loadMaterial(
        ctx.session.user.id,
        input.sceneId,
        input.materialId,
      );
      return {
        evaluation: evaluateShaderTree(
          material,
          input.sample ?? {},
          document.images ?? [],
          document.nodeGroups ?? [],
        ),
      };
    }),
  materialNodePreview: protectedProcedure
    .input(materialRef.extend({ size: z.number().int().min(32).max(1024).default(160) }))
    .query(async ({ ctx, input }) => {
      const { document, material } = await loadMaterial(
        ctx.session.user.id,
        input.sceneId,
        input.materialId,
      );
      return {
        svg: shaderPreviewSvg(
          material,
          input.size,
          16,
          document.images ?? [],
          document.nodeGroups ?? [],
        ),
        evaluation: evaluateShaderTree(
          material,
          {},
          document.images ?? [],
          document.nodeGroups ?? [],
        ),
      };
    }),
};
