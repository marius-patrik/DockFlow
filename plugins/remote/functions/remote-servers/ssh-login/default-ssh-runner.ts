import { detectShellKind } from '@dockflow/lib/detect-shell-kind';
import { createTauriSshRunner } from './create-tauri-ssh-runner';
import type { SshRunner } from './ssh-runner';

/**
 * The runner for this client, or null in the plain web client.
 * Tauri detection is the presence of its internals bridge; the API
 * package is imported lazily so web bundles never pay for it.
 */
export async function defaultSshRunner(): Promise<SshRunner | null> {
  if (detectShellKind() !== 'native') return null;
  const { invoke } = await import('@tauri-apps/api/core');
  return createTauriSshRunner((command, args) => invoke(command, args));
}
