import { describe, expect, test } from 'bun:test';
import { labsFlagEnabled } from '@/lib/labs/labs-flag-enabled';
import { LABS_FLAGS } from '@/lib/labs/labs-flags';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { SETTINGS_SCHEMA } from '@/lib/settings-schema';

describe('Labs flags (§22, TODO row 69)', () => {
  test('registry mirrors the Labs settings section field for field', () => {
    const labs = SETTINGS_SCHEMA.sections.find((section) => section.id === 'labs');
    expect(labs?.title).toBe('Labs');
    expect(labs?.fields.map((field) => field.key)).toEqual(LABS_FLAGS.map((flag) => flag.key));
    for (const flag of LABS_FLAGS) {
      const field = labs?.fields.find((entry) => entry.key === flag.key);
      expect(field?.type).toBe('boolean');
      expect(field?.label).toBe(flag.label);
      expect(field?.description).toBe(flag.description);
      expect(field?.default).toBe(flag.defaultEnabled);
      expect(field?.feedbackUrl).toBe(flag.feedbackUrl);
      expect(SETTING_DEFAULTS[flag.key]).toBe(flag.defaultEnabled);
    }
  });

  test('every flag carries a feedback link naming the feature', () => {
    for (const flag of LABS_FLAGS) {
      const url = new URL(flag.feedbackUrl);
      expect(url.hostname).toBe('github.com');
      expect(url.searchParams.get('title')).toContain(flag.label);
      expect(url.searchParams.get('body')).toContain(flag.id);
    }
  });

  test('resolver honours explicit toggles and registry defaults', () => {
    expect(labsFlagEnabled({}, 'palette-frecency')).toBe(true);
    expect(labsFlagEnabled({ 'labs.paletteFrecency': false }, 'palette-frecency')).toBe(false);
    expect(labsFlagEnabled({}, 'simple-file-dialog')).toBe(false);
    expect(labsFlagEnabled({ 'files.simpleDialog.enable': true }, 'simple-file-dialog')).toBe(true);
    // Junk from an imported profile falls back to the default.
    expect(labsFlagEnabled({ 'labs.paletteFrecency': 'yes' }, 'palette-frecency')).toBe(true);
    expect(labsFlagEnabled({}, 'no-such-flag')).toBe(false);
  });
});
