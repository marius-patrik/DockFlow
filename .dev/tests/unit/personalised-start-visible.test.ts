import { describe, expect, test } from 'bun:test';
import { personalisedStartVisible } from '../../../packages/client/src/lib/personalised-start/personalised-start-visible';

describe('personalisedStartVisible', () => {
  test('shows by default and when explicitly enabled in Preferences', () => {
    expect(personalisedStartVisible(undefined, false)).toBe(true);
    expect(personalisedStartVisible(true, false)).toBe(true);
  });

  test('Hide in Preferences hides it, and re-enabling brings it back', () => {
    expect(personalisedStartVisible(false, false)).toBe(false);
    expect(personalisedStartVisible(true, true)).toBe(true);
  });

  test('a legacy Hide counts until it migrates into the setting', () => {
    expect(personalisedStartVisible(undefined, true)).toBe(false);
    expect(personalisedStartVisible('junk', true)).toBe(false);
    expect(personalisedStartVisible('junk', false)).toBe(true);
  });
});
