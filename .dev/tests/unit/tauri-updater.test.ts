import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { checkNativeUpdate } from '@dockflow/plugin-remote/functions/native-update/check-native-update';
import { clientAssetName } from '../../scripts/collect-client-assets';
import { tauriReleaseConfig } from '../../scripts/tauri-release-config';
import { buildUpdaterManifest } from '../../scripts/updater-manifest';

const ROOT = path.join(import.meta.dir, '..', '..', '..');

/** A Tauri .sig in the real shape: base64 minisign text whose trusted comment names the bundle version. */
function sigFor(version: string): string {
  return Buffer.from(
    'untrusted comment: signature from tauri secret key\nAAAA\n' +
      `trusted comment: timestamp:1798726571\tfile:Dockflow_${version}_x64-setup.exe\tversion:${version}\nBBBB\n`,
  ).toString('base64');
}
const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8');
const config = JSON.parse(read('apps/native/tauri.conf.json'));

describe('tauri updater + signing (row 111)', () => {
  test('updater endpoint is https and the pubkey is a minisign key', () => {
    const updater = config.plugins.updater;
    expect(updater.endpoints).toHaveLength(1);
    expect(new URL(updater.endpoints[0]).protocol).toBe('https:');
    expect(updater.endpoints[0]).toEndWith('/releases/download/updater/latest.json');
    const pubkey = Buffer.from(updater.pubkey, 'base64').toString('utf8');
    expect(pubkey).toContain('minisign public key');
    expect(updater.windows.installMode).toBe('passive');
  });

  test('capability grants the updater and macOS bundle is hardened', () => {
    const capability = JSON.parse(read('apps/native/capabilities/default.json'));
    expect(capability.permissions).toContain('updater:default');
    expect(config.bundle.macOS.hardenedRuntime).toBe(true);
  });

  test('release config composes signing overrides from secrets present', () => {
    expect(JSON.parse(tauriReleaseConfig({ TAURI_SIGNING_PRIVATE_KEY: 'k' }))).toEqual({
      bundle: { createUpdaterArtifacts: true },
    });
    const windows = JSON.parse(tauriReleaseConfig({ WINDOWS_CERTIFICATE_THUMBPRINT: 'ABC123' }));
    expect(windows.bundle.windows.certificateThumbprint).toBe('ABC123');
    expect(windows.bundle.windows.digestAlgorithm).toBe('sha256');
    expect(windows.bundle.windows.timestampUrl).toStartWith('http');
    expect(tauriReleaseConfig({})).toBe('');
  });

  test('updater signatures collect beside their bundle', () => {
    expect(clientAssetName('Dockflow.app.tar.gz.sig', 'dockflow-client-v1-macos-arm64')).toBe(
      'dockflow-client-v1-macos-arm64.app.tar.gz.sig',
    );
    expect(clientAssetName('Dockflow_0.0.1_x64-setup.exe.sig', 'p-windows-x64')).toBe(
      'p-windows-x64-setup.exe.sig',
    );
    expect(clientAssetName('Dockflow.AppImage.sig', 'p-linux-x64')).toBe(
      'p-linux-x64.AppImage.sig',
    );
  });

  test('manifest maps signed bundles to platform entries with release URLs', () => {
    const manifest = buildUpdaterManifest({
      version: '0.1.4121',
      tag: 'v0.1.4121',
      pubDate: '2026-12-28T00:00:00.000Z',
      signatures: {
        'dockflow-client-v0.1.4121-macos-arm64.app.tar.gz.sig': sigFor('0.1.4121'),
        'dockflow-client-v0.1.4121-windows-x64-setup.exe.sig': sigFor('0.1.4121'),
        'dockflow-client-v0.1.4121-linux-x64.AppImage.sig': sigFor('0.1.4121'),
      },
    });
    expect(manifest?.version).toBe('0.1.4121');
    expect(Object.keys(manifest?.platforms ?? {}).sort()).toEqual([
      'darwin-aarch64',
      'linux-x86_64',
      'windows-x86_64',
    ]);
    expect(manifest?.platforms['darwin-aarch64']).toEqual({
      signature: sigFor('0.1.4121'),
      url: 'https://github.com/marius-patrik/DockFlow/releases/download/v0.1.4121/dockflow-client-v0.1.4121-macos-arm64.app.tar.gz',
    });
    expect(
      buildUpdaterManifest({ version: '0.1.1', tag: 'v0.1.1', pubDate: 'x', signatures: {} }),
    ).toBeNull();
  });

  test('manifest refuses sig/tag/version mismatch (update-forever gate)', () => {
    // Issue #1905 shape: manifest ahead of the bundles it points at.
    expect(() =>
      buildUpdaterManifest({
        version: '0.1.7915',
        tag: 'v0.1.7915-dev',
        pubDate: 'x',
        signatures: { 'dockflow-client-v0.1.7915-dev-windows-x64-setup.exe.sig': sigFor('0.1.0') },
      }),
    ).toThrow('was made for version 0.1.0');
    expect(() =>
      buildUpdaterManifest({
        version: '0.1.7915',
        tag: 'v7915-dev',
        pubDate: 'x',
        signatures: {},
      }),
    ).toThrow('does not match version');
    expect(() =>
      buildUpdaterManifest({ version: '0.1.0', tag: 'v0.1.0', pubDate: 'x', signatures: {} }),
    ).toThrow('must be <major>.<minor>.<build>');
  });

  test('native check offers the update; web shell skips the plugin', async () => {
    let installed = false;
    const load = async () => ({
      check: async () => ({
        version: '0.0.5000',
        downloadAndInstall: async () => {
          installed = true;
        },
      }),
    });
    const update = await checkNativeUpdate('native', load);
    expect(update?.version).toBe('0.0.5000');
    await update?.downloadAndInstall();
    expect(installed).toBe(true);
    expect(await checkNativeUpdate('web', load)).toBeNull();
    const none = await checkNativeUpdate('native', async () => ({
      check: async () => null,
    }));
    expect(none).toBeNull();
  });
});

