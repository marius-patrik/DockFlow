import { describe, expect, test } from 'bun:test';
import { sessionUserId } from '../../../packages/client/src/lib/session-user-id';

/**
 * Live defect 2027-01-01: installed native client rendered a black
 * shell because the session query resolved to a payload without a
 * user (auth request hit the native shell's dead same-origin and
 * returned index.html), and `session?.user.id` threw during render,
 * unmounting the whole app.
 */
describe('sessionUserId', () => {
  test('returns the id for a signed-in session', () => {
    expect(sessionUserId({ user: { id: 'user-1' } })).toBe('user-1');
  });

  test('user-less payloads are signed-out, not a crash', () => {
    expect(sessionUserId(null)).toBeNull();
    expect(sessionUserId(undefined)).toBeNull();
    expect(sessionUserId({})).toBeNull();
    expect(sessionUserId({ user: null })).toBeNull();
    expect(sessionUserId({ user: {} })).toBeNull();
    expect(sessionUserId({ user: { id: null } })).toBeNull();
  });
});
