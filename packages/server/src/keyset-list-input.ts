import { z } from 'zod';

/** Default/max page size for the name-ordered keyset lists. */
export const KEYSET_PAGE_DEFAULT = 200;
export const KEYSET_PAGE_MAX = 500;

/**
 * Shared keyset input for the profiles and database-connections
 * lists (database.md §22): optional so a bare call is the first
 * page, exactly the shape the creator lists already expose.
 */
export const keysetListInput = z
  .object({
    cursor: z.string().min(1).max(512).optional(),
    limit: z.number().int().min(1).max(KEYSET_PAGE_MAX).optional(),
  })
  .optional();

export type KeysetListInput = z.infer<typeof keysetListInput>;
