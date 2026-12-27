import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { Context } from '../procedure';
import { callDockflowTool } from './call-tool';
import { PANEL_CATALOGUE } from './panel-catalogue';
import { getToolRegistry } from './registry';

/**
 * Build an MCP server bound to one authenticated session: every
 * tRPC procedure as a tool, state as resources, workflows as prompts
 * (docs/plans/mcp-app-api.md).
 */
export async function createDockflowMcpServer(ctx: Context): Promise<McpServer> {
  const server = new McpServer(
    { name: 'dockflow', version: '0.1.0' },
    {
      instructions:
        'Dockflow app API: every tool runs with the signed-in account, identical to the UI. ' +
        'Gated tools return a confirmation token + summary first; show the human and only ' +
        're-call with _confirm after approval. UI tools queue actions in the user\'s client.',
    },
  );

  for (const tool of await getToolRegistry()) {
    server.registerTool(
      tool.name,
      {
        title: tool.path,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: {
          readOnlyHint: tool.toolClass === 'read',
          destructiveHint: tool.toolClass === 'gated',
          openWorldHint: tool.path.startsWith('integrations.') || tool.path.startsWith('browser.'),
        },
      },
      async (args: Record<string, unknown>) => {
        const outcome = await callDockflowTool(ctx, tool.name, args ?? {});
        if (!outcome.ok && 'confirmation' in outcome) {
          return {
            content: [{ type: 'text' as const, text: JSON.stringify(outcome.confirmation) }],
            structuredContent: outcome.confirmation as unknown as Record<string, unknown>,
          };
        }
        if (!outcome.ok) {
          return {
            isError: true,
            content: [{ type: 'text' as const, text: outcome.error }],
          };
        }
        const result = outcome.result;
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(result ?? null) }],
          ...(result && typeof result === 'object' && !Array.isArray(result)
            ? { structuredContent: result as Record<string, unknown> }
            : {}),
        };
      },
    );
  }

  const resource = (
    name: string,
    uri: string,
    title: string,
    read: () => Promise<unknown>,
  ) => {
    server.registerResource(name, uri, { title, mimeType: 'application/json' }, async () => ({
      contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(await read()) }],
    }));
  };
  const call = async (name: string) => {
    const outcome = await callDockflowTool(ctx, name, {});
    return outcome.ok ? outcome.result : { error: 'error' in outcome ? outcome.error : 'gated' };
  };

  resource('me', 'dockflow://state/me', 'Session user', async () => ctx.session?.user ?? null);
  resource('setup', 'dockflow://state/setup', 'Setup checklist', () => call('dockflow_setup_status'));
  resource('settings', 'dockflow://state/settings', 'Account settings', () =>
    call('dockflow_settings_get'),
  );
  resource('layout', 'dockflow://state/layout', 'Saved shell layout', () =>
    call('dockflow_layouts_get'),
  );
  resource('active-repo', 'dockflow://state/active-repo', 'Active repo', () =>
    call('dockflow_repos_active'),
  );
  resource('panels', 'dockflow://state/panels', 'Panel catalogue', async () => PANEL_CATALOGUE);
  resource('tools', 'dockflow://state/tools', 'Tool index', async () =>
    (await getToolRegistry()).map((tool) => ({
      name: tool.name,
      path: tool.path,
      type: tool.type,
      class: tool.toolClass,
    })),
  );

  const prompt = (
    name: string,
    description: string,
    argsSchema: Record<string, z.ZodType>,
    text: (args: Record<string, string>) => string,
  ) => {
    server.registerPrompt(name, { description, argsSchema }, async (args) => ({
      messages: [
        {
          role: 'user' as const,
          content: { type: 'text' as const, text: text(args as Record<string, string>) },
        },
      ],
    }));
  };

  prompt(
    'dockflow_assist',
    'Operate Dockflow toward a goal using its MCP tools.',
    { goal: z.string().describe('What to achieve') },
    ({ goal }) =>
      `Use the Dockflow MCP tools to achieve: ${goal}\n` +
      'Start by reading dockflow://state/setup and dockflow://state/active-repo. ' +
      'Prefer read tools to orient, then write tools to act. Gated tools return a ' +
      'confirmation token: show me the summary and wait for approval before confirming.',
  );
  prompt(
    'dockflow_review_changes',
    'Review the working-tree changes in the active repo.',
    {},
    () =>
      'Review my uncommitted changes: call dockflow_git_status, then dockflow_git_diff for ' +
      'the changed files, and summarise what changed, risks, and anything that looks like ' +
      'a secret or accidental file. Do not modify anything.',
  );
  prompt(
    'dockflow_explore_repo',
    'Orient in a repository.',
    { repo: z.string().optional().describe('owner/repo, optional') },
    ({ repo }) =>
      `Orient me in ${repo ?? 'the active repository'}: structure (dockflow_files_list), ` +
      'recent commits (dockflow_git_log), open issues/PRs if it is a GitHub repo ' +
      '(dockflow_integrations_* tools), and the main entry points. Summarise concisely.',
  );
  prompt(
    'dockflow_daily_brief',
    'Setup, git and GitHub notifications summary.',
    {},
    () =>
      'Give me a brief: setup status (dockflow://state/setup), working-tree state ' +
      '(dockflow_git_status), and unread GitHub notifications ' +
      '(dockflow_integrations_githubNotifications). Flag anything needing action first.',
  );

  return server;
}
