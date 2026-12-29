import { z } from 'zod';

/** Zod boundary for text data (slice 9). */
export const textInput = z.object({
  body: z.string().max(20000),
  fontFamily: z.string().trim().min(1).max(200),
  bold: z.boolean(),
  italic: z.boolean(),
  size: z.number().finite().min(0.01).max(100),
  alignX: z.enum(['left', 'center', 'right', 'justify']),
  alignY: z.enum(['top', 'topBaseline', 'middle', 'bottomBaseline', 'bottom']),
  characterSpacing: z.number().finite().min(0).max(10),
  wordSpacing: z.number().finite().min(0).max(10),
  lineSpacing: z.number().finite().min(0).max(10),
  shear: z.number().finite().min(-2).max(2),
  extrudeDepth: z.number().finite().min(0).max(100),
  bevelDepth: z.number().finite().min(0).max(10),
  bevelResolution: z.number().int().min(0).max(16),
  offset: z.number().finite().min(-1).max(1),
  resolution: z.number().int().min(1).max(32),
  fillMode: z.enum(['both', 'front', 'back', 'none']),
  textBoxWidth: z.number().finite().min(0).max(1000),
  followCurveId: z.string().max(100).nullable(),
});
