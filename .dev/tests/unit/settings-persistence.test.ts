import { afterEach, describe, expect, test } from 'bun:test';
import { isCalendarDate } from '@/lib/is-calendar-date';
import { migrateSettingKeys } from '@/lib/migrate-setting-keys';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_KEY_ALIASES } from '@/lib/setting-key-aliases';
import {
  clearSettingsServerUpdatedAt,
  noteSettingsServerUpdatedAt,
  noteSettingsServerVersion,
  settingsServerUpdatedAt,
  settingsServerVersion,
} from '@/lib/settings-save-queue';
import { validateSettings } from '@/lib/validate-settings';
import schemaYaml from '../../../settings.yaml';

const schemaJson = parseYaml(schemaYaml);

describe('migrateSettingKeys data-loss guards', () => {
  test('explicit undefined current key does not shadow the alias value', () => {
    expect(
      migrateSettingKeys({
        'general.pinnedDockLabels': true,
        'general.activityBarLabels': undefined,
      }),
    ).toEqual({ 'general.activityBarLabels': true });
  });

  test('undefined alias value does not create an undefined current key', () => {
    expect(migrateSettingKeys({ 'pdf.defaultZoom': undefined })).toEqual({});
  });

  test('rename chains resolve to the final key, most current name wins', () => {
    const aliases = { 'a.old': 'a.mid', 'a.mid': 'a.new' };
    expect(migrateSettingKeys({ 'a.old': 1 }, aliases)).toEqual({ 'a.new': 1 });
    expect(migrateSettingKeys({ 'a.old': 1, 'a.mid': 2 }, aliases)).toEqual({ 'a.new': 2 });
    expect(migrateSettingKeys({ 'a.old': 1, 'a.new': 3 }, aliases)).toEqual({ 'a.new': 3 });
  });

  test('alias map is frozen at runtime', () => {
    expect(Object.isFrozen(SETTING_KEY_ALIASES)).toBe(true);
  });
});

describe('settingsServerUpdatedAt precondition', () => {
  afterEach(() => clearSettingsServerUpdatedAt());

  test('only moves forward; out-of-order responses cannot rewind it', () => {
    noteSettingsServerUpdatedAt('2026-12-28T00:00:00.000Z');
    noteSettingsServerUpdatedAt('2026-12-27T00:00:00.000Z');
    expect(settingsServerUpdatedAt()).toBe('2026-12-28T00:00:00.000Z');
    noteSettingsServerUpdatedAt('2026-12-28T01:00:00.000Z');
    expect(settingsServerUpdatedAt()).toBe('2026-12-28T01:00:00.000Z');
  });

  test('null, blank and unparseable values never replace a known timestamp', () => {
    noteSettingsServerUpdatedAt('2026-12-28T00:00:00.000Z');
    noteSettingsServerUpdatedAt(null);
    noteSettingsServerUpdatedAt('');
    noteSettingsServerUpdatedAt('   ');
    noteSettingsServerUpdatedAt('not-a-date');
    expect(settingsServerUpdatedAt()).toBe('2026-12-28T00:00:00.000Z');
  });

  test('record version only moves forward; unknown values never rewind it', () => {
    expect(settingsServerVersion()).toBeUndefined();
    noteSettingsServerVersion(null);
    noteSettingsServerVersion(undefined);
    expect(settingsServerVersion()).toBeUndefined();
    noteSettingsServerVersion(4);
    noteSettingsServerVersion(2);
    noteSettingsServerVersion(null);
    expect(settingsServerVersion()).toBe(4);
    noteSettingsServerVersion(5);
    expect(settingsServerVersion()).toBe(5);
  });

  test('clear resets the precondition for an account/server switch', () => {
    noteSettingsServerUpdatedAt('2026-12-28T00:00:00.000Z');
    noteSettingsServerVersion(9);
    clearSettingsServerUpdatedAt();
    expect(settingsServerUpdatedAt()).toBeNull();
    expect(settingsServerVersion()).toBeUndefined();
    noteSettingsServerUpdatedAt('2026-01-01T00:00:00.000Z');
    expect(settingsServerUpdatedAt()).toBe('2026-01-01T00:00:00.000Z');
  });
});

describe('validateSettings persistence guards', () => {
  const sections = (schemaJson as { sections: { fields: { key: string; default: unknown }[] }[] })
    .sections;
  const defaults = Object.fromEntries(
    sections.flatMap((section) => section.fields.map((field) => [field.key, field.default])),
  );

  test('non-finite numbers are invalid (they serialise to null in JSON)', () => {
    for (const value of [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NaN]) {
      const errors = validateSettings({ ...defaults, 'general.windowGap': value });
      expect(errors['general.windowGap']).toBeDefined();
    }
    const errors = validateSettings({ ...defaults, 'general.windowGap': 8 });
    expect(errors['general.windowGap']).toBeUndefined();
  });

  test('non-record roots report an error instead of looking valid', () => {
    expect(Object.keys(validateSettings(null as never)).length).toBeGreaterThan(0);
    expect(Object.keys(validateSettings([] as never)).length).toBeGreaterThan(0);
  });

  test('unknown keys are not flagged (newer-build records round-trip)', () => {
    const errors = validateSettings({ ...defaults, 'future.unknownKey': 'kept' });
    expect(errors['future.unknownKey']).toBeUndefined();
  });

  test('only real calendar dates pass', () => {
    expect(isCalendarDate('2024-02-29')).toBe(true);
    expect(isCalendarDate('2023-02-29')).toBe(false);
    expect(isCalendarDate('2026-02-31')).toBe(false);
    expect(isCalendarDate('2026-13-01')).toBe(false);
    expect(isCalendarDate('2026-00-10')).toBe(false);
    expect(isCalendarDate('2026-1-01')).toBe(false);
    expect(isCalendarDate('')).toBe(false);
  });
});
