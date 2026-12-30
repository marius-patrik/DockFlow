import { z } from 'zod';
import { hostProcedure } from '../../procedure';
import { fileUriToPath } from '../file-uri-to-path';
import { relativeToRoot } from '../relative-to-root';
import { sessionById } from '../session-by-id';
import { sessionForPath } from '../session-for-path';
import { checkedPath } from './checked-path';
import { pathInput, RESULT_CAP } from './router-inputs';

export const diagnosticsProcedure = {
  diagnostics: hostProcedure
    .input(
      z.object({
        path: pathInput.optional(),
        serverId: z.string().min(1).max(64).optional(),
        severity: z.enum(['error', 'warning', 'all']).default('all'),
      }),
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      // Without a path, report one server's session cache
      // (serverId, defaulting to TypeScript).
      const { session, workspaceRoot } = input.path
        ? await sessionForPath(userId, checkedPath(input.path))
        : await sessionById(userId, input.serverId ?? 'typescript');
      const groups = await session.diagnosticsFor(input.path ? checkedPath(input.path) : undefined);
      const maxSeverity = input.severity === 'error' ? 1 : input.severity === 'warning' ? 2 : 4;
      let total = 0;
      const files = groups
        .map((group) => {
          const abs = fileUriToPath(group.uri);
          const items = group.items
            .filter((item) => (item.severity ?? 1) <= maxSeverity)
            .slice(0, RESULT_CAP)
            .map((item) => ({
              range: item.range,
              severity: item.severity ?? 1,
              message: typeof item.message === 'string' ? item.message : item.message.value,
              source: item.source ?? undefined,
              code: item.code === undefined ? undefined : String(item.code),
            }));
          total += items.length;
          return {
            path: abs ? (relativeToRoot(workspaceRoot, abs) ?? abs) : group.uri,
            diagnostics: items,
          };
        })
        .filter((group) => group.diagnostics.length > 0);
      return { total, files };
    }),
};
