import { describe, expect, test } from 'bun:test';
import { evaluateDeadKeys } from '../../scripts/evaluate-dead-keys';
import { extractDefinedKeys } from '../../scripts/extract-defined-keys';
import { findConsumedKeys } from '../../scripts/find-consumed-keys';
import { isNonConsumptionFile } from '../../scripts/is-non-consumption-file';

const KEYS = [
  'general.quietHours',
  'general.quietHoursStart',
  'general.tilingLayout',
  'appearance.densityMain',
  'appearance.densitySidebar',
  'video.osdEnabled',
  'video.osdPosition',
  'video.subtitleAutoLoad',
];

function consumed(files: { file: string; content: string }[]) {
  return findConsumedKeys(KEYS, files);
}

describe('findConsumedKeys', () => {
  test('literal read consumes exactly that key', () => {
    const found = consumed([
      {
        file: 'packages/client/src/panels/VideoPanel.tsx',
        content: "const on = values['video.osdEnabled'];",
      },
    ]);
    expect([...found]).toEqual(['video.osdEnabled']);
  });

  test('a key does not claim a longer key it prefixes', () => {
    const found = consumed([
      { file: 'packages/client/src/lib/x.ts', content: "values['general.quietHours']" },
      { file: 'packages/client/src/lib/y.ts', content: "values['general.quietHoursStart']" },
    ]);
    expect(found.has('general.quietHours')).toBe(true);
    expect(found.has('general.quietHoursStart')).toBe(true);
    const onlyShort = consumed([
      { file: 'packages/client/src/lib/x.ts', content: "values['general.quietHours']" },
    ]);
    expect(onlyShort.has('general.quietHoursStart')).toBe(false);
  });

  test('same-named member access is not consumption', () => {
    const found = consumed([
      {
        file: 'packages/client/src/panels/VideoPanel.tsx',
        content: 'useMutation(trpc.video.subtitleAutoLoad.mutationOptions());',
      },
    ]);
    expect(found.has('video.subtitleAutoLoad')).toBe(false);
  });

  test('definition/defaults/i18n/metadata files do not consume', () => {
    const found = consumed([
      {
        file: 'packages/lib/src/settings-defaults.ts',
        content: "'video.osdPosition': 'bottom',",
      },
      {
        file: 'packages/lib/src/settings-defaults.generated.ts',
        content: "'video.osdPosition': 'bottom',",
      },
      { file: 'packages/lib/src/settings-schema.ts', content: "'video.osdPosition'" },
      { file: 'packages/client/src/i18n/cs.ts', content: "'video.osdPosition': 'Pozice'," },
      {
        file: 'packages/lib/src/settings-search/setting-synonyms.ts',
        content: "'video.osdPosition': 'osd position',",
      },
      { file: 'packages/lib/src/theme-stack.ts', content: "'general.tilingLayout'," },
      { file: 'packages/client/src/lib/help/whats-new.ts', content: "'video.osdPosition' shipped" },
    ]);
    expect(found.size).toBe(0);
  });

  test('comment lines do not consume', () => {
    const found = consumed([
      {
        file: 'packages/client/src/lib/x.ts',
        content: [
          '// TODO: read video.osdPosition here',
          ' * video.osdPosition is documented, not read',
          'const on = true;',
        ].join('\n'),
      },
    ]);
    expect(found.has('video.osdPosition')).toBe(false);
  });

  test('last-segment template completion consumes completable keys', () => {
    const found = consumed([
      {
        file: 'packages/lib/src/density/resolve-region-density.ts',
        content: ['return `appearance.density$', '{region}`;'].join(''),
      },
    ]);
    expect(found.has('appearance.densityMain')).toBe(true);
    expect(found.has('appearance.densitySidebar')).toBe(true);
  });

  test('whole-segment template construction does not consume', () => {
    const found = consumed([
      {
        file: 'packages/client/src/lib/video-preferences.ts',
        content: ['key: `video.$', '{key}`,'].join(''),
      },
    ]);
    expect(found.has('video.osdEnabled')).toBe(false);
    expect(found.has('video.osdPosition')).toBe(false);
  });
});

describe('isNonConsumptionFile', () => {
  test('i18n and settings-search prefixes are excluded, product code is not', () => {
    expect(isNonConsumptionFile('packages/client/src/i18n/sk.ts')).toBe(true);
    expect(isNonConsumptionFile('packages/lib/src/settings-search/score-setting-match.ts')).toBe(
      true,
    );
    expect(isNonConsumptionFile('packages/lib/src/settings.ts')).toBe(false);
    expect(isNonConsumptionFile('plugins/preferences/components/SettingsPanel.tsx')).toBe(false);
  });
});

describe('extractDefinedKeys', () => {
  test('flattens sections in order and rejects malformed schema', () => {
    expect(
      extractDefinedKeys({
        sections: [{ fields: [{ key: 'a.one' }] }, { fields: [{ key: 'b.two' }] }],
      }),
    ).toEqual(['a.one', 'b.two']);
    expect(() => extractDefinedKeys({})).toThrow();
    expect(() => extractDefinedKeys({ sections: [{ fields: [{}] }] })).toThrow();
  });
});

describe('evaluateDeadKeys', () => {
  const defined = ['general.tilingLayout', 'video.osdEnabled', 'video.osdPosition'];
  const used = new Set(['video.osdEnabled']);

  test('unlisted dead keys fail, grouped by prefix', () => {
    const verdict = evaluateDeadKeys(defined, used, []);
    expect(verdict.ok).toBe(false);
    expect(verdict.dead).toEqual(['general.tilingLayout', 'video.osdPosition']);
    expect(verdict.deadByGroup).toEqual({ general: 1, video: 1 });
    expect(verdict.violations).toHaveLength(2);
  });

  test('allowlisted dead keys with reasons pass with a shrink warning', () => {
    const verdict = evaluateDeadKeys(defined, used, [
      { key: 'general.tilingLayout', reason: 'window-manager owns tiling state' },
      { key: 'video.osdPosition', reason: 'OSD position not wired yet' },
    ]);
    expect(verdict.ok).toBe(true);
    expect(verdict.allowed).toEqual(['general.tilingLayout', 'video.osdPosition']);
    expect(verdict.warnings).toHaveLength(1);
  });

  test('reason is required', () => {
    const verdict = evaluateDeadKeys(defined, used, [
      { key: 'general.tilingLayout', reason: '  ' },
      { key: 'video.osdPosition', reason: 'not wired yet' },
    ]);
    expect(verdict.ok).toBe(false);
    expect(verdict.violations.join('\n')).toContain('missing reason: general.tilingLayout');
  });

  test('duplicate, undefined and stale entries fail', () => {
    const verdict = evaluateDeadKeys(defined, used, [
      { key: 'general.tilingLayout', reason: 'a' },
      { key: 'general.tilingLayout', reason: 'b' },
      { key: 'video.osdPosition', reason: 'c' },
      { key: 'video.gone', reason: 'd' },
      { key: 'video.osdEnabled', reason: 'e' },
    ]);
    expect(verdict.ok).toBe(false);
    const text = verdict.violations.join('\n');
    expect(text).toContain('duplicate allowlist entry: general.tilingLayout');
    expect(text).toContain('undefined key');
    expect(text).toContain('stale allowlist entry');
  });

  test('duplicate defined keys fail', () => {
    const verdict = evaluateDeadKeys(['a.one', 'a.one'], new Set(['a.one']), []);
    expect(verdict.ok).toBe(false);
    expect(verdict.violations.join('\n')).toContain('duplicate defined key');
  });
});
