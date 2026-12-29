import { z } from 'zod';

/** Zod inputs for material procedures (slice 21), bounded like the
 * other blender operator inputs. */

const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const unit = z.number().finite().min(0).max(1);

export const principledInput = z.object({
  baseColor: vec3,
  metallic: unit,
  roughness: unit,
  ior: z.number().finite().min(1).max(10),
  alpha: unit,
  normal: vec3,
  weight: unit,
  diffuseRoughness: unit,
  subsurfaceWeight: unit,
  subsurfaceRadius: vec3,
  subsurfaceScale: z.number().finite().min(0).max(100),
  subsurfaceAnisotropy: z.number().finite().min(-1).max(1),
  subsurfaceIor: z.number().finite().min(1).max(10),
  specularIorLevel: unit,
  specularTint: vec3,
  anisotropic: unit,
  anisotropicRotation: unit,
  transmissionWeight: unit,
  coatWeight: unit,
  coatRoughness: unit,
  coatIor: z.number().finite().min(1).max(10),
  coatTint: vec3,
  coatNormal: vec3,
  sheenWeight: unit,
  sheenRoughness: unit,
  sheenTint: vec3,
  emissionColor: vec3,
  emissionStrength: z.number().finite().min(0).max(100000),
  thinFilmThickness: z.number().finite().min(0).max(100000),
  thinFilmIor: z.number().finite().min(1).max(10),
});

export const shaderNodeTreeInput = z.object({
  nodes: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        type: z.string().min(1).max(100),
        name: z.string().max(100),
        x: z.number().finite(),
        y: z.number().finite(),
        muted: z.boolean().optional(),
        inputs: z.record(z.string().max(100), z.union([z.number().finite(), vec3])),
        props: z.record(
          z.string().max(100),
          z.union([z.string().max(500), z.number().finite(), z.boolean()]),
        ),
        stops: z
          .array(z.object({ position: unit, color: vec3 }))
          .max(32)
          .optional(),
      }),
    )
    .max(512),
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
    .max(2048),
});

export const materialInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  useNodes: z.boolean(),
  principled: principledInput,
  blendMode: z.enum(['opaque', 'alphaClip', 'alphaBlend', 'alphaHashed']),
  shadowMode: z.enum(['opaque', 'alphaClip', 'alphaBlend', 'none']),
  backfaceCulling: z.boolean(),
  transparentShadow: z.boolean(),
  passIndex: z.number().int().min(0).max(100000),
  lineArtAlpha: unit,
  displacementMethod: z.enum(['bump', 'displacement', 'both']),
  displacementMidlevel: z.number().finite().min(-10).max(10),
  displacementScale: z.number().finite().min(-100).max(100),
  viewportColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  preview: z.enum(['sphere', 'cube', 'hair', 'cloth']),
  fakeUser: z.boolean(),
  nodeTree: shaderNodeTreeInput.optional(),
  paintSlots: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        name: z.string().trim().min(1).max(200),
        channel: z.enum(['baseColor', 'roughness', 'metallic', 'normal', 'emission']),
        imageId: z.string().max(100).nullable(),
        blendMode: z.enum([
          'mix',
          'multiply',
          'add',
          'subtract',
          'overlay',
          'screen',
          'darken',
          'lighten',
        ]),
        opacity: unit,
        uvMap: z.string().max(100),
      }),
    )
    .max(64)
    .optional(),
  activePaintSlot: z.number().int().min(0).max(63).optional(),
});

export const imageInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  width: z.number().int().min(1).max(512),
  height: z.number().int().min(1).max(512),
  source: z.enum(['generated', 'packed', 'external']),
  generatedType: z.enum(['blank', 'uvGrid', 'colorGrid']),
  generatedColor: z.tuple([unit, unit, unit, unit]),
  colorSpace: z.enum(['sRGB', 'linear', 'nonColor', 'acescg']),
  alphaMode: z.enum(['straight', 'premultiplied', 'none']),
  interpolation: z.enum(['linear', 'closest', 'cubic', 'smart']),
  extension: z.enum(['repeat', 'clip', 'extend', 'mirror']),
  fakeUser: z.boolean(),
  filepath: z.string().max(500).optional(),
  // 512x512 RGBA base64 ceiling.
  pixelsBase64: z.string().max(1_500_000).optional(),
});

export const nodeGroupSocketInput = z.object({
  name: z.string().trim().min(1).max(100),
  type: z.enum(['shader', 'color', 'float', 'vector']),
  default: z.union([z.number().finite(), vec3]).optional(),
  tooltip: z.string().max(500).optional(),
  panel: z.string().max(100).optional(),
  min: z.number().finite().optional(),
  max: z.number().finite().optional(),
});

export const nodeGroupInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  description: z.string().max(1000).optional(),
  fakeUser: z.boolean(),
  linked: z.object({ source: z.string().max(500) }).optional(),
  interface: z.object({
    inputs: z.array(nodeGroupSocketInput).max(64),
    outputs: z.array(nodeGroupSocketInput).max(64),
  }),
  tree: shaderNodeTreeInput,
});

export const materialSlotInput = z.object({
  materialId: z.string().max(100).nullable(),
  link: z.enum(['data', 'object']),
});

export const materialOperatorInput = z.enum([
  'duplicate',
  'delete',
  'purgeUnused',
  'makeSingleUser',
  'toggleFakeUser',
]);

export const materialSlotOperatorInput = z.enum([
  'add',
  'remove',
  'setActive',
  'assignMaterial',
  'moveUp',
  'moveDown',
  'copyFromObject',
  'linkFromObject',
]);
