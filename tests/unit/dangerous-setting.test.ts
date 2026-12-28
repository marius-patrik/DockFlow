import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import schemaJsonYaml from '../../settings.yaml';

const schemaJson: any = parseYaml(schemaJsonYaml);

import { dangerousSettingChange } from '../../src/lib/dangerous-setting/dangerous-setting-change';
import type { SettingDanger } from '../../src/lib/dangerous-setting/setting-danger';

function field(danger?: SettingDanger): { danger?: SettingDanger | undefined } {
  return { danger };
}

describe('dangerousSettingChange', () => {
  test('entering the dangerous boolean value prompts', () => {
    const f = field({ when: true, consequence: 'c' });
    expect(dangerousSettingChange(f, false, true)?.consequence).toBe('c');
    expect(dangerousSettingChange(f, undefined, true)).not.toBeNull();
  });

  test('turning a protection off prompts when false is dangerous', () => {
    const f = field({ when: false, consequence: 'c' });
    expect(dangerousSettingChange(f, true, false)).not.toBeNull();
    expect(dangerousSettingChange(f, false, true)).toBeNull();
  });

  test('number fields prompt only on reaching the dangerous value', () => {
    const f = field({ when: 0, consequence: 'never' });
    expect(dangerousSettingChange(f, 15, 0)).not.toBeNull();
    expect(dangerousSettingChange(f, 15, 5)).toBeNull();
    expect(dangerousSettingChange(f, 0, 15)).toBeNull();
  });

  test('leaving, re-applying and ordinary fields never prompt', () => {
    const f = field({ when: true, consequence: 'c' });
    expect(dangerousSettingChange(f, true, false)).toBeNull();
    expect(dangerousSettingChange(f, true, true)).toBeNull();
    expect(dangerousSettingChange(field(), false, true)).toBeNull();
  });

  test('schema marks the known dangerous fields with consequence copy', () => {
    const dangerous = schemaJson.sections.flatMap((s) => s.fields).filter((f) => 'danger' in f);
    expect(dangerous.map((f) => f.key).sort()).toEqual([
      'browser.allowLocalNetwork',
      'clipboard.persist',
      'database.showInternalTables',
      'general.confirmCloseDirty',
      'general.confirmDestructive',
      'general.notifyError',
      'keychain.autoLockMinutes',
      'keychain.clipboardClearSeconds',
    ]);
    for (const f of dangerous) {
      expect((f as { danger: SettingDanger }).danger.consequence.length).toBeGreaterThan(40);
      // The safe default must not itself be the dangerous value, except
      // clipboard.persist which ships on and prompts when re-enabled.
      if (f.key !== 'clipboard.persist')
        expect(f.default).not.toBe((f as { danger: SettingDanger }).danger.when);
    }
  });
});
import { ALL_FIELDS } from '../../src/lib/settings-schema';
    const dangerous = ALL_FIELDS.filter((f) => f.danger);
      expect(f.danger?.consequence.length ?? 0).toBeGreaterThan(40);
      if (f.key !== 'clipboard.persist') expect(f.default).not.toBe(f.danger?.when);
