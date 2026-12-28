/**
 * CI seed for the e2e flow tests: creates the fixed e2e test account
 * (same credentials scripts/e2e-flow.ts signs in with) and grants it
 * host access, which the Explorer/Terminal steps require and which a
 * fresh CI database has not granted anyone. Idempotent: an existing
 * account is kept, the host-access flag is (re-)applied.
 *
 * Runs against DATABASE_URL + the API on DOCKFLOW_URL (default
 * http://127.0.0.1:5173, proxied to the API). CI-only by intent —
 * it grants host access to a known-password test account, so never
 * point it at a real deployment's database.
 */
import { Client } from 'pg';
import { E2E_EMAIL, E2E_PASSWORD } from './e2e-account';

const base = (process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/').replace(/\/$/, '');
const email = E2E_EMAIL;
const password = E2E_PASSWORD;

const signUp = await fetch(`${base}/api/auth/sign-up/email`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: base },
  body: JSON.stringify({ email, password, name: 'E2E Test' }),
});
if (!signUp.ok && signUp.status !== 422) {
  console.error(`ci-seed-e2e: sign-up failed (${signUp.status}): ${await signUp.text()}`);
  process.exit(1);
}

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const updated = await client.query('UPDATE "user" SET host_access = true WHERE email = $1', [
    email,
  ]);
  if (updated.rowCount !== 1) {
    console.error(`ci-seed-e2e: expected 1 e2e user row, updated ${updated.rowCount}`);
    process.exit(1);
  }
} finally {
  await client.end();
}
console.log('ci-seed-e2e: e2e account ready with host access');
