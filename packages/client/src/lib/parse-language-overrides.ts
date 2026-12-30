import { LANGUAGE_NAMES } from './editor-status';

/**
 * Per-file language-mode overrides (`editor.languageOverrides`, path ->
 * Monaco language id), set from the status-bar language picker. Stored
 * as a settings extra so they persist per account like VS Code's
 * files.associations; unknown shapes read as no overrides.
 */
export function parseLanguageOverrides(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const overrides: Record<string, string> = {};
  for (const [path, language] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof language === 'string' && language in LANGUAGE_NAMES && path.length <= 1024) {
      overrides[path] = language;
    }
  }
  return overrides;
}
