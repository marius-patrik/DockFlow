import { z } from 'zod';
import { protectedProcedure, t } from '../procedure';
import { mcpBearerConfigured } from './owner-session';
import { ackUiCommand, pendingUiCommands } from './ui-command-queue';

/**
 * tRPC plumbing for the MCP feature: the client polls queued UI
 * commands here. Excluded from MCP tool generation (see
 * docs/plans/mcp-app-api.md).
 */
export const mcpRouter = t.router({
  status: protectedProcedure.query(() => ({
    endpoint: '/api/mcp',
    bearerConfigured: mcpBearerConfigured(),
  })),
  pendingUiCommands: protectedProcedure.query(({ ctx }) =>
    pendingUiCommands(ctx.session.user.id).map((command) => ({
      id: command.id,
      kind: command.kind,
      target: command.target,
    })),
  ),
  ackUiCommand: protectedProcedure
    .input(z.object({ id: z.string().uuid(), result: z.string().max(500) }))
    .mutation(({ ctx, input }) => ({
      acked: ackUiCommand(ctx.session.user.id, input.id, input.result),
    })),
});
