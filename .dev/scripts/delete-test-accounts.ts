/**
 * Delete test accounts (TODO row 50): removes user rows whose email
 * is on a reserved example domain (see test-account-email.ts).
 * Dry-run by default — lists what would go; `--apply` deletes in one
 * transaction. User-owned rows cascade via FK onDelete: 'cascade'.
 * The e2e account is recreated by .dev/scripts/ci-seed-e2e.ts / e2e-flow
 * on next run, so deleting it from a long-lived dev database is safe.
 *
 * Usage: bun run .dev/scripts/delete-test-accounts.ts [--apply]
 * Needs DATABASE_URL (same as .dev/scripts/ci-seed-e2e.ts).
 */
import { Client } from 'pg';
import { isTestAccountEmail } from './test-account-email';

const apply = process.argv.includes('--apply');
if (!process.env.DATABASE_URL) {
  console.error('delete-test-accounts: DATABASE_URL is not set');
  process.exit(2);
}

// "user" lives in the auth schema (migration 0064); pin the namespace
// search_path like the server pool, or a bare client on a database
// whose role has no pinned search_path (fresh CI) hits 42P01.
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  options: '-c search_path=app,auth,system,public,pg_temp',
});
await client.connect();
try {
  const { rows } = await client.query<{ id: string; email: string }>(
    'SELECT id, email FROM "user" ORDER BY email',
  );
  const targets = rows.filter((row) => isTestAccountEmail(row.email));
  console.log(
    `delete-test-accounts: ${rows.length} users, ${targets.length} test accounts` +
      (apply ? '' : ' (dry-run, pass --apply to delete)'),
  );
  for (const target of targets)
    console.log(`  ${apply ? 'delete' : 'would delete'} ${target.email}`);
  if (!apply || targets.length === 0) process.exit(0);
  await client.query('BEGIN');
  try {
    const deleted = await client.query('DELETE FROM "user" WHERE id = ANY($1::text[])', [
      targets.map((target) => target.id),
    ]);
    if (deleted.rowCount !== targets.length) {
      throw new Error(`expected ${targets.length} deletions, got ${deleted.rowCount}`);
    }
    await client.query('COMMIT');
    console.log(`delete-test-accounts: deleted ${deleted.rowCount} test accounts`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
} finally {
  await client.end();
}
