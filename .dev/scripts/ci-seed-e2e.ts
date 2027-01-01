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
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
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

// Seeded realistic workspace fixture (CI, or DOCKFLOW_E2E_FIXTURE=1 locally):
// the no-client-errors gate must exercise live-data error paths a
// fresh empty account never triggers — git changes, binary and
// secret-named files (.credentials_rsaparams class), documents that
// open diff editors. Created under the server workspace root (cwd);
// CI checkouts are disposable, local operator runs opt in explicitly.
if (process.env.DOCKFLOW_E2E_FIXTURE === '1' || process.env.CI === 'true') {
  const fixture = path.join(process.cwd(), '.e2e-fixture');
  mkdirSync(fixture, { recursive: true });
  writeFileSync(path.join(fixture, 'changed.txt'), 'e2e fixture line one\nline two\n');
  writeFileSync(
    path.join(fixture, 'document.md'),
    '# E2E fixture document\n\nDiff-opening content.\n',
  );
  writeFileSync(
    path.join(fixture, '.credentials_rsaparams'),
    Buffer.from([0, 1, 2, 3, 255, 254, 0, 9]),
  );
  writeFileSync(path.join(fixture, 'binary.bin'), Buffer.from([137, 80, 78, 71, 0, 0, 0, 13]));
  try {
    execFileSync('git', ['init', '-q', fixture]);
    execFileSync('git', ['-C', fixture, 'add', 'changed.txt', 'document.md']);
    execFileSync('git', [
      '-C',
      fixture,
      '-c',
      'user.email=e2e@example.com',
      '-c',
      'user.name=E2E',
      'commit',
      '-qm',
      'fixture',
    ]);
    writeFileSync(
      path.join(fixture, 'changed.txt'),
      'e2e fixture line one changed\nline two\nline three\n',
    );
  } catch (error) {
    console.error(`ci-seed-e2e: fixture git setup failed: ${String(error)}`);
    process.exit(1);
  }
  // CI only: a tracked-file change in the root repo, so Source
  // Control lists a real diff (the nested fixture repo's changes
  // never surface there). CI checkouts are disposable; a local
  // operator fixture run must not dirty the operator's checkout.
  if (process.env.CI === 'true') {
    const tracked = path.join(process.cwd(), '.gitignore');
    if (existsSync(tracked)) {
      const current = readFileSync(tracked, 'utf8');
      if (!current.includes('# e2e fixture change'))
        writeFileSync(tracked, `${current}\n# e2e fixture change\n`);
      console.log('ci-seed-e2e: tracked .gitignore change seeded for Source Control diff');
    }
  }
  console.log('ci-seed-e2e: realistic workspace fixture ready at .e2e-fixture');
}
