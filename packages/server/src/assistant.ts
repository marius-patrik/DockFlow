import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { user } from '@dockflow/client/db/auth-schema';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { asc } from 'drizzle-orm';
import { z } from 'zod';
import { effectiveAccountRole } from './account-role';
import { assistantBridgeDir } from './assistant-bridge-dir';
import { isMachineOwner } from './machine-owner';
import { protectedProcedure, requireDb, t } from './procedure';
import { resolveServerPort } from './resolve-server-config';

/**
 * Assistant bridge: a file-based mailbox between Dockflow's Agent panel and
 * the user's own assistant agent (any agent that watches the mailbox). Dockflow writes inbox/<id>.json, Assistant
 * answers in outbox/<id>.json, finished exchanges move to processed/.
 * Full protocol: .dev/ops/assistant-bridge.md.
 *
 * Owner-only: the bridge speaks as the machine owner, so only one account
 * may use it — DOCKFLOW_OWNER_EMAIL if set, otherwise the first registered
 * user in the database. Display name: DOCKFLOW_ASSISTANT_NAME (default
 * 'Assistant'); mailbox: ASSISTANT_BRIDGE_DIR. Legacy PERCY_* env names
 * are honoured as fallbacks so existing installs keep working.
 */

/** Display name for the bridged assistant, per-install configurable. */
export function assistantName(): string {
  return process.env.DOCKFLOW_ASSISTANT_NAME?.trim() || 'Assistant';
}

export { assistantBridgeDir };

function bridgePaths() {
  const base = assistantBridgeDir();
  return {
    base,
    inbox: path.join(base, 'inbox'),
    outbox: path.join(base, 'outbox'),
    processed: path.join(base, 'processed'),
  };
}

async function ensureBridgeDirs(): Promise<ReturnType<typeof bridgePaths>> {
  const dirs = bridgePaths();
  await mkdir(dirs.inbox, { recursive: true });
  await mkdir(dirs.outbox, { recursive: true });
  await mkdir(dirs.processed, { recursive: true });
  return dirs;
}

export interface BridgeUser {
  id: string;
  email: string;
  name: string;
}

export function configuredOwnerEmail(): string | null {
  return (
    (
      process.env.DOCKFLOW_OWNER_EMAIL ??
      process.env.ASSISTANT_BRIDGE_EMAIL ??
      process.env.PERCY_BRIDGE_EMAIL
    )
      ?.trim()
      .toLowerCase() ?? null
  );
}

/** Every account oldest-first with stored roles, for role resolution. */
export async function accountsOldestFirst() {
  const db = requireDb();
  return db
    .select({ id: user.id, email: user.email, role: user.role })
    .from(user)
    .orderBy(asc(user.createdAt), asc(user.email));
}

/** Effective account role: stored role, bootstrap fallback until an owner is stored. */
export async function accountRoleFor(candidate: { id: string; email: string }) {
  try {
    const accounts = await accountsOldestFirst();
    const self = accounts.find((account) => account.id === candidate.id) ?? {
      ...candidate,
      role: 'member',
    };
    return effectiveAccountRole(self, accounts, configuredOwnerEmail());
  } catch (error) {
    ignoreCaughtError(
      'self in assistant',
      error,
      'optional status query; the fallback reports unknown',
    );
    return 'member' as const;
  }
}

/** Is this user the bridge owner? Stored owner role, bootstrap fallback. */
export async function isAssistantOwner(candidate: { id: string; email: string }): Promise<boolean> {
  return (await accountRoleFor(candidate)) === 'owner';
}

/** General machine-owner rule (admin/host gates share it). */
export { isMachineOwner };

async function requireOwner(candidate: BridgeUser): Promise<void> {
  if (!(await isAssistantOwner(candidate))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'The Assistant bridge is only available to the machine owner account',
    });
  }
}

