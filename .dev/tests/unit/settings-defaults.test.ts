import { describe, expect, test } from 'bun:test';
import { SETTING_DEFAULTS } from '../../../packages/client/src/lib/settings-defaults';
import { ALL_FIELDS } from '../../../packages/client/src/lib/settings-schema';

describe('settings defaults', () => {
  test('generated defaults match settings.yaml schema exactly', () => {
    const fromSchema = Object.fromEntries(ALL_FIELDS.map((field) => [field.key, field.default]));
    expect(SETTING_DEFAULTS).toEqual(fromSchema);
  });
});
