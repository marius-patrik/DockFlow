import { z } from 'zod';
import { isWikiPagePath } from '../../lib/github-wiki';

export const pagePathInput = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine(isWikiPagePath, 'Invalid wiki page path');
