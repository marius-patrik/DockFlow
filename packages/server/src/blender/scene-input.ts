import { evaluateCurveMesh } from '@dockflow/client/lib/blender/evaluate-curve-mesh';
import { evaluateMetaballFamilyMesh } from '@dockflow/client/lib/blender/evaluate-metaball-family-mesh';
import { evaluatePointCloudMesh } from '@dockflow/client/lib/blender/evaluate-point-cloud-mesh';
import { evaluateSurfaceMesh } from '@dockflow/client/lib/blender/evaluate-surface-mesh';
import { evaluateVolumeMesh } from '@dockflow/client/lib/blender/evaluate-volume-mesh';
import { primitiveMesh } from '@dockflow/client/lib/blender/primitive-mesh';
import type { BlenderObject, BlenderSceneDocument } from '@dockflow/client/lib/blender/scene-types';
import { z } from 'zod';
import { animationInput } from '../blender-animation';
import { armatureInput } from '../blender-armature';
import { curveInput } from '../blender-curve-input';
import { geometryNodeGroupInput } from '../blender-geometry-nodes';
import { greasePencilInput } from '../blender-grease-pencil';
import { inputInput } from '../blender-input';
import { latticeInput } from '../blender-lattice-input';
import {
  imageInput,
  materialInput,
  materialSlotInput,
  nodeGroupInput,
} from '../blender-materials-input';
import { metaballInput } from '../blender-metaball-input';
import { paintBrushInput } from '../blender-paint-input';
import { particleSystemInput } from '../blender-particles';
import { performanceInput } from '../blender-performance';
import { physicsWorldInput } from '../blender-physics';
import { renderInput } from '../blender-rendering';
import { cameraInput, emptyInput, lightInput, speakerInput } from '../blender-scene-objects-input';
import { scriptingInput } from '../blender-scripting';
import { sculptBrushInput } from '../blender-sculpt-input';
import { sequencerInput } from '../blender-sequencer';
import { surfaceInput } from '../blender-surface-input';
import { textInput } from '../blender-text-input';
import { trackingInput } from '../blender-tracking';
import { pointCloudInput, volumeInput } from '../blender-volume-input';
import { workspacesInput } from '../blender-workspaces';
import { worldInput } from '../blender-worlds';

export const MAX_DOCUMENT_BYTES = 16 * 1024 * 1024;
export const MAX_IMPORT_BYTES = 8 * 1024 * 1024;

export const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
export const transformInput = z.object({ position: vec3, rotation: vec3, scale: vec3 });
export const meshInput = z.object({
  vertices: z.array(vec3).max(200000),
  faces: z.array(z.array(z.number().int().min(0)).min(3).max(1000)).max(200000),
  shadeSmooth: z.boolean().optional(),
  sculpt: z
    .object({
      mask: z.array(z.number().finite().min(0).max(1)).max(200000),
      faceSets: z.array(z.number().int().min(0).max(100000)).max(200000),
      colors: z.array(vec3).max(200000),
    })
    .optional(),
  uv: z
    .object({
      maps: z
        .array(
          z.object({
            name: z.string().min(1).max(100),
            uvs: z
              .array(z.array(z.tuple([z.number().finite(), z.number().finite()])).max(1000))
              .max(200000),
            pinned: z.array(z.array(z.boolean()).max(1000)).max(200000).optional(),
          }),
        )
        .max(64),
      activeIndex: z.number().int().min(0).max(63),
      renderIndex: z.number().int().min(0).max(63),
      seams: z.array(z.tuple([z.number().int().min(0), z.number().int().min(0)])).max(400000),
    })
    .optional(),
  faceMaterialIndices: z.array(z.number().int().min(0).max(255)).max(200000).optional(),
});

