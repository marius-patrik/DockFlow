import { describe, expect, test } from 'bun:test';
import { resolveTerminalScreenReaderMode } from '../../../packages/client/src/lib/accessibility/resolve-terminal-screen-reader-mode';

describe('terminal screen reader mode (TODO row 43)', () => {
  test('on by default: unset and explicit true expose terminal text', () => {
    expect(resolveTerminalScreenReaderMode(undefined)).toBe(true);
    expect(resolveTerminalScreenReaderMode(true)).toBe(true);
  });

  test('explicit false is the only opt-out', () => {
    expect(resolveTerminalScreenReaderMode(false)).toBe(false);
  });

  test('corrupt stored values fall back to accessible', () => {
    expect(resolveTerminalScreenReaderMode('yes')).toBe(true);
    expect(resolveTerminalScreenReaderMode(null)).toBe(true);
  });
});
