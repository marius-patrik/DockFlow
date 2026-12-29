import { TRPCError } from '@trpc/server';
import { internalTablesRevealed } from './internal-tables-revealed';
import { isInternalTable } from './is-internal-table';
import type { SessionUser } from './session-user';

/** Block direct access to internal tables on the built-in connection. */
export async function assertTableAccessible(
  user: SessionUser,
  connectionId: number | null | undefined,
  table: string,
): Promise<void> {
  if (connectionId || !isInternalTable(table)) return;
  if (await internalTablesRevealed(user)) return;
  throw new TRPCError({
    code: 'FORBIDDEN',
    message:
      'App-internal tables are hidden. The machine-owner account can reveal them with "Show app-internal tables" in Settings.',
  });
}
