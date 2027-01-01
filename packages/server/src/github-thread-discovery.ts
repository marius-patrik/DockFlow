import { buildThreadSearchQuery } from '@dockflow/client/lib/build-thread-search-query';
import { parseIssueForm } from '@dockflow/client/lib/parse-issue-form';
import { parseMarkdownTemplate } from '@dockflow/client/lib/parse-markdown-template';
import { parseTemplateConfig } from '@dockflow/client/lib/parse-template-config';
import type {
  GitHubTemplate,
  TemplateConfig,
} from '@dockflow/plugin-forge/functions/github-thread-discovery';
import { z } from 'zod';
import { githubClient, mapUser, ownerRepoInput, pageInput, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * GitHub issue/PR filtering + templates (parity slice 14,
 * .agents/requirements/github.md §5/§6; contract .agents/requirements/github-client.md).
 * Filtering runs through the search API so structured filters and raw
 * search syntax share one path; templates are read from the
 * repository's documented locations (.github/ISSUE_TEMPLATE/*,
 * pull_request_template in root/docs/.github, plus the PULL_REQUEST_TEMPLATE
 * directory) and parsed server-side. Octokit with the signed-in user's
 * token; auto-MCP via the integrations router spread in trpc.ts.
 */

type Octokit = Awaited<ReturnType<typeof githubClient>>;

const filterText = z.string().trim().max(200).optional();

async function readFile(
  octokit: Octokit,
  owner: string,
  repo: string,
  path: string,
): Promise<string | null> {
  try {
    const { data } = await octokit.rest.repos.getContent({ owner, repo, path });
    if (Array.isArray(data) || data.type !== 'file' || !('content' in data)) return null;
    if (data.size > 262_144) return null;
    return Buffer.from(data.content, 'base64').toString('utf8');
  } catch (error) {
    if ((error as { status?: number })?.status === 404) return null;
    throw error;
  }
}

async function listDirectory(
  octokit: Octokit,
  owner: string,
  repo: string,
  path: string,
): Promise<Array<{ name: string; path: string; type: string }>> {
  try {
    const { data } = await octokit.rest.repos.getContent({ owner, repo, path });
    if (!Array.isArray(data)) return [];
    return data.map((entry) => ({ name: entry.name, path: entry.path, type: entry.type }));
  } catch (error) {
    if ((error as { status?: number })?.status === 404) return [];
    throw error;
  }
}

const ISSUE_TEMPLATE_DIR = '.github/ISSUE_TEMPLATE';
const PULL_TEMPLATE_PATHS = [
  '.github/pull_request_template.md',
  'pull_request_template.md',
  'docs/pull_request_template.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
  'PULL_REQUEST_TEMPLATE.md',
  'docs/PULL_REQUEST_TEMPLATE.md',
];
const PULL_TEMPLATE_DIRS = [
  '.github/PULL_REQUEST_TEMPLATE',
  'PULL_REQUEST_TEMPLATE',
  'docs/PULL_REQUEST_TEMPLATE',
];

async function issueTemplates(
  octokit: Octokit,
  owner: string,
  repo: string,
): Promise<{ templates: GitHubTemplate[]; config: TemplateConfig }> {
  const entries = await listDirectory(octokit, owner, repo, ISSUE_TEMPLATE_DIR);
  const templates: GitHubTemplate[] = [];
  let config: TemplateConfig = { blankIssuesEnabled: true, contactLinks: [] };
  for (const entry of entries.slice(0, 50)) {
    if (entry.type !== 'file') continue;
    const text = await readFile(octokit, owner, repo, entry.path);
    if (text === null) continue;
    if (/^config\.(yml|yaml)$/i.test(entry.name)) config = parseTemplateConfig(text);
    else if (/\.(yml|yaml)$/i.test(entry.name)) templates.push(parseIssueForm(entry.path, text));
    else if (/\.(md|markdown)$/i.test(entry.name)) {
      templates.push(parseMarkdownTemplate(entry.path, text));
    }
  }
  // Legacy single template locations.
  if (templates.length === 0) {
    for (const path of [
      '.github/issue_template.md',
      'issue_template.md',
      'docs/issue_template.md',
    ]) {
      const text = await readFile(octokit, owner, repo, path);
      if (text !== null) {
        templates.push(parseMarkdownTemplate(path, text));
        break;
      }
    }
  }
  return { templates, config };
}

async function pullTemplates(
  octokit: Octokit,
  owner: string,
  repo: string,
): Promise<GitHubTemplate[]> {
  const templates: GitHubTemplate[] = [];
  for (const dir of PULL_TEMPLATE_DIRS) {
    const entries = await listDirectory(octokit, owner, repo, dir);
    for (const entry of entries.slice(0, 50)) {
      if (entry.type !== 'file' || !/\.(md|markdown)$/i.test(entry.name)) continue;
      const text = await readFile(octokit, owner, repo, entry.path);
      if (text !== null) templates.push(parseMarkdownTemplate(entry.path, text));
    }
    if (templates.length > 0) return templates;
  }
  for (const path of PULL_TEMPLATE_PATHS) {
    const text = await readFile(octokit, owner, repo, path);
    if (text !== null) {
      templates.push(parseMarkdownTemplate(path, text));
      break;
    }
  }
  return templates;
}

export const githubThreadDiscoveryProcedures = {
  /** Filtered issue/PR list via search syntax (structured + raw). */
  githubThreadSearch: protectedProcedure
    .input(
      ownerRepoInput.extend({
        kind: z.enum(['issue', 'pull']),
        state: z.enum(['open', 'closed', 'all']).default('open'),
        query: z.string().trim().max(500).optional(),
        label: filterText,
        assignee: filterText,
        author: filterText,
        mentioned: filterText,
        milestone: filterText,
        reviewer: filterText,
        draft: z.boolean().optional(),
        merged: z.boolean().optional(),
        sort: z
          .enum(['created', 'updated', 'comments', 'reactions', 'interactions'])
          .default('updated'),
        ...pageInput,
      }),
    )
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const q = buildThreadSearchQuery(input);
      const { data } = await runGithub(() =>
        octokit.rest.search.issuesAndPullRequests({
          q,
          sort: input.sort,
          order: 'desc',
          page: input.page,
          per_page: input.perPage,
        }),
      );
      return {
        query: q,
        totalCount: data.total_count,
        incompleteResults: data.incomplete_results,
        hasMore: input.page * input.perPage < data.total_count,
        items: data.items.map((item) => ({
          id: item.id,
          number: item.number,
          title: item.title,
          state: item.state,
          url: item.html_url,
          author: mapUser(item.user),
          labels: (item.labels ?? []).map((label) =>
            typeof label === 'string'
              ? { name: label, color: '888888' }
              : { name: label.name ?? '', color: label.color ?? '888888' },
          ),
          assignees: (item.assignees ?? []).map(mapUser).filter(Boolean),
          comments: item.comments,
          draft: item.draft ?? false,
          createdAt: item.created_at,
          updatedAt: item.updated_at,
        })),
      };
    }),

  /** Issue templates/forms + chooser config, or PR templates. */
  githubTemplates: protectedProcedure
    .input(ownerRepoInput.extend({ kind: z.enum(['issue', 'pull']) }))
    .query(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      return runGithub(async () => {
        if (input.kind === 'pull') {
          return {
            templates: await pullTemplates(octokit, input.owner, input.repo),
            config: { blankIssuesEnabled: true, contactLinks: [] } as TemplateConfig,
          };
        }
        return issueTemplates(octokit, input.owner, input.repo);
      });
    }),
};
