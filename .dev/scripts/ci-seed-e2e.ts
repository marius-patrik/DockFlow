/**
 * Seed for the e2e flow tests: creates the fixed e2e test account
 * (same credentials .dev/scripts/e2e-flow.ts signs in with) and grants it
 * host access, which the Explorer/Terminal steps require and which a
 * fresh CI database has not granted anyone. Idempotent: an existing
 * account is kept, its credential password and host-access flag are
 * (re-)applied so sign-in always works with the fixed password.
 *
 * Sign-up goes through the API first. On a server whose bootstrap
 * sign-up already closed (an owner account exists — the desktop
 * client), the account is seeded directly in the database instead:
 * the same user/account rows Better Auth would write, password hashed
 * with Better Auth's own hasher. Delete it afterwards with
 * .dev/scripts/delete-test-accounts.ts --apply (reserved example domain).
 *
 * Runs against DATABASE_URL + the API on DOCKFLOW_URL (default
 * http://127.0.0.1:5173, proxied to the API). It grants host access
 * to a known-password test account, so run it only where that account
 * is deleted again after verification.
 *
 * Seeding is an explicit operator action, never automatic: the guard
 * in serving-host.ts requires `--apply`, a non-localhost (live)
 * target also requires `--confirm-live-host`, and unknown flags
 * refuse. Operator flow: seed, verify, then delete the test accounts
 * with delete-test-accounts.ts --apply.
 */
import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { Client } from 'pg';
import { E2E_EMAIL, E2E_PASSWORD } from './e2e-account';
import { parseSeedE2eArgs } from './parse-seed-e2e-args';

try {
  parseSeedE2eArgs(process.argv.slice(2), process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
}

const base = (process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/').replace(/\/$/, '');
const email = E2E_EMAIL;
const password = E2E_PASSWORD;

if (!process.env.DATABASE_URL) {
  console.error('ci-seed-e2e: DATABASE_URL is not set');
  process.exit(2);
}

const signUp = await fetch(`${base}/api/auth/sign-up/email`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: base },
  body: JSON.stringify({ email, password, name: 'E2E Test' }),
});
const signUpBody = signUp.ok ? '' : await signUp.text();
const signupClosed = signUp.status === 403 && signUpBody.includes('SIGNUP_CLOSED');
if (!signUp.ok && signUp.status !== 422 && !signupClosed) {
  console.error(`ci-seed-e2e: sign-up failed (${signUp.status}): ${signUpBody}`);
  process.exit(1);
}

// Pin the namespace search_path like the server pool does: "user" and
// account live in the auth schema (migration 0064), and a bare client
// on a fresh CI database (role dockflow, not a separated app/migrator
// role whose search_path namespaceSql pins) resolves unqualified
// names against public only and dies with 42P01 relation "user" does
// not exist even after migrations created auth."user".
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  options: '-c search_path=app,auth,system,public,pg_temp',
});
await client.connect();
try {
  const hashed = await hashPassword(password);
  const existing = await client.query<{ id: string }>(
    'SELECT id FROM "user" WHERE lower(email) = lower($1)',
    [email],
  );
  let userId = existing.rows[0]?.id;
  if (!userId) {
    if (!signupClosed) {
      console.error('ci-seed-e2e: sign-up reported success but no e2e user row exists');
      process.exit(1);
    }
    userId = randomUUID();
    await client.query(
      'INSERT INTO "user" (id, name, email, email_verified, host_access, role) VALUES ($1, $2, $3, true, true, $4)',
      [userId, 'E2E Test', email, 'member'],
    );
    console.log('ci-seed-e2e: sign-up closed, seeded e2e account directly in the database');
  }
  const credential = await client.query(
    `UPDATE account SET password = $1, updated_at = now()
     WHERE user_id = $2 AND provider_id = 'credential'`,
    [hashed, userId],
  );
  if (credential.rowCount === 0) {
    await client.query(
      `INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
       VALUES ($1, $2, 'credential', $2, $3, now(), now())`,
      [randomUUID(), userId, hashed],
    );
  }
  const updated = await client.query('UPDATE "user" SET host_access = true WHERE id = $1', [
    userId,
  ]);
  if (updated.rowCount !== 1) {
    console.error(`ci-seed-e2e: expected 1 e2e user row, updated ${updated.rowCount}`);
    process.exit(1);
  }
} finally {
  await client.end();
}
console.log('ci-seed-e2e: e2e account ready with host access');
