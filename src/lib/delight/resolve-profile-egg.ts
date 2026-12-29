/**
 * Profile Easter eggs (UX §14): one static, muted line on the empty
 * workspace in the active profile's voice — no animation, no
 * interaction, nothing to dismiss, so it never impedes work and is
 * reduced-motion safe by construction. A seasonal egg (same slot)
 * wins over the profile line.
 *
 * The line is profile DATA, not identity branches: a profile ships
 * `eggKey` (an i18n key) in its manifest, built-in or user-made
 * alike, and the resolver reads whichever profile is active. A
 * profile without an eggKey resolves to null and the surface is
 * exactly as before.
 */
export interface ProfileEgg {
  id: string;
  eggKey: string;
}

export function resolveProfileEgg(
  activeProfileId: string | null | undefined,
  profiles: ReadonlyArray<{ manifest: { id: string; eggKey?: string | undefined } }>,
): ProfileEgg | null {
  if (!activeProfileId) return null;
  const manifest = profiles.find((profile) => profile.manifest.id === activeProfileId)?.manifest;
  return manifest?.eggKey ? { id: manifest.id, eggKey: manifest.eggKey } : null;
}