describe('release update UX (TODO row 69)', () => {
  test('manifest carries changelog notes for the offer', () => {
    const manifest = buildUpdaterManifest({
      version: '0.1.5000',
      tag: 'v0.1.5000',
      pubDate: '2026-12-28T00:00:00.000Z',
      notes: 'Faster panels\nFixes',
      signatures: { 'dockflow-client-v0.1.5000-linux-x64.AppImage.sig': sigFor('0.1.5000') },
    });
    expect(manifest?.notes).toBe('Faster panels\nFixes');
  });

  test('notes excerpt shows changelog lines then the hint', async () => {
    const { formatNativeUpdateNotes } = await import(
      '@dockflow/plugin-remote/functions/native-update/format-native-update-notes'
    );
    expect(formatNativeUpdateNotes('# Faster\n\nFixes', 'Signed.')).toBe('Faster · Fixes\nSigned.');
    expect(formatNativeUpdateNotes('', 'Signed.')).toBe('Signed.');
  });

  test('native check surfaces current version and changelog', async () => {
    const update = await checkNativeUpdate('native', async () => ({
      check: async () => ({
        version: '0.0.5000',
        currentVersion: '0.0.4999',
        body: 'Faster panels',
        downloadAndInstall: async () => {},
      }),
    }));
    expect(update?.currentVersion).toBe('0.0.4999');
    expect(update?.notes).toBe('Faster panels');
  });
  test('update channel gates the native check and names the offer', async () => {
    let loads = 0;
    const load = async () => {
      loads += 1;
      return {
        check: async () => ({
          version: '0.0.5000',
          currentVersion: '0.0.4999',
          downloadAndInstall: async () => {},
        }),
      };
    };
    expect(await checkNativeUpdate('native', load, 'none')).toBeNull();
    expect(loads).toBe(0);
    const stable = await checkNativeUpdate('native', load, 'stable');
    expect(stable?.channel).toBe('stable');
    const insider = await checkNativeUpdate('native', load, 'insider');
    expect(insider?.channel).toBe('insider');
    const junk = await checkNativeUpdate('native', load, 'beta');
    expect(junk?.channel).toBe('stable');
    expect(loads).toBe(3);
  });
});
