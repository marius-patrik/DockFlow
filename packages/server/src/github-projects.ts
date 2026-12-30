import { z } from 'zod';
import { degradedGithubProjectsResult } from './degraded-github-projects-result';
import { githubClient, ownerRepoInput, runGithub } from './github';
import { GithubProjectsFailureCache, type GithubProjectsResult } from './github-projects-errors';
import {
  PROJECT_FIELD_FRAGMENT as FIELD_FRAGMENT,
  type RawField,
  type RawItem,
  type RawSummary,
  PROJECT_SUMMARY_FRAGMENT as SUMMARY_FRAGMENT,
} from './github-projects-graphql';
import { mapField } from './map-field';
import { mapItem } from './map-item';
import { mapSummary } from './map-summary';
import { protectedProcedure } from './procedure';

/**
 * GitHub Projects (ProjectV2) procedures (parity slice 11,
 * .agents/notes/requirements/github.md §13; contract .agents/notes/plans/github-client.md).
 * GraphQL server-side with the signed-in user's token; auto-MCP via the
 * integrations router spread in packages/server/src/trpc.ts. Views and workflows
 * are read-only in GitHub's GraphQL API (workflow delete excepted);
 * the client renders board/table/roadmap from the view data returned
 * here and parity annotates the creation gap honestly.
 */

const nodeId = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_+/=-]+$/, 'Invalid GitHub node id');
const login = z
  .string()
  .trim()
  .min(1)
  .max(39)
  .regex(/^[A-Za-z0-9-]+$/, 'Invalid GitHub login');
const projectIdInput = z.object({ projectId: nodeId });

type Octokit = Awaited<ReturnType<typeof githubClient>>;

async function resolveOwnerId(octokit: Octokit, ownerLogin?: string): Promise<string> {
  if (!ownerLogin) {
    const data = await runGithub(() =>
      octokit.graphql<{ viewer: { id: string } }>('query { viewer { id } }'),
    );
    return data.viewer.id;
  }
  const data = await runGithub(() =>
    octokit.graphql<{ repositoryOwner: { id: string } | null }>(
      'query($login: String!) { repositoryOwner(login: $login) { id } }',
      { login: ownerLogin },
    ),
  );
  if (!data.repositoryOwner) throw new Error(`GitHub owner ${ownerLogin} not found.`);
  return data.repositoryOwner.id;
}

async function resolveRepoId(octokit: Octokit, owner: string, repo: string): Promise<string> {
  const data = await runGithub(() =>
    octokit.graphql<{ repository: { id: string } | null }>(
      'query($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { id } }',
      { owner, repo },
    ),
  );
  if (!data.repository) throw new Error(`Repository ${owner}/${repo} not found.`);
  return data.repository.id;
}

const optionInput = z.object({
  id: z.string().max(100).optional(),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(255).default(''),
  color: z
    .enum(['GRAY', 'BLUE', 'GREEN', 'YELLOW', 'ORANGE', 'RED', 'PINK', 'PURPLE'])
    .default('GRAY'),
});

const projectsFailureCache = new GithubProjectsFailureCache<ReturnType<typeof mapSummary>>();

type GithubProjectsInput = {
  scope: 'viewer' | 'owner' | 'repo';
  owner?: string | undefined;
  repo?: string | undefined;
  query: string;
  state: 'OPEN' | 'CLOSED' | 'ALL';
};

