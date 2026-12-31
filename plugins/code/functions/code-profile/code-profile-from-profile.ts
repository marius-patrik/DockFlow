import { serializeKeybindingsJson } from '@dockflow/lib/keybindings-json/serialize-keybindings-json';
import type { CodeProfile } from '@dockflow/plugin-code/functions/code-profile/code-profile-types';

export interface ProfileFolderLike {
  manifest: {
    id: string;
    label: string;
    description?: string | undefined;
    extends?: string | undefined;
    stack: string[];
  };
  layers: Record<
    string,
    { kind: string; label: string; settings: Record<string, unknown> } | undefined
  >;
  /** Preserved .code-profile slots from import (snippets/tasks/extensions/globalState/extra). */
  codeProfile?: Record<string, unknown> | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Export a Dockflow profile as a VS Code `.code-profile` document
 * (plan vscode-format-extended §5): settings snapshot and keybinding
 * overrides go in the native VS Code slots as JSONC text, everything
 * Dockflow-only (layer stack + layer documents) in `dockflow`, and
 * slots preserved from an earlier import re-export verbatim.
 */
export function codeProfileFromProfile(
  profile: ProfileFolderLike,
  settingsSnapshot: Record<string, unknown> = {},
  isMac = false,
): CodeProfile {
  const preserved = profile.codeProfile ?? {};
  const overridesRaw = profile.layers.keybindings?.settings['keybindings.overrides'];
  const overrides: Record<string, string> = {};
  if (isRecord(overridesRaw)) {
    for (const [command, chord] of Object.entries(overridesRaw)) {
      if (typeof chord === 'string') overrides[command] = chord;
    }
  }
  const whenRaw = profile.layers.keybindings?.settings['keybindings.whenClauses'];
  const whenClauses: Record<string, string> = {};
  if (isRecord(whenRaw)) {
    for (const [command, clause] of Object.entries(whenRaw)) {
      if (typeof clause === 'string') whenClauses[command] = clause;
    }
  }
  const layers: Record<string, unknown> = {};
  for (const [kind, doc] of Object.entries(profile.layers)) {
    if (doc) layers[kind] = doc;
  }
  const { extra: preservedExtra, ...preservedSlots } = preserved;
  return {
    ...preservedSlots,
    name: profile.manifest.label,
    settings: `${JSON.stringify(settingsSnapshot, null, 2)}\n`,
    keybindings: serializeKeybindingsJson(
      { overrides, whenClauses },
      { stack: {}, defaults: {}, effectiveWhenClauses: whenClauses },
      isMac,
    ),
    dockflow: {
      formatVersion: 1,
      id: profile.manifest.id,
      description: profile.manifest.description,
      extends: profile.manifest.extends,
      stack: profile.manifest.stack,
      layers,
    },
    extra: isRecord(preservedExtra) ? preservedExtra : {},
  } as CodeProfile;
}
