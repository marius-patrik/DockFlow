import type { z } from 'zod';
import type { Context } from '../procedure';

/** Contract: .agents/requirements/mcp-app-api.md. */

export type McpToolClass = 'read' | 'write' | 'gated';

export interface McpToolDefinition {
  /** MCP tool name, e.g. dockflow_files_list. */
  name: string;
  /** tRPC procedure path, e.g. files.list (ui.* for UI-intent tools). */
  path: string;
  type: 'query' | 'mutation';
  toolClass: McpToolClass;
  description: string;
  /** Zod object schema advertised to MCP clients (includes _confirm). */
  inputSchema: z.ZodObject;
  /** How the advertised args map back to the procedure input. */
  inputKind: 'object' | 'value' | 'none';
  execute: (ctx: Context, input: unknown) => Promise<unknown>;
}

export interface ConfirmationRequired {
  confirmationRequired: true;
  confirmToken: string;
  summary: string;
  expiresAt: string;
}

export type McpCallResult =
  | { ok: true; result: unknown }
  | { ok: false; confirmation: ConfirmationRequired }
  | { ok: false; error: string };
