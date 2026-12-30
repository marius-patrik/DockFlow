import { isWikiPagePath } from '@dockflow/client/lib/is-wiki-page-path';
import { z } from 'zod';

export const pagePathInput = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine(isWikiPagePath, 'Invalid wiki page path');
