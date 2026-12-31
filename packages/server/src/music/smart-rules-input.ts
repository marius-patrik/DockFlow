import {
  SMART_FIELDS,
  SMART_OPERATORS,
} from '@dockflow/plugin-music/functions/music-smart-playlist';
import { z } from 'zod';

export const smartRulesInput = z.object({
  match: z.enum(['all', 'any']).default('all'),
  rules: z
    .array(
      z.object({
        field: z.enum(SMART_FIELDS),
        operator: z.enum(SMART_OPERATORS),
        value: z.union([z.string().max(500), z.number(), z.boolean()]),
      }),
    )
    .max(50),
  limit: z.number().int().min(1).max(5000).nullable().default(null),
  limitBy: z.enum(['mostRecent', 'leastRecent', 'mostPlayed', 'random']).default('mostRecent'),
});
