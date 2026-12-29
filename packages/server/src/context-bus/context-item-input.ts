import { z } from 'zod';

export const contextItemInput = z.object({
  id: z.string().min(1).max(100),
  kind: z.enum([
    'selection',
    'file',
    'diff',
    'terminal',
    'db-result',
    'db-schema',
    'page',
    'issue',
    'pull-request',
    'image',
    'text',
  ]),
  label: z.string().min(1).max(300),
  source: z.object({ panelId: z.string().max(100), targetType: z.string().max(100) }),
  ref: z
    .object({
      path: z.string().max(1000).optional(),
      range: z
        .object({ startLine: z.number().int().min(0), endLine: z.number().int().min(0) })
        .optional(),
      url: z.string().max(4000).optional(),
      repo: z.object({ owner: z.string().max(200), name: z.string().max(200) }).optional(),
      number: z.number().int().optional(),
      commit: z.string().max(100).optional(),
    })
    .optional(),
  body: z.string().max(512 * 1024),
  language: z.string().max(50).optional(),
  truncated: z.object({ originalBytes: z.number().int(), keptBytes: z.number().int() }).optional(),
  capturedAt: z.string().max(64),
});

export const contextItemsInput = z.array(contextItemInput).max(32);
