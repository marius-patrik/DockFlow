import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

const controls = [
  read('src/components/settings/NumberSettingControl.tsx'),
  read('src/components/settings/SettingFieldControl.tsx'),
];
const form = read('src/components/settings/SettingsForm.tsx');

/**
 * Structural a11y invariants for settings controls: attributes and
 * grouping exist, copy goes through i18n. Exact wiring/snippets are
 * judged in review (AGENTS gate rule), not pinned here.
 */
describe('settings controls a11y/adjustability', () => {
  test('no native title tooltips', () => {
    for (const source of [...controls, form]) {
      expect(source).not.toMatch(/\stitle=/);
    }
  });

  test('controls wire describedby/invalid/required', () => {
    for (const source of controls) {
      expect(source).toMatch(/aria-describedby/);
      expect(source).toMatch(/aria-invalid/);
      expect(source).toMatch(/aria-required/);
    }
  });

  test('grouped fields use fieldset with a naming label', () => {
    const fieldControl = controls[1] ?? '';
    expect(fieldControl).toMatch(/<fieldset/);
    expect(fieldControl).toMatch(/aria-labelledby/);
  });

  test('chrome copy goes through i18n, not hardcoded labels', () => {
    const fieldControl = controls[1] ?? '';
    expect(fieldControl.match(/\bt\('/g)?.length ?? 0).toBeGreaterThan(0);
    expect(fieldControl).not.toMatch(/aria-label="[A-Z][a-z]+ [a-z]+/);
  });

  test('empty state is announced', () => {
    expect(form).toMatch(/role="status"/);
  });
});
