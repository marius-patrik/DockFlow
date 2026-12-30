import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { z } from 'zod';
import { githubClient, mapUser, runGithub } from '../github';
import { protectedProcedure } from '../procedure';
import { mapThreadRef } from './map-thread-ref';
import { lockReasonInput, threadInput } from './thread-inputs';

export const threadStateProcedures = {
  githubSetThreadLocked: protectedProcedure
    .input(threadInput.extend({ locked: z.boolean(), lockReason: lockReasonInput.optional() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo, issue_number: input.number };
      await runGithub(() =>
        input.locked
          ? octokit.rest.issues.lock(omitUndefined({ ...base, lock_reason: input.lockReason }))
          : octokit.rest.issues.unlock(base),
      );
      return { locked: input.locked };
    }),

  /** Pin/unpin an issue (GraphQL; REST has no pin endpoint). */
  githubSetIssuePinned: protectedProcedure
    .input(threadInput.extend({ pinned: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: issue } = await runGithub(() =>
        octokit.rest.issues.get({
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
        }),
      );
      await runGithub(() =>
        octokit.graphql(
          input.pinned
            ? 'mutation($id: ID!) { pinIssue(input: { issueId: $id }) { issue { id } } }'
            : 'mutation($id: ID!) { unpinIssue(input: { issueId: $id }) { issue { id } } }',
          { id: issue.node_id },
        ),
      );
      return { pinned: input.pinned };
    }),

  /** Blocked-by / blocking dependency lists for an issue. */
  githubIssueDependencies: protectedProcedure.input(threadInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const base = { owner: input.owner, repo: input.repo, issue_number: input.number };
    const [blockedBy, blocking] = await Promise.all([
      runGithub(() => octokit.rest.issues.listDependenciesBlockedBy(base)).catch(
        (error: unknown) => {
          ignoreCaughtError(
            'github issue dependencies in thread state procedures',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        },
      ),
      runGithub(() => octokit.rest.issues.listDependenciesBlocking(base)).catch(
        (error: unknown) => {
          ignoreCaughtError(
            'github issue dependencies in thread state procedures',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        },
      ),
    ]);
    return {
      blockedBy: (blockedBy?.data ?? []).map(mapThreadRef),
      blocking: (blocking?.data ?? []).map(mapThreadRef),
    };
  }),

  githubSetIssueDependency: protectedProcedure
    .input(
      threadInput.extend({
        /** Database id of the blocking issue (REST dependencies use ids). */
        blockedByIssueId: z.number().int().positive(),
        add: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo, issue_number: input.number };
      if (input.add) {
        await runGithub(() =>
          octokit.rest.issues.addBlockedByDependency({
            ...base,
            issue_id: input.blockedByIssueId,
          }),
        );
      } else {
        await runGithub(() =>
          octokit.rest.issues.removeDependencyBlockedBy({
            ...base,
            issue_id: input.blockedByIssueId,
          }),
        );
      }
      return { added: input.add };
    }),

  /** Timeline events (labelled, assigned, referenced, renamed, …). */
  githubThreadTimeline: protectedProcedure.input(threadInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const data = await runGithub(() =>
      octokit.paginate(octokit.rest.issues.listEventsForTimeline, {
        owner: input.owner,
        repo: input.repo,
        issue_number: input.number,
        per_page: 100,
      }),
    );
    return {
      items: data.slice(-300).map((event) => {
        const entry = event as {
          id?: number | undefined;
          event?: string;
          created_at?: string;
          actor?: { login: string; avatar_url: string } | null | undefined;
          label?: { name: string; color: string } | undefined;
          assignee?: { login: string; avatar_url: string } | null | undefined;
          rename?: { from: string; to: string };
          commit_id?: string | null;
          state_reason?: string | null;
        };
        return {
          id: entry.id ?? 0,
          event: entry.event ?? 'unknown',
          createdAt: entry.created_at ?? null,
          actor: mapUser(entry.actor),
          label: entry.label ? { name: entry.label.name, color: entry.label.color } : null,
          assignee: mapUser(entry.assignee),
          rename: entry.rename ?? null,
          commitId: entry.commit_id ?? null,
          stateReason: entry.state_reason ?? null,
        };
      }),
    };
  }),
};
