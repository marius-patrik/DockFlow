/**
 * Read-replica routing (database.md §19 scaling): search, analytics
 * and export reads may go to `DATABASE_REPLICA_URL` when configured;
 * read-your-writes paths pin to the primary so a just-written row is
 * never missing from its own read. Without a replica everything is
 * primary — replicas arrive with measured read load, not by default.
 */
export function resolveReadTarget(
  env: Record<string, string | undefined>,
  options: { readYourWrites?: boolean } = {},
): 'primary' | 'replica' {
  if (options.readYourWrites) return 'primary';
  return env.DATABASE_REPLICA_URL?.trim() ? 'replica' : 'primary';
}
