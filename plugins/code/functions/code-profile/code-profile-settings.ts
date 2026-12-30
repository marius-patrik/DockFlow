import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { stripJsonc } from '@dockflow/lib/keybindings-json/strip-jsonc';
import type { CodeProfile } from '@dockflow/plugin-code/functions/code-profile/code-profile-types';

/**
 * The profile's settings as a flat dotted-key record. The raw JSONC
 * text stays on the profile for lossless re-export; this is the
 * readable view. Absent settings read as `{}`; malformed settings
 * text fails closed with `null` instead of guessing.
 */
export function codeProfileSettings(profile: CodeProfile): Record<string, unknown> | null {
  if (profile.settings === undefined) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonc(profile.settings));
  } catch (error) {
    ignoreCaughtError(
      'parse code profile settings',
      error,
      'malformed settings text fails closed as null instead of guessing',
    );
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  return parsed as Record<string, unknown>;
}
