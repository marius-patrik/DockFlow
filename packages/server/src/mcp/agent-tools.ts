import { tool } from 'ai';
import { z } from 'zod';
import type { Context } from '../procedure';
import { callDockflowTool } from './call-tool';
import { searchTools } from './search-tools';

/**
 * Agent consumption of the MCP registry (.agents/requirements/mcp-app-api.md):
 * two meta-tools over the same registry/gates/session, because 200+
 * tool schemas per request would swamp small gateway models.
 */
export function dockflowAgentTools(ctx: Context) {
  return {
    dockflow_search_tools: tool({
      description:
        'Search Dockflow app tools (files, git, GitHub, database, browser, document, ' +
        'settings, UI panels…) by keyword. Returns tool names, classes and descriptions.',
      inputSchema: z.object({ query: z.string().min(1).max(200) }),
      execute: async ({ query }) =>
        (await searchTools(query)).map((entry) => ({
          name: entry.name,
          path: entry.path,
          class: entry.toolClass,
          description: entry.description,
        })),
    }),
    dockflow_call: tool({
      description:
        'Call a Dockflow tool by name (from dockflow_search_tools) with JSON args. ' +
        'Gated tools return a confirmation token + summary: show the user and only ' +
        're-call with _confirm in args after they approve.',
      inputSchema: z.object({
        name: z.string().min(1).max(200),
        args: z.record(z.string(), z.unknown()).optional(),
      }),
      execute: async ({ name, args }) => callDockflowTool(ctx, name, args ?? {}),
    }),
  };
}

export const DOCKFLOW_AGENT_SYSTEM_NOTE =
  'You can operate Dockflow itself through dockflow_search_tools + dockflow_call ' +
  '(files, git, GitHub, database, browser, documents, settings, panels). ' +
  'Search before calling. Gated results contain a confirmation token: present the ' +
  'summary to the user and wait for approval before re-calling with _confirm.';
