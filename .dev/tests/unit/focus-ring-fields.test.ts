import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseCss } from '../../scripts/css-rules';

const sheet = parseCss(readFileSync('packages/client/src/focus-ring.css', 'utf8'));
const entry = readFileSync('packages/client/src/index.tsx', 'utf8');
const shell = parseCss(readFileSync('packages/client/src/index.css', 'utf8'));

describe('field focus ring (UX §8, TODO row 42)', () => {
  test('every control gets the one rounded shadow ring; ring utilities keep theirs', () => {
    // #1868 (duplicate #1865): the ring is a box-shadow (follows each
    // control's own border-radius token, e.g. --input-radius, in every
    // engine), never an outline (rectangular in WebKit — the square
    // Explorer highlight). One mechanism everywhere: exactly three
    // ring rules — fields, role controls, shell controls — each
    // retiring the outline, identical tokens and strength.
    const ringRules = sheet.rules.filter(
      (rule) =>
        rule.declarations['box-shadow'] ===
        '0 0 0 var(--ring-width) color-mix(in oklab, var(--ring) 50%, transparent)',
    );
    expect(ringRules.length).toBe(3);
    expect(ringRules.map((rule) => rule.declarations.outline)).toEqual(['none', 'none', 'none']);
    expect(ringRules.map((rule) => rule.declarations['border-color'])).toEqual([
      'var(--ring)',
      'var(--ring)',
      'var(--ring)',
    ]);
    const covered = ringRules.map((rule) => rule.selector).join(' ');
    for (const control of [
      'input:not([type="hidden"])',
      'select',
      'textarea',
      '[contenteditable="true"]',
      '[role="textbox"]',
      '[role="combobox"]',
      '[role="menuitem"]',
      '[role="treeitem"]',
      '[role="switch"]',
      ':is(button, a, summary, [role="button"], [role="tab"], [tabindex]):focus-visible',
      ':focus-visible:not([class*="focus-visible:ring"])',
    ]) {
      expect(covered).toContain(control);
    }
    // High contrast: the same three groups take the contrast border
    // colour at full strength (index.css only recolours outlines).
    const contrastRules = sheet.rules.filter(
      (rule) =>
        rule.declarations['box-shadow'] === '0 0 0 var(--ring-width) var(--contrast-border)',
    );
    expect(contrastRules.length).toBe(1);
    for (const control of [
      'input:not([type="hidden"])',
      '[role="menuitem"]',
      ':is(button, a, summary, [role="button"], [role="tab"], [tabindex]):focus-visible',
    ]) {
      expect(contrastRules[0]?.selector).toContain(control);
    }
  });

  test('canonical field slots own their ring, excluded by data-slot', () => {
    // The class-substring exclusion alone is fragile: this unlayered
    // sheet beats the layered outline-none utility, so a caller class
    // merge that drops the ring utility would let the global rule
    // double-paint over the canonical rounded-token ring (#1865).
    const covered = sheet.rules.map((rule) => rule.selector).join(' ');
    for (const slot of ['input', 'textarea', 'select-trigger', 'input-group-control']) {
      expect(covered).toContain(`[data-slot="${slot}"]`);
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
