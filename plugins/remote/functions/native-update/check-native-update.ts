/**
 * Native auto-update check (TODO 111, issue #1770). The endpoint is
 * chosen natively per `update.channel` — stable reads the rolling
 * `updater` manifest release, insider reads `updater-dev` — because
 * the Tauri updater plugin's JS `check()` cannot set endpoints
 * (runtime endpoints are Rust-only, so a webview cannot point the
 * signed updater at an arbitrary manifest). This frontend half sends
 * only the resolved channel name to the `check_native_update` Rust
 * command (`apps/native/src/native_update.rs`), which builds the
 * updater with that channel's endpoint and verifies signatures
 * against the pubkey in `apps/native/tauri.conf.json`; the install
 * action invokes `install_native_update` for the checked update.
 * Web shell = no check (the server serves the current client), and
 * the Tauri API is imported lazily so web bundles never pay for it.
 * Invoke injectable for tests, same pattern as the SSH runner.
 */

import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';
import {
  resolveUpdateChannel,
  type UpdateChannel,
} from '@dockflow/lib/workbench-options/resolve-settings-batch4';

export interface NativeUpdate {
  channel: Exclude<UpdateChannel, 'none'>;
  version: string;
  currentVersion: string;
  notes: string;
  downloadAndInstall: () => Promise<void>;
}

export type NativeUpdateInvoke = (
  command: string,
  args: Record<string, unknown>,
) => Promise<unknown>;

interface NativeUpdateInfo {
  version: string;
  currentVersion: string;
  body: string | null;
}

function isNativeUpdateInfo(value: unknown): value is NativeUpdateInfo {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.version === 'string' &&
    typeof record.currentVersion === 'string' &&
    (typeof record.body === 'string' || record.body === null)
  );
}

async function defaultInvoke(command: string, args: Record<string, unknown>): Promise<unknown> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke(command, args);
}

export async function checkNativeUpdate(
  shell: ShellKind = detectShellKind(),
  invoke: NativeUpdateInvoke = defaultInvoke,
  channelSetting: unknown = 'stable',
): Promise<NativeUpdate | null> {
  const channel = resolveUpdateChannel(channelSetting);
  // `update.channel: none` is the user's off switch: the launch check
  // honours it before the native command is even invoked (TODO row
  // 69); the Rust side refuses `none` too, so the boundary fails
  // closed on its own.
  if (shell !== 'native' || channel === 'none') return null;
  const info = await invoke('check_native_update', { channel });
  if (info === null) return null;
  if (!isNativeUpdateInfo(info)) {
    throw new Error('check_native_update returned an invalid result');
  }
  return {
    channel,
    version: info.version,
    currentVersion: info.currentVersion,
    notes: info.body ?? '',
    downloadAndInstall: async () => {
      await invoke('install_native_update', {});
    },
  };
}
