import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { convertColorCustomizations } from './convert-color-customizations';
import { parseJsonc } from './parse-jsonc';

/**
 * VS Code `settings.json` → Dockflow settings patch (UX §1 import,
 * contract .agents/notes/plans/import-migrate.md). Pure: the caller
 * previews `mapped`/`skipped`, applies `patch`, and undoes by
 * restoring the prior values of the patch keys.
 */

export interface VscodeSettingsImport {
  /** Dockflow settings patch ready for updateSettingsValues. */
  patch: Record<string, unknown>;
  /** One line per applied key, for the preview. */
  mapped: { from: string; to: string; value: unknown }[];
  /** Keys not applied, each with the reason shown in the preview. */
  skipped: { key: string; reason: string }[];
}

/** VS Code key → Dockflow key where the names differ. */
const RENAMED: Record<string, string> = {
  'editor.minimap.enabled': 'editor.minimap',
  'editor.stickyScroll.enabled': 'editor.stickyScroll',
  'editor.bracketPairColorization.enabled': 'editor.bracketPairColorization',
  'editor.guides.indentation': 'editor.guidesIndentation',
  'editor.guides.bracketPairs': 'editor.guidesBracketPairs',
  'editor.inlineSuggest.enabled': 'editor.inlineSuggestEnabled',
  'editor.unicodeHighlight.ambiguousCharacters': 'editor.unicodeHighlightAmbiguous',
  'editor.unicodeHighlight.invisibleCharacters': 'editor.unicodeHighlightInvisible',
  'breadcrumbs.enabled': 'breadcrumbs.enabled',
  'terminal.integrated.fontSize': 'terminal.fontSize',
  'terminal.integrated.cursorStyle': 'terminal.cursorStyle',
  'terminal.integrated.cursorBlinking': 'terminal.cursorBlink',
  'terminal.integrated.scrollback': 'terminal.scrollback',
  'workbench.tree.indent': 'workbench.treeIndent',
  'workbench.tree.renderIndentGuides': 'workbench.treeRenderIndentGuides',
  'workbench.tree.expandMode': 'workbench.treeExpandMode',
  'workbench.list.horizontalScrolling': 'workbench.listHorizontalScrolling',
  'workbench.list.keyboardNavigation': 'workbench.listKeyboardNavigation',
  'window.menuBarVisibility': 'window.menuBarVisibility',
  'window.commandCenter': 'window.commandCenter',
  'window.titleBarStyle': 'window.titleBarStyle',
  'git.autofetch': 'git.autofetch',
  'files.autoSave': 'files.autoSave',
  'files.autoSaveDelay': 'files.autoSaveDelay',
  'files.trimTrailingWhitespace': 'files.trimTrailingWhitespace',
  'files.insertFinalNewline': 'files.insertFinalNewline',
  'files.eol': 'files.eol',
  'files.encoding': 'files.encoding',
  'explorer.confirmDelete': 'explorer.confirmDelete',
  'explorer.confirmDragAndDrop': 'explorer.confirmDragAndDrop',
  'explorer.compactFolders': 'explorer.compactFolders',
  'search.useIgnoreFiles': 'search.useIgnoreFiles',
  'search.followSymlinks': 'search.followSymlinks',
  'search.smartCase': 'search.smartCase',
};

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
  } catch {
    return null;
  }
  if (!isRecord(doc)) return null;
  // A theme document is not a settings document; the caller routes it
  // to the theme conversion instead.
  if (isRecord(doc.colors)) return null;

  const patch: Record<string, unknown> = {};
  const mapped: VscodeSettingsImport['mapped'] = [];
  const skipped: VscodeSettingsImport['skipped'] = [];

  for (const [key, value] of Object.entries(doc)) {
    if (key === 'workbench.colorTheme') {
      skipped.push({
        key,
        reason: 'theme name only — import the theme JSON file to bring its colours',
      });
      continue;
    }
    if (key === 'workbench.colorCustomizations' && isRecord(value)) {
      const converted = convertColorCustomizations(value, current);
      if (!converted) {
        skipped.push({ key, reason: 'no recognised colour keys' });
      } else {
        patch['appearance.themeVars'] = converted.themeVars;
        mapped.push({ from: key, to: 'appearance.themeVars', value: converted.label });
      }
      continue;
    }
    // Language-scoped overrides ([typescript] etc.) have no Dockflow
    // equivalent yet.
    if (key.startsWith('[')) {
      skipped.push({ key, reason: 'language-scoped overrides are not imported' });
      continue;
    }
    const target = RENAMED[key] ?? (key in SETTING_DEFAULTS ? key : null);
    if (!target) {
      skipped.push({ key, reason: 'no Dockflow equivalent' });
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
      skipped.push({ key, reason: `value does not match ${target}` });
      continue;
    }
    patch[target] = coerced;
    mapped.push({ from: key, to: target, value: coerced });
  }

  return { patch, mapped, skipped };
}
