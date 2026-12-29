import { hasHostAccess } from '../host-access';
import type { Context } from '../procedure';
import { confirmationGate } from './confirmation-gate';
import { findTool } from './registry';
import type { McpCallResult, McpToolDefinition } from './types';

const MAX_RESULT_BYTES = 256 * 1024;

function truncateResult(result: unknown): unknown {
  let text: string;
  try {
    text = JSON.stringify(result ?? null) ?? 'null';
  } catch {
    return { truncated: true, note: 'Result was not JSON-serialisable' };
  }
  if (text.length <= MAX_RESULT_BYTES) return result;
  return {
    truncated: true,
    note: `Result exceeded ${MAX_RESULT_BYTES} bytes; page or filter and retry.`,
    preview: text.slice(0, MAX_RESULT_BYTES),
  };
}

function summarise(tool: McpToolDefinition, input: unknown): string {
  const preview = JSON.stringify(input ?? {}).slice(0, 300);
  return `${tool.path} (${tool.toolClass}) with input ${preview}`;
}

/**
 * The one tool-call path for every consumer (MCP HTTP, Agent
 * meta-tools): resolve, enforce the confirmation gate, execute with
 * the caller's session, cap the result.
 */
export async function callDockflowTool(
  ctx: Context,
  name: string,
  args: Record<string, unknown>,
): Promise<McpCallResult> {
  const tool = await findTool(name);
  if (!tool) return { ok: false, error: `Unknown tool: ${name}` };
  const { _confirm, ...rest } = args ?? {};
  const input =
    tool.inputKind === 'none' ? undefined : tool.inputKind === 'value' ? rest.value : rest;

  if (tool.toolClass === 'gated') {
    const userId = ctx.session?.user.id;
    if (!userId) return { ok: false, error: 'Sign in required' };
    // Destructive/secret MCP tools are host access, confirmation or
    // not (.agents/notes/plans/host-access.md).
    if (!(await hasHostAccess(userId))) {
      return { ok: false, error: 'Host access required for gated MCP tools' };
    }
    const confirmed =
      typeof _confirm === 'string' && confirmationGate.redeem(userId, tool.name, input, _confirm);
    if (!confirmed) {
      return {
        ok: false,
        confirmation: confirmationGate.issue(userId, tool.name, summarise(tool, input), input),
      };
    }
  }

  try {
    const result = await tool.execute(ctx, input);
    return { ok: true, result: truncateResult(result) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
