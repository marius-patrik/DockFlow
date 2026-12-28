import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

const numberControl = read('src/components/settings/NumberSettingControl.tsx');
const fieldControl = read('src/components/settings/SettingFieldControl.tsx');
const form = read('src/components/settings/SettingsForm.tsx');

describe('settings controls a11y/adjustability (track 7/8)', () => {
  test('no native title tooltips; custom Tip only', () => {
    for (const source of [numberControl, fieldControl, form]) {
      expect(source).not.toContain('title=');
    }
    expect(fieldControl).toContain("from '@/components/Tip'");
  });

  test('description and error are wired to the control', () => {
    expect(fieldControl).toContain('`${id}-description`');
    expect(fieldControl).toContain('`${id}-error`');
    expect(fieldControl).toContain("'aria-describedby': a11y.describedBy");
    expect(fieldControl).toContain("'aria-invalid': a11y.invalid || undefined");
    expect(numberControl).toContain('aria-describedby={describedBy}');
    expect(numberControl).toContain('aria-invalid={invalid || undefined}');
  });

  test('schema required flag reaches controls', () => {
    expect(fieldControl).toContain("'aria-required': field.required || undefined");
    expect(fieldControl).toContain('required={field.required}');
    expect(numberControl).toContain('aria-required={field.required || undefined}');
  });

  test('multiselect label names the group, not a missing control', () => {
    expect(fieldControl).toContain("field.type === 'multiselect'");
    expect(fieldControl).toContain('htmlFor={grouped ? undefined : id}');
    expect(fieldControl).toContain('<fieldset'); // implicit group role, named by the label
    expect(fieldControl).toContain('aria-labelledby={labelId}');
  });

  test('empty option lists are not dead controls', () => {
    expect(fieldControl).toContain('disabled={options.length === 0}');
    expect(fieldControl).toContain('a11y.noOptions');
  });

  test('slider value is typeable via the numeric input', () => {
    expect(fieldControl).toContain('id={`${id}-value`}');
    expect(fieldControl).toContain('ariaLabel={a11y.valueLabel}');
  });

  test('numeric value never renders NaN', () => {
    expect(numberControl).toContain('Number.isFinite(parsed)');
    expect(fieldControl).toContain('Number.isFinite(parsed)');
  });

  test('chrome strings go through i18n with EN defaults', () => {
    for (const key of [
      'settings.modifiedFromDefault',
      'settings.resetToDefault',
      'settings.resetFieldToDefault',
      'settings.selectPlaceholder',
      'settings.noOptions',
      'settings.loadingControl',
      'settings.valueFor',
    ]) {
      expect(fieldControl).toContain(`t('${key}'`);
    }
    expect(fieldControl).not.toContain('aria-label="Modified from default"');
    expect(fieldControl).not.toContain('content="Reset to default"');
  });

  test('section legend is the fieldset first child; empty state announced', () => {
    expect(form).not.toContain('<div>\n              <FieldLegend>');
    expect(form).toContain('role="status"');
    expect(form).toContain('<Button type="button"');
  });
});
