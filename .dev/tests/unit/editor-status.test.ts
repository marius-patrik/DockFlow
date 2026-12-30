import { describe, expect, test } from 'bun:test';
import { convertEol } from '../../../packages/client/src/lib/convert-eol';
import { convertIndentation } from '../../../packages/client/src/lib/convert-indentation';
import { detectEol } from '../../../packages/client/src/lib/detect-eol';
import { EDITOR_LANGUAGES } from '../../../packages/client/src/lib/editor-status';
import { formatCursor } from '../../../packages/client/src/lib/format-cursor';
import { indentationLabel } from '../../../packages/client/src/lib/indentation-label';
import { languageDisplayName } from '../../../packages/client/src/lib/language-display-name';
import { nextTabSize } from '../../../packages/client/src/lib/next-tab-size';
import { parseLanguageOverrides } from '../../../packages/client/src/lib/parse-language-overrides';
import { resolveEditorLanguage } from '../../../packages/client/src/lib/resolve-editor-language';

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
    expect(EDITOR_LANGUAGES).toContain('typescript');
    expect(indentationLabel(4, false)).toBe('Tab Size: 4');
  });

  test('indentation conversion touches leading whitespace only', () => {
    expect(convertIndentation('\tfoo\n\t\tbar  baz\nplain', 'spaces', 4)).toBe(
      '    foo\n        bar  baz\nplain',
    );
    expect(convertIndentation('    foo\n      bar\n  baz', 'tabs', 4)).toBe(
      '\tfoo\n\t  bar\n  baz',
    );
    expect(convertIndentation('a\r\n\tb\r\n', 'spaces', 2)).toBe('a\r\n  b\r\n');
    expect(convertIndentation('\tx', 'spaces', 99)).toBe('        x');
  });

  test('language overrides parse strictly and resolve over detected', () => {
    const overrides = parseLanguageOverrides({
      'packages/client/src/a.txt': 'markdown',
      'packages/client/src/b.txt': 'brainfuck',
      'packages/client/src/c.txt': 3,
    });
    expect(overrides).toEqual({ 'packages/client/src/a.txt': 'markdown' });
    expect(resolveEditorLanguage(overrides, 'packages/client/src/a.txt', 'plaintext')).toBe(
      'markdown',
    );
    expect(resolveEditorLanguage(overrides, 'packages/client/src/z.txt', 'plaintext')).toBe(
      'plaintext',
    );
    expect(parseLanguageOverrides(null)).toEqual({});
  });
});
