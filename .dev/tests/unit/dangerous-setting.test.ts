import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import schemaJsonYaml from '../../../settings.yaml';

interface SettingsSchemaDoc {
  sections: Array<{ fields: Array<{ key: string; default?: unknown; danger?: unknown }> }>;
}
const schemaJson = parseYaml<SettingsSchemaDoc>(schemaJsonYaml);

import { dangerousSettingChange } from '../../../packages/client/src/lib/dangerous-setting/dangerous-setting-change';
import type { SettingDanger } from '../../../packages/client/src/lib/dangerous-setting/setting-danger';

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
      'database.docSnapshotPruneUpdates',
      'database.showInternalTables',
      'general.confirmCloseDirty',
      'general.confirmDestructive',
      'general.notifyError',
      'keychain.autoLockMinutes',
      'keychain.clipboardClearSeconds',
    ]);
    expect(
      Object.fromEntries(
        dangerous.map((f) => [f.key, (f as { danger: SettingDanger }).danger.consequence.length]),
      ),
    ).toEqual({
      'browser.allowLocalNetwork': 126,
      'clipboard.persist': 142,
      'database.docSnapshotPruneUpdates': 119,
      'database.showInternalTables': 173,
      'general.confirmCloseDirty': 86,
      'general.confirmDestructive': 111,
      'general.notifyError': 93,
      'keychain.autoLockMinutes': 98,
      'keychain.clipboardClearSeconds': 108,
    });
    for (const f of dangerous) {
      // The safe default must not itself be the dangerous value, except
      // clipboard.persist which ships on and prompts when re-enabled.
      if (f.key !== 'clipboard.persist')
        expect(f.default).not.toBe((f as { danger: SettingDanger }).danger.when);
    }
  });
});
