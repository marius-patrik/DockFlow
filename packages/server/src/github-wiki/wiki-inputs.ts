import { z } from 'zod';
import { isWikiPagePath } from '@dockflow/client/lib/is-wiki-page-path';

export const pagePathInput = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine(isWikiPagePath, 'Invalid wiki page path');
