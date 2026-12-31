import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseCss } from '../../scripts/css-rules';

const sheet = parseCss(readFileSync('packages/client/src/focus-ring.css', 'utf8'));
const entry = readFileSync('packages/client/src/index.tsx', 'utf8');
const shell = parseCss(readFileSync('packages/client/src/index.css', 'utf8'));

describe('field focus ring (UX §8, TODO row 42)', () => {
  test('fields get the shell ring; ring-utility fields keep theirs', () => {
    // The ring is a box-shadow from the shared tokens (issue #1868): a
    // shadow follows the control's border radius in every engine,
    // where the old outline painted square corners around rounded
    // fields. Outline is retired so no square paint survives.
    const ringRules = sheet.rules.filter(
      (rule) =>
        rule.declarations['box-shadow'] ===
        '0 0 0 var(--ring-width) color-mix(in oklab, var(--ring) 50%, transparent)',
    );
    expect(ringRules.length).toBe(3);
    for (const rule of ringRules) {
      expect(rule.declarations.outline).toBe('none');
      expect(rule.declarations['border-color']).toBe('var(--ring)');
    }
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

  test('search-icon inset utilities win over density input padding', () => {
    // AppSearchInput insets its icon with ps-7 (logical); the unlayered
    // density padding rule in index.css must carry the logical
    // exception, not only the physical pl-7 spelling (issue #1868).
    expect(shell.declarationWhere('[class~="ps-7"]', 'padding-inline-start')).toBe(
      'calc(var(--spacing) * 7)',
    );
    expect(shell.declarationWhere('[class~="pe-20"]', 'padding-inline-end')).toBe(
      'calc(var(--spacing) * 20)',
    );
  });
});
