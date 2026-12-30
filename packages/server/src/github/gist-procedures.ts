import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { githubClient } from './github-client';
import { gistFilenameInput, gistIdInput } from './github-inputs';
import { mapUser } from './github-mappers';
import { runGithub } from './run-github';

export const githubGistProcedures = {
  githubGists: protectedProcedure
    .input(z.object({ filter: z.enum(['own', 'starred']).default('own') }).optional())
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        input?.filter === 'starred'
          ? octokit.paginate(octokit.rest.gists.listStarred, { per_page: 100 })
          : octokit.paginate(octokit.rest.gists.list, { per_page: 100 }),
      );
      return {
        items: data.slice(0, 500).map((gist) => ({
          id: gist.id,
          description: gist.description,
          public: gist.public,
          owner: mapUser(gist.owner),
          files: Object.values(gist.files ?? {})
            .filter(Boolean)
            .map((file) => ({
              filename: file.filename ?? '',
              language: file.language ?? null,
              size: file.size ?? 0,
            })),
          comments: gist.comments,
          createdAt: gist.created_at,
          updatedAt: gist.updated_at,
          url: gist.html_url,
        })),
      };
    }),

  githubGist: protectedProcedure
    .input(z.object({ id: gistIdInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: gist } = await runGithub(() => octokit.rest.gists.get({ gist_id: input.id }));
      const [comments, starred] = await Promise.all([
        runGithub(() =>
          octokit.paginate(octokit.rest.gists.listComments, {
            gist_id: input.id,
            per_page: 100,
          }),
        ).catch((error: unknown) => {
          ignoreCaughtError(
            'github gist in gist procedures',
            error,
            'optional remote data; the fallback renders without it',
          );
          return [];
        }),
        octokit.rest.gists
          .checkIsStarred({ gist_id: input.id })
          .then(() => true)
          .catch((error: unknown) => {
            ignoreCaughtError(
              'github gist in gist procedures',
              error,
              'optional remote data; the fallback renders without it',
            );
            return false;
          }),
      ]);
      return {
        id: gist.id,
        description: gist.description,
        public: gist.public,
        owner: mapUser(gist.owner),
        files: Object.values(gist.files ?? {}).flatMap((file) =>
          file
            ? [
                {
                  filename: file.filename ?? '',
                  language: file.language ?? null,
                  size: file.size ?? 0,
                  content: (file.content ?? '').slice(0, 1_000_000),
                  truncated: (file.truncated ?? false) || (file.content?.length ?? 0) > 1_000_000,
                },
              ]
            : [],
        ),
        commentsList: comments.slice(0, 500).map((comment) => ({
          id: comment.id,
          body: comment.body ?? '',
          author: mapUser(comment.user),
          createdAt: comment.created_at,
        })),
        history: (gist.history ?? []).map((entry) => ({
          version: entry.version ?? '',
          committedAt: entry.committed_at ?? '',
          changeStatus: {
            additions: entry.change_status?.additions ?? 0,
            deletions: entry.change_status?.deletions ?? 0,
            total: entry.change_status?.total ?? 0,
          },
        })),
        createdAt: gist.created_at,
        updatedAt: gist.updated_at,
        url: gist.html_url,
        starred,
      };
    }),

  githubCreateGist: protectedProcedure
    .input(
      z.object({
        description: z.string().max(4096).default(''),
        public: z.boolean().default(false),
        files: z
          .array(
            z.object({
              filename: gistFilenameInput,
              content: z.string().min(1).max(1_000_000),
            }),
          )
          .min(1)
          .max(20),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.gists.create(
          omitUndefined({
            description: input.description || undefined,
            public: input.public,
            files: Object.fromEntries(
              input.files.map((file) => [file.filename, { content: file.content }]),
            ),
          }),
        ),
      );
      return { id: data.id ?? '' };
    }),

  /** A file with content: null deletes that file from the gist. */

  githubUpdateGist: protectedProcedure
    .input(
      z.object({
        id: gistIdInput,
        description: z.string().max(4096).optional(),
        files: z
          .array(
            z.object({
              filename: gistFilenameInput,
              content: z.string().max(1_000_000).nullable(),
            }),
          )
          .max(20)
          .default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.gists.update(
          omitUndefined({
            gist_id: input.id,
            description: input.description,
            // Octokit's type omits the null-deletes-file form the API accepts.
            files: input.files.length
              ? (Object.fromEntries(
                  input.files.map((file) => [
                    file.filename,
                    file.content === null ? null : { content: file.content },
                  ]),
                ) as Record<string, { content: string }>)
              : undefined,
          }),
        ),
      );
      return { id: data.id ?? '' };
    }),

  githubDeleteGist: protectedProcedure
    .input(z.object({ id: gistIdInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() => octokit.rest.gists.delete({ gist_id: input.id }));
      return { ok: true };
    }),

  githubStarGist: protectedProcedure
    .input(z.object({ id: gistIdInput, starred: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        input.starred
          ? octokit.rest.gists.star({ gist_id: input.id })
          : octokit.rest.gists.unstar({ gist_id: input.id }),
      );
      return { ok: true, starred: input.starred };
    }),

  githubForkGist: protectedProcedure
    .input(z.object({ id: gistIdInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() => octokit.rest.gists.fork({ gist_id: input.id }));
      return { id: data.id ?? '' };
    }),

  githubCommentGist: protectedProcedure
    .input(z.object({ id: gistIdInput, body: z.string().trim().min(1).max(65_536) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.gists.createComment({ gist_id: input.id, body: input.body }),
      );
      return {
        id: data.id,
        body: data.body ?? '',
        author: mapUser(data.user),
        createdAt: data.created_at,
      };
    }),
};
