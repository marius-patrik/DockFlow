import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { resolveDelightLine } from '@/lib/delight/resolve-delight-line';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { BUILTIN_PROFILES, parseProfileState } from '@/lib/theme-stack';

const root = path.resolve(import.meta.dir, '../..');

describe('delight eggs (UX §14)', () => {
  test('profile egg shows on an ordinary day', () => {
    expect(
      resolveDelightLine({
        date: new Date(2026, 11, 29),
        profileEgg: '  Bliss.  ',
        enabled: true,
      }),
    ).toEqual({ kind: 'profile', text: 'Bliss.' });
  });

  test('seasonal day wins over the profile egg', () => {
    expect(
      resolveDelightLine({
        date: new Date(2026, 11, 31),
        profileEgg: 'Bliss.',
        enabled: true,
      }),
    ).toEqual({ kind: 'seasonal', id: 'new-year' });
  });

  test('the setting turns both eggs off, and no egg means no line', () => {
    expect(
      resolveDelightLine({ date: new Date(2026, 11, 31), profileEgg: 'Bliss.', enabled: false }),
    ).toBeNull();
    expect(
      resolveDelightLine({ date: new Date(2026, 11, 29), profileEgg: undefined, enabled: true }),
    ).toBeNull();
    expect(
      resolveDelightLine({ date: new Date(2026, 11, 29), profileEgg: '   ', enabled: true }),
    ).toBeNull();
  });

  test('every built-in profile declares its own egg as manifest data', () => {
    expect(BUILTIN_PROFILES.length).toBeGreaterThan(0);
    for (const profile of BUILTIN_PROFILES) {
      expect(profile.manifest.egg?.trim().length, profile.manifest.id).toBeGreaterThan(0);
      expect(profile.manifest.egg!.length, profile.manifest.id).toBeLessThanOrEqual(120);
    }
    const eggs = BUILTIN_PROFILES.map((profile) => profile.manifest.egg);
    expect(new Set(eggs).size).toBe(eggs.length);
  });

  test('a user profile egg survives profile-state parsing, capped', () => {
    const state = parseProfileState({
      activeProfileId: 'mine',
      stack: [],
      userProfiles: [
        {
          manifest: { id: 'mine', label: 'Mine', stack: [], egg: ` ${'x'.repeat(200)} ` },
          layers: {},
        },
      ],
      base: {},
      settingsByProfile: {},
    });
    expect(state.userProfiles[0]?.manifest.egg).toBe('x'.repeat(120));
  });

  test('general.delightEggs is a real, default-on setting wired to the surface', () => {
    expect(SETTING_DEFAULTS['general.delightEggs']).toBe(true);
    const yaml = readFileSync(path.join(root, 'settings.yaml'), 'utf8');
    expect(yaml).toContain('key: general.delightEggs');
    const empty = readFileSync(path.join(root, 'src/components/EmptyWorkspace.tsx'), 'utf8');
    expect(empty).toContain("useSetting('general.delightEggs')");
    expect(empty).toContain('data-profile-egg');
    expect(empty).toContain('data-seasonal-egg');
  });
});
