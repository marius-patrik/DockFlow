import { describe, expect, test } from 'bun:test';
import { firstFormErrorFieldId } from '../../../packages/client/src/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '../../../packages/client/src/lib/form-errors/validate-required-text';

/**
 * KiCad / illustrator / slide required-text forms (silent-disabled
 * migration): a blank submit explains every missing field and names
 * the first one for focus; a filled submit passes validation and
 * fires. Field ids/labels mirror the components.
 */
const forms: Array<{
  name: string;
  entries: Array<{ fieldId: string; label: string; valid: string }>;
}> = [
  {
    name: 'board setup add class',
    entries: [{ fieldId: 'kicad-class-name', label: 'Class name', valid: 'HV' }],
  },
  {
    name: 'design rule add tuning profile',
    entries: [{ fieldId: 'kicad-profile-name', label: 'Profile name', valid: 'DDR' }],
  },
  {
    name: 'placement add field',
    entries: [{ fieldId: 'field-name', label: 'Field name', valid: 'MPN' }],
  },
  {
    name: 'placement change footprint',
    entries: [{ fieldId: 'lib-id', label: 'Library ID', valid: 'Resistor_SMD:R_0603' }],
  },
  {
    name: 'custom rules export',
    entries: [{ fieldId: 'kicad-custom-rules', label: 'Custom rules', valid: '(version 1)' }],
  },
  {
    name: 'board appearance import theme',
    entries: [{ fieldId: 'kicad-theme-json', label: 'Theme JSON', valid: '{"name":"x"}' }],
  },
  {
    name: 'board appearance save preset',
    entries: [{ fieldId: 'kicad-preset-name', label: 'Preset name', valid: 'Copper only' }],
  },
  {
    name: 'schematic save bus alias',
    entries: [
      { fieldId: 'kicad-alias-name', label: 'Bus alias name', valid: 'CTRL' },
      { fieldId: 'kicad-alias-members', label: 'Bus alias members', valid: 'CS CLK MOSI' },
    ],
  },
  {
    name: 'illustrator import swatch library',
    entries: [
      { fieldId: 'illustrator-swatch-library-json', label: 'Swatch library JSON', valid: '{}' },
    ],
  },
  {
    name: 'illustrator import style library',
    entries: [
      {
        fieldId: 'illustrator-style-library-json',
        label: 'Graphic style library JSON',
        valid: '{}',
      },
    ],
  },
  {
    name: 'slide add autocorrect replacement',
    entries: [
      { fieldId: 'slide-replacement-from', label: 'Replace', valid: 'teh' },
      { fieldId: 'slide-replacement-to', label: 'With', valid: 'the' },
    ],
  },
  {
    name: 'slide review word actions',
    entries: [
      { fieldId: 'slide-review-word', label: 'Word', valid: 'teh' },
      { fieldId: 'slide-review-replacement', label: 'Replacement', valid: 'the' },
    ],
  },
  {
    name: 'slide review new comment',
    entries: [{ fieldId: 'slide-review-comment', label: 'New comment', valid: 'Check this' }],
  },
  {
    name: 'slide review compare',
    entries: [{ fieldId: 'slide-review-compare-json', label: 'Compare JSON', valid: '{}' }],
  },
];

describe('kicad/illustrator/slide required-text forms', () => {
  for (const form of forms) {
    test(`${form.name}: blank submit explains and focuses first field`, () => {
      const errors = validateRequiredText(
        form.entries.map((entry) => ({ ...entry, value: '  ' })),
        'Enter a value.',
      );
      expect(errors.map((error) => error.fieldId)).toEqual(
        form.entries.map((entry) => entry.fieldId),
      );
      expect(errors.every((error) => error.message === 'Enter a value.')).toBe(true);
      expect(firstFormErrorFieldId(errors)).toBe(form.entries[0]?.fieldId ?? null);
    });

    test(`${form.name}: valid submit passes and fires`, () => {
      const errors = validateRequiredText(
        form.entries.map((entry) => ({ ...entry, value: entry.valid })),
        'Enter a value.',
      );
      expect(errors).toEqual([]);
      expect(firstFormErrorFieldId(errors)).toBeNull();
    });
  }
});
