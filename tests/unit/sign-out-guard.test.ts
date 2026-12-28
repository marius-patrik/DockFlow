import { describe, expect, test } from 'bun:test';
import { signOutGuard } from '../../src/lib/session/sign-out-guard';

describe('signOutGuard', () => {
  test('clean buffers sign out without a confirm', () => {
    expect(signOutGuard({})).toEqual({ needsConfirm: false, unsavedPaths: [] });
    expect(signOutGuard({ 'a.ts': false })).toEqual({ needsConfirm: false, unsavedPaths: [] });
  });

  test('dirty files are named, sorted, and require a confirm', () => {
    expect(signOutGuard({ 'b.ts': true, 'a.ts': true, 'c.ts': false })).toEqual({
      needsConfirm: true,
      unsavedPaths: ['a.ts', 'b.ts'],
    });
  });
});
