import { describe, expect, test } from 'bun:test';
import { resolveDelightEggs } from '../../src/lib/delight/resolve-delight-eggs';

describe('resolveDelightEggs', () => {
  test('shows the egg while the setting is on or unset', () => {
    expect(resolveDelightEggs(true, 'new-year')).toBe('new-year');
    expect(resolveDelightEggs(undefined, 'vscode')).toBe('vscode');
  });

  test('hides the egg when the setting is off', () => {
    expect(resolveDelightEggs(false, 'new-year')).toBeNull();
  });
});
