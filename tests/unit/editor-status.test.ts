import { describe, expect, test } from 'bun:test';
import {
  convertEol,
  detectEol,
  formatCursor,
  indentationLabel,
  languageDisplayName,
  nextTabSize,
} from '../../src/lib/editor-status';

describe('editor status helpers', () => {
  test('cursor readout with and without selection', () => {
    expect(formatCursor({ line: 12, column: 4, selected: 0 })).toBe('Ln 12, Col 4');
    expect(formatCursor({ line: 1, column: 1, selected: 37 })).toBe('Ln 1, Col 1 (37 selected)');
  });

  test('tab size cycles 2 -> 4 -> 8 -> 2, unknown resets to 2', () => {
    expect(nextTabSize(2)).toBe(4);
    expect(nextTabSize(4)).toBe(8);
    expect(nextTabSize(8)).toBe(2);
    expect(nextTabSize(3)).toBe(2);
    expect(indentationLabel(4)).toBe('Spaces: 4');
  });

  test('EOL detection picks the dominant ending, LF default', () => {
    expect(detectEol('a\nb\n')).toBe('LF');
    expect(detectEol('a\r\nb\r\n')).toBe('CRLF');
    expect(detectEol('a\r\nb\nc\n')).toBe('LF');
    expect(detectEol('no newline')).toBe('LF');
  });

  test('EOL conversion round-trips and is idempotent', () => {
    expect(convertEol('a\nb\n', 'CRLF')).toBe('a\r\nb\r\n');
    expect(convertEol('a\r\nb\r\n', 'LF')).toBe('a\nb\n');
    expect(convertEol('a\r\nb\n', 'CRLF')).toBe('a\r\nb\r\n');
  });

  test('language display names, unknown passes through', () => {
    expect(languageDisplayName('typescriptreact')).toBe('TypeScript React');
    expect(languageDisplayName('plaintext')).toBe('Plain Text');
    expect(languageDisplayName('brainfuck')).toBe('brainfuck');
  });
});
