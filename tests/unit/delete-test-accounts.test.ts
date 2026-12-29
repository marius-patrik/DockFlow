import { describe, expect, test } from 'bun:test';
import { isTestAccountEmail } from '../../scripts/test-account-email';

describe('isTestAccountEmail', () => {
  test('matches reserved example domains', () => {
    expect(isTestAccountEmail('e2e-test@example.com')).toBe(true);
    expect(isTestAccountEmail('user@example.eu')).toBe(true);
    expect(isTestAccountEmail('  USER@Example.NET ')).toBe(true);
  });

  test('never matches real domains', () => {
    expect(isTestAccountEmail('owner@dockflow.app')).toBe(false);
    expect(isTestAccountEmail('test@gmail.com')).toBe(false);
    expect(isTestAccountEmail('e2e-test@example.com.evil.com')).toBe(false);
    expect(isTestAccountEmail('not-an-email')).toBe(false);
    expect(isTestAccountEmail('@example.com')).toBe(false);
  });
});
