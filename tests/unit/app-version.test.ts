import { describe, expect, test } from 'bun:test';
import { APP_VERSION } from '@/lib/help/app-version';
import { formatAppVersion } from '@/lib/help/format-app-version';
import {
  defaultShellLayout,
  findShellElementInstance,
  isShellRegionHidden,
  parseShellLayout,
} from '@/lib/shell-layout';
import packageJson from '../../package.json';
import chatgptLayout from '../../profiles/chatgpt/layout.json';
import claudeLayout from '../../profiles/claude/layout.json';
import dockflowLayout from '../../profiles/dockflow/layout.json';
import macosLayout from '../../profiles/macos/layout.json';
import vscodeLayout from '../../profiles/vscode/layout.json';
import windowsLayout from '../../profiles/windows/layout.json';
import tauriConf from '../../src-tauri/tauri.conf.json';

function profileShellLayout(layout: { settings: Record<string, unknown> }) {
  return parseShellLayout(layout.settings['general.shellLayout']);
}

describe('app version display', () => {
  test('APP_VERSION is the package.json version, Tauri config in sync', () => {
    expect(APP_VERSION).toBe(packageJson.version);
    expect(tauriConf.version).toBe(packageJson.version);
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
