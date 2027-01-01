import { describe, expect, test } from 'bun:test';
import { configuredOwnerEmail } from '../../../packages/server/src/configured-owner-email';

describe('configured owner email', () => {
  test('reads DOCKFLOW_OWNER_EMAIL trimmed and lowercased', () => {
    process.env.DOCKFLOW_OWNER_EMAIL = ' Owner@Example.com ';
    expect(configuredOwnerEmail()).toBe('owner@example.com');
    delete process.env.DOCKFLOW_OWNER_EMAIL;
    expect(configuredOwnerEmail()).toBeNull();
  });
});
