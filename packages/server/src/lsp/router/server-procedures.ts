import { z } from 'zod';
import { hostProcedure } from '../../procedure';
import { installServer } from '../host-install-server';
import { languageServerStatuses } from '../language-server-statuses';
import { restartLanguageServer } from '../restart-language-server';
import { stopLanguageServer } from '../stop-language-server';

export const serverProcedures = {
  servers: hostProcedure.query(async ({ ctx }) => ({
    servers: await languageServerStatuses(ctx.session.user.id),
  })),

  install: hostProcedure
    .input(z.object({ serverId: z.string().min(1).max(64) }))
    .mutation(async ({ ctx, input }) => {
      const result = await installServer(ctx.session.user.id, input.serverId);
      return { ...result, servers: await languageServerStatuses(ctx.session.user.id) };
    }),

  restart: hostProcedure
    .input(z.object({ serverId: z.string().min(1).max(64) }))
    .mutation(async ({ ctx, input }) => {
      await restartLanguageServer(ctx.session.user.id, input.serverId);
      return { servers: await languageServerStatuses(ctx.session.user.id) };
    }),

  stop: hostProcedure
    .input(z.object({ serverId: z.string().min(1).max(64) }))
    .mutation(async ({ ctx, input }) => {
      await stopLanguageServer(ctx.session.user.id, input.serverId);
      return { servers: await languageServerStatuses(ctx.session.user.id) };
    }),
};
