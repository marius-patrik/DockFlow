import { describe, expect, test } from 'bun:test';
import { configuredProviders, getAuth } from '../../src/server/auth';

// Regression: CI has no DATABASE_URL/.env, and smoke tests import the
// tRPC router (which imports auth) just to enumerate procedures.
// Importing auth must not throw; only constructing it may. (This file's
// static import above is itself part of the regression check.)
describe('lazy auth construction', () => {
  test('getAuth() requires DATABASE_URL, then constructs a stable singleton', () => {
    const savedUrl = process.env.DATABASE_URL;
    const savedSecret = process.env.BETTER_AUTH_SECRET;
    delete process.env.DATABASE_URL;
    try {
      expect(configuredProviders.github).toBeBoolean();
      expect(() => getAuth()).toThrow('DATABASE_URL is required for Better Auth');

      // With a URL present (never connected to here: the pg pool is
      // lazy), construction succeeds and the singleton is stable.
      process.env.DATABASE_URL = 'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow';
      process.env.BETTER_AUTH_SECRET = 'lazy-auth-test-secret';
      const auth = getAuth();
      expect(auth.api).toBeDefined();
      expect(getAuth()).toBe(auth);
    } finally {
      if (savedUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = savedUrl;
      if (savedSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
      else process.env.BETTER_AUTH_SECRET = savedSecret;
    }
  });

  // The actual CI smoke path: a fresh process with no DATABASE_URL (and
  // no .env for Bun to auto-load — cwd is a temp dir) imports the whole
  // tRPC router and enumerates procedures. A subprocess keeps this
  // independent of the in-process auth singleton above.
  test('tRPC router imports and enumerates procedures without DATABASE_URL', () => {
    const env = { ...process.env };
    delete env.DATABASE_URL;
    delete env.BETTER_AUTH_SECRET;
    const routerPath = `${import.meta.dir}/../../src/server/trpc.ts`;
    const proc = Bun.spawnSync(
      [
        process.execPath,
        '-e',
        `const { appRouter } = await import(${JSON.stringify(routerPath)});` +
          'console.log(Object.keys(appRouter._def.procedures).length);',
      ],
      { cwd: '/tmp', env },
    );
    expect(proc.exitCode).toBe(0);
    expect(Number(proc.stdout.toString().trim())).toBeGreaterThan(0);
    // Importing the full router in a cold subprocess takes seconds and
    // far longer under parallel-agent load; the default 5s test timeout
    // flakes.
  }, 120_000);
});
