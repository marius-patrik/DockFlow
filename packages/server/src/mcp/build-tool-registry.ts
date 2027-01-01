import { z } from 'zod';
import { type Context, t } from '../procedure';
import { classifyTool } from './classify-tool';
import { enqueueUiCommand } from './enqueue-ui-command';
import { listUiCommands } from './list-ui-commands';
import { PANEL_CATALOGUE } from './panel-catalogue';
import type { McpToolDefinition } from './types';

/**
 * Project the whole tRPC app router into MCP tools by introspection
 * (.agents/requirements/mcp-app-api.md): a new procedure becomes a tool the
 * moment it lands. The mcp.* router is transport plumbing for this
 * feature and is the one exclusion.
 */

interface ProcedureDef {
  type: 'query' | 'mutation' | 'subscription';
  inputs?: unknown[];
}

interface RouterLike {
  _def: { procedures: Record<string, { _def: ProcedureDef }> };
}

const confirmField = z
  .string()
  .optional()
  .describe(
    'Confirmation token for gated tools: call once without it, get a token + summary, show the human, then re-call identical input with _confirm set.',
  );

const idempotencyKeyField = z
  .string()
  .min(1)
  .max(255)
  .optional()
  .describe(
    'Idempotency key for this mutation: retrying the identical call with the same key returns the stored result without re-executing; reusing the key for a different call is a conflict. Use one unique key per intended mutation.',
  );

/** Reserved transport fields advertised alongside procedure input:
 * `_confirm` on every tool, `_idempotencyKey` on mutations only. */
function reservedFields(type: 'query' | 'mutation') {
  return type === 'mutation'
    ? { _confirm: confirmField, _idempotencyKey: idempotencyKeyField }
    : { _confirm: confirmField };
}

function advertisedSchema(
  inputs: unknown[],
  type: 'query' | 'mutation',
): {
  schema: z.ZodObject;
  kind: McpToolDefinition['inputKind'];
} {
  const reserved = reservedFields(type);
  const [first] = inputs;
  if (inputs.length === 1 && first instanceof z.ZodObject) {
    return { schema: first.extend(reserved), kind: 'object' };
  }
  if (inputs.length === 1 && first instanceof z.ZodOptional) {
    const inner = first.unwrap();
    if (inner instanceof z.ZodObject) {
      return { schema: inner.partial().extend(reserved), kind: 'object' };
    }
  }
  if (inputs.length === 0) {
    return { schema: z.object(reserved), kind: 'none' };
  }
  return {
    schema: z.object({ value: z.unknown().describe('Procedure input'), ...reserved }),
    kind: 'value',
  };
}

function procedureTools(router: RouterLike): McpToolDefinition[] {
  const createCaller = t.createCallerFactory(router as never);
  const tools: McpToolDefinition[] = [];
  for (const [path, procedure] of Object.entries(router._def.procedures)) {
    if (path.startsWith('mcp.')) continue;
    const type = procedure._def.type;
    if (type !== 'query' && type !== 'mutation') continue;
    const { schema, kind } = advertisedSchema(procedure._def.inputs ?? [], type);
    const toolClass = classifyTool(path, type);
    tools.push({
      name: `dockflow_${path.replaceAll('.', '_')}`,
      path,
      type,
      toolClass,
      description:
        `Dockflow ${path} (${type}, ${toolClass}). ` +
        (toolClass === 'gated'
          ? 'Gated: first call returns a confirmation token + summary; only re-call with _confirm after the human approves.'
          : 'Runs with the signed-in account, identical to the UI.') +
        (type === 'mutation'
          ? ' Accepts _idempotencyKey: an identical retry with the same key returns the stored result without re-executing.'
          : ''),
      inputSchema: schema,
      inputKind: kind,
      execute: async (ctx: Context, input: unknown) => {
        const caller = createCaller(ctx) as Record<string, unknown>;
        let node: unknown = caller;
        for (const segment of path.split('.')) {
          node = (node as Record<string, unknown>)[segment];
        }
        const fn = node as (input?: unknown) => Promise<unknown>;
        return kind === 'none' ? fn() : fn(input);
      },
    });
  }
  return tools.sort((a, b) => a.name.localeCompare(b.name));
}

function uiTools(): McpToolDefinition[] {
  const panelIds = PANEL_CATALOGUE.map((p) => p.id) as unknown as readonly [string, ...string[]];
  const enqueue =
    (kind: 'open-panel' | 'run-command' | 'run-toolbar-action', field: string) =>
    async (ctx: Context, input: unknown) => {
      const userId = ctx.session?.user.id;
      if (!userId) throw new Error('Sign in required');
      const target = String((input as Record<string, unknown>)[field] ?? '');
      const command = enqueueUiCommand(userId, kind, target);
      return {
        queued: true,
        commandId: command.id,
        kind,
        target,
        note: "Executed by the user's open Dockflow client; expires in 10 minutes if no client is connected. Check dockflow_ui_pending for the ack.",
      };
    };
  return [
    {
      name: 'dockflow_ui_open_panel',
      path: 'ui.openPanel',
      type: 'mutation',
      toolClass: 'write',
      description:
        "Open/activate a Dockflow panel in the user's client, as clicking its pinned app would.",
      inputSchema: z.object({
        panelId: z.enum(panelIds),
        _confirm: confirmField,
        _idempotencyKey: idempotencyKeyField,
      }),
      inputKind: 'object',
      execute: enqueue('open-panel', 'panelId'),
    },
    {
      name: 'dockflow_ui_run_command',
      path: 'ui.runCommand',
      type: 'mutation',
      toolClass: 'write',
      description:
        "Run a keybinding-registry command by id in the user's client (palette commands, shell toggles).",
      inputSchema: z.object({
        commandId: z.string().min(1).max(200),
        _confirm: confirmField,
        _idempotencyKey: idempotencyKeyField,
      }),
      inputKind: 'object',
      execute: enqueue('run-command', 'commandId'),
    },
    {
      name: 'dockflow_ui_run_toolbar_action',
      path: 'ui.runToolbarAction',
      type: 'mutation',
      toolClass: 'write',
      description: "Run an active-panel toolbar/context-menu action by id in the user's client.",
      inputSchema: z.object({
        actionId: z.string().min(1).max(200),
        _confirm: confirmField,
        _idempotencyKey: idempotencyKeyField,
      }),
      inputKind: 'object',
      execute: enqueue('run-toolbar-action', 'actionId'),
    },
    {
      name: 'dockflow_ui_list_panels',
      path: 'ui.listPanels',
      type: 'query',
      toolClass: 'read',
      description: 'List Dockflow panels (id + title) for dockflow_ui_open_panel.',
      inputSchema: z.object({ _confirm: confirmField }),
      inputKind: 'none',
      execute: async () => PANEL_CATALOGUE,
    },
    {
      name: 'dockflow_ui_pending',
      path: 'ui.pending',
      type: 'query',
      toolClass: 'read',
      description: 'Queued UI commands for this account with ack state/results.',
      inputSchema: z.object({ _confirm: confirmField }),
      inputKind: 'none',
      execute: async (ctx: Context) => {
        const userId = ctx.session?.user.id;
        if (!userId) throw new Error('Sign in required');
        return listUiCommands(userId).map((c) => ({
          id: c.id,
          kind: c.kind,
          target: c.target,
          acked: c.ackedAt !== null,
          result: c.result,
        }));
      },
    },
  ];
}

export function buildToolRegistry(router: unknown): McpToolDefinition[] {
  return [...procedureTools(router as RouterLike), ...uiTools()];
}
