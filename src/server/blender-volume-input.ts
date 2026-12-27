import { z } from 'zod';

/** Zod boundary for volume + point cloud data (slice 13). Ranges
 * are generous; normalize* in evaluate-volume.ts /
 * evaluate-point-cloud.ts clamps and repairs anything that slips
 * through. Value arrays are capped well above the cell/point caps
 * the normalisers enforce. */

const finite = z.number().finite();
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const vec3 = z.tuple([finite, finite, finite]);

export const volumePresetInput = z.enum(['smoke', 'fog', 'cloud', 'empty']);
export const pointCloudPresetInput = z.enum(['grid', 'sphere', 'box', 'helix']);
export const volumeGridTypeInput = z.enum(['float', 'vector', 'color']);
export const pointAttributeTypeInput = z.enum(['float', 'int', 'bool', 'vector', 'color']);

export const volumeInput = z.object({
  resolution: z.tuple([z.number().int(), z.number().int(), z.number().int()]),
  size: vec3,
  grids: z
    .array(
      z.object({
        id: z.string().max(100).optional(),
        name: z.string().min(1).max(100),
        type: volumeGridTypeInput,
        background: finite,
        values: z.array(finite).max(800_000),
      }),
    )
    .max(16),
  stepRate: finite,
  clipMin: finite,
  clipMax: finite,
  threshold: finite,
  display: z.enum(['mesh', 'wire', 'bounds', 'slice']),
  sliceAxis: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  slicePosition: finite,
  shader: z.object({
    densityAttribute: z.string().max(100),
    densityScale: finite,
    color: hex,
    anisotropy: finite,
    absorptionColor: hex,
    emissionStrength: finite,
    emissionColor: hex,
    blackbodyIntensity: finite,
    temperatureAttribute: z.string().max(100),
  }),
});

export const volumeOperatorInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('fillPreset'), preset: volumePresetInput }),
  z.object({ type: z.literal('clearGrid'), grid: z.string().min(1).max(100) }),
  z.object({ type: z.literal('scaleGrid'), grid: z.string().min(1).max(100), factor: finite }),
  z.object({ type: z.literal('invertGrid'), grid: z.string().min(1).max(100) }),
  z.object({
    type: z.literal('blurGrid'),
    grid: z.string().min(1).max(100),
    iterations: z.number().int(),
  }),
  z.object({
    type: z.literal('addGrid'),
    name: z.string().min(1).max(100),
    gridType: volumeGridTypeInput,
    background: finite,
  }),
  z.object({ type: z.literal('deleteGrid'), grid: z.string().min(1).max(100) }),
  z.object({
    type: z.literal('renameGrid'),
    grid: z.string().min(1).max(100),
    name: z.string().min(1).max(100),
  }),
  z.object({
    type: z.literal('setResolution'),
    resolution: z.tuple([z.number().int(), z.number().int(), z.number().int()]),
  }),
  z.object({
    type: z.literal('paintSphere'),
    grid: z.string().min(1).max(100),
    centre: vec3,
    radius: finite,
    value: finite,
    mode: z.enum(['add', 'set', 'subtract']),
  }),
]);

const attributeValueInput = z.union([finite, z.boolean(), vec3, hex]);

export const pointCloudInput = z.object({
  points: z
    .array(
      z.object({
        id: z.string().max(100).optional(),
        co: vec3,
        radius: finite,
        color: hex,
      }),
    )
    .max(200_000),
  attributes: z
    .array(
      z.object({
        id: z.string().max(100).optional(),
        name: z.string().min(1).max(100),
        type: pointAttributeTypeInput,
        values: z.array(attributeValueInput).max(200_000),
      }),
    )
    .max(32),
  displaySize: finite,
  showRadius: z.boolean(),
});

export const pointCloudOperatorInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('fillPreset'), preset: pointCloudPresetInput }),
  z.object({ type: z.literal('addPoint'), co: vec3, radius: finite, color: hex }),
  z.object({ type: z.literal('deletePoint'), index: z.number().int() }),
  z.object({ type: z.literal('duplicatePoint'), index: z.number().int(), offset: vec3 }),
  z.object({ type: z.literal('movePoint'), index: z.number().int(), co: vec3 }),
  z.object({
    type: z.literal('setRadius'),
    radius: finite,
    index: z.number().int().optional(),
  }),
  z.object({ type: z.literal('setColor'), color: hex, index: z.number().int().optional() }),
  z.object({ type: z.literal('translate'), offset: vec3 }),
  z.object({ type: z.literal('scale'), factor: finite }),
  z.object({
    type: z.literal('scatter'),
    preset: pointCloudPresetInput,
    count: z.number().int(),
    seed: z.number().int(),
  }),
  z.object({ type: z.literal('clear') }),
  z.object({
    type: z.literal('addAttribute'),
    name: z.string().min(1).max(100),
    attributeType: pointAttributeTypeInput,
  }),
  z.object({ type: z.literal('deleteAttribute'), name: z.string().min(1).max(100) }),
  z.object({
    type: z.literal('renameAttribute'),
    name: z.string().min(1).max(100),
    newName: z.string().min(1).max(100),
  }),
  z.object({
    type: z.literal('setAttributeValue'),
    name: z.string().min(1).max(100),
    index: z.number().int(),
    value: attributeValueInput,
  }),
  z.object({
    type: z.literal('fillAttribute'),
    name: z.string().min(1).max(100),
    value: attributeValueInput,
  }),
]);
