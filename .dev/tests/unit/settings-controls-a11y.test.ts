import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

const controls = [
  read('packages/client/src/components/settings/NumberSettingControl.tsx'),
  read('packages/client/src/components/settings/SettingFieldControl.tsx'),
];
const form = read('packages/client/src/components/settings/SettingsForm.tsx');

/**
 * Structural a11y invariants for settings controls: attributes and
 * grouping exist, copy goes through i18n. Exact wiring/snippets are
 * judged in review (AGENTS gate rule), not pinned here.
 */
describe('settings controls a11y/adjustability', () => {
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
  });

  test('empty state is announced', () => {
    expect(form).toMatch(/role="status"/);
  });
});
