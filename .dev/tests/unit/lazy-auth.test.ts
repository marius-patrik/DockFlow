import { describe, expect, test } from 'bun:test';
import { configuredProviders } from '../../../packages/server/src/auth';
import { getAuth } from '../../../packages/server/src/get-auth';
import { getServerConfig } from '../../../packages/server/src/get-server-config';

// Regression: CI has no DATABASE_URL/.env, and smoke tests import the
// tRPC router (which imports auth) just to enumerate procedures.
// Importing auth must not throw; only constructing it may. (This file's
// static import above is itself part of the regression check.)
describe('lazy auth construction', () => {
  // Subprocess: the full unit suite shares one process, and an earlier
  // test file may already have constructed the auth singleton with CI's
  // DATABASE_URL set — in-process, deleting the env var then cannot
  // make getAuth() throw again. A fresh process owns the singleton.
  test('getAuth() requires DATABASE_URL, then constructs a stable singleton', () => {
    expect(configuredProviders.github).toBeBoolean();
    const env: Record<string, string | undefined> = { ...process.env };
    delete env.DATABASE_URL;
    delete env.BETTER_AUTH_SECRET;
    // Canonical split modules (auth.ts only carries the configured-
    // provider flags and the Session type): getAuth/getServerConfig
    // are the singletons the server actually constructs.
    const getAuthPath = `${import.meta.dir}/../../../packages/server/src/get-auth.ts`;
    const configPath = `${import.meta.dir}/../../../packages/server/src/get-server-config.ts`;
    const proc = Bun.spawnSync(
      [
        process.execPath,
        '-e',
        `const { getAuth } = await import(${JSON.stringify(getAuthPath)});` +
          `const { getServerConfig } = await import(${JSON.stringify(configPath)});` +
          'try { getAuth(); console.log("auth ok without url"); }' +
          'catch (e) { console.log("auth throws:", e.message); }' +
          // With a URL present (never connected to here: the pg pool is
          // lazy), construction succeeds and the singleton is stable.
          "process.env.DATABASE_URL = 'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow';" +
          "process.env.BETTER_AUTH_SECRET = 'lazy-auth-test-secret';" +
          'const auth = getAuth();' +
          'console.log("api defined:", auth.api !== undefined);' +
          'console.log("singleton stable:", getAuth() === auth);' +
          'console.log("config stable:", getServerConfig() === getServerConfig());',
      ],
      { cwd: '/tmp', env },
    );
    const out = proc.stdout.toString();
    expect(proc.stderr.toString()).toBe('');
    expect(proc.exitCode).toBe(0);
    expect(out).toContain('auth throws: DATABASE_URL is required for Better Auth');
    expect(out).toContain('api defined: true');
    expect(out).toContain('singleton stable: true');
    expect(out).toContain('config stable: true');
  }, 120_000);

  // The actual CI smoke path: a fresh process with no DATABASE_URL (and
  // no .env for Bun to auto-load — cwd is a temp dir) imports the whole
  // tRPC router and enumerates procedures. A subprocess keeps this
  // independent of the in-process auth singleton above.
  // Production env is the strict case: resolving server config throws
  // without BETTER_AUTH_SECRET, so config resolution must also be lazy
  // (it previously ran at auth import time, #351).
  test('auth imports in production without DATABASE_URL/secret; config throws only on use', () => {
    const env: Record<string, string | undefined> = { ...process.env, NODE_ENV: 'production' };
    delete env.DATABASE_URL;
    delete env.BETTER_AUTH_SECRET;
    const authPath = `${import.meta.dir}/../../../packages/server/src/auth.ts`;
    const configPath = `${import.meta.dir}/../../../packages/server/src/get-server-config.ts`;
    const getAuthPath = `${import.meta.dir}/../../../packages/server/src/get-auth.ts`;
    const proc = Bun.spawnSync(
      [
        process.execPath,
        '-e',
        `await import(${JSON.stringify(authPath)});` +
          `const { getServerConfig } = await import(${JSON.stringify(configPath)});` +
          `const { getAuth } = await import(${JSON.stringify(getAuthPath)});` +
          "console.log('import ok');" +
          'try { getServerConfig(); console.log("config ok"); }' +
          'catch (e) { console.log("config throws:", e.message); }' +
          'try { getAuth(); console.log("auth ok"); }' +
          'catch (e) { console.log("auth throws:", e.message); }',
      ],
      { cwd: '/tmp', env },
    );
    const out = proc.stdout.toString();
    expect(proc.exitCode).toBe(0);
    expect(out).toContain('import ok');
    expect(out).toContain('config throws: BETTER_AUTH_SECRET must be set');
    expect(out).toContain('auth throws: DATABASE_URL is required for Better Auth');
  }, 120_000);

  test('tRPC router imports and enumerates procedures without DATABASE_URL', () => {
    const env: Record<string, string | undefined> = { ...process.env, NODE_ENV: 'production' };
    delete env.DATABASE_URL;
    delete env.BETTER_AUTH_SECRET;
    const routerPath = `${import.meta.dir}/../../../packages/server/src/trpc.ts`;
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
