import { randomUUID } from 'node:crypto';
import { rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { assistantName } from './assistant-name';
import { ensureBridgeDirs } from './ensure-bridge-dirs';
import { isAssistantOwner } from './is-assistant-owner';
import { pollAssistantMessage } from './poll-assistant-message';
import { protectedProcedure, t } from './procedure';
import { resolveServerPort } from './resolve-server-config';
export interface BridgeUser {
  id: string;
  email: string;
  name: string;
}

async function requireOwner(candidate: BridgeUser): Promise<void> {
  if (!(await isAssistantOwner(candidate))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'The Assistant bridge is only available to the machine owner account',
    });
  }
}

/** Write inbox/<uuid>.json atomically (tmp file + rename in the same dir). */
async function sendAssistantMessage(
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
    // Context bus items, additive (.agents/requirements/context-bus.md §4).
    ...(context && context.length > 0 ? { context } : {}),
    // Entire app API as MCP (.agents/requirements/mcp-app-api.md): Assistant can call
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

export const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
