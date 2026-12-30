import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { z } from 'zod';
import { bodyInput, githubClient, mapUser, ownerRepoInput, pageInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub branches / tags / commits procedures (parity slice 5,
 * .agents/notes/requirements/github.md §4; contract .agents/notes/plans/github-client.md).
 * Octokit server-side, zod inputs, capped payloads, in-app rendering.
 */

const refNameInput = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, 'Invalid ref name')
  .refine((v) => !v.includes('..') && !v.endsWith('/') && !v.endsWith('.lock'), 'Invalid ref name');
const shaInput = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{7,64}$/i, 'Invalid commit sha');
const branchInput = ownerRepoInput.extend({ branch: refNameInput });
const reactionInput = z.enum([
  '+1',
  '-1',
  'laugh',
  'confused',
  'heart',
  'hooray',
  'rocket',
  'eyes',
]);

const mapCommitRow = (commit: {
  sha: string;
  commit: {
    message: string;
    author?: { name?: string | undefined; date?: string | undefined } | null | undefined;
    verification?: { verified?: boolean; reason?: string } | null;
  };
  author?: { login?: string; avatar_url?: string } | null | undefined;
  parents?: Array<{ sha: string }>;
}) => ({
  sha: commit.sha,
  message: commit.commit.message,
  author: mapUser(commit.author),
  authorName: commit.commit.author?.name ?? 'unknown',
  date: commit.commit.author?.date ?? null,
  verified: commit.commit.verification?.verified ?? false,
  verificationReason: commit.commit.verification?.reason ?? null,
  parents: (commit.parents ?? []).map((parent) => parent.sha),
});

