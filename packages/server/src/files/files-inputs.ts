import { z } from 'zod';

export const pathInput = z.string().min(1).max(1024);

export const searchOptionsInput = z.object({
  caseSensitive: z.boolean().optional(),
  wholeWord: z.boolean().optional(),
  regex: z.boolean().optional(),
  include: z.string().max(500).optional(),
  exclude: z.string().max(500).optional(),
  useIgnoreFiles: z.boolean().optional(),
  followSymlinks: z.boolean().optional(),
  maxResults: z.number().int().min(1).max(2000).optional(),
  contextLines: z.number().int().min(0).max(10).optional(),
});
