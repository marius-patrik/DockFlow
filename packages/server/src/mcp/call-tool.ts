import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { createIdempotencyStore } from '../create-idempotency-store';
import { createRateLimiter } from '../create-rate-limiter';
import { getDb } from '../db';
import { hasHostAccess } from '../has-host-access';
import { hashIdempotentProcedureRequest } from '../hash-idempotent-procedure-request';
import { idempotencyRefusalReason } from '../idempotency-refusal-reason';
import { ensurePersonalWorkspaceId } from '../personal-workspace';
import type { Context } from '../procedure';
import { resolveRequestId } from '../request-id';
import { runIdempotent } from '../run-idempotent';
import { writeAuditAndOutbox } from '../write-audit-and-outbox';
import { confirmationGate } from './confirmation-gate';
import { findTool } from './find-tool';
import { liveWorkspaceRole } from './live-workspace-role';
import { mcpActor } from './mcp-actor';
import { mcpScopeDenial } from './mcp-scope-denial';
import { type McpWorkspaceSession, mcpWorkspaceDenial } from './mcp-workspace-denial';
import type { McpCallResult, McpToolDefinition } from './types';

const MAX_RESULT_BYTES = 256 * 1024;

/**
 * Per-actor MCP rate limit (database.md §22): counters outside the
 * main tables, generous by default for agent workloads, tunable via
 * `DOCKFLOW_MCP_RATE_PER_MINUTE`.
 */
const mcpRateLimiter = createRateLimiter({
  limit: (() => {
    const parsed = Number.parseInt(process.env.DOCKFLOW_MCP_RATE_PER_MINUTE ?? '', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1200;
  })(),
  windowMs: 60_000,
});

function truncateResult(result: unknown): unknown {
  let text: string;
  try {
    text = JSON.stringify(result ?? null) ?? 'null';
  } catch (error) {
    ignoreCaughtError(
      'truncate result in call tool',
      error,
      'malformed or absent input is an expected validation outcome',
    );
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
  const actor = mcpActor(ctx.session);
  const rate = mcpRateLimiter.take(actor ? `${actor.actorType}:${actor.actorId}` : 'anonymous');
  if (!rate.allowed) {
    return {
      ok: false,
      error: `MCP rate limit exceeded; retry after ${Math.ceil(rate.retryAfterMs / 1000)}s`,
    };
  }
  const scopeDenial = mcpScopeDenial(
    ctx.session as { session?: { id: string }; mcpScopes?: unknown } | null,
    tool.toolClass,
  );
  if (scopeDenial) return { ok: false, error: scopeDenial };
  const { _confirm, _idempotencyKey, ...rest } = args ?? {};
  const input =
    tool.inputKind === 'none' ? undefined : tool.inputKind === 'value' ? rest.value : rest;
  // Workspace binding (database.md §22): a bound token only reaches
  // its workspace, membership re-checked live so removal/role loss
  // denies this call — before idempotency claims, confirmation
  // tokens or execution can touch anything.
  const workspaceSession = ctx.session as McpWorkspaceSession | null;
  const workspaceDenial = await mcpWorkspaceDenial(workspaceSession, input, liveWorkspaceRole);
  if (workspaceDenial) return { ok: false, error: workspaceDenial };
  const boundWorkspaceId =
    typeof workspaceSession?.mcpWorkspaceId === 'string'
      ? workspaceSession.mcpWorkspaceId
      : undefined;

  // Idempotency (database contracts §8): mutations accept
  // `_idempotencyKey`; the claim happens after the confirmation gate
  // below, so an unconfirmed gated call claims nothing, and a replay
  // still passes host-access + confirmation before returning the
  // stored result. A key on a read or a secret-bearing tool is
  // refused, never silently ignored.
  let idempotencyKey: string | null = null;
  if (_idempotencyKey !== undefined) {
    if (typeof _idempotencyKey !== 'string' || !_idempotencyKey.trim()) {
      return { ok: false, error: 'idempotency: _idempotencyKey must be a non-empty string' };
    }
    if (tool.type !== 'mutation') {
      return { ok: false, error: 'idempotency: _idempotencyKey is only accepted on mutations' };
    }
    const refusal = idempotencyRefusalReason(tool.path);
    if (refusal) return { ok: false, error: refusal };
    if (!actor) return { ok: false, error: 'Sign in required' };
    idempotencyKey = _idempotencyKey.trim();
  }

  if (tool.toolClass === 'gated') {
    const userId = ctx.session?.user.id;
    if (!userId) return { ok: false, error: 'Sign in required' };
    // Destructive/secret MCP tools are host access, confirmation or
    // not (.agents/requirements/host-access.md).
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
    let replayed = false;
    let result: unknown;
    if (idempotencyKey && actor) {
      const db = getDb();
      if (!db) {
        return {
          ok: false,
          error: 'idempotency: DATABASE_URL is not configured; key cannot be honoured',
        };
      }
      const run = await runIdempotent(
        createIdempotencyStore(db),
        {
          // Same workspace scope as the tRPC surface (the actor's
          // personal workspace), so cross-transport replay matches.
          workspaceId: await ensurePersonalWorkspaceId(db, actor.userId),
          actorId: actor.userId,
          key: idempotencyKey,
          requestHash: hashIdempotentProcedureRequest(tool.path, input),
        },
        () => tool.execute(ctx, input),
      );
      result = run.result;
      replayed = run.replayed;
    } else {
      result = await tool.execute(ctx, input);
    }
    // Every MCP write audits (database.md §22): token actors as
    // actor_type='token' + token id, interactive sessions as the
    // user. The audit row + outbox poke land after the write; an
    // audit failure is logged loudly rather than failing a write
    // that already committed (a retry would duplicate it).
    // A replay executed nothing, so it writes no second audit row.
    if (tool.toolClass !== 'read' && actor && !replayed) {
      const db = getDb();
      if (db) {
        await db
          .transaction((tx) =>
            writeAuditAndOutbox(tx, {
              userId: actor.userId,
              actorType: actor.actorType,
              actorId: actor.actorId,
              action: `mcp.${tool.path}`,
              entityType: 'mcp_tool',
              entityId: tool.name,
              workspaceId: boundWorkspaceId ?? null,
              metadata: {
                toolClass: tool.toolClass,
                ...(boundWorkspaceId ? { workspaceId: boundWorkspaceId } : {}),
              },
              // Always present (database.md §21): the boundary
              // resolves/mints it; the fallback covers contexts
              // built outside the HTTP handler.
              requestId: ctx.requestId ?? resolveRequestId(ctx.headers.get('x-request-id')),
              topic: 'mcp.write',
              payload: { tool: tool.name, actorId: actor.actorId },
            }),
          )
          .catch((error: unknown) => {
            console.error(
              `[mcp] write audit failed request_id=${ctx.requestId ?? 'unknown'}:`,
              error,
            );
          });
      }
    }
    return { ok: true, result: truncateResult(result) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