async function listGithubProjects(
  ctx: { headers: Headers; session: { user: { id: string } } },
  input: GithubProjectsInput,
): Promise<GithubProjectsResult<ReturnType<typeof mapSummary>>> {
  const octokit = await githubClient(ctx.headers, ctx.session.user.id);
  const connection = `projectsV2(first: 50, query: $query, orderBy: {field: UPDATED_AT, direction: DESC}${
    input.state === 'ALL' ? '' : ', filterBy: {state: $state}'
  }) { totalCount nodes { ...ProjectSummaryParts } }`;
  const variables = {
    query: input.query,
    ...(input.state === 'ALL' ? {} : { state: input.state }),
    ...(input.scope !== 'viewer' ? { owner: input.owner ?? '' } : {}),
    ...(input.scope === 'repo' ? { repo: input.repo ?? '' } : {}),
  };
  const query =
    input.scope === 'repo'
      ? `query($owner: String!, $repo: String!, $query: String!${input.state === 'ALL' ? '' : ', $state: ProjectV2State'}) {
           repository(owner: $owner, name: $repo) { ${connection} } } ${SUMMARY_FRAGMENT}`
      : input.scope === 'owner'
        ? `query($owner: String!, $query: String!${input.state === 'ALL' ? '' : ', $state: ProjectV2State'}) {
             repositoryOwner(login: $owner) {
               ... on User { ${connection} }
               ... on Organization { ${connection} }
             } } ${SUMMARY_FRAGMENT}`
        : `query($query: String!${input.state === 'ALL' ? '' : ', $state: ProjectV2State'}) {
             viewer { ${connection} } } ${SUMMARY_FRAGMENT}`;
  // Deliberately not runGithub: the caller classifies the raw upstream
  // error (status, GraphQL error types) into a degraded result.
  const data = await octokit.graphql<
    Record<string, { projectsV2?: { totalCount: number; nodes: Array<RawSummary | null> } } | null>
  >(query, variables);
  const holder = data.viewer ?? data.repositoryOwner ?? data.repository;
  if (!holder?.projectsV2) {
    // Null holder with no GraphQL error: owner/repo does not exist or
    // is not visible to this connection. Honest error, not empty list.
    return degradedGithubProjectsResult<ReturnType<typeof mapSummary>>({
      errors: [{ type: 'NOT_FOUND', message: 'Owner or repository not found.' }],
    });
  }
  const nodes = holder.projectsV2.nodes ?? [];
  return {
    totalCount: holder.projectsV2.totalCount ?? 0,
    projects: nodes.filter((node): node is RawSummary => Boolean(node)).map(mapSummary),
    error: null,
  };
}

