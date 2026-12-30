import { z } from 'zod';

/** Default/max creator-list page size; panels walk all pages. */
export const CREATOR_PAGE_DEFAULT = 200;
export const CREATOR_PAGE_MAX = 500;

/**
 * Shared keyset input for the creator lists (database.md
 * §22): optional so a bare call is the first page, exactly
 * the shape browser/clipboard lists already expose.
 */
export const creatorListInput = z
  .object({
    cursor: z.string().min(1).max(512).optional(),
    limit: z.number().int().min(1).max(CREATOR_PAGE_MAX).optional(),
  })
  .optional();

export type CreatorListInput = z.infer<typeof creatorListInput>;
