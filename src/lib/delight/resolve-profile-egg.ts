/**
 * Profile Easter eggs (UX §14): one static, muted line on the empty
 * workspace in the active profile's voice — no animation, no
 * interaction, nothing to dismiss, so it never impedes work and is
 * reduced-motion safe by construction. A seasonal egg (same slot)
 * wins over the profile line; unknown/user profiles resolve to null
 * and the surface is exactly as before.
 */
export type ProfileEggId =
  'dockflow' | 'vscode' | 'claude' | 'chatgpt' | 'macos' | 'windows' | 'windows-xp' | 'zed';

const PROFILE_EGGS: ReadonlySet<string> = new Set([
  'dockflow',
  'vscode',
  'claude',
  'chatgpt',
  'macos',
  'windows',
  'windows-xp',
  'zed',
]);

export function resolveProfileEgg(activeProfileId: string | null | undefined): ProfileEggId | null {
  if (!activeProfileId) return null;
  return PROFILE_EGGS.has(activeProfileId) ? (activeProfileId as ProfileEggId) : null;
}
