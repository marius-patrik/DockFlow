import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseCss } from '../../scripts/css-rules';

const sheet = parseCss(readFileSync('packages/client/src/focus-ring.css', 'utf8'));
const entry = readFileSync('packages/client/src/index.tsx', 'utf8');
const shell = parseCss(readFileSync('packages/client/src/index.css', 'utf8'));

describe('field focus ring (UX §8, TODO row 42)', () => {
  test('fields get the shell ring; ring-utility fields keep theirs', () => {
    const ringRules = sheet.rules.filter(
      (rule) => rule.declarations.outline === 'var(--ring-width) solid var(--ring)',
    );
    const covered = ringRules.map((rule) => rule.selector).join(' ');
    for (const field of [
      'input:not([type="hidden"])',
      'select',
      'textarea',
      '[contenteditable="true"]',
      '[role="textbox"]',
      '[role="combobox"]',
      ':focus-visible:not([class*="focus-visible:ring"])',
    ]) {
      expect(covered).toContain(field);
    }
  });

  test('own-focus surfaces stay excluded', () => {
    const covered = sheet.rules.map((rule) => rule.selector).join(' ');
    for (const surface of ['.dv-tab *', '.monaco-editor *', '.xterm *', '.tiptap']) {
      expect(covered).toContain(`:not(${surface})`);
    }
  });

  test('loaded after index.css so it wins over outline-none utilities', () => {
    // Parsed import statements in order (tsStructure imports are sorted).
    const importLines = entry
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('import '));
    expect(importLines.indexOf("import './index.css';")).toBeGreaterThanOrEqual(0);
    expect(importLines.indexOf("import './focus-ring.css';")).toBeGreaterThan(
      importLines.indexOf("import './index.css';"),
    );
    // The shell rule this complements still covers buttons/links/tabs.
    expect(
      shell.hasSelector(
        ':is(button, a, summary, [role="button"], [role="tab"], [tabindex]):focus-visible',
      ),
    ).toBe(true);
  });
});
