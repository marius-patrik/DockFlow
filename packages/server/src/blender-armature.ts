import {
  ARMATURE_CATALOGUE,
  applyArmatureOperator,
  deformVertices,
  evaluateArmature,
  motionPaths,
  normalizeArmatures,
} from '@dockflow/plugin-3d/functions/armature';
import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Armature procedures (slice 30), spread into the blender router
 * so they auto-project as MCP tools. */

const sceneRef = z.object({ sceneId: z.number().int() });
const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const num = z.number().finite();
const poseInput = z.object({ location: vec3, rotation: vec3, scale: vec3 });

export const boneConstraintInput = z.object({
  id: z.string().min(1).max(100),
  type: z.enum([
    'ik',
    'splineIk',
    'stretchTo',
    'copyLocation',
    'copyRotation',
    'copyScale',
    'copyTransforms',
    'action',
    'limitLocation',
    'limitRotation',
    'dampedTrack',
    'trackTo',
  ]),
  targetObjectId: z.string().max(100).optional(),
  targetBone: z.string().max(200).optional(),
  influence: num,
  chainCount: num,
  iterations: num,
});

export const boneInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
  parentId: z.string().max(100).optional(),
  head: vec3,
  tail: vec3,
  roll: num,
  envelopeDistance: num,
  envelopeHeadRadius: num,
  envelopeTailRadius: num,
  bboneSegments: num,
  bboneEasing: num,
  inheritScale: z.boolean(),
  inheritRotation: z.boolean(),
  localLocation: z.boolean(),
  connected: z.boolean(),
  deform: z.boolean(),
  collections: z.array(z.string().max(100)).max(256),
  customShapeObjectId: z.string().max(100).optional(),
  customShapeScale: num,
  customShapeWireframe: z.boolean(),
  pose: poseInput,
  constraints: z.array(boneConstraintInput).max(256),
});

export const armatureInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
  objectId: z.string().max(100).optional(),
  displayType: z.enum(['octahedral', 'stick', 'bBone', 'envelope', 'wire']),
  showNames: z.boolean(),
  showAxes: z.boolean(),
  inFront: z.boolean(),
  fadeUnselected: z.boolean(),
  posePosition: z.enum(['pose', 'rest']),
  bones: z.array(boneInput).max(4096),
  collections: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        name: z.string().max(200),
        solo: z.boolean(),
        hidden: z.boolean(),
        color: z.string().max(32),
      }),
    )
    .max(256),
  poseLibrary: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        name: z.string().max(200),
        transforms: z.record(z.string(), poseInput),
      }),
    )
    .max(512),
  skinBindings: z
    .array(
      z.object({
        objectId: z.string().min(1).max(100),
        mode: z.enum(['automatic', 'envelope', 'empty']),
      }),
    )
    .max(512),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeArmatures(document);
  return document;
}

export const armatureProcedures = {
  armatures: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return { armatures: document.armatures ?? [], catalogue: ARMATURE_CATALOGUE };
  }),
  armatureEvaluate: protectedProcedure
    .input(
      sceneRef.extend({
        armatureId: z.string().max(100).optional(),
        objectId: z.string().max(100).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      const armature =
        document.armatures?.find((entry) => entry.id === input.armatureId) ??
        document.armatures?.[0];
      if (!armature) throw new TRPCError({ code: 'NOT_FOUND', message: 'No armature' });
      const binding =
        armature.skinBindings.find((entry) => entry.objectId === input.objectId) ??
        armature.skinBindings[0];
      const object = binding
        ? document.objects.find((entry) => entry.id === binding.objectId)
        : undefined;
      const weights: Record<string, number[]> = {};
      for (const group of object?.mesh?.paint?.vertexGroups ?? []) {
        weights[group.name] = group.weights;
      }
      return {
        evaluation: evaluateArmature(armature),
        motionPaths: motionPaths(armature),
        deformedVertices:
          object?.mesh && binding ? deformVertices(armature, object.mesh.vertices, weights) : null,
        boundObjectId: binding?.objectId ?? null,
      };
    }),
  armatureOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum([
          'addArmature',
          'removeArmature',
          'addBone',
          'extrudeBone',
          'subdivideBone',
          'duplicateBone',
          'deleteBone',
          'dissolveBone',
          'separateBones',
          'updateBone',
          'addCollection',
          'assignCollection',
          'updateCollection',
          'setPose',
          'clearPose',
          'pastePoseFlipped',
          'savePoseAsset',
          'applyPoseAsset',
          'applyPoseAsRest',
          'autoNameLR',
          'flipNames',
          'symmetrize',
          'addConstraint',
          'removeConstraint',
          'updateConstraint',
          'skin',
          'weightTool',
          'updateArmature',
        ]),
        armatureId: z.string().max(100).optional(),
        boneId: z.string().max(100).optional(),
        boneIds: z.array(z.string().max(100)).max(4096).optional(),
        objectId: z.string().max(100).optional(),
        name: z.string().max(200).optional(),
        collectionId: z.string().max(100).optional(),
        constraintId: z.string().max(100).optional(),
        constraintType: boneConstraintInput.shape.type.optional(),
        poseAssetId: z.string().max(100).optional(),
        blend: num.optional(),
        mode: z.enum(['automatic', 'envelope', 'empty']).optional(),
        tool: z.string().max(100).optional(),
        amount: num.optional(),
        bone: boneInput.partial().optional(),
        pose: poseInput.partial().optional(),
        armature: armatureInput.partial().optional(),
        collection: z
          .object({
            name: z.string().max(200).optional(),
            solo: z.boolean().optional(),
            hidden: z.boolean().optional(),
            color: z.string().max(32).optional(),
          })
          .optional(),
        constraint: z
          .object({
            influence: num.optional(),
            chainCount: num.optional(),
            iterations: num.optional(),
            targetObjectId: z.string().max(100).optional(),
            targetBone: z.string().max(200).optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyArmatureOperator>;
      try {
        const { sceneId: _sceneId, operator, ...options } = input;
        result = applyArmatureOperator(document, operator, options);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Armature operator failed',
        });
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        evaluation: result.evaluation ?? null,
        armatures: document.armatures ?? [],
        catalogue: ARMATURE_CATALOGUE,
      };
    }),
};
