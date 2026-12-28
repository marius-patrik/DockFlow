import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { githubClient } from './github-client';
import { ownerRepoInput, pageInput } from './github-inputs';
import { mapUser } from './github-mappers';
import { runGithub } from './run-github';

export const githubActivityProcedures = {
  githubActionRuns: protectedProcedure
    .input(ownerRepoInput.extend({ ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.actions.listWorkflowRunsForRepo({
          owner: input.owner,
          repo: input.repo,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        total: data.total_count,
        hasMore: input.page * input.perPage < data.total_count,
        items: data.workflow_runs.map((run) => ({
          id: run.id,
          name: run.name ?? run.display_title,
          displayTitle: run.display_title,
          runNumber: run.run_number,
          status: run.status,
          conclusion: run.conclusion,
          branch: run.head_branch,
          event: run.event,
          actor: mapUser(run.actor),
          createdAt: run.created_at,
          updatedAt: run.updated_at,
          url: run.html_url,
        })),
      };
    }),

  githubActionRun: protectedProcedure
    .input(ownerRepoInput.extend({ runId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      const [{ data: run }, jobs] = await Promise.all([
        runGithub(() => octokit.rest.actions.getWorkflowRun({ ...base, run_id: input.runId })),
        runGithub(() =>
          octokit.paginate(octokit.rest.actions.listJobsForWorkflowRun, {
            ...base,
            run_id: input.runId,
            per_page: 100,
          }),
        ),
      ]);
      return {
        id: run.id,
        name: run.name ?? run.display_title,
        displayTitle: run.display_title,
        runNumber: run.run_number,
        status: run.status,
        conclusion: run.conclusion,
        branch: run.head_branch,
        event: run.event,
        actor: mapUser(run.actor),
        createdAt: run.created_at,
        url: run.html_url,
        jobs: jobs.map((job) => ({
          id: job.id,
          name: job.name,
          status: job.status,
          conclusion: job.conclusion,
          startedAt: job.started_at,
          completedAt: job.completed_at,
          url: job.html_url,
          steps: (job.steps ?? []).map((step) => ({
            name: step.name,
            status: step.status,
            conclusion: step.conclusion,
            number: step.number,
          })),
        })),
      };
    }),

  githubReleases: protectedProcedure
    .input(ownerRepoInput.extend({ ...pageInput }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.repos.listReleases({
          owner: input.owner,
          repo: input.repo,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        hasMore: data.length === input.perPage,
        items: data.map((release) => ({
          id: release.id,
          tag: release.tag_name,
          name: release.name,
          body: release.body ?? '',
          draft: release.draft,
          prerelease: release.prerelease,
          author: mapUser(release.author),
          createdAt: release.created_at,
          publishedAt: release.published_at,
          url: release.html_url,
          assets: release.assets.map((asset) => ({
            id: asset.id,
            name: asset.name,
            size: asset.size,
            downloads: asset.download_count,
            downloadUrl: asset.browser_download_url,
          })),
        })),
      };
    }),

  githubNotifications: protectedProcedure
    .input(
      z
        .object({
          all: z.boolean().default(false),
          participating: z.boolean().default(false),
          ...pageInput,
        })
        .optional(),
    )
    .query(async ({ ctx, input: rawInput }) => {
      const input = { all: false, participating: false, page: 1, perPage: 50, ...rawInput };
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.activity.listNotificationsForAuthenticatedUser({
          all: input.all,
          participating: input.participating,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        hasMore: data.length === input.perPage,
        items: data.map((notification) => ({
          id: notification.id,
          unread: notification.unread,
          reason: notification.reason,
          updatedAt: notification.updated_at,
          lastReadAt: notification.last_read_at,
          subjectTitle: notification.subject.title,
          subjectType: notification.subject.type,
          subjectUrl: notification.subject.url,
          latestCommentUrl: notification.subject.latest_comment_url,
          repoFullName: notification.repository.full_name,
          repoPrivate: notification.repository.private,
        })),
      };
    }),

  githubMarkNotificationRead: protectedProcedure
    .input(z.object({ threadId: z.string().regex(/^\d+$/).max(20) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.activity.markThreadAsRead({ thread_id: Number(input.threadId) }),
      );
      return { ok: true };
    }),

  githubMarkAllNotificationsRead: protectedProcedure.mutation(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() => octokit.rest.activity.markNotificationsAsRead({}));
    return { ok: true };
  }),

  githubSearch: protectedProcedure
    .input(
      z.object({
        query: z.string().trim().min(1).max(256),
        type: z.enum(['repositories', 'issues']).default('repositories'),
        ...pageInput,
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      if (input.type === 'repositories') {
        const { data } = await runGithub(() =>
          octokit.rest.search.repos({
            q: input.query,
            page: input.page,
            per_page: input.perPage,
          }),
        );
        return {
          total: data.total_count,
          repositories: data.items.map((repo) => ({
            id: repo.id,
            fullName: repo.full_name,
            description: repo.description,
            language: repo.language,
            stars: repo.stargazers_count,
            private: repo.private,
            url: repo.html_url,
          })),
          issues: [],
        };
      }
      const { data } = await runGithub(() =>
        octokit.rest.search.issuesAndPullRequests({
          q: input.query,
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        total: data.total_count,
        repositories: [],
        issues: data.items.map((issue) => ({
          id: issue.id,
          number: issue.number,
          title: issue.title,
          state: issue.state,
          isPullRequest: Boolean(issue.pull_request),
          author: mapUser(issue.user),
          url: issue.html_url,
          repoFullName: issue.repository_url.split('/').slice(-2).join('/'),
          updatedAt: issue.updated_at,
        })),
      };
    }),

  // --- Pull request reviews -------------------------------------------------
};
