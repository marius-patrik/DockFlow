import { z } from 'zod';

export const ownerInput = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9-]+$/, 'Invalid GitHub owner');
export const ownerRepoInput = z.object({
  owner: ownerInput,
  repo: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[A-Za-z0-9_.-]+$/, 'Invalid GitHub repository')
    .refine((value) => value !== '.' && value !== '..', 'Invalid GitHub repository'),
});
export const pageInput = {
  page: z.number().int().min(1).max(1000).default(1),
  perPage: z.number().int().min(1).max(100).default(50),
};
export const bodyInput = z.string().max(65_536).default('');

/** Slice 2 (reviews, gists, orgs/teams, discussions, security) inputs. */
export const pullNumberInput = ownerRepoInput.extend({ number: z.number().int().positive() });
export const reviewEventInput = z.enum(['APPROVE', 'REQUEST_CHANGES', 'COMMENT']);
export const gistIdInput = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9]+$/, 'Invalid gist id');
export const teamSlugInput = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'Invalid team slug');
export const orgTeamInput = z.object({ org: ownerInput, teamSlug: teamSlugInput });
/** GraphQL node ids (discussion/category/thread/comment): base64-ish. */
export const nodeIdInput = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_+/=-]+$/, 'Invalid GitHub node id');
export const gistFilenameInput = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[^/\\]+$/, 'Invalid gist filename');
