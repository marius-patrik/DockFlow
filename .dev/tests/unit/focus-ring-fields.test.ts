import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseCss } from '../../scripts/css-rules';

const sheet = parseCss(readFileSync('packages/client/src/focus-ring.css', 'utf8'));
const entry = readFileSync('packages/client/src/index.tsx', 'utf8');
const shell = parseCss(readFileSync('packages/client/src/index.css', 'utf8'));

describe('field focus ring (UX §8, TODO row 42)', () => {
  test('fields get a rounded shadow ring; ring-utility fields keep theirs', () => {
    // #1865: the field ring is a box-shadow (follows the field's own
    // border-radius token, e.g. --input-radius, in every engine), never
    // an outline (rectangular in WebKit — the square Explorer highlight).
    const ringRules = sheet.rules.filter(
      (rule) =>
        rule.declarations['box-shadow'] ===
        '0 0 0 var(--ring-width) color-mix(in oklab, var(--ring) 50%, transparent)',
    );
    // One ring everywhere (#1865/#1868, motion-and-focus-0014): the
    // field, role-control and shell-control rules all paint the same
    // rounded shadow ring and retire the outline.
    expect(ringRules.length).toBe(3);
    expect(ringRules.map((rule) => rule.declarations.outline)).toEqual(['none', 'none', 'none']);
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
    // The role-control and shell-control rules are the second and
    // third shadow-ring rules: every focusable surface highlights
    // with the rounded ring, identical to the canonical Input.
    expect(ringRules[1]?.selector).toContain('[role="menuitem"]');
    expect(ringRules[1]?.selector).toContain('[role="slider"]');
    expect(ringRules[2]?.selector).toContain(
      ':is(button, a, summary, [role="button"], [role="tab"], [tabindex]):focus-visible',
    );
    // High contrast recolours all three shadow rings at full strength.
    const contrastRules = sheet.rules.filter(
      (rule) =>
        rule.declarations['box-shadow'] === '0 0 0 var(--ring-width) var(--contrast-border)',
    );
    expect(contrastRules.length).toBe(2);
    expect(contrastRules[1]?.selector).toContain('[role="menuitem"]');
    expect(contrastRules[1]?.selector).toContain('[role="tab"]');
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
