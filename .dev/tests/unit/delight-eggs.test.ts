import { describe, expect, test } from 'bun:test';
import { ANIMATED_ICON_MEANINGS } from '@/components/animated-icon-meanings';
import { resolveDelightEggs } from '@/lib/delight/resolve-delight-eggs';
import { resolveProfileEgg } from '@/lib/delight/resolve-profile-egg';
import { BUILTIN_PROFILES } from '@/lib/theme-stack';

describe('resolveDelightEggs', () => {
  test('shows the egg while the setting is on or unset', () => {
    expect(resolveDelightEggs(true, 'new-year')).toBe('new-year');
    expect(resolveDelightEggs(undefined, 'vscode')).toBe('vscode');
  });

  test('hides the egg when the setting is off', () => {
    expect(resolveDelightEggs(false, 'new-year')).toBeNull();
  });
});

/**
 * Animated-icon meanings (UX §14, salvaged from PR #882): every
 * animated icon's motion means something, and profile eggs are
 * manifest data (`eggKey`) on dev.
 */
describe('animated icon meanings', () => {
  test('the catalogue covers the animated set exactly with semantic meanings', async () => {
    const { ANIMATED_ICON_SET } = await import('@/components/animated-icon-set');
    expect(Object.keys(ANIMATED_ICON_MEANINGS).sort()).toEqual(
      [...ANIMATED_ICON_SET.keys()].sort(),
    );
    const meanings = new Set(Object.values(ANIMATED_ICON_MEANINGS));
    expect([...meanings].sort()).toEqual([
      'blink',
      'directional',
      'draw-on',
      'expand-contract',
      'pulse',
      'rotation',
      'state',
      'writing',
    ]);
    for (const meaning of meanings) {
      expect([
        'directional',
        'draw-on',
        'rotation',
        'state',
        'writing',
        'blink',
        'expand-contract',
        'pulse',
      ]).toContain(meaning);
    }
  });

  test('every built-in profile declares its egg as manifest data', () => {
    const builtinProfilesIds = BUILTIN_PROFILES.map((profile) => profile.manifest.id);
    expect(new Set(builtinProfilesIds).size).toBe(builtinProfilesIds.length);
    expect([...builtinProfilesIds].sort()).toEqual([
      'chatgpt',
      'claude',
      'dockflow',
      'macos',
      'vscode',
      'windows',
      'windows-xp',
      'zed',
    ]);
    for (const profile of BUILTIN_PROFILES) {
      const egg = resolveProfileEgg(profile.manifest.id, BUILTIN_PROFILES);
      expect(egg?.id, profile.manifest.id).toBe(profile.manifest.id);
      expect(egg?.eggKey.length, profile.manifest.id).toBeGreaterThan(0);
    }
  });
});
