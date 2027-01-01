import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { checkNativeUpdate } from '@dockflow/plugin-remote/functions/native-update/check-native-update';
import { clientAssetName } from '../../scripts/collect-client-assets';
import { tauriReleaseConfig } from '../../scripts/tauri-release-config';
import { buildUpdaterManifest } from '../../scripts/updater-manifest';

const ROOT = path.join(import.meta.dir, '..', '..', '..');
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

  test('capability grants exactly the window permissions and macOS bundle is hardened', () => {
    // The updater runs through Rust commands (#1770), so the webview
    // needs no updater plugin permission; the exact set is the grant.
    const capability = JSON.parse(read('apps/native/capabilities/default.json'));
    expect(capability.permissions).toEqual([
      'core:default',
      'core:window:allow-start-resize-dragging',
      'core:window:allow-set-position',
      'core:window:allow-current-monitor',
      'core:window:allow-outer-position',
      'core:window:allow-outer-size',
    ]);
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
        'dockflow-brainless-v0.1.4121-macos-arm64.app.tar.gz.sig': 'sig-mac\n',
        'dockflow-brainless-v0.1.4121-windows-x64-setup.exe.sig': 'sig-win',
        'dockflow-brainless-v0.1.4121-linux-x64.AppImage.sig': 'sig-linux',
      },
    });
    expect(manifest?.version).toBe('0.1.4121');
    expect(Object.keys(manifest?.platforms ?? {}).sort()).toEqual([
      'darwin-aarch64',
      'linux-x86_64',
      'windows-x86_64',
    ]);
    expect(manifest?.platforms['darwin-aarch64']).toEqual({
      signature: 'sig-mac',
      url: 'https://github.com/marius-patrik/DockFlow/releases/download/v0.1.4121/dockflow-brainless-v0.1.4121-macos-arm64.app.tar.gz',
    });
    expect(
      buildUpdaterManifest({ version: '0.1.1', tag: 'v0.1.1', pubDate: 'x', signatures: {} }),
    ).toBeNull();
  });

  test('native check offers the update; web shell never invokes', async () => {
    const calls: Array<[string, Record<string, unknown>]> = [];
    const invoke = async (command: string, args: Record<string, unknown>) => {
      calls.push([command, args]);
      return command === 'check_native_update'
        ? { version: '0.0.5000', currentVersion: '0.0.4999', body: null }
        : null;
    };
    const update = await checkNativeUpdate('native', invoke);
    expect(update?.version).toBe('0.0.5000');
    expect(update?.notes).toBe('');
    await update?.downloadAndInstall();
    expect(calls).toEqual([
      ['check_native_update', { channel: 'stable' }],
      ['install_native_update', {}],
    ]);
    expect(await checkNativeUpdate('web', invoke)).toBeNull();
    expect(calls).toHaveLength(2);
    const none = await checkNativeUpdate('native', async () => null);
    expect(none).toBeNull();
  });

  test('native check refuses a malformed native result', async () => {
    await expect(checkNativeUpdate('native', async () => ({ version: 5000 }))).rejects.toThrow(
      'check_native_update returned an invalid result',
    );
  });
});

describe('release update UX (TODO row 69)', () => {
  test('manifest carries changelog notes for the offer', () => {
    const manifest = buildUpdaterManifest({
      version: '0.1.5000',
      tag: 'v0.1.5000',
      pubDate: '2026-12-28T00:00:00.000Z',
      notes: 'Faster panels\nFixes',
      signatures: { 'dockflow-brainless-v0.1.5000-linux-x64.AppImage.sig': 'sig' },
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
      version: '0.0.5000',
      currentVersion: '0.0.4999',
      body: 'Faster panels',
    }));
    expect(update?.currentVersion).toBe('0.0.4999');
    expect(update?.notes).toBe('Faster panels');
  });

  // Regression (#1770): the resolved channel must reach the native
  // command, which owns the channel → endpoint mapping (insider →
  // updater-dev manifest, stable → updater manifest; the mapping
  // itself is unit-tested in apps/native/src/native_update.rs).
  // Before the fix the JS plugin check() took no endpoint, so insider
  // silently checked the stable manifest.
  test('update channel is forwarded to the native check and names the offer', async () => {
    const channels: unknown[] = [];
    const invoke = async (command: string, args: Record<string, unknown>) => {
      expect(command).toBe('check_native_update');
      channels.push(args.channel);
      return { version: '0.0.5000', currentVersion: '0.0.4999', body: null };
    };
    expect(await checkNativeUpdate('native', invoke, 'none')).toBeNull();
    expect(channels).toEqual([]);
    const stable = await checkNativeUpdate('native', invoke, 'stable');
    expect(stable?.channel).toBe('stable');
    const insider = await checkNativeUpdate('native', invoke, 'insider');
    expect(insider?.channel).toBe('insider');
    const junk = await checkNativeUpdate('native', invoke, 'beta');
    expect(junk?.channel).toBe('stable');
    expect(channels).toEqual(['stable', 'insider', 'stable']);
  });
});
