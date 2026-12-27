import { z } from 'zod';
import { omitUndefined } from '../lib/omit-undefined';
import { githubClient, mapUser, ownerRepoInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub issue / pull-request thread management (parity slice 6,
 * docs/parity/github.md §5-6; contract docs/plans/github-client.md).
 * Labels, assignees, milestones, reactions, comment edit/delete,
 * lock/pin, dependencies, timeline, PR edit/draft conversion.
 * Issues and PRs share the issues endpoints for labels/assignees/
 * milestone/lock/reactions, so one procedure set serves both.
 * Octokit server-side with the signed-in user's token; auto-MCP via
 * the integrations router spread in src/server/trpc.ts.
 */

const threadInput = ownerRepoInput.extend({ number: z.number().int().positive() });
const loginInput = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9-]+$/, 'Invalid GitHub login');
const labelNameInput = z.string().trim().min(1).max(100);
const colorInput = z
  .string()
  .trim()
  .regex(/^#?[0-9a-fA-F]{6}$/, 'Colour is a 6-digit hex value')
  .transform((value) => value.replace('#', '').toLowerCase());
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
const lockReasonInput = z.enum(['off-topic', 'too heated', 'resolved', 'spam']);

const mapLabel = (label: {
  id: number | bigint;
  name: string;
  color: string;
  description: string | null;
  default: boolean;
}) => ({
  id: Number(label.id),
  name: label.name,
  color: label.color,
  description: label.description,
  default: label.default,
});

const mapMilestone = (milestone: {
  number: number;
  title: string;
  description: string | null;
  state: string;
  open_issues: number;
  closed_issues: number;
  due_on: string | null;
}) => ({
  number: milestone.number,
  title: milestone.title,
  description: milestone.description,
  state: milestone.state,
  openIssues: milestone.open_issues,
  closedIssues: milestone.closed_issues,
  dueOn: milestone.due_on,
});

const mapReaction = (reaction: {
  id: number;
  content: string;
  user: { login: string; avatar_url: string } | null;
}) => ({ id: reaction.id, content: reaction.content, user: mapUser(reaction.user) });

const mapThreadRef = (issue: {
  number: number;
  title: string;
  state: string;
  html_url: string;
  repository_url?: string;
}) => ({
  number: issue.number,
  title: issue.title,
  state: issue.state,
  url: issue.html_url,
  repoFullName: issue.repository_url?.split('/repos/')[1] ?? null,
});

export const githubThreadsProcedures = {
  /** All labels defined on the repository. */
  githubLabels: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const data = await runGithub(() =>
      octokit.paginate(octokit.rest.issues.listLabelsForRepo, { ...input, per_page: 100 }),
    );
    return { items: data.slice(0, 500).map(mapLabel) };
  }),

  githubCreateLabel: protectedProcedure
    .input(
      ownerRepoInput.extend({
        name: labelNameInput,
        color: colorInput.default('888888'),
        description: z.string().max(100).default(''),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.createLabel(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            name: input.name,
            color: input.color,
            description: input.description || undefined,
          }),
        ),
      );
      return mapLabel(data);
    }),

  githubUpdateLabel: protectedProcedure
    .input(
      ownerRepoInput.extend({
        name: labelNameInput,
        newName: labelNameInput.optional(),
        color: colorInput.optional(),
        description: z.string().max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.updateLabel(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            name: input.name,
            new_name: input.newName,
            color: input.color,
            description: input.description,
          }),
        ),
      );
      return mapLabel(data);
    }),

  githubDeleteLabel: protectedProcedure
    .input(ownerRepoInput.extend({ name: labelNameInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() => octokit.rest.issues.deleteLabel(input));
      return { name: input.name, deleted: true };
    }),

  /** Replace the label set on an issue or pull request. */
  githubSetThreadLabels: protectedProcedure
    .input(threadInput.extend({ labels: z.array(labelNameInput).max(50) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.setLabels({
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
          labels: [...new Set(input.labels)],
        }),
      );
      return { labels: data.map(mapLabel) };
    }),

  /** Users who can be assigned in this repository. */
  githubAssignableUsers: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const data = await runGithub(() =>
      octokit.paginate(octokit.rest.issues.listAssignees, { ...input, per_page: 100 }),
    );
    return { items: data.slice(0, 500).map(mapUser).filter(Boolean) };
  }),

  githubSetAssignees: protectedProcedure
    .input(
      threadInput.extend({
        add: z.array(loginInput).max(10).default([]),
        remove: z.array(loginInput).max(10).default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo, issue_number: input.number };
      let assignees: Array<{ login: string; avatarUrl: string } | null> = [];
      if (input.add.length) {
        const { data } = await runGithub(() =>
          octokit.rest.issues.addAssignees({ ...base, assignees: input.add }),
        );
        assignees = (data.assignees ?? []).map(mapUser);
      }
      if (input.remove.length) {
        const { data } = await runGithub(() =>
          octokit.rest.issues.removeAssignees({ ...base, assignees: input.remove }),
        );
        assignees = (data.assignees ?? []).map(mapUser);
      }
      return { assignees: assignees.filter(Boolean) };
    }),

  githubMilestones: protectedProcedure
    .input(ownerRepoInput.extend({ state: z.enum(['open', 'closed', 'all']).default('all') }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        octokit.paginate(octokit.rest.issues.listMilestones, {
          owner: input.owner,
          repo: input.repo,
          state: input.state,
          per_page: 100,
        }),
      );
      return { items: data.slice(0, 500).map(mapMilestone) };
    }),

  githubCreateMilestone: protectedProcedure
    .input(
      ownerRepoInput.extend({
        title: z.string().trim().min(1).max(255),
        description: z.string().max(65_536).default(''),
        dueOn: z.string().datetime().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.createMilestone(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            title: input.title,
            description: input.description || undefined,
            due_on: input.dueOn,
          }),
        ),
      );
      return mapMilestone(data);
    }),

  githubUpdateMilestone: protectedProcedure
    .input(
      ownerRepoInput.extend({
        milestoneNumber: z.number().int().positive(),
        title: z.string().trim().min(1).max(255).optional(),
        description: z.string().max(65_536).optional(),
        state: z.enum(['open', 'closed']).optional(),
        dueOn: z.string().datetime().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.updateMilestone(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            milestone_number: input.milestoneNumber,
            title: input.title,
            description: input.description,
            state: input.state,
            due_on: input.dueOn ?? undefined,
          }),
        ),
      );
      return mapMilestone(data);
    }),

  githubDeleteMilestone: protectedProcedure
    .input(ownerRepoInput.extend({ milestoneNumber: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.issues.deleteMilestone({
          owner: input.owner,
          repo: input.repo,
          milestone_number: input.milestoneNumber,
        }),
      );
      return { milestoneNumber: input.milestoneNumber, deleted: true };
    }),

  /** Assign (or clear, with null) the milestone of an issue or PR. */
  githubSetThreadMilestone: protectedProcedure
    .input(threadInput.extend({ milestoneNumber: z.number().int().positive().nullable() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.update({
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
          milestone: input.milestoneNumber,
        }),
      );
      return { milestone: data.milestone ? mapMilestone(data.milestone) : null };
    }),

  githubUpdateComment: protectedProcedure
    .input(
      ownerRepoInput.extend({
        commentId: z.number().int().positive(),
        body: z.string().trim().min(1).max(65_536),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.issues.updateComment({
          owner: input.owner,
          repo: input.repo,
          comment_id: input.commentId,
          body: input.body,
        }),
      );
      return { id: data.id, body: data.body ?? '', updatedAt: data.updated_at };
    }),

  githubDeleteComment: protectedProcedure
    .input(ownerRepoInput.extend({ commentId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.issues.deleteComment({
          owner: input.owner,
          repo: input.repo,
          comment_id: input.commentId,
        }),
      );
      return { commentId: input.commentId, deleted: true };
    }),

  /** Reactions on an issue/PR body, or on one comment when commentId set. */
  githubReactions: protectedProcedure
    .input(threadInput.extend({ commentId: z.number().int().positive().optional() }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        input.commentId
          ? octokit.paginate(octokit.rest.reactions.listForIssueComment, {
              owner: input.owner,
              repo: input.repo,
              comment_id: input.commentId,
              per_page: 100,
            })
          : octokit.paginate(octokit.rest.reactions.listForIssue, {
              owner: input.owner,
              repo: input.repo,
              issue_number: input.number,
              per_page: 100,
            }),
      );
      return { items: data.slice(0, 500).map(mapReaction) };
    }),

  githubSetReaction: protectedProcedure
    .input(
      threadInput.extend({
        commentId: z.number().int().positive().optional(),
        content: reactionInput,
        add: z.boolean(),
        /** Existing reaction id, required when removing. */
        reactionId: z.number().int().positive().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      if (input.add) {
        const { data } = await runGithub(() =>
          input.commentId
            ? octokit.rest.reactions.createForIssueComment({
                ...base,
                comment_id: input.commentId,
                content: input.content,
              })
            : octokit.rest.reactions.createForIssue({
                ...base,
                issue_number: input.number,
                content: input.content,
              }),
        );
        return { reaction: mapReaction(data), added: true };
      }
      if (!input.reactionId) return { reaction: null, added: false };
      await runGithub(() =>
        input.commentId
          ? octokit.rest.reactions.deleteForIssueComment({
              ...base,
              comment_id: input.commentId,
              reaction_id: input.reactionId as number,
            })
          : octokit.rest.reactions.deleteForIssue({
              ...base,
              issue_number: input.number,
              reaction_id: input.reactionId as number,
            }),
      );
      return { reaction: null, added: false };
    }),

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
      runGithub(() => octokit.rest.issues.listDependenciesBlockedBy(base)).catch(() => null),
      runGithub(() => octokit.rest.issues.listDependenciesBlocking(base)).catch(() => null),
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

  /** Edit PR title/body, close/reopen (issues endpoint covers state too). */
  githubUpdatePullRequest: protectedProcedure
    .input(
      threadInput.extend({
        title: z.string().trim().min(1).max(256).optional(),
        body: z.string().max(65_536).optional(),
        state: z.enum(['open', 'closed']).optional(),
        base: z.string().trim().min(1).max(255).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.pulls.update(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            pull_number: input.number,
            title: input.title,
            body: input.body,
            state: input.state,
            base: input.base,
          }),
        ),
      );
      return { number: data.number, state: data.state, title: data.title };
    }),

  /** Convert PR to draft / mark ready for review (GraphQL). */
  githubSetPullDraft: protectedProcedure
    .input(threadInput.extend({ draft: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: pull } = await runGithub(() =>
        octokit.rest.pulls.get({
          owner: input.owner,
          repo: input.repo,
          pull_number: input.number,
        }),
      );
      await runGithub(() =>
        octokit.graphql(
          input.draft
            ? 'mutation($id: ID!) { convertPullRequestToDraft(input: { pullRequestId: $id }) { pullRequest { id } } }'
            : 'mutation($id: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $id }) { pullRequest { id } } }',
          { id: pull.node_id },
        ),
      );
      return { draft: input.draft };
    }),

  /** Delete head branch after merge / restore a deleted head branch. */
  githubSetPullHeadBranch: protectedProcedure
    .input(threadInput.extend({ deleteBranch: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: pull } = await runGithub(() =>
        octokit.rest.pulls.get({
          owner: input.owner,
          repo: input.repo,
          pull_number: input.number,
        }),
      );
      const headOwner = pull.head.repo?.owner.login ?? input.owner;
      if (input.deleteBranch) {
        await runGithub(() =>
          octokit.rest.git.deleteRef({
            owner: headOwner,
            repo: pull.head.repo?.name ?? input.repo,
            ref: `heads/${pull.head.ref}`,
          }),
        );
        return { deleted: true, restored: false, branch: pull.head.ref };
      }
      await runGithub(() =>
        octokit.rest.git.createRef({
          owner: headOwner,
          repo: pull.head.repo?.name ?? input.repo,
          ref: `refs/heads/${pull.head.ref}`,
          sha: pull.head.sha,
        }),
      );
      return { deleted: false, restored: true, branch: pull.head.ref };
    }),
};
