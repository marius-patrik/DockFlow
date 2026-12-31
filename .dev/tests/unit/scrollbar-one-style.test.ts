import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { hideDiffOriginalScrollbar } from '../../../packages/client/src/lib/scroll/hide-diff-original-scrollbar';
import { parseCss } from '../../scripts/css-rules';

const root = path.resolve(import.meta.dir, '../../..');
const sheet = parseCss(readFileSync(path.join(root, 'packages/client/src/scrollbars.css'), 'utf8'));

describe('one scrollbar per diff, one scrollbar style everywhere (#1860)', () => {
  test('mounting a diff hides exactly the original pane vertical scrollbar', () => {
    const calls: unknown[] = [];
    hideDiffOriginalScrollbar({
      getOriginalEditor: () => ({
        updateOptions: (options) => {
          calls.push(options);
        },
      }),
    });
    expect(calls).toEqual([{ scrollbar: { vertical: 'hidden' } }]);
  });

  test('the CSS guard keeps the original pane vertical scrollbar hidden', () => {
    expect(
      sheet.declaration(
        '.monaco-diff-editor .original-in-monaco-diff-editor .scrollbar.vertical',
        'display',
      ),
    ).toBe('none');
  });

  test('the Monaco slider radius is the shared scrollbar token', () => {
    expect(sheet.declaration('.monaco-editor .scrollbar .slider', 'border-radius')).toBe(
      'var(--scrollbar-thumb-radius)',
    );
  });
});
