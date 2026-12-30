import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { tsStructure } from '../../scripts/ts-structure';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

const controls = [
  tsStructure(read('packages/client/src/components/settings/NumberSettingControl.tsx')),
  tsStructure(read('packages/client/src/components/settings/SettingFieldControl.tsx')),
];
const form = tsStructure(read('packages/client/src/components/settings/SettingsForm.tsx'));
const usagesWith = (usages: string[], prop: string) =>
  usages.filter((usage) => usage.includes(prop));

/**
 * Structural a11y invariants for settings controls: attributes and
 * grouping exist, copy goes through i18n. Exact wiring/snippets are
 * judged in review (AGENTS gate rule), not pinned here.
 */
describe('settings controls a11y/adjustability', () => {
  test('controls wire describedby/invalid/required', () => {
    for (const control of controls) {
      expect(usagesWith(control.jsxUsages, 'aria-describedby=')).not.toEqual([]);
      expect(usagesWith(control.jsxUsages, 'aria-invalid=')).not.toEqual([]);
      // Required rides a JSX prop on the number control and a
      // string-keyed prop object on the field control.
      const required =
        usagesWith(control.jsxUsages, 'aria-required=').length +
        control.stringLiterals.filter((literal) => literal === 'aria-required').length;
      expect(required).toBeGreaterThan(0);
    }
  });

  test('grouped fields use fieldset with a naming label', () => {
    const fieldControl = controls[1];
    const fieldsets = (fieldControl?.jsxUsages ?? []).filter((usage) =>
      usage.startsWith('fieldset '),
    );
    expect(fieldsets).toHaveLength(1);
    expect(fieldsets[0]).toContain('aria-labelledby={labelId}');
  });

  test('chrome copy goes through i18n, not hardcoded labels', () => {
    const fieldControl = controls[1];
    expect(fieldControl?.calls.filter((call) => call.startsWith("t('")).length).toBeGreaterThan(0);
  });

  test('empty state is announced', () => {
    expect(usagesWith(form.jsxUsages, 'role="status"')).not.toEqual([]);
  });
});
