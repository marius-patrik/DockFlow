/** Explicit Database connection state (UX §20 Database, TODO row 61). */
export type DatabaseConnectionState =
  | { kind: 'connecting'; ssl: boolean }
  | { kind: 'failed'; ssl: boolean }
  | { kind: 'connected'; ssl: boolean; builtin: boolean };

export interface DatabaseConnectionStateInput {
  /** Null for the built-in Dockflow database. */
  connection: { ssl: boolean } | null;
  tablesPending: boolean;
  tablesError: unknown;
}

/**
 * One honest state for the sidebar line: a failed table load is a failed
 * connection (never "connected"), pending is connecting, and SSL is
 * carried through every state so encryption is visible before the first
 * query lands. The built-in database reports connected without SSL —
 * it never leaves the server.
 */
export function databaseConnectionState(
  input: DatabaseConnectionStateInput,
): DatabaseConnectionState {
  const ssl = input.connection?.ssl ?? false;
  if (input.tablesError !== null && input.tablesError !== undefined) {
    return { kind: 'failed', ssl };
  }
  if (input.tablesPending) return { kind: 'connecting', ssl };
  return { kind: 'connected', ssl, builtin: input.connection === null };
}
