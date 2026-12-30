/**
 * Preferred colour theme target (.agents/requirements/vscode-panel-preferred-
 * themes.md): while Theme is System, the profile id
 * named by `workbench.preferredDarkColorTheme` /
 * `workbench.preferredLightColorTheme` for the resolved OS scheme is
 * activated. Returns the id to switch to, or null when Theme
 * is not System, the preferred value is empty/junk, or it already names the
 * active profile. Existence of the profile is the caller's check
 * (`profileActivationPatch` returns null for unknown ids).
 */
export function preferredProfileForScheme(input: {
  theme: unknown;
  scheme: 'dark' | 'light';
  preferredDarkColorTheme: unknown;
  preferredLightColorTheme: unknown;
  activeProfileId: string | null;
}): string | null {
  if (input.theme !== 'system') return null;
  const preferred =
    input.scheme === 'dark' ? input.preferredDarkColorTheme : input.preferredLightColorTheme;
  if (typeof preferred !== 'string') return null;
  const id = preferred.trim();
  if (!id || id === input.activeProfileId) return null;
  return id;
}
