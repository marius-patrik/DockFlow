import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import { resolveExtensionsAutoUpdate } from '@/lib/workbench-options/resolve-extensions-auto-update';
import { resolveIgnoreRecommendations } from '@/lib/workbench-options/resolve-ignore-recommendations';
import { resolveTelemetryLevel } from '@/lib/workbench-options/resolve-telemetry-level';
import { resolveUpdateChannel } from '@/lib/workbench-options/resolve-update-channel';
import { resolveWalkthroughsOpenOnInstall } from '@/lib/workbench-options/resolve-walkthroughs-open-on-install';
import { telemetryAllows } from '@/lib/workbench-options/telemetry-allows';
import { watcherChangeSurvives } from '@/lib/workbench-options/watcher-change-survives';
import { welcomeExtrasVisible } from '@/lib/workbench-options/welcome-extras-visible';
import { WORKSPACE_SETTING_KEYS } from '@/lib/workbench-options/workspace-setting-keys';
import schemaYaml from '../../../settings.yaml';

const schema = parseYaml<{
  sections: { fields: { key: string; default: unknown }[] }[];
}>(schemaYaml);

const KEYS = [
  'files.watcherExclude',
  'workbench.welcomePage.walkthroughs.openOnInstall',
  'telemetry.telemetryLevel',
  'update.channel',
  'extensions.autoUpdate',
  'extensions.ignoreRecommendations',
] as const;

describe('settings batch 4 resolvers', () => {
  test('telemetry / update / extensions junk defaults', () => {
    expect(resolveTelemetryLevel('all')).toBe('all');
    expect(resolveTelemetryLevel('junk')).toBe('off');
    expect(resolveTelemetryLevel(undefined)).toBe('off');
    expect(resolveUpdateChannel('insider')).toBe('insider');
    expect(resolveUpdateChannel('none')).toBe('none');
    expect(resolveUpdateChannel(undefined)).toBe('stable');
    expect(resolveUpdateChannel(42)).toBe('stable');
    // D2 defaults: stable channel, auto-check on; dev/insider opt-in.
    expect(SETTING_DEFAULTS['update.channel']).toBe('stable');
    expect(resolveExtensionsAutoUpdate('onlyEnabledExtensions')).toBe('onlyEnabledExtensions');
    expect(resolveExtensionsAutoUpdate(false)).toBe('false');
    expect(resolveExtensionsAutoUpdate('junk')).toBe('true');
    expect(resolveIgnoreRecommendations(true)).toBe(true);
    expect(resolveIgnoreRecommendations('yes')).toBe(false);
    expect(resolveWalkthroughsOpenOnInstall(false)).toBe(false);
    expect(resolveWalkthroughsOpenOnInstall(undefined)).toBe(true);
  });
  test('telemetry predicate', () => {
    expect(telemetryAllows('off', 'error')).toBe(false);
    expect(telemetryAllows('error', 'error')).toBe(true);
    expect(telemetryAllows('error', 'usage')).toBe(false);
    expect(telemetryAllows('crash', 'crash')).toBe(true);
    expect(telemetryAllows('all', 'usage')).toBe(true);
    expect(telemetryAllows('junk', 'usage')).toBe(false);
  });
  test('welcome extras gate', () => {
    expect(welcomeExtrasVisible(true, false)).toBe(true);
    expect(welcomeExtrasVisible(false, false)).toBe(false);
    expect(welcomeExtrasVisible(true, true)).toBe(false);
    expect(welcomeExtrasVisible(undefined, false)).toBe(true);
  });
  test('watcher exclude filtering', () => {
    const exclude = '**/.git/objects/**,**/node_modules/*/**';
    expect(watcherChangeSurvives(exclude, ['node_modules/react/index.js'])).toBe(false);
    expect(watcherChangeSurvives(exclude, ['.git/objects/ab/cdef'])).toBe(false);
    expect(watcherChangeSurvives(exclude, ['packages/client/src/app.ts'])).toBe(true);
    expect(
      watcherChangeSurvives(exclude, ['node_modules/react/index.js', 'packages/client/src/app.ts']),
    ).toBe(true);
    expect(watcherChangeSurvives('', ['packages/client/src/app.ts'])).toBe(true);
    expect(watcherChangeSurvives(exclude, [])).toBe(false);
    expect(watcherChangeSurvives(exclude, undefined)).toBe(true);
    expect(watcherChangeSurvives(42, ['packages/client/src/app.ts'])).toBe(true);
  });
  test('schema/defaults/theme-managed contract', () => {
    const fields = new Map<string, { default: unknown }>();
    for (const section of schema.sections)
      for (const field of section.fields) fields.set(field.key, field);
    for (const key of KEYS) {
      expect(fields.has(key)).toBe(true);
      expect(fields.get(key)?.default).toEqual(SETTING_DEFAULTS[key]);
      expect(WORKSPACE_SETTING_KEYS).toContain(key);
      expect(THEME_MANAGED_KEYS).toContain(key);
    }
  });
});
