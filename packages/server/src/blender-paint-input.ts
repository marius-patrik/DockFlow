import {
  PAINT_BLEND_MODES,
  PAINT_OPERATORS,
  PAINT_TOOLS,
  VERTEX_GROUP_OPERATORS,
} from '@dockflow/plugin-3d/functions/paint';
import { z } from 'zod';
import { brushTextureInput } from './blender-sculpt-input';

/** Zod inputs for paint procedures (slice 17), bounded like the
 * sculpt inputs so panel/MCP strokes cannot allocate without limit. */

const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

export const paintBrushInput = z.object({
  mode: z.enum(['vertex', 'weight']),
  tool: z.enum(PAINT_TOOLS as [string, ...string[]]),
  radius: z.number().finite().min(0.001).max(100),
  strength: z.number().finite().min(0).max(1),
  falloff: z.enum(['smooth', 'sharp', 'root', 'linear', 'constant', 'custom']),
  falloffCurve: z.array(z.number().finite().min(0).max(1)).max(32).optional(),
  spacing: z.number().finite().min(0.01).max(2),
  symmetry: z.tuple([z.boolean(), z.boolean(), z.boolean()]),
  radialCount: z.number().int().min(1).max(64).optional(),
  radialAxis: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
  tileOffsets: vec3.optional(),
  color: vec3,
  color2: vec3,
  blend: z.enum(PAINT_BLEND_MODES as [string, ...string[]]),
  weight: z.number().finite().min(0).max(1),
  weight2: z.number().finite().min(0).max(1),
  group: z.string().min(1).max(100),
  autoNormalize: z.boolean(),
  gradientAxis: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  texture: brushTextureInput.optional(),
});

export const paintOperatorInput = z.enum(PAINT_OPERATORS as [string, ...string[]]);
export const vertexGroupOperatorInput = z.enum(VERTEX_GROUP_OPERATORS as [string, ...string[]]);
