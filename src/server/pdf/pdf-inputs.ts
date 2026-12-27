import { z } from 'zod';

export const rectInput = z.object({
  x: z.number().min(-0.1).max(1.1),
  y: z.number().min(-0.1).max(1.1),
  w: z.number().min(0).max(1.1),
  h: z.number().min(0).max(1.1),
});

export const annotationInput = z.object({
  fileKey: z.string().min(1).max(512),
  page: z.number().int().min(1).max(100_000),
  type: z.enum(['highlight', 'note']),
  rects: z.array(rectInput).min(1).max(200),
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  color: z.string().min(1).max(32).default('yellow'),
  text: z.string().max(10_000).default(''),
});
