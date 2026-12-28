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
});
