import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { vscodeKeyForDockflowKey } from './vscode-settings-key-map';

/**
 * Dockflow settings → VS Code `settings.json` (contract
 * .agents/requirements/vscode-format-extended.md §3). VS Code keys
 * keep their names, renamed keys map back through the shared
 * table, Dockflow-only keys travel under `dockflow.*`, and keys
 * preserved from an earlier import (unknown/extension/language
 * blocks) re-export verbatim — import → export is lossless.
 * Only values differing from their default export by default
 * (a readable file, like VS Code's own); `includeDefaults`
 * exports the full record. Pure: the caller downloads `text`.
 */
export interface VscodeSettingsExport {
  /** The `settings.json` document text (JSON, 2-space indent). */
  text: string;
  /** The document as data, for preview/tests. */
  document: Record<string, unknown>;
  /** Keys exported under their VS Code name. */
  exported: string[];
  /** Keys exported under the `dockflow.*` namespace. */
  dockflowNamespaced: string[];
  /** Preserved import keys re-exported verbatim. */
  preserved: string[];
}

export interface SerializeVscodeSettingsOptions {
  /** Omit values equal to the Dockflow default (readable file). */
  omitDefaults?: boolean | undefined;
  /** Unknown keys kept from import, re-exported verbatim. */
  preserved?: Record<string, unknown> | undefined;
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Dockflow value shape → the shape VS Code writes for that key. */
function exportValue(dockflowKey: string, value: unknown): unknown {
  if (dockflowKey === 'editor.rulers' && Array.isArray(value)) {
    return value.map((entry) => {
      const column = Number(entry);
      return Number.isFinite(column) ? column : entry;
    });
  }
  return value;
}

export function serializeVscodeSettings(
  values: Record<string, unknown>,
  options: SerializeVscodeSettingsOptions = {},
): VscodeSettingsExport {
  const document: Record<string, unknown> = {};
  const exported: string[] = [];
  const dockflowNamespaced: string[] = [];
  for (const key of Object.keys(values).sort()) {
    if (!(key in SETTING_DEFAULTS)) continue;
    const value = values[key];
    if (value === undefined) continue;
    if (options.omitDefaults && sameValue(value, SETTING_DEFAULTS[key])) continue;
    const vscodeKey = vscodeKeyForDockflowKey(key);
    document[vscodeKey] = exportValue(key, value);
    if (vscodeKey.startsWith('dockflow.')) dockflowNamespaced.push(vscodeKey);
    else exported.push(vscodeKey);
  }
  const preserved: string[] = [];
  for (const [key, value] of Object.entries(options.preserved ?? {})) {
    if (key in document) continue;
    document[key] = value;
    preserved.push(key);
  }
  const sorted = Object.fromEntries(
    Object.entries(document).sort(([a], [b]) => a.localeCompare(b)),
  );
  return {
    text: `${JSON.stringify(sorted, null, 2)}\n`,
    document: sorted,
    exported: exported.sort(),
    dockflowNamespaced: dockflowNamespaced.sort(),
    preserved: preserved.sort(),
  };
}
