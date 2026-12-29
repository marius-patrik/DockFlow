import { isWikiPagePath } from '@dockflow/client/lib/github-wiki';
import { z } from 'zod';

export const pagePathInput = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine(isWikiPagePath, 'Invalid wiki page path');
