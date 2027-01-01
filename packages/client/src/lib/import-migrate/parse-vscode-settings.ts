import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { convertColorCustomizations } from './convert-color-customizations';
import { parseJsonc } from './parse-jsonc';
import { VSCODE_TO_DOCKFLOW_KEYS } from './vscode-settings-key-map';

/**
 * VS Code `settings.json` → Dockflow settings patch (UX §1 import,
 * contracts .agents/requirements/import-migrate.md and
 * vscode-format-extended.md §3). Pure: the caller previews
 * `mapped`/`skipped`, applies `patch`, and undoes by restoring
 * the prior values of the patch keys. Keys Dockflow cannot apply
 * (unknown/extension keys, language blocks, theme pointer) are
 * kept verbatim in `preserved` so a later export re-emits them
 * unchanged — nothing is dropped. Dockflow's own `dockflow.*`
 * export namespace imports back to the Dockflow key.
 */

export interface VscodeSettingsImport {
  /** Dockflow settings patch ready for updateSettingsValues. */
  patch: Record<string, unknown>;
  /** One line per applied key, for the preview. */
  mapped: { from: string; to: string; value: unknown }[];
  /** Keys not applied, each with the reason shown in the preview. */
  skipped: { key: string; reason: string }[];
  /** Unapplied keys kept verbatim for lossless re-export. */
  preserved: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Same primitive shape as the Dockflow default for that key. */
function typeMatches(key: string, value: unknown): boolean {
  const fallback = SETTING_DEFAULTS[key];
  if (fallback === undefined) return false;
  if (Array.isArray(fallback)) return Array.isArray(value);
  return typeof value === typeof fallback;
}

export function parseVscodeSettings(
  text: string,
  current: Record<string, unknown>,
): VscodeSettingsImport | null {
  let doc: unknown;
  try {
    doc = parseJsonc(text);
  } catch (error) {
    ignoreCaughtError(
      'parse vscode settings',
      error,
      'malformed settings text imports as nothing rather than a partial import',
    );
    return null;
  }
  if (!isRecord(doc)) return null;
  // A theme document is not a settings document; the caller routes it
  // to the theme conversion instead.
  if (isRecord(doc.colors)) return null;

  const patch: Record<string, unknown> = {};
  const mapped: VscodeSettingsImport['mapped'] = [];
  const skipped: VscodeSettingsImport['skipped'] = [];
  const preserved: Record<string, unknown> = {};
  const skip = (key: string, value: unknown, reason: string) => {
    skipped.push({ key, reason });
    preserved[key] = value;
  };

  for (const [key, value] of Object.entries(doc)) {
    if (key === 'workbench.colorTheme') {
      skip(key, value, 'theme name only — import the theme JSON file to bring its colours');
      continue;
    }
    if (key === 'workbench.colorCustomizations' && isRecord(value)) {
      const converted = convertColorCustomizations(value, current);
      if (!converted) {
        skip(key, value, 'no recognised colour keys');
      } else {
        patch['appearance.themeVars'] = converted.themeVars;
        mapped.push({ from: key, to: 'appearance.themeVars', value: converted.label });
        // The original block also travels verbatim: themeVars is
        // the applied view, this is the lossless source.
        preserved[key] = value;
      }
      continue;
    }
    // Language-scoped overrides ([typescript] etc.) have no Dockflow
    // equivalent yet; preserved verbatim for re-export.
    if (key.startsWith('[')) {
      skip(key, value, 'language-scoped overrides are preserved for export');
      continue;
    }
    const dockflowKey = key.startsWith('dockflow.') ? key.slice('dockflow.'.length) : null;
    const target =
      VSCODE_TO_DOCKFLOW_KEYS[key] ??
      (key in SETTING_DEFAULTS ? key : null) ??
      (dockflowKey && dockflowKey in SETTING_DEFAULTS ? dockflowKey : null);
    if (!target) {
      skip(key, value, 'no Dockflow equivalent — preserved for export');
      continue;
    }
    // A few VS Code values need coercion to the Dockflow shape.
    let coerced = value;
    if (target === 'editor.fontLigatures' && typeof value === 'string') {
      coerced = value !== 'false' && value !== '';
    }
    if (target === 'editor.rulers' && Array.isArray(value)) {
      coerced = value.map((entry) =>
        isRecord(entry) && typeof entry.column === 'number' ? String(entry.column) : String(entry),
      );
    }
    if (target === 'git.autofetch' && typeof value === 'string') {
      coerced = value === 'true';
    }
    if (!typeMatches(target, coerced)) {
      skip(key, value, `value does not match ${target}`);
      continue;
    }
    patch[target] = coerced;
    mapped.push({ from: key, to: target, value: coerced });
  }

  return { patch, mapped, skipped, preserved };
}