export const githubRefsProcedures = {
  githubCreateBranch: protectedProcedure
    .input(branchInput.extend({ fromRef: refNameInput.optional() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = await runGithub(() =>
        octokit.rest.git.getRef({
          owner: input.owner,
          repo: input.repo,
          ref: `heads/${input.fromRef ?? 'HEAD'}`,
        }),
      ).catch(async () => {
        const repo = await runGithub(() =>
          octokit.rest.repos.get({ owner: input.owner, repo: input.repo }),
        );
        return runGithub(() =>
          octokit.rest.git.getRef({
            owner: input.owner,
            repo: input.repo,
            ref: `heads/${repo.data.default_branch}`,
          }),
        );
      });
      const { data } = await runGithub(() =>
        octokit.rest.git.createRef({
          owner: input.owner,
          repo: input.repo,
          ref: `refs/heads/${input.branch}`,
          sha: base.data.object.sha,
        }),
      );
      return { name: input.branch, sha: data.object.sha };
    }),

  githubDeleteBranch: protectedProcedure.input(branchInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() =>
      octokit.rest.git.deleteRef({
        owner: input.owner,
        repo: input.repo,
        ref: `heads/${input.branch}`,
      }),
    );
    return { deleted: input.branch };
  }),

  githubRenameBranch: protectedProcedure
    .input(branchInput.extend({ newName: refNameInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.renameBranch({
          owner: input.owner,
          repo: input.repo,
          branch: input.branch,
          new_name: input.newName,
        }),
      );
      return { name: data.name, sha: data.commit.sha, protected: data.protected };
    }),

  githubBranchProtection: protectedProcedure.input(branchInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    try {
      const { data } = await octokit.rest.repos.getBranchProtection({
        owner: input.owner,
        repo: input.repo,
        branch: input.branch,
      });
      return {
        protected: true as const,
        requiredStatusChecks: data.required_status_checks
          ? {
              strict: data.required_status_checks.strict,
              contexts: data.required_status_checks.contexts ?? [],
            }
          : null,
        requiredReviews: data.required_pull_request_reviews
          ? {
              count: data.required_pull_request_reviews.required_approving_review_count ?? 0,
              dismissStale: data.required_pull_request_reviews.dismiss_stale_reviews ?? false,
              codeOwnerReviews:
                data.required_pull_request_reviews.require_code_owner_reviews ?? false,
            }
          : null,
        enforceAdmins: data.enforce_admins?.enabled ?? false,
        requiredLinearHistory: data.required_linear_history?.enabled ?? false,
        allowForcePushes: data.allow_force_pushes?.enabled ?? false,
        allowDeletions: data.allow_deletions?.enabled ?? false,
        requiredConversationResolution: data.required_conversation_resolution?.enabled ?? false,
      };
    } catch (error) {
      if ((error as { status?: number })?.status === 404) return { protected: false as const };
      return runGithub(() => Promise.reject(error));
    }
  }),

  githubUpdateBranchProtection: protectedProcedure
    .input(
      branchInput.extend({
        requiredReviewCount: z.number().int().min(0).max(6).nullable(),
        enforceAdmins: z.boolean(),
        allowForcePushes: z.boolean(),
        allowDeletions: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.repos.updateBranchProtection({
          owner: input.owner,
          repo: input.repo,
          branch: input.branch,
          required_status_checks: null,
          enforce_admins: input.enforceAdmins,
          required_pull_request_reviews:
            input.requiredReviewCount == null
              ? null
              : { required_approving_review_count: input.requiredReviewCount },
          restrictions: null,
          allow_force_pushes: input.allowForcePushes,
          allow_deletions: input.allowDeletions,
        }),
      );
      return { updated: input.branch };
    }),

  githubCompare: protectedProcedure
    .input(ownerRepoInput.extend({ base: refNameInput, head: refNameInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.compareCommitsWithBasehead({
          owner: input.owner,
          repo: input.repo,
          basehead: `${input.base}...${input.head}`,
          per_page: 100,
        }),
      );
      return {
        status: data.status,
        aheadBy: data.ahead_by,
        behindBy: data.behind_by,
        totalCommits: data.total_commits,
        commits: data.commits.slice(0, 100).map(mapCommitRow),
        files: (data.files ?? []).slice(0, 300).map((file) => ({
          filename: file.filename,
          status: file.status,
          additions: file.additions,
          deletions: file.deletions,
          patch: file.patch ? file.patch.slice(0, 20_000) : null,
        })),
      };
    }),

  githubCommit: protectedProcedure
    .input(ownerRepoInput.extend({ sha: shaInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const [{ data }, checks] = await Promise.all([
        runGithub(() =>
          octokit.rest.repos.getCommit({ owner: input.owner, repo: input.repo, ref: input.sha }),
        ),
        runGithub(() =>
          octokit.rest.checks.listForRef({
            owner: input.owner,
            repo: input.repo,
            ref: input.sha,
            per_page: 50,
          }),
        ).catch((error: unknown) => {
          ignoreCaughtError(
            'github commit in github refs',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        }),
      ]);
      return {
        ...mapCommitRow(data),
        committerName: data.commit.committer?.name ?? null,
        committerDate: data.commit.committer?.date ?? null,
        stats: data.stats
          ? {
              additions: data.stats.additions ?? 0,
              deletions: data.stats.deletions ?? 0,
              total: data.stats.total ?? 0,
            }
          : null,
        files: (data.files ?? []).slice(0, 300).map((file) => ({
          filename: file.filename,
          status: file.status,
          additions: file.additions,
          deletions: file.deletions,
          patch: file.patch ? file.patch.slice(0, 20_000) : null,
        })),
        checks: (checks?.data.check_runs ?? []).map((run) => ({
          id: run.id,
          name: run.name,
          status: run.status,
          conclusion: run.conclusion,
        })),
      };
    }),

  githubCommitComments: protectedProcedure
    .input(ownerRepoInput.extend({ sha: shaInput, ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.listCommentsForCommit({
          owner: input.owner,
          repo: input.repo,
          commit_sha: input.sha,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return data.map((comment) => ({
        id: comment.id,
        body: comment.body ?? '',
        user: mapUser(comment.user),
        path: comment.path ?? null,
        line: comment.line ?? null,
        createdAt: comment.created_at,
        reactions: comment.reactions
          ? {
              total: comment.reactions.total_count,
              plusOne: comment.reactions['+1'],
              heart: comment.reactions.heart,
            }
          : null,
      }));
    }),

  githubCreateCommitComment: protectedProcedure
    .input(ownerRepoInput.extend({ sha: shaInput, body: bodyInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.createCommitComment({
          owner: input.owner,
          repo: input.repo,
          commit_sha: input.sha,
          body: input.body,
        }),
      );
      return { id: data.id };
    }),

  githubReactCommitComment: protectedProcedure
    .input(
      ownerRepoInput.extend({ commentId: z.number().int().positive(), reaction: reactionInput }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.reactions.createForCommitComment({
          owner: input.owner,
          repo: input.repo,
          comment_id: input.commentId,
          content: input.reaction,
        }),
      );
      return { id: data.id, content: data.content };
    }),

  githubTags: protectedProcedure
    .input(ownerRepoInput.extend(pageInput))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.listTags({
          owner: input.owner,
          repo: input.repo,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        hasMore: data.length === input.perPage,
        items: data.map((tag) => ({
          name: tag.name,
          sha: tag.commit.sha,
          tarballUrl: tag.tarball_url,
          zipballUrl: tag.zipball_url,
        })),
      };
    }),

  githubCreateTag: protectedProcedure
    .input(
      ownerRepoInput.extend({
        tag: refNameInput,
        sha: shaInput,
        message: z.string().max(4096).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      if (input.message) {
        const { data: tagObject } = await runGithub(() =>
          octokit.rest.git.createTag({
            owner: input.owner,
            repo: input.repo,
            tag: input.tag,
            message: input.message as string,
            object: input.sha,
            type: 'commit',
          }),
        );
        await runGithub(() =>
          octokit.rest.git.createRef({
            owner: input.owner,
            repo: input.repo,
            ref: `refs/tags/${input.tag}`,
            sha: tagObject.sha,
          }),
        );
        return { name: input.tag, sha: tagObject.sha, annotated: true };
      }
      await runGithub(() =>
        octokit.rest.git.createRef({
          owner: input.owner,
          repo: input.repo,
          ref: `refs/tags/${input.tag}`,
          sha: input.sha,
        }),
      );
      return { name: input.tag, sha: input.sha, annotated: false };
    }),

  githubDeleteTag: protectedProcedure
    .input(ownerRepoInput.extend({ tag: refNameInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.git.deleteRef({
          owner: input.owner,
          repo: input.repo,
          ref: `tags/${input.tag}`,
        }),
      );
      return { deleted: input.tag };
    }),
};
