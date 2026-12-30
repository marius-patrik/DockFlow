import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { NOT_MINIMIZED } from '@dockflow/plugin-forge/functions/github-comment-minimize';
import { z } from 'zod';
import { fetchCommentMinimizedStates } from '../github-minimized-states';
import { protectedProcedure } from '../procedure';
import { githubClient } from './github-client';
import { bodyInput, ownerInput, ownerRepoInput, pageInput } from './github-inputs';
import { mapLabels } from './map-labels';
import { mapUser } from './map-user';
import { runGithub } from './run-github';

export const githubIssueProcedures = {
  githubIssues: protectedProcedure
    .input(
      ownerRepoInput.extend({
        state: z.enum(['open', 'closed', 'all']).default('open'),
        ...pageInput,
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.listForRepo({
          owner: input.owner,
          repo: input.repo,
          state: input.state,
          sort: 'updated',
          direction: 'desc',
          page: input.page,
          per_page: input.perPage,
        }),
      );
      const items = data
        .filter((issue) => !issue.pull_request)
        .map((issue) => ({
          id: issue.id,
          number: issue.number,
          title: issue.title,
          state: issue.state,
          url: issue.html_url,
          author: mapUser(issue.user),
          labels: mapLabels(issue.labels),
          assignees: (issue.assignees ?? []).map(mapUser).filter(Boolean),
          comments: issue.comments,
          createdAt: issue.created_at,
          updatedAt: issue.updated_at,
        }));
      return { items, hasMore: data.length === input.perPage };
    }),

  githubIssue: protectedProcedure
    .input(ownerRepoInput.extend({ number: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: issue } = await runGithub(() =>
        octokit.rest.issues.get({
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
        }),
      );
      const comments = await runGithub(() =>
        octokit.paginate(octokit.rest.issues.listComments, {
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
          per_page: 100,
        }),
      );
      const minimized = await fetchCommentMinimizedStates(
        (query, variables) => runGithub(() => octokit.graphql(query, variables)),
        comments.map((comment) => comment.node_id),
      );
      return {
        number: issue.number,
        title: issue.title,
        body: issue.body ?? '',
        state: issue.state,
        stateReason: issue.state_reason ?? null,
        url: issue.html_url,
        author: mapUser(issue.user),
        labels: mapLabels(issue.labels),
        assignees: (issue.assignees ?? []).map(mapUser).filter(Boolean),
        milestone: issue.milestone?.title ?? null,
        locked: issue.locked,
        createdAt: issue.created_at,
        updatedAt: issue.updated_at,
        closedAt: issue.closed_at,
        comments: comments.slice(0, 500).map((comment) => ({
          id: comment.id,
          nodeId: comment.node_id ?? null,
          body: comment.body ?? '',
          author: mapUser(comment.user),
          createdAt: comment.created_at,
          updatedAt: comment.updated_at,
          url: comment.html_url,
          ...(minimized.get(comment.node_id) ?? NOT_MINIMIZED),
        })),
      };
    }),

  githubCreateIssue: protectedProcedure
    .input(
      ownerRepoInput.extend({
        title: z.string().trim().min(1).max(256),
        body: bodyInput,
        labels: z.array(z.string().max(50)).max(20).default([]),
        assignees: z.array(ownerInput).max(10).default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.create(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            title: input.title,
            body: input.body || undefined,
            labels: input.labels.length ? input.labels : undefined,
            assignees: input.assignees.length ? input.assignees : undefined,
          }),
        ),
      );
      return { number: data.number, url: data.html_url };
    }),

  githubUpdateIssue: protectedProcedure
    .input(
      ownerRepoInput.extend({
        number: z.number().int().positive(),
        title: z.string().trim().min(1).max(256).optional(),
        body: z.string().max(65_536).optional(),
        state: z.enum(['open', 'closed']).optional(),
        stateReason: z.enum(['completed', 'not_planned', 'reopened']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.update(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            issue_number: input.number,
            title: input.title,
            body: input.body,
            state: input.state,
            state_reason: input.stateReason,
          }),
        ),
      );
      return { number: data.number, state: data.state };
    }),

  /** Comment on an issue or a pull request (same GitHub endpoint). */

  githubComment: protectedProcedure
    .input(
      ownerRepoInput.extend({
        number: z.number().int().positive(),
        body: z.string().trim().min(1).max(65_536),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.createComment({
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
          body: input.body,
        }),
      );
      return {
        id: data.id,
        body: data.body ?? '',
        author: mapUser(data.user),
        createdAt: data.created_at,
        url: data.html_url,
      };
    }),
};
