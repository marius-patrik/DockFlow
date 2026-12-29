import { describe, expect, test } from 'bun:test';
import { stripAnsiEscapes } from '../../../packages/server/src/strip-ansi-escapes';

describe('stripAnsiEscapes', () => {
  test('removes SGR colour sequences and keeps the text', () => {
    expect(stripAnsiEscapes('\u001b[1;32mone-time code: ABCD-1234\u001b[0m')).toBe(
      'one-time code: ABCD-1234',
    );
    expect(stripAnsiEscapes('plain output')).toBe('plain output');
    expect(stripAnsiEscapes('\u001b[mreset')).toBe('reset');
  });

  test('preserves incomplete or non-SGR escape sequences verbatim', () => {
    expect(stripAnsiEscapes('\u001b[31')).toBe('\u001b[31');
    expect(stripAnsiEscapes('\u001b[2Kclear line')).toBe('\u001b[2Kclear line');
    expect(stripAnsiEscapes('trailing\u001b')).toBe('trailing\u001b');
  });
});
