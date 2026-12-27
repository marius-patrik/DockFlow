import { z } from 'zod';

export const ownerRepoInput = z.object({
  owner: z.string().trim().min(1).max(39),
  repo: z.string().trim().min(1).max(100),
});
