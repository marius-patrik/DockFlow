import type { CodeProfile } from '@dockflow/plugin-code/functions/code-profile/code-profile-types';

/**
 * Serialise back to `.code-profile` text. Round-trip contract:
 * parse -> serialize -> parse is deep-equal, and unknown keys from
 * `extra` are re-exported verbatim; VS Code ignores `dockflow`.
 */
export function serializeCodeProfile(profile: CodeProfile): string {
  const { extra, ...known } = profile;
  const document: Record<string, unknown> = { ...known, ...extra };
  for (const key of Object.keys(document)) {
    if (document[key] === undefined) delete document[key];
  }
  return `${JSON.stringify(document, null, 2)}\n`;
}
