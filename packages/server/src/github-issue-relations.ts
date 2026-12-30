import { convertedDiscussionBody } from '@dockflow/client/lib/converted-discussion-body';
import { normaliseLinkedPullRequests } from '@dockflow/client/lib/normalise-linked-pull-requests';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { planIssueToDiscussionConversion } from '@dockflow/client/lib/plan-issue-to-discussion-conversion';
import { subIssueProgress } from '@dockflow/client/lib/sub-issue-progress';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { bodyInput, githubClient, mapUser, ownerRepoInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub issue relationships + development (parity slice 16,
 * .agents/notes/requirements/github.md §5; contract .agents/notes/plans/github-client.md):
 * sub-issues + parent (REST), issue types (GraphQL
 * updateIssueIssueType; types are organisation-defined, so a user
 * repository answers an empty type list), transfer issue (GraphQL
 * transferIssue), linked pull requests + linked development branches
 * (timeline cross-references + createLinkedBranch), and convert to
 * discussion. GitHub exposes no convert mutation, so conversion
 * recreates the discussion with attribution, cross-links both ways
 * and closes the issue as not planned — stated in the UI, never
 * presented as the native conversion. Sections GitHub may not
 * expose degrade independently. Octokit server-side with the
 * signed-in user's token; auto-MCP via the integrations spread.
 */

type Octokit = Awaited<ReturnType<typeof githubClient>>;

const issueInput = ownerRepoInput.extend({ number: z.number().int().positive() });
const nodeIdInput = z.string().trim().min(1).max(200);

function statusOf(error: unknown): number | undefined {
  return (error as { status?: number | undefined })?.status;
}

interface IssueRef {
  id: number;
  number: number;
  title: string;
  state: string;
  url: string;
  repoFullName: string | null;
  assignees: Array<{ login: string; avatarUrl: string } | null>;
}

function mapIssueRef(issue: {
  id: number | bigint;
  number: number;
  title: string;
  state: string;
  html_url: string;
  repository_url?: string | undefined;
  assignees?: Array<{ login: string; avatar_url: string }> | null | undefined;
}): IssueRef {
  return {
    id: Number(issue.id),
    number: issue.number,
    title: issue.title,
    state: issue.state,
    url: issue.html_url,
    repoFullName: issue.repository_url?.split('/repos/')[1] ?? null,
    assignees: (issue.assignees ?? []).map((assignee) => mapUser(assignee)),
  };
}

async function issueNodeId(
  octokit: Octokit,
  owner: string,
  repo: string,
  number: number,
): Promise<string> {
  const { data } = await runGithub(() =>
    octokit.rest.issues.get({ owner, repo, issue_number: number }),
  );
  if (!data.node_id) {
    throw new TRPCError({ code: 'BAD_GATEWAY', message: 'Issue carries no node id' });
  }
  return data.node_id;
}

interface RelationsGraphql {
  repository: {
    id: string;
    issue: {
      id: string;
      issueType: {
        id: string;
        name: string;
        description: string | null;
        color: string | null;
      } | null;
      linkedBranches: {
        nodes: Array<{
          ref: { name: string } | null;
          repository: { nameWithOwner: string } | null;
        } | null>;
      } | null;
      timelineItems: {
        nodes: Array<{
          createdAt: string;
          source?: Record<string, unknown> | null;
          subject?: Record<string, unknown> | null;
        } | null>;
      } | null;
    } | null;
  } | null;
}

async function relationsGraphql(
  octokit: Octokit,
  owner: string,
  repo: string,
  number: number,
): Promise<RelationsGraphql['repository']> {
  try {
    const data = await runGithub(() =>
      octokit.graphql<RelationsGraphql>(
        `query ($owner: String!, $repo: String!, $number: Int!) {
          repository(owner: $owner, name: $repo) {
            id
            issue(number: $number) {
              id
              issueType { id name description color }
              linkedBranches(first: 20) {
                nodes { ref { name } repository { nameWithOwner } }
              }
              timelineItems(first: 100, itemTypes: [CROSS_REFERENCED_EVENT, CONNECTED_EVENT]) {
                nodes {
                  __typename
                  createdAt
                  ... on CrossReferencedEvent {
                    source {
                      __typename
                      ... on PullRequest {
                        number title state merged url
                        repository { nameWithOwner }
                      }
                    }
                  }
                  ... on ConnectedEvent {
                    subject {
                      __typename
                      ... on PullRequest {
                        number title state merged url
                        repository { nameWithOwner }
                      }
                    }
                  }
                }
              }
            }
          }
        }`,
        { owner, repo, number },
      ),
    );
    return data.repository;
  } catch (error) {
    ignoreCaughtError(
      'data in github issue relations',
      error,
      'optional remote data; the fallback renders without it',
    );
    return null;
  }
}

interface IssueTypeNode {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  isEnabled: boolean;
}

/** Issue types are organisation-defined; user repos have none. */
async function organisationIssueTypes(octokit: Octokit, owner: string): Promise<IssueTypeNode[]> {
  try {
    const data = await runGithub(() =>
      octokit.graphql<{
        organization: { issueTypes: { nodes: Array<IssueTypeNode | null> } | null } | null;
      }>(
        `query ($owner: String!) {
          organization(login: $owner) {
            issueTypes(first: 50) {
              nodes { id name description color isEnabled }
            }
          }
        }`,
        { owner },
      ),
    );
    return (data.organization?.issueTypes?.nodes ?? []).filter(
      (node): node is IssueTypeNode => node !== null && node.isEnabled,
    );
  } catch (error) {
    ignoreCaughtError(
      'data in github issue relations',
      error,
      'optional remote data; the fallback renders without it',
    );
    return [];
  }
}

export const githubIssueRelationsProcedures = {
  githubIssueRelations: protectedProcedure.input(issueInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const base = { owner: input.owner, repo: input.repo };
    const [subIssues, parent, graphql, issueTypes] = await Promise.all([
      runGithub(() =>
        octokit.paginate(octokit.rest.issues.listSubIssues, {
          ...base,
          issue_number: input.number,
          per_page: 100,
        }),
      )
        .then((items) => items.slice(0, 200).map(mapIssueRef))
        .catch((error: unknown) => {
          ignoreCaughtError(
            'github issue relations',
            error,
            'optional remote data; the fallback renders without it',
          );
          return [] as IssueRef[];
        }),
      octokit.rest.issues
        .getParent({ ...base, issue_number: input.number })
        .then(({ data }) => mapIssueRef(data))
        .catch((error: unknown) => {
          if (statusOf(error) === 404) return null;
          throw error;
        }),
      relationsGraphql(octokit, input.owner, input.repo, input.number),
      organisationIssueTypes(octokit, input.owner),
    ]);
    const issue = graphql?.issue ?? null;
    return {
      parent,
      subIssues,
      progress: subIssueProgress(subIssues),
      issueType: issue?.issueType ?? null,
      issueTypes,
      linkedBranches: (issue?.linkedBranches?.nodes ?? [])
        .filter((node) => node?.ref?.name)
        .map((node) => ({
          name: node?.ref?.name ?? '',
          repoFullName: node?.repository?.nameWithOwner ?? `${input.owner}/${input.repo}`,
        })),
      linkedPullRequests: normaliseLinkedPullRequests(
        (issue?.timelineItems?.nodes ?? []) as Parameters<typeof normaliseLinkedPullRequests>[0],
      ),
    };
  }),

  githubAddSubIssue: protectedProcedure
    .input(
      issueInput.extend({
        subOwner: ownerRepoInput.shape.owner,
        subRepo: ownerRepoInput.shape.repo,
        subNumber: z.number().int().positive(),
        replaceParent: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: sub } = await runGithub(() =>
        octokit.rest.issues.get({
          owner: input.subOwner,
          repo: input.subRepo,
          issue_number: input.subNumber,
        }),
      );
      if (sub.pull_request) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'A pull request cannot be a sub-issue',
        });
      }
      const { data } = await runGithub(() =>
        octokit.rest.issues.addSubIssue({
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
          sub_issue_id: Number(sub.id),
          replace_parent: input.replaceParent,
        }),
      );
      return { subIssue: mapIssueRef(data) };
    }),

  githubRemoveSubIssue: protectedProcedure
    .input(
      issueInput.extend({
        subOwner: ownerRepoInput.shape.owner,
        subRepo: ownerRepoInput.shape.repo,
        subNumber: z.number().int().positive(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: sub } = await runGithub(() =>
        octokit.rest.issues.get({
          owner: input.subOwner,
          repo: input.subRepo,
          issue_number: input.subNumber,
        }),
      );
      await runGithub(() =>
        octokit.rest.issues.removeSubIssue({
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
          sub_issue_id: Number(sub.id),
        }),
      );
      return { removed: input.subNumber };
    }),

  githubCreateSubIssue: protectedProcedure
    .input(
      issueInput.extend({
        title: z.string().trim().min(1).max(256),
        body: bodyInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data: created } = await runGithub(() =>
        octokit.rest.issues.create(
          omitUndefined({
            owner: input.owner,
            repo: input.repo,
            title: input.title,
            body: input.body || undefined,
          }),
        ),
      );
      const { data } = await runGithub(() =>
        octokit.rest.issues.addSubIssue({
          owner: input.owner,
          repo: input.repo,
          issue_number: input.number,
          sub_issue_id: Number(created.id),
        }),
      );
      return { subIssue: mapIssueRef(data) };
    }),

  githubSetIssueType: protectedProcedure
    .input(issueInput.extend({ issueTypeId: nodeIdInput.nullable() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const issueId = await issueNodeId(octokit, input.owner, input.repo, input.number);
      const data = await runGithub(() =>
        octokit.graphql<{
          updateIssueIssueType: {
            issue: {
              issueType: { id: string; name: string; color: string | null } | null;
            } | null;
          } | null;
        }>(
          `mutation ($issueId: ID!, $issueTypeId: ID) {
            updateIssueIssueType(input: { issueId: $issueId, issueTypeId: $issueTypeId }) {
              issue { issueType { id name color } }
            }
          }`,
          { issueId, issueTypeId: input.issueTypeId },
        ),
      );
      return { issueType: data.updateIssueIssueType?.issue?.issueType ?? null };
    }),

  githubTransferIssue: protectedProcedure
    .input(
      issueInput.extend({
        targetOwner: ownerRepoInput.shape.owner,
        targetRepo: ownerRepoInput.shape.repo,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      if (input.targetOwner === input.owner && input.targetRepo === input.repo) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Target repository is the current repository',
        });
      }
      const [issueId, target] = await Promise.all([
        issueNodeId(octokit, input.owner, input.repo, input.number),
        runGithub(() =>
          octokit.rest.repos.get({ owner: input.targetOwner, repo: input.targetRepo }),
        ),
      ]);
      const data = await runGithub(() =>
        octokit.graphql<{
          transferIssue: {
            issue: { number: number; url: string; repository: { nameWithOwner: string } } | null;
          } | null;
        }>(
          `mutation ($issueId: ID!, $repositoryId: ID!) {
            transferIssue(input: { issueId: $issueId, repositoryId: $repositoryId }) {
              issue { number url repository { nameWithOwner } }
            }
          }`,
          { issueId, repositoryId: target.data.node_id },
        ),
      );
      const transferred = data.transferIssue?.issue;
      if (!transferred) {
        throw new TRPCError({ code: 'BAD_GATEWAY', message: 'Transfer returned no issue' });
      }
      return {
        number: transferred.number,
        url: transferred.url,
        repoFullName: transferred.repository.nameWithOwner,
      };
    }),

  githubCreateLinkedBranch: protectedProcedure
    .input(
      issueInput.extend({
        name: z
          .string()
          .trim()
          .min(1)
          .max(200)
          .regex(/^[A-Za-z0-9._/-]+$/, 'Invalid branch name'),
        baseRef: z.string().trim().min(1).max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      const baseRef =
        input.baseRef ?? (await runGithub(() => octokit.rest.repos.get(base))).data.default_branch;
      const [{ data: branch }, issueId, repo] = await Promise.all([
        runGithub(() => octokit.rest.repos.getBranch({ ...base, branch: baseRef })),
        issueNodeId(octokit, input.owner, input.repo, input.number),
        runGithub(() => octokit.rest.repos.get(base)),
      ]);
      const data = await runGithub(() =>
        octokit.graphql<{
          createLinkedBranch: {
            linkedBranch: { ref: { name: string } | null } | null;
          } | null;
        }>(
          `mutation ($issueId: ID!, $oid: GitObjectID!, $name: String!, $repositoryId: ID!) {
            createLinkedBranch(
              input: { issueId: $issueId, oid: $oid, name: $name, repositoryId: $repositoryId }
            ) {
              linkedBranch { ref { name } }
            }
          }`,
          {
            issueId,
            oid: branch.commit.sha,
            name: input.name,
            repositoryId: repo.data.node_id,
          },
        ),
      );
      return {
        branch: data.createLinkedBranch?.linkedBranch?.ref?.name ?? input.name,
        baseRef,
      };
    }),

  githubConvertIssueToDiscussion: protectedProcedure
    .input(issueInput.extend({ categoryId: nodeIdInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const base = { owner: input.owner, repo: input.repo };
      const [{ data: issue }, repo] = await Promise.all([
        runGithub(() => octokit.rest.issues.get({ ...base, issue_number: input.number })),
        runGithub(() => octokit.rest.repos.get(base)),
      ]);
      // Fail-closed preflight (PLAN row 91): no native convert API
      // exists, so refuse PRs, locked issues, disabled Discussions
      // and foreign category ids before creating anything.
      const categories = await runGithub(() =>
        octokit.graphql<{
          repository: {
            hasDiscussionsEnabled: boolean;
            discussionCategories: { nodes: Array<{ id: string } | null> };
          } | null;
        }>(
          `query($owner: String!, $name: String!) {
            repository(owner: $owner, name: $name) {
              hasDiscussionsEnabled
              discussionCategories(first: 100) { nodes { id } }
            }
          }`,
          { owner: input.owner, name: input.repo },
        ),
      );
      const plan = planIssueToDiscussionConversion({
        isPullRequest: Boolean(issue.pull_request),
        locked: Boolean(issue.locked),
        discussionsEnabled: categories.repository?.hasDiscussionsEnabled ?? false,
        categoryId: input.categoryId,
        categoryIds: (categories.repository?.discussionCategories.nodes ?? [])
          .filter((node) => node != null)
          .map((node) => node.id),
        commentCount: issue.comments,
      });
      if (!plan.ok) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: plan.errors.join(' ') });
      }
      const created = await runGithub(() =>
        octokit.graphql<{
          createDiscussion: {
            discussion: { number: number; url: string; title: string } | null;
          } | null;
        }>(
          `mutation ($repositoryId: ID!, $categoryId: ID!, $title: String!, $body: String!) {
            createDiscussion(
              input: {
                repositoryId: $repositoryId
                categoryId: $categoryId
                title: $title
                body: $body
              }
            ) {
              discussion { number url title }
            }
          }`,
          {
            repositoryId: repo.data.node_id,
            categoryId: input.categoryId,
            title: issue.title,
            body: convertedDiscussionBody({
              issueUrl: issue.html_url,
              authorLogin: issue.user?.login ?? null,
              body: issue.body ?? '',
              commentCount: issue.comments,
            }),
          },
        ),
      );
      const discussion = created.createDiscussion?.discussion;
      if (!discussion) {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: 'Discussion creation returned nothing',
        });
      }
      // Cross-link + close; failures here leave a usable discussion,
      // so they surface as warnings instead of failing the conversion.
      const warnings: string[] = [];
      try {
        await octokit.rest.issues.createComment({
          ...base,
          issue_number: input.number,
          body: `Converted to a discussion: ${discussion.url}`,
        });
      } catch {
        warnings.push('Could not comment the discussion link on the issue');
      }
      try {
        await octokit.rest.issues.update({
          ...base,
          issue_number: input.number,
          state: 'closed',
          state_reason: 'not_planned',
        });
      } catch {
        warnings.push('Could not close the original issue');
      }
      return { discussion, warnings, plan };
    }),
};
