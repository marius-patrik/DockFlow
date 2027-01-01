import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { APP_COMMIT_COUNT, APP_VERSION } from '@/lib/help/app-version';
import { commitCountFromVersion } from '@/lib/help/commit-count-from-version';
import { formatAppVersion } from '@/lib/help/format-app-version';
import { versionForCommitCount } from '@/lib/help/version-for-commit-count';
import { parseYaml } from '@/lib/parse-yaml';
import {
  defaultShellLayout,
  findShellElementInstance,
  isShellRegionHidden,
  parseShellLayout,
} from '@/lib/shell-layout';
import tauriConf from '../../../apps/native/tauri.conf.json';
import packageJson from '../../../package.json';

// Built-in profiles ship as resource packs; the layout layer is YAML.
const layoutDoc = (pack: string) =>
  parseYaml<{ settings: Record<string, unknown> }>(
    readFileSync(
      new URL(`../../../.data/resourcepacks/${pack}/profiles/layout.yaml`, import.meta.url),
      'utf8',
    ),
  );
const chatgptLayout = layoutDoc('chatgpt');
const claudeLayout = layoutDoc('claude');
const dockflowLayout = layoutDoc('dockflow');
const macosLayout = layoutDoc('macos');
const vscodeLayout = layoutDoc('vscode');
const windowsLayout = layoutDoc('windows');

function profileShellLayout(layout: { settings: Record<string, unknown> }) {
  return parseShellLayout(layout.settings['general.shellLayout']);
}

describe('app version display', () => {
  test('APP_VERSION falls back to stamped package.json, Tauri in sync', () => {
    // No rsbuild define under bun test: stamped version is the fallback.
    // In the client bundle the exact commit count is injected instead.
    expect(APP_VERSION).toBe(packageJson.version);
    expect(tauriConf.version).toBe(packageJson.version);
    expect(APP_COMMIT_COUNT).toBe(commitCountFromVersion(packageJson.version));
  });

  test('version is <major>.<minor>.<build>, build = commit count exactly', () => {
    // 2026-12-31: build 7915 is 0.1.7915 everywhere, never 0.1.7914.
    expect(versionForCommitCount('0.1.0', 7915)).toBe('0.1.7915');
    expect(versionForCommitCount('3.6340.0', 6347)).toBe('3.6340.6347');
    expect(versionForCommitCount('1.0.2314', 2315)).toBe('1.0.2315');
    expect(versionForCommitCount('2.3.9', 5001)).toBe('2.3.5001');
    expect(commitCountFromVersion('0.1.7915')).toBe(7915);
    // Monotonic: every commit increments by exactly one.
    for (let count = 1; count < 50; count++) {
      expect(commitCountFromVersion(versionForCommitCount('0.1.0', count))).toBe(count);
    }
    // Junk-tolerant.
    expect(versionForCommitCount('nonsense', 42)).toBe('0.1.42');
    expect(versionForCommitCount('0.1.0', Number.NaN)).toBe('0.1.0');
    expect(commitCountFromVersion('junk')).toBeNull();
  });

  test('formatAppVersion formats and falls back on junk', () => {
    expect(formatAppVersion('name-version', '1.2.3')).toBe('Dockflow 1.2.3');
    expect(formatAppVersion('version', '1.2.3')).toBe('v1.2.3');
    expect(formatAppVersion('plain', '1.2.3')).toBe('1.2.3');
    expect(formatAppVersion('hidden', '1.2.3')).toBe('');
    expect(formatAppVersion(undefined, '1.2.3')).toBe('Dockflow 1.2.3');
    expect(formatAppVersion('nonsense', '1.2.3')).toBe('Dockflow 1.2.3');
    expect(formatAppVersion(42, '1.2.3')).toBe('Dockflow 1.2.3');
  });

  test('default layout places app-version in the title bar', () => {
    expect(findShellElementInstance(defaultShellLayout(), 'app-version')?.region).toBe('titlebar');
  });

  test('Dockflow profile shows the title bar with app-version', () => {
    const config = profileShellLayout(dockflowLayout);
    expect(config).not.toBeNull();
    if (!config) return;
    expect(isShellRegionHidden(config, 'titlebar')).toBe(false);
    expect(findShellElementInstance(config, 'app-version')?.region).toBe('titlebar');
  });

  test('VS Code profile places app-version in the status bar', () => {
    const config = profileShellLayout(vscodeLayout);
    expect(config).not.toBeNull();
    if (!config) return;
    expect(findShellElementInstance(config, 'app-version')?.region).toBe('statusbar');
  });

  test('other profiles skip app-version by default', () => {
    for (const layout of [claudeLayout, chatgptLayout, macosLayout, windowsLayout]) {
      const config = profileShellLayout(layout);
      expect(config).not.toBeNull();
      if (!config) continue;
      expect(findShellElementInstance(config, 'app-version')).toBeNull();
    }
  });
});
