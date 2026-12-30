import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { assistantName } from './assistant-name';
import { isAssistantOwner } from './is-assistant-owner';
import { pollAssistantMessage } from './poll-assistant-message';
import { protectedProcedure, t } from './procedure';
import { sendAssistantMessage } from './send-assistant-message';

async function requireOwner(candidate: BridgeUser): Promise<void> {
  if (!(await isAssistantOwner(candidate))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'The Assistant bridge is only available to the machine owner account',
    });
  }
}

export interface BridgeUser {
  id: string;
  email: string;
  name: string;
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