/** Write inbox/<uuid>.json atomically (tmp file + rename in the same dir). */
export async function sendAssistantMessage(
  sender: BridgeUser,
  text: string,
  context?: unknown[],
): Promise<{ id: string }> {
  const dirs = await ensureBridgeDirs();
  const id = randomUUID();
  const payload = {
    id,
    ts: new Date().toISOString(),
    user: { id: sender.id, email: sender.email, name: sender.name },
    text,
    // Context bus items, additive (.agents/plans/context-bus.md §4).
    ...(context && context.length > 0 ? { context } : {}),
    // Entire app API as MCP (.agents/plans/mcp-app-api.md): Assistant can call
    // Dockflow directly with the bearer token from Dockflow's .env
    // (DOCKFLOW_MCP_TOKEN); the token itself never enters the payload.
    mcp: {
      url: `http://127.0.0.1:${resolveServerPort(process.env)}/api/mcp`,
      auth: 'Bearer DOCKFLOW_MCP_TOKEN',
      bearerConfigured: Boolean(process.env.DOCKFLOW_MCP_TOKEN),
    },
  };
  const tmp = path.join(dirs.inbox, `.${id}.tmp-${randomUUID()}`);
  await writeFile(tmp, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  await rename(tmp, path.join(dirs.inbox, `${id}.json`));
  return { id };
}

export interface AssistantPollResult {
  status: 'waiting' | 'working' | 'done' | 'error';
  text?: string | undefined;
}

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function readJsonFile(file: string): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = JSON.parse(await readFile(file, 'utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch (error) {
    ignoreCaughtError(
      'read json file in assistant',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  }
}

async function exists(file: string): Promise<boolean> {
  try {
    await readFile(file);
    return true;
  } catch (error) {
    ignoreCaughtError(
      'exists in assistant',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return false;
  }
}

/**
 * Poll outbox/<id>.json. Missing outbox + present inbox = 'waiting'.
 * On done/error the inbox+outbox files move to processed/ (best effort)
 * and later polls keep answering from the processed copy.
 */
export async function pollAssistantMessage(id: string): Promise<AssistantPollResult> {
  if (!ID_PATTERN.test(id)) {
    return { status: 'error', text: `Invalid bridge message id: ${id}` };
  }
  const dirs = bridgePaths();
  const inboxFile = path.join(dirs.inbox, `${id}.json`);
  const outboxFile = path.join(dirs.outbox, `${id}.json`);
  const processedOutbox = path.join(dirs.processed, `${id}.outbox.json`);

  const outbox = (await readJsonFile(outboxFile)) ?? (await readJsonFile(processedOutbox));
  if (!outbox) {
    if (await exists(inboxFile)) return { status: 'waiting' };
    return { status: 'error', text: `Unknown bridge message id: ${id}` };
  }

  const rawStatus = typeof outbox.status === 'string' ? outbox.status : 'done';
  const status: AssistantPollResult['status'] =
    rawStatus === 'working' || rawStatus === 'error' ? rawStatus : 'done';
  const text = typeof outbox.text === 'string' ? outbox.text : undefined;

  if (status === 'done' || status === 'error') {
    // Archive both sides; ignore failures (already moved, races, ...).
    await mkdir(dirs.processed, { recursive: true }).catch(() => {});
    await rename(inboxFile, path.join(dirs.processed, `${id}.inbox.json`)).catch(
      (error: unknown) => {
        ignoreCaughtError(
          'poll assistant message in assistant',
          error,
          'best-effort filesystem bookkeeping; the primary outcome stands',
        );
      },
    );
    await rename(outboxFile, processedOutbox).catch((error: unknown) => {
      ignoreCaughtError(
        'poll assistant message in assistant',
        error,
        'best-effort filesystem bookkeeping; the primary outcome stands',
      );
    });
  }

  return text === undefined ? { status } : { status, text };
}

export const assistantRouter = t.router({
  status: protectedProcedure.query(async ({ ctx }) => ({
    available: await isAssistantOwner(ctx.session.user),
    name: assistantName(),
  })),

  send: protectedProcedure
    .input(
      z.object({
        conversationId: z.number().int(),
        text: z.string().min(1).max(100_000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireOwner(ctx.session.user);
      // The conversation id ties the exchange to the Agent panel thread;
      // message persistence itself goes through agent.messages.
      void input.conversationId;
      return sendAssistantMessage(ctx.session.user, input.text);
    }),

  poll: protectedProcedure
    .input(z.object({ id: z.string().min(1).max(100) }))
    .query(async ({ ctx, input }) => {
      await requireOwner(ctx.session.user);
      return pollAssistantMessage(input.id);
    }),
});