export const githubProjectsProcedures = {
  githubProjects: protectedProcedure
    .input(
      z.object({
        scope: z.enum(['viewer', 'owner', 'repo']).default('viewer'),
        owner: login.optional(),
        repo: z.string().trim().max(100).optional(),
        query: z.string().max(200).default(''),
        state: z.enum(['OPEN', 'CLOSED', 'ALL']).default('ALL'),
      }),
    )
    .query(async ({ ctx, input }) => {
      // Expected upstream/auth failures (missing project scope on an
      // older connection, expired token, rate limit, unknown repo)
      // degrade to an empty list + classified error instead of a 502;
      // see github-projects-errors.ts. Repeat failures within the TTL
      // are served from the negative cache, not re-sent to GitHub.
      const cacheKey = `${ctx.session.user.id}:${JSON.stringify(input)}`;
      const cached = projectsFailureCache.get(cacheKey);
      if (cached) return cached;
      try {
        const result = await listGithubProjects(ctx, input);
        projectsFailureCache.clear(cacheKey);
        return result;
      } catch (error) {
        const degraded = degradedGithubProjectsResult<ReturnType<typeof mapSummary>>(error);
        projectsFailureCache.set(cacheKey, degraded);
        return degraded;
      }
    }),

  githubProject: protectedProcedure
    .input(projectIdInput.extend({ archived: z.boolean().default(false) }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        octokit.graphql<{
          node:
            | (RawSummary & {
                readme: string | null;
                viewerCanUpdate: boolean;
                fields: { nodes: Array<RawField | null> };
                views: {
                  nodes: Array<{
                    id: string;
                    name: string;
                    number: number;
                    layout: string;
                    filter: string | null;
                    fields: { nodes: Array<RawField | null> } | null;
                    groupByFields: { nodes: Array<RawField | null> } | null;
                    verticalGroupByFields: { nodes: Array<RawField | null> } | null;
                    sortByFields: {
                      nodes: Array<{ direction: string; field: RawField } | null>;
                    } | null;
                  } | null>;
                };
                workflows: {
                  nodes: Array<{
                    id: string;
                    name: string;
                    number: number;
                    enabled: boolean;
                  } | null>;
                };
                repositories: { nodes: Array<{ nameWithOwner: string; url: string } | null> };
                statusUpdates: {
                  nodes: Array<{
                    id: string;
                    body: string | null;
                    status: string | null;
                    startDate: string | null;
                    targetDate: string | null;
                    createdAt: string;
                    creator: { login: string; avatarUrl: string } | null;
                  } | null>;
                };
                items: { totalCount: number; nodes: Array<RawItem | null> };
              })
            | null;
        }>(
          `query($id: ID!, $archivedStates: [ProjectV2ItemArchivedState!]) {
            node(id: $id) {
              ... on ProjectV2 {
                ...ProjectSummaryParts
                readme viewerCanUpdate
                fields(first: 50) { nodes { ...ProjectFieldParts } }
                views(first: 20) {
                  nodes {
                    id name number layout filter
                    fields(first: 50) { nodes { ...ProjectFieldParts } }
                    groupByFields(first: 5) { nodes { ...ProjectFieldParts } }
                    verticalGroupByFields(first: 5) { nodes { ...ProjectFieldParts } }
                    sortByFields(first: 10) {
                      nodes { direction field { ...ProjectFieldParts } }
                    }
                  }
                }
                workflows(first: 50) { nodes { id name number enabled } }
                repositories(first: 20) { nodes { nameWithOwner url } }
                statusUpdates(first: 10) {
                  nodes {
                    id body status startDate targetDate createdAt
                    creator { login avatarUrl }
                  }
                }
                items(first: 100, archivedStates: $archivedStates) {
                  totalCount
                  nodes {
                    id type isArchived
                    content {
                      __typename
                      ... on Issue {
                        id title body number state url
                        repository { nameWithOwner }
                        assignees(first: 10) { nodes { login avatarUrl } }
                        labels(first: 10) { nodes { name color } }
                      }
                      ... on PullRequest {
                        id title body number state url
                        repository { nameWithOwner }
                        assignees(first: 10) { nodes { login avatarUrl } }
                        labels(first: 10) { nodes { name color } }
                      }
                      ... on DraftIssue {
                        id title body
                        assignees(first: 10) { nodes { login avatarUrl } }
                      }
                    }
                    fieldValues(first: 50) {
                      nodes {
                        __typename
                        ... on ProjectV2ItemFieldTextValue { text field { ...ProjectFieldParts } }
                        ... on ProjectV2ItemFieldNumberValue { number field { ...ProjectFieldParts } }
                        ... on ProjectV2ItemFieldDateValue { date field { ...ProjectFieldParts } }
                        ... on ProjectV2ItemFieldSingleSelectValue { name optionId field { ...ProjectFieldParts } }
                        ... on ProjectV2ItemFieldIterationValue { title iterationId field { ...ProjectFieldParts } }
                        ... on ProjectV2ItemFieldLabelValue {
                          labels(first: 10) { nodes { name color } }
                          field { ...ProjectFieldParts }
                        }
                        ... on ProjectV2ItemFieldUserValue {
                          users(first: 10) { nodes { login avatarUrl } }
                          field { ...ProjectFieldParts }
                        }
                        ... on ProjectV2ItemFieldMilestoneValue {
                          milestone { title }
                          field { ...ProjectFieldParts }
                        }
                        ... on ProjectV2ItemFieldRepositoryValue {
                          repository { nameWithOwner }
                          field { ...ProjectFieldParts }
                        }
                        ... on ProjectV2ItemFieldPullRequestValue {
                          pullRequests(first: 5) { nodes { number title } }
                          field { ...ProjectFieldParts }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
          ${SUMMARY_FRAGMENT}
          ${FIELD_FRAGMENT}`,
          {
            id: input.projectId,
            archivedStates: input.archived ? ['ARCHIVED', 'NOT_ARCHIVED'] : ['NOT_ARCHIVED'],
          },
        ),
      );
      if (!data.node) throw new Error('Project not found or not accessible.');
      const node = data.node;
      const mapFields = (nodes: Array<RawField | null> | undefined) =>
        (nodes ?? []).filter((field): field is RawField => Boolean(field?.id)).map(mapField);
      return {
        project: {
          ...mapSummary(node),
          readme: node.readme ?? '',
          viewerCanUpdate: node.viewerCanUpdate,
        },
        fields: mapFields(node.fields.nodes),
        views: node.views.nodes
          .filter((view): view is NonNullable<typeof view> => Boolean(view))
          .map((view) => ({
            id: view.id,
            name: view.name,
            number: view.number,
            layout: view.layout,
            filter: view.filter ?? '',
            fieldIds: mapFields(view.fields?.nodes).map((field) => field.id),
            groupByFieldIds: mapFields(view.groupByFields?.nodes).map((field) => field.id),
            verticalGroupByFieldIds: mapFields(view.verticalGroupByFields?.nodes).map(
              (field) => field.id,
            ),
            sortBy: (view.sortByFields?.nodes ?? [])
              .filter((sort): sort is NonNullable<typeof sort> => Boolean(sort?.field?.id))
              .map((sort) => ({ direction: sort.direction, fieldId: sort.field.id ?? '' })),
          })),
        workflows: node.workflows.nodes.filter(
          (workflow): workflow is NonNullable<typeof workflow> => Boolean(workflow),
        ),
        repositories: node.repositories.nodes.filter((repo): repo is NonNullable<typeof repo> =>
          Boolean(repo),
        ),
        statusUpdates: node.statusUpdates.nodes
          .filter((update): update is NonNullable<typeof update> => Boolean(update))
          .map((update) => ({ ...update, body: update.body ?? '' })),
        itemTotal: node.items.totalCount,
        items: node.items.nodes.filter((item): item is RawItem => Boolean(item)).map(mapItem),
      };
    }),

  githubCreateProject: protectedProcedure
    .input(
      z.object({
        title: z.string().trim().min(1).max(200),
        ownerLogin: login.optional(),
        repository: ownerRepoInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const ownerId = await resolveOwnerId(octokit, input.ownerLogin);
      const repositoryId = input.repository
        ? await resolveRepoId(octokit, input.repository.owner, input.repository.repo)
        : undefined;
      const data = await runGithub(() =>
        octokit.graphql<{ createProjectV2: { projectV2: RawSummary } }>(
          `mutation($input: CreateProjectV2Input!) {
             createProjectV2(input: $input) { projectV2 { ...ProjectSummaryParts } } }
           ${SUMMARY_FRAGMENT}`,
          { input: { ownerId, title: input.title, repositoryId } },
        ),
      );
      return mapSummary(data.createProjectV2.projectV2);
    }),

  githubUpdateProject: protectedProcedure
    .input(
      projectIdInput.extend({
        title: z.string().trim().min(1).max(200).optional(),
        shortDescription: z.string().max(500).optional(),
        readme: z.string().max(65_536).optional(),
        public: z.boolean().optional(),
        closed: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        octokit.graphql<{ updateProjectV2: { projectV2: RawSummary } }>(
          `mutation($input: UpdateProjectV2Input!) {
             updateProjectV2(input: $input) { projectV2 { ...ProjectSummaryParts } } }
           ${SUMMARY_FRAGMENT}`,
          { input },
        ),
      );
      return mapSummary(data.updateProjectV2.projectV2);
    }),

  githubDeleteProject: protectedProcedure.input(projectIdInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() =>
      octokit.graphql(
        'mutation($input: DeleteProjectV2Input!) { deleteProjectV2(input: $input) { clientMutationId } }',
        {
          input,
        },
      ),
    );
    return { deleted: true };
  }),

  githubCopyProject: protectedProcedure
    .input(
      projectIdInput.extend({
        title: z.string().trim().min(1).max(200),
        ownerLogin: login.optional(),
        includeDraftIssues: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const ownerId = await resolveOwnerId(octokit, input.ownerLogin);
      const data = await runGithub(() =>
        octokit.graphql<{ copyProjectV2: { projectV2: RawSummary } }>(
          `mutation($input: CopyProjectV2Input!) {
             copyProjectV2(input: $input) { projectV2 { ...ProjectSummaryParts } } }
           ${SUMMARY_FRAGMENT}`,
          {
            input: {
              projectId: input.projectId,
              ownerId,
              title: input.title,
              includeDraftIssues: input.includeDraftIssues,
            },
          },
        ),
      );
      return mapSummary(data.copyProjectV2.projectV2);
    }),

  githubCreateProjectField: protectedProcedure
    .input(
      projectIdInput.extend({
        name: z.string().trim().min(1).max(100),
        dataType: z.enum(['TEXT', 'NUMBER', 'DATE', 'SINGLE_SELECT', 'ITERATION']),
        options: z.array(optionInput).max(50).default([]),
        iterationDurationDays: z.number().int().min(1).max(90).default(14),
        iterationStartDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        iterationCount: z.number().int().min(1).max(12).default(4),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.dataType === 'SINGLE_SELECT' && !input.options.length)
        throw new Error('A single-select field needs at least one option.');
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const start = input.iterationStartDate ?? new Date().toISOString().slice(0, 10);
      const iterations = Array.from({ length: input.iterationCount }, (_, index) => {
        const date = new Date(`${start}T00:00:00Z`);
        date.setUTCDate(date.getUTCDate() + index * input.iterationDurationDays);
        return {
          title: `Iteration ${index + 1}`,
          startDate: date.toISOString().slice(0, 10),
          duration: input.iterationDurationDays,
        };
      });
      const data = await runGithub(() =>
        octokit.graphql<{ createProjectV2Field: { projectV2Field: RawField } }>(
          `mutation($input: CreateProjectV2FieldInput!) {
             createProjectV2Field(input: $input) { projectV2Field { ...ProjectFieldParts } } }
           ${FIELD_FRAGMENT}`,
          {
            input: {
              projectId: input.projectId,
              name: input.name,
              dataType: input.dataType,
              ...(input.dataType === 'SINGLE_SELECT'
                ? {
                    singleSelectOptions: input.options.map(({ name, description, color }) => ({
                      name,
                      description,
                      color,
                    })),
                  }
                : {}),
              ...(input.dataType === 'ITERATION'
                ? {
                    iterationConfiguration: {
                      duration: input.iterationDurationDays,
                      startDate: start,
                      iterations,
                    },
                  }
                : {}),
            },
          },
        ),
      );
      return mapField(data.createProjectV2Field.projectV2Field);
    }),

  githubUpdateProjectField: protectedProcedure
    .input(
      z.object({
        fieldId: nodeId,
        name: z.string().trim().min(1).max(100).optional(),
        options: z.array(optionInput).max(50).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        octokit.graphql<{ updateProjectV2Field: { projectV2Field: RawField } }>(
          `mutation($input: UpdateProjectV2FieldInput!) {
             updateProjectV2Field(input: $input) { projectV2Field { ...ProjectFieldParts } } }
           ${FIELD_FRAGMENT}`,
          {
            input: {
              fieldId: input.fieldId,
              name: input.name,
              ...(input.options
                ? {
                    singleSelectOptions: input.options.map((option) => ({
                      ...(option.id ? { id: option.id } : {}),
                      name: option.name,
                      description: option.description,
                      color: option.color,
                    })),
                  }
                : {}),
            },
          },
        ),
      );
      return mapField(data.updateProjectV2Field.projectV2Field);
    }),

  githubDeleteProjectField: protectedProcedure
    .input(z.object({ fieldId: nodeId }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.graphql(
          'mutation($input: DeleteProjectV2FieldInput!) { deleteProjectV2Field(input: $input) { clientMutationId } }',
          { input },
        ),
      );
      return { deleted: true };
    }),

  githubAddProjectItem: protectedProcedure
    .input(
      projectIdInput.extend({
        repository: ownerRepoInput,
        number: z.number().int().positive(),
        kind: z.enum(['issue', 'pull']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const resolved = await runGithub(() =>
        octokit.graphql<{
          repository: { issue?: { id: string } | null; pullRequest?: { id: string } | null } | null;
        }>(
          input.kind === 'issue'
            ? 'query($owner: String!, $repo: String!, $number: Int!) { repository(owner: $owner, name: $repo) { issue(number: $number) { id } } }'
            : 'query($owner: String!, $repo: String!, $number: Int!) { repository(owner: $owner, name: $repo) { pullRequest(number: $number) { id } } }',
          { owner: input.repository.owner, repo: input.repository.repo, number: input.number },
        ),
      );
      const contentId = resolved.repository?.issue?.id ?? resolved.repository?.pullRequest?.id;
      if (!contentId) throw new Error('Issue or pull request not found.');
      const data = await runGithub(() =>
        octokit.graphql<{ addProjectV2ItemById: { item: { id: string } } }>(
          'mutation($input: AddProjectV2ItemByIdInput!) { addProjectV2ItemById(input: $input) { item { id } } }',
          { input: { projectId: input.projectId, contentId } },
        ),
      );
      return { itemId: data.addProjectV2ItemById.item.id };
    }),

  githubAddProjectDraft: protectedProcedure
    .input(
      projectIdInput.extend({
        title: z.string().trim().min(1).max(500),
        body: z.string().max(65_536).default(''),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        octokit.graphql<{ addProjectV2DraftIssue: { projectItem: { id: string } } }>(
          'mutation($input: AddProjectV2DraftIssueInput!) { addProjectV2DraftIssue(input: $input) { projectItem { id } } }',
          { input },
        ),
      );
      return { itemId: data.addProjectV2DraftIssue.projectItem.id };
    }),

  githubUpdateProjectDraft: protectedProcedure
    .input(
      z.object({
        draftIssueId: nodeId,
        title: z.string().trim().min(1).max(500).optional(),
        body: z.string().max(65_536).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.graphql(
          'mutation($input: UpdateProjectV2DraftIssueInput!) { updateProjectV2DraftIssue(input: $input) { draftIssue { id } } }',
          { input },
        ),
      );
      return { updated: true };
    }),

  githubConvertProjectDraft: protectedProcedure
    .input(z.object({ itemId: nodeId, repository: ownerRepoInput }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const repositoryId = await resolveRepoId(
        octokit,
        input.repository.owner,
        input.repository.repo,
      );
      await runGithub(() =>
        octokit.graphql(
          'mutation($input: ConvertProjectV2DraftIssueItemToIssueInput!) { convertProjectV2DraftIssueItemToIssue(input: $input) { item { id } } }',
          { input: { itemId: input.itemId, repositoryId } },
        ),
      );
      return { converted: true };
    }),

  githubSetProjectItemField: protectedProcedure
    .input(
      projectIdInput.extend({
        itemId: nodeId,
        fieldId: nodeId,
        value: z
          .object({
            text: z.string().max(5000).optional(),
            number: z.number().optional(),
            date: z
              .string()
              .regex(/^\d{4}-\d{2}-\d{2}$/)
              .optional(),
            singleSelectOptionId: z.string().max(100).optional(),
            iterationId: z.string().max(100).optional(),
          })
          .refine(
            (value) => Object.values(value).filter((entry) => entry !== undefined).length === 1,
            'Set exactly one field value',
          )
          .nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      if (input.value === null) {
        await runGithub(() =>
          octokit.graphql(
            'mutation($input: ClearProjectV2ItemFieldValueInput!) { clearProjectV2ItemFieldValue(input: $input) { projectV2Item { id } } }',
            {
              input: { projectId: input.projectId, itemId: input.itemId, fieldId: input.fieldId },
            },
          ),
        );
      } else {
        await runGithub(() =>
          octokit.graphql(
            'mutation($input: UpdateProjectV2ItemFieldValueInput!) { updateProjectV2ItemFieldValue(input: $input) { projectV2Item { id } } }',
            { input },
          ),
        );
      }
      return { updated: true };
    }),

  githubArchiveProjectItem: protectedProcedure
    .input(projectIdInput.extend({ itemId: nodeId, archived: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.graphql(
          input.archived
            ? 'mutation($input: ArchiveProjectV2ItemInput!) { archiveProjectV2Item(input: $input) { item { id } } }'
            : 'mutation($input: UnarchiveProjectV2ItemInput!) { unarchiveProjectV2Item(input: $input) { item { id } } }',
          { input: { projectId: input.projectId, itemId: input.itemId } },
        ),
      );
      return { archived: input.archived };
    }),

  githubDeleteProjectItem: protectedProcedure
    .input(projectIdInput.extend({ itemId: nodeId }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.graphql(
          'mutation($input: DeleteProjectV2ItemInput!) { deleteProjectV2Item(input: $input) { deletedItemId } }',
          { input },
        ),
      );
      return { deleted: true };
    }),

  githubLinkProjectRepository: protectedProcedure
    .input(projectIdInput.extend({ repository: ownerRepoInput, linked: z.boolean().default(true) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const repositoryId = await resolveRepoId(
        octokit,
        input.repository.owner,
        input.repository.repo,
      );
      await runGithub(() =>
        octokit.graphql(
          input.linked
            ? 'mutation($input: LinkProjectV2ToRepositoryInput!) { linkProjectV2ToRepository(input: $input) { repository { id } } }'
            : 'mutation($input: UnlinkProjectV2FromRepositoryInput!) { unlinkProjectV2FromRepository(input: $input) { repository { id } } }',
          { input: { projectId: input.projectId, repositoryId } },
        ),
      );
      return { linked: input.linked };
    }),

  githubDeleteProjectWorkflow: protectedProcedure
    .input(z.object({ workflowId: nodeId }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.graphql(
          'mutation($input: DeleteProjectV2WorkflowInput!) { deleteProjectV2Workflow(input: $input) { deletedWorkflowId } }',
          { input },
        ),
      );
      return { deleted: true };
    }),

  githubCreateProjectStatusUpdate: protectedProcedure
    .input(
      projectIdInput.extend({
        body: z.string().max(65_536).default(''),
        status: z.enum(['ON_TRACK', 'AT_RISK', 'OFF_TRACK', 'COMPLETE', 'INACTIVE']).optional(),
        startDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        targetDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        octokit.graphql<{ createProjectV2StatusUpdate: { statusUpdate: { id: string } } }>(
          'mutation($input: CreateProjectV2StatusUpdateInput!) { createProjectV2StatusUpdate(input: $input) { statusUpdate { id } } }',
          { input },
        ),
      );
      return { id: data.createProjectV2StatusUpdate.statusUpdate.id };
    }),

  githubDeleteProjectStatusUpdate: protectedProcedure
    .input(z.object({ statusUpdateId: nodeId }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.graphql(
          'mutation($input: DeleteProjectV2StatusUpdateInput!) { deleteProjectV2StatusUpdate(input: $input) { deletedStatusUpdateId } }',
          { input },
        ),
      );
      return { deleted: true };
    }),
};
