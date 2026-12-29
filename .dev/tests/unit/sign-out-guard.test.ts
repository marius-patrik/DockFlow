import { describe, expect, test } from 'bun:test';
import { signOutGuard } from '../../../packages/client/src/lib/session/sign-out-guard';

describe('signOutGuard', () => {
  test('clean buffers sign out without a confirm', () => {
    expect(signOutGuard({})).toEqual({ needsConfirm: false, unsavedPaths: [], unsynced: false });
    expect(signOutGuard({ 'a.ts': false })).toEqual({
      needsConfirm: false,
      unsavedPaths: [],
      unsynced: false,
    });
  });

  test('dirty files are named, sorted, and require a confirm', () => {
    expect(signOutGuard({ 'b.ts': true, 'a.ts': true, 'c.ts': false })).toEqual({
      needsConfirm: true,
      unsavedPaths: ['a.ts', 'b.ts'],
      unsynced: false,
    });
  });

  test('unsettled sync or a pending conflict confirms even with clean buffers', () => {
    expect(signOutGuard({}, 'offline')).toEqual({
      needsConfirm: true,
      unsavedPaths: [],
      unsynced: true,
    });
    expect(signOutGuard({}, 'saved', true).needsConfirm).toBe(true);
    expect(signOutGuard({}, 'saved', false).needsConfirm).toBe(false);
  });
});
