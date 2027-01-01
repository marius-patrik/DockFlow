/**
 * One imported foreign theme file, normalised: a display name, which
 * mode its colours belong to, and registered Dockflow theme vars.
 * `profileFromFiles` (theme-stack) wraps this into a colour-only
 * user profile. See .agents/requirements/styling-theme-import.md.
 */
export interface ImportedTheme {
  name: string;
  description: string;
  light: boolean;
  vars: Record<string, string>;
}
