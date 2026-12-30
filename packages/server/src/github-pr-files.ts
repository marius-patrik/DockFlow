import { isCopilotLogin } from '@dockflow/client/lib/is-copilot-login';
import { normaliseViewedState } from '@dockflow/client/lib/normalise-viewed-state';
import { z } from 'zod';
import { githubClient, ownerRepoInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * PR detail completion procedures (Repository parity slice 20,
 * .agents/notes/requirements/github.md §5/§6): viewed-file state through the same
 * GraphQL mutations github.com uses (markFileAsViewed /
 * unmarkFileAsViewed, viewerViewedState on the files connection),
 * assignable actors including Copilot (suggestedActors +
 * addAssigneesToAssignable — REST assignees cannot assign the
 * Copilot coding agent), and the PR-detail project picker
 * (projectItems on the PR, repository projectsV2, add/remove item).
 * Same rules as packages/server/src/github.ts: Octokit server-side, zod
 * inputs, caps; auto-projected as MCP tools.
 */

const threadInput = ownerRepoInput.extend({ number: z.number().int().positive() });
const pathInput = z.string().trim().min(1).max(1024);
const nodeIdInput = z.string().trim().min(1).max(200);

interface PrNode {
  id: string;
  files?: {
    totalCount: number;
    nodes: Array<{ path: string; viewerViewedState: string } | null>;
  };
  projectItems?: {
    nodes: Array<{
      id: string;
      project: { id: string; title: string; number: number; url: string; closed: boolean };
    } | null>;
  };
}

async function pullRequestNode(
  octokit: Awaited<ReturnType<typeof githubClient>>,
  owner: string,
  repo: string,
  number: number,
  fields: string,
): Promise<PrNode> {
  const data = await runGithub(() =>
    octokit.graphql<{ repository: { pullRequest: PrNode } }>(
      `query($owner: String!, $repo: String!, $number: Int!) {
        repository(owner: $owner, name: $repo) {
          pullRequest(number: $number) { id ${fields} }
        }
      }`,
      { owner, repo, number },
    ),
  );
  return data.repository.pullRequest;
}

export const githubPrFilesProcedures = {
  /** Per-file viewed state for the signed-in viewer, keyed by path. */
  githubPrViewedFiles: protectedProcedure.input(threadInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const pr = await pullRequestNode(
      octokit,
      input.owner,
      input.repo,
      input.number,
      'files(first: 100) { totalCount nodes { path viewerViewedState } }',
    );
    const states: Record<string, string> = {};
    for (const node of pr.files?.nodes ?? [])
      if (node) states[node.path] = normaliseViewedState(node.viewerViewedState);
    return { pullRequestId: pr.id, totalCount: pr.files?.totalCount ?? 0, states };
  }),

  /** Mark/unmark one PR file as viewed (syncs with github.com). */
  githubPrSetFileViewed: protectedProcedure
    .input(threadInput.extend({ path: pathInput, viewed: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const pr = await pullRequestNode(octokit, input.owner, input.repo, input.number, '');
      const mutation = input.viewed ? 'markFileAsViewed' : 'unmarkFileAsViewed';
      await runGithub(() =>
        octokit.graphql(
          `mutation($input: ${input.viewed ? 'MarkFileAsViewedInput' : 'UnmarkFileAsViewedInput'}!) {
            ${mutation}(input: $input) { clientMutationId }
          }`,
          { input: { pullRequestId: pr.id, path: input.path } },
        ),
      );
      return { path: input.path, viewed: input.viewed };
    }),

  /**
   * Assignable actors for a thread, Copilot included. REST
   * listAssignees never returns the Copilot coding agent;
   * suggestedActors with CAN_BE_ASSIGNED does where the repo has
   * Copilot enabled.
   */
  githubSuggestedActors: protectedProcedure.input(ownerRepoInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const data = await runGithub(() =>
      octokit.graphql<{
        repository: {
          suggestedActors: {
            nodes: Array<{
              id: string;
              login: string;
              avatarUrl: string;
              __typename: string;
            } | null>;
          };
        };
      }>(
        `query($owner: String!, $repo: String!) {
          repository(owner: $owner, name: $repo) {
            suggestedActors(first: 100, capabilities: CAN_BE_ASSIGNED) {
              nodes { id login avatarUrl __typename }
            }
          }
        }`,
        { owner: input.owner, repo: input.repo },
      ),
    );
    const items = (data.repository.suggestedActors.nodes ?? [])
      .filter((node): node is NonNullable<typeof node> => Boolean(node))
      .map((node) => ({
        id: node.id,
        login: node.login,
        avatarUrl: node.avatarUrl,
        kind: node.__typename,
        copilot: isCopilotLogin(node.login),
      }))
      .sort((a, b) => Number(b.copilot) - Number(a.copilot) || a.login.localeCompare(b.login));
    return { items, copilotAvailable: items.some((item) => item.copilot) };
  }),

  /**
   * Assign/unassign actors by node id (the Copilot path; assigning
   * Copilot to an issue starts a coding-agent session, exactly as
   * on github.com). Works for issues and PRs.
   */
  githubAssignActors: protectedProcedure
    .input(
      threadInput.extend({
        kind: z.enum(['issue', 'pull']),
        addActorIds: z.array(nodeIdInput).max(10).default([]),
        removeActorIds: z.array(nodeIdInput).max(10).default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const field = input.kind === 'pull' ? 'pullRequest' : 'issue';
      const data = await runGithub(() =>
        octokit.graphql<{
          repository: { [key: string]: { id: string; assignees: { nodes: unknown[] } } };
        }>(
          `query($owner: String!, $repo: String!, $number: Int!) {
            repository(owner: $owner, name: $repo) {
              ${field}(number: $number) { id }
            }
          }`,
          { owner: input.owner, repo: input.repo, number: input.number },
        ),
      );
      const assignableId = data.repository[field]?.id;
      const apply = async (mutation: string, actorIds: string[]) => {
        if (!actorIds.length) return;
        await runGithub(() =>
          octokit.graphql(
            `mutation($input: ${mutation === 'addAssigneesToAssignable' ? 'AddAssigneesToAssignableInput' : 'RemoveAssigneesFromAssignableInput'}!) {
              ${mutation}(input: $input) { clientMutationId }
            }`,
            { input: { assignableId, assigneeIds: actorIds } },
          ),
        );
      };
      await apply('addAssigneesToAssignable', input.addActorIds);
      await apply('removeAssigneesFromAssignable', input.removeActorIds);
      return { added: input.addActorIds.length, removed: input.removeActorIds.length };
    }),

  /** Projects linked to this PR plus the repo's projects for the picker. */
  githubPrProjects: protectedProcedure.input(threadInput).query(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const data = await runGithub(() =>
      octokit.graphql<{
        repository: {
          pullRequest: PrNode;
          projectsV2: {
            nodes: Array<{
              id: string;
              title: string;
              number: number;
              url: string;
              closed: boolean;
            } | null>;
          };
        };
      }>(
        `query($owner: String!, $repo: String!, $number: Int!) {
          repository(owner: $owner, name: $repo) {
            pullRequest(number: $number) {
              id
              projectItems(first: 50) {
                nodes { id project { id title number url closed } }
              }
            }
            projectsV2(first: 50, orderBy: {field: UPDATED_AT, direction: DESC}) {
              nodes { id title number url closed }
            }
          }
        }`,
        { owner: input.owner, repo: input.repo, number: input.number },
      ),
    );
    const linked = (data.repository.pullRequest.projectItems?.nodes ?? [])
      .filter((node): node is NonNullable<typeof node> => Boolean(node))
      .map((node) => ({ itemId: node.id, ...node.project }));
    const linkedIds = new Set(linked.map((entry) => entry.id));
    const available = (data.repository.projectsV2.nodes ?? [])
      .filter((node): node is NonNullable<typeof node> => node !== null && !node.closed)
      .map((node) => ({ ...node, linked: linkedIds.has(node.id) }));
    return { pullRequestId: data.repository.pullRequest.id, linked, available };
  }),

  /** Add this PR to a project, or remove its item from one. */
  githubPrSetProject: protectedProcedure
    .input(
      threadInput.extend({
        projectId: nodeIdInput,
        itemId: nodeIdInput.optional(),
        linked: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      if (input.linked) {
        const pr = await pullRequestNode(octokit, input.owner, input.repo, input.number, '');
        const data = await runGithub(() =>
          octokit.graphql<{ addProjectV2ItemById: { item: { id: string } } }>(
            'mutation($input: AddProjectV2ItemByIdInput!) { addProjectV2ItemById(input: $input) { item { id } } }',
            { input: { projectId: input.projectId, contentId: pr.id } },
          ),
        );
        return { linked: true, itemId: data.addProjectV2ItemById.item.id };
      }
      if (!input.itemId) return { linked: false, itemId: null };
      await runGithub(() =>
        octokit.graphql(
          'mutation($input: DeleteProjectV2ItemInput!) { deleteProjectV2Item(input: $input) { deletedItemId } }',
          { input: { projectId: input.projectId, itemId: input.itemId } },
        ),
      );
      return { linked: false, itemId: null };
    }),
};
