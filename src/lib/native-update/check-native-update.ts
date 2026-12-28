/**
 * Native auto-update check (TODO 111). The Tauri updater plugin
 * verifies the signed `latest.json` manifest against the pubkey in
 * `apps/native/tauri.conf.json`; this is the frontend half: ask on
 * launch, hand the caller an install action. Web shell = no check
 * (the server serves the current client), and the plugin package is
 * imported lazily so web bundles never pay for it. Deps injectable
 * for tests, same pattern as `detectShellKind`.
 */
import { detectShellKind, type ShellKind } from '@/lib/detect-shell-kind';

export interface NativeUpdate {
  version: string;
  currentVersion: string;
  notes: string;
  downloadAndInstall: () => Promise<void>;
}

interface UpdaterModule {
  check: () => Promise<{
    version: string;
    currentVersion?: string;
    body?: string;
    downloadAndInstall: () => Promise<void>;
  } | null>;
}

export async function checkNativeUpdate(
  shell: ShellKind = detectShellKind(),
  loadUpdater: () => Promise<UpdaterModule> = () => import('@tauri-apps/plugin-updater'),
): Promise<NativeUpdate | null> {
  if (shell !== 'native') return null;
  const { check } = await loadUpdater();
  const update = await check();
  if (!update) return null;
  return {
    version: update.version,
    currentVersion: update.currentVersion ?? '',
    notes: update.body ?? '',
    downloadAndInstall: () => update.downloadAndInstall(),
  };
}
