import { z } from 'zod';
import { hostProcedure } from '../../procedure';
import { sessionById } from '../session-by-id';
import { sessionForPath } from '../session-for-path';
import { checkedPath } from './checked-path';
import { compactSymbols } from './compact-symbols';
import { pathInput } from './router-inputs';

export const symbolProcedures = {
  symbols: hostProcedure.input(z.object({ path: pathInput })).query(async ({ ctx, input }) => {
    const relPath = checkedPath(input.path);
    const { session, workspaceRoot } = await sessionForPath(ctx.session.user.id, relPath);
    const doc = await session.openDocumentFromDisk(relPath, 'agent');
    const result = await session.request('textDocument/documentSymbol', {
      textDocument: { uri: doc.uri },
    });
    return compactSymbols(workspaceRoot, result);
  }),

  workspaceSymbols: hostProcedure
    .input(
      z.object({
        query: z.string().max(200),
        serverId: z.string().min(1).max(64).default('typescript'),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { session, workspaceRoot } = await sessionById(ctx.session.user.id, input.serverId);
      await session.ensureStarted();
      const result = await session.request('workspace/symbol', { query: input.query });
      return compactSymbols(workspaceRoot, result);
    }),
};
