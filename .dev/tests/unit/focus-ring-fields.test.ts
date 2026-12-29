import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const css = readFileSync('packages/client/src/focus-ring.css', 'utf8');
const entry = readFileSync('packages/client/src/index.tsx', 'utf8');
const shell = readFileSync('packages/client/src/index.css', 'utf8');

describe('field focus ring (UX §8, TODO row 42)', () => {
  test('fields get the shell ring; ring-utility fields keep theirs', () => {
    for (const field of [
      'input:not([type="hidden"])',
      'select',
      'textarea',
      '[contenteditable="true"]',
      '[role="textbox"]',
      '[role="combobox"]',
    ])
      expect(css).toContain(field);
    expect(css).toContain(':focus-visible:not([class*="focus-visible:ring"])');
    expect(css).toContain('outline: var(--ring-width) solid var(--ring)');
  });

  test('own-focus surfaces stay excluded', () => {
    for (const surface of ['.dv-tab *', '.monaco-editor *', '.xterm *', '.tiptap'])
      expect(css).toContain(surface);
  });

  test('loaded after index.css so it wins over outline-none utilities', () => {
    expect(entry.indexOf("import './focus-ring.css'")).toBeGreaterThan(
      entry.indexOf("import './index.css'"),
    );
    // The shell rule this complements still covers buttons/links/tabs.
    expect(shell).toContain(
      ':is(button, a, summary, [role="button"], [role="tab"], [tabindex]):focus-visible',
    );
  });
});
