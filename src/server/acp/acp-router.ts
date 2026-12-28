import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { hostProcedure, protectedProcedure, t } from '../procedure';
import { acpAgentPresets } from './acp-agent-presets';
import { listAcpSessions } from './list-acp-sessions';
import { promptAcpSession } from './prompt-acp-session';
import { resolveAcpPermission } from './resolve-acp-permission';
import { startAcpSession } from './start-acp-session';
import { stopAcpSession } from './stop-acp-session';

// ---------------------------------------------------------------------------
// tRPC `acp` router (auth + ownership; conversation ownership is enforced by
// agent.conversations when the UI creates the conversation — here we only
// bind the session to the signed-in user)
// ---------------------------------------------------------------------------

function toTrpcError(error: unknown): TRPCError {
  const message = error instanceof Error ? error.message : String(error);
  if (message.startsWith('Unknown ACP') || message.startsWith('Unknown permission')) {
    return new TRPCError({ code: 'NOT_FOUND', message });
  }
  if (message.includes('already in progress')) {
    return new TRPCError({ code: 'CONFLICT', message });
  }
  return new TRPCError({ code: 'BAD_GATEWAY', message });
}

export const acpRouter = t.router({
  agents: protectedProcedure.query(() => acpAgentPresets()),

  start: hostProcedure
    .input(z.object({ agentId: z.string().min(1), conversationId: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await startAcpSession({
          agentId: input.agentId,
          conversationId: input.conversationId,
          userId: ctx.session.user.id,
        });
      } catch (error) {
        throw toTrpcError(error);
      }
    }),

  prompt: hostProcedure
    .input(z.object({ sessionId: z.string().min(1), text: z.string().min(1).max(100_000) }))
    .mutation(({ ctx, input }) => {
      try {
        promptAcpSession(input.sessionId, input.text, ctx.session.user.id);
        return { ok: true };
      } catch (error) {
        throw toTrpcError(error);
      }
    }),

  permission: hostProcedure
    .input(
      z.object({
        sessionId: z.string().min(1),
        requestId: z.string().min(1),
        optionId: z.string().nullable().optional(),
      }),
    )
    .mutation(({ ctx, input }) => {
      try {
        resolveAcpPermission(
          input.sessionId,
          input.requestId,
          input.optionId ?? null,
          ctx.session.user.id,
        );
        return { ok: true };
      } catch (error) {
        throw toTrpcError(error);
      }
    }),

  stop: protectedProcedure
    .input(z.object({ sessionId: z.string().min(1) }))
    .mutation(({ ctx, input }) => {
      try {
        stopAcpSession(input.sessionId, ctx.session.user.id);
        return { ok: true };
      } catch (error) {
        throw toTrpcError(error);
      }
    }),

  status: protectedProcedure.query(({ ctx }) => listAcpSessions(ctx.session.user.id)),
});
