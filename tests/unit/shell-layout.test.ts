import { describe, expect, test } from 'bun:test';
import {
  defaultShellLayout,
  findShellElementInstance,
  removeShellInstance,
  SHELL_ELEMENTS,
} from '@/lib/shell-layout';
import schemaJson from '../../settings.json';

describe('shell element context actions', () => {
  test('removeShellInstance removes exactly that instance', () => {
    const config = defaultShellLayout();
    const found = findShellElementInstance(config, 'clock');
    const target = findShellElementInstance(config, 'omnibar');
    expect(found).toBeNull();
    expect(target).not.toBeNull();
    const next = removeShellInstance(config, target?.instance.instanceId ?? '');
    expect(findShellElementInstance(next, 'omnibar')).toBeNull();
    expect(findShellElementInstance(next, 'host-switcher')).not.toBeNull();
    // Original config untouched (pure).
    expect(findShellElementInstance(config, 'omnibar')).not.toBeNull();
  });

  test('every Configure… settings key exists in settings.json', () => {
    const keys = new Set(
      (schemaJson as { sections: { fields: { key: string }[] }[] }).sections.flatMap((section) =>
        section.fields.map((field) => field.key),
      ),
    );
    for (const def of SHELL_ELEMENTS) {
      for (const key of def.settingsKeys ?? []) {
        expect(keys.has(key)).toBe(true);
      }
    }
  });
});