export const axesInput = z.tuple([z.boolean(), z.boolean(), z.boolean()]);
export const modifierBase = {
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  showViewport: z.boolean(),
  showRender: z.boolean(),
};
export const modifierInput = z.discriminatedUnion('type', [
  z.object({
    ...modifierBase,
    type: z.literal('array'),
    count: z.number().int().min(1).max(1000),
    offset: vec3,
  }),
  z.object({
    ...modifierBase,
    type: z.literal('mirror'),
    axes: axesInput,
    mergeDistance: z.number().finite().min(0).max(10),
  }),
  z.object({
    ...modifierBase,
    type: z.literal('subdivision'),
    levels: z.number().int().min(0).max(4),
    subdivisionType: z.enum(['catmullClark', 'simple']),
  }),
  z.object({
    ...modifierBase,
    type: z.literal('solidify'),
    thickness: z.number().finite().min(-10).max(10),
    offset: z.number().finite().min(-1).max(1),
  }),
  z.object({
    ...modifierBase,
    type: z.literal('simpleDeform'),
    mode: z.enum(['twist', 'bend', 'taper', 'stretch']),
    axis: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    angle: z.number().finite(),
    factor: z.number().finite(),
  }),
  z.object({
    ...modifierBase,
    type: z.literal('lattice'),
    latticeId: z.string().max(100).nullable(),
    strength: z.number().finite().min(-10).max(10),
  }),
  z.object({ ...modifierBase, type: z.literal('triangulate') }),
  z.object({
    ...modifierBase,
    type: z.literal('smooth'),
    factor: z.number().finite().min(0).max(1),
    iterations: z.number().int().min(1).max(100),
  }),
  z.object({
    ...modifierBase,
    type: z.literal('geometryNodes'),
    groupId: z.string().max(100).nullable(),
    inputs: z.record(
      z.string().max(100),
      z.union([z.number().finite(), vec3, z.boolean(), z.string().max(500)]),
    ),
  }),
]);
export const constraintInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  type: z.enum([
    'copyLocation',
    'copyRotation',
    'copyScale',
    'copyTransforms',
    'limitLocation',
    'limitRotation',
    'limitScale',
    'dampedTrack',
  ]),
  enabled: z.boolean(),
  influence: z.number().finite().min(0).max(1),
  axes: axesInput,
  targetId: z.string().max(100).nullable(),
  min: vec3.optional(),
  max: vec3.optional(),
});
export const objectInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  kind: z.enum([
    'primitive',
    'mesh',
    'curve',
    'surface',
    'metaball',
    'text',
    'lattice',
    'camera',
    'light',
    'empty',
    'speaker',
    'volume',
    'pointCloud',
    'greasePencil',
  ]),
  primitive: z.enum(['cube', 'sphere', 'cylinder', 'cone', 'plane', 'torus']).optional(),
  mesh: meshInput.optional(),
  curve: curveInput.optional(),
  surface: surfaceInput.optional(),
  metaball: metaballInput.optional(),
  text: textInput.optional(),
  lattice: latticeInput.optional(),
  empty: emptyInput.optional(),
  light: lightInput.optional(),
  camera: cameraInput.optional(),
  speaker: speakerInput.optional(),
  volume: volumeInput.optional(),
  pointCloud: pointCloudInput.optional(),
  greasePencil: greasePencilInput.optional(),
  assetId: z.string().max(100).optional(),
  parentId: z.string().max(100).nullable().optional(),
  transform: transformInput,
  modifiers: z.array(modifierInput).max(100).optional(),
  constraints: z.array(constraintInput).max(100).optional(),
  materialSlots: z.array(materialSlotInput).max(256).optional(),
  activeMaterialSlot: z.number().int().min(0).max(255).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  visible: z.boolean(),
});
export const documentInput = z
  .object({
    schemaVersion: z.literal(1),
    objects: z.array(objectInput).max(10000),
    assets: z.record(
      z.string(),
      z.object({
        id: z.string().max(100),
        name: z.string().max(300),
        mime: z.string().max(100),
        dataBase64: z.string().max(MAX_IMPORT_BYTES * 2),
      }),
    ),
    brushAssets: z
      .array(
        z.object({
          id: z.string().min(1).max(100),
          name: z.string().trim().min(1).max(80),
          mode: z.enum(['sculpt', 'vertex', 'weight']),
          sculptBrush: sculptBrushInput.optional(),
          paintBrush: paintBrushInput.optional(),
        }),
      )
      .max(200)
      .optional(),
    materials: z.array(materialInput).max(10000).optional(),
    images: z.array(imageInput).max(64).optional(),
    nodeGroups: z.array(nodeGroupInput).max(256).optional(),
    worlds: z.array(worldInput).max(64).optional(),
    activeWorldId: z.string().max(100).optional(),
    geometryNodeGroups: z.array(geometryNodeGroupInput).max(256).optional(),
    particleSystems: z.array(particleSystemInput).max(512).optional(),
    physics: physicsWorldInput.optional(),
    armatures: z.array(armatureInput).max(512).optional(),
    animation: animationInput.optional(),
    greasePencils: z.array(greasePencilInput).max(512).optional(),
    render: renderInput.optional(),
    sequencer: sequencerInput.optional(),
    tracking: trackingInput.optional(),
    scripting: scriptingInput.optional(),
    workspaces: workspacesInput.optional(),
    input: inputInput.optional(),
    performance: performanceInput.optional(),
  })
  .refine((doc) => Buffer.byteLength(JSON.stringify(doc), 'utf8') <= MAX_DOCUMENT_BYTES, {
    message: 'Scene document exceeds 16 MB',
  });

export function baseMeshOf(object: BlenderObject, document?: BlenderSceneDocument) {
  if (object.mesh) return object.mesh;
  if (object.kind === 'primitive' && object.primitive) return primitiveMesh(object.primitive);
  if (object.kind === 'curve' && object.curve) return evaluateCurveMesh(object.curve);
  if (object.kind === 'surface' && object.surface) return evaluateSurfaceMesh(object.surface);
  if (object.kind === 'metaball' && document) return evaluateMetaballFamilyMesh(document, object);
  if (object.kind === 'volume' && object.volume) return evaluateVolumeMesh(object.volume);
  if (object.kind === 'pointCloud' && object.pointCloud)
    return evaluatePointCloudMesh(object.pointCloud);
  return null;
}
