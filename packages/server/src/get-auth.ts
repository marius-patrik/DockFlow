import { createAuth } from './auth-create-auth';

let authInstance: ReturnType<typeof createAuth> | undefined;

/**
 * Lazy Better Auth singleton. Importing this module (directly or via the
 * tRPC router) must not require DATABASE_URL: CI smokes enumerate tRPC
 * procedures in CI with no .env. Construction — and the DATABASE_URL
 * requirement — happens on first use; the API server calls getAuth() at
 * startup so production still fails fast when unconfigured.
 */
export function getAuth(): ReturnType<typeof createAuth> {
  authInstance ??= createAuth();
  return authInstance;
}
