/**
 * Shell kind: the one place that answers "web client or native
 * (Tauri) shell?" for anyone running Dockflow. Features whose
 * defaults differ per shell (browser-reserved shortcuts, native
 * bridges) read this instead of probing globals themselves.
 * Form follows function.
 */

export type ShellKind = 'web' | 'native';

/**
 * Native detection is the presence of the Tauri internals bridge;
 * the API package itself is imported lazily by callers that need it
 * so web bundles never pay for it. `scope` is injectable for tests.
 */
export function detectShellKind(
  scope: Record<string, unknown> = globalThis as Record<string, unknown>,
): ShellKind {
  return scope['__TAURI_INTERNALS__'] ? 'native' : 'web';
}
