import { parseKeybindingsJson } from '@dockflow/lib/keybindings-json/parse-keybindings-json';
import type { ProfileFolderLike } from '@dockflow/plugin-code/functions/code-profile/code-profile-from-profile';
import { codeProfileSettings } from '@dockflow/plugin-code/functions/code-profile/code-profile-settings';
import type { CodeProfile } from '@dockflow/plugin-code/functions/code-profile/code-profile-types';

export interface CodeProfileImport {
  profile: ProfileFolderLike;
  /** Settings snapshot for the profile bucket (flat dotted keys). */
  settings: Record<string, unknown>;
  notes: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function slug(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'imported-profile';
}

/**
 * Import a `.code-profile` as a Dockflow profile (plan §5): a Dockflow
 * export restores its layer stack from `dockflow`; a plain VS Code
 * profile becomes a keybindings layer from its keybindings slot plus
 * a settings snapshot. Snippets/tasks/extensions/globalState and
 * unknown keys are preserved on the profile for lossless re-export
 * and named in the import notes — never silently dropped.
 */
export function profileFromCodeProfile(codeProfile: CodeProfile): CodeProfileImport {
  const notes: string[] = [];
  const dockflow = isRecord(codeProfile.dockflow) ? codeProfile.dockflow : {};
  const settings = codeProfileSettings(codeProfile);
  if (settings === null) notes.push('Settings slot is malformed JSONC; kept raw, not applied.');

  const preserved: Record<string, unknown> = {};
  for (const slot of ['snippets', 'tasks', 'extensions', 'globalState'] as const) {
    if (codeProfile[slot] !== undefined) {
      preserved[slot] = codeProfile[slot];
      notes.push(`${slot} preserved for re-export (no Dockflow consumer yet).`);
    }
  }
  if (Object.keys(codeProfile.extra).length > 0) preserved.extra = codeProfile.extra;

  const layers: ProfileFolderLike['layers'] = {};
  if (isRecord(dockflow.layers)) {
    for (const [kind, doc] of Object.entries(dockflow.layers)) {
      if (isRecord(doc) && isRecord(doc.settings)) {
        layers[kind] = {
          kind,
          label: typeof doc.label === 'string' ? doc.label : kind,
          settings: doc.settings,
        };
      }
    }
  }
  if (!layers.keybindings && codeProfile.keybindings !== undefined) {
    const parsed = parseKeybindingsJson(codeProfile.keybindings, new Set());
    const overrides: Record<string, string> = {};
    const whenClauses: Record<string, string> = {};
    for (const entry of parsed.entries) {
      overrides[entry.commandId] = entry.remove ? '' : entry.binding;
      if (entry.hasWhenClause) whenClauses[entry.commandId] = entry.whenClause;
    }
    if (parsed.errors.length > 0) {
      notes.push(`Keybindings slot has ${parsed.errors.length} error(s); valid entries applied.`);
    }
    layers.keybindings = {
      kind: 'keybindings',
      label: `${codeProfile.name} keybindings`,
      settings: { 'keybindings.overrides': overrides, 'keybindings.whenClauses': whenClauses },
    };
  }

  const stack = Array.isArray(dockflow.stack)
    ? dockflow.stack.filter((kind): kind is string => typeof kind === 'string' && !!layers[kind])
    : Object.keys(layers);
  const id =
    typeof dockflow.id === 'string' && /^[a-z0-9][a-z0-9-_]*$/i.test(dockflow.id)
      ? dockflow.id
      : slug(codeProfile.name);
  return {
    profile: {
      manifest: {
        id,
        label: codeProfile.name,
        description: typeof dockflow.description === 'string' ? dockflow.description : undefined,
        extends: typeof dockflow.extends === 'string' ? dockflow.extends : undefined,
        stack: stack.length > 0 ? stack : Object.keys(layers),
      },
      layers,
      codeProfile: preserved,
    },
    settings: settings ?? {},
    notes,
  };
}
