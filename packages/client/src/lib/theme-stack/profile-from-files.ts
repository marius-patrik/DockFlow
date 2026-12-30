import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { parseYaml } from '@/lib/parse-yaml';
import { parseItermColors } from '@/lib/theme-import/parse-iterm-colors';
import { parseWindowsTerminalScheme } from '@/lib/theme-import/parse-windows-terminal-scheme';
import { parseWindowsTheme } from '@/lib/theme-import/parse-windows-theme';
import { parseZedTheme } from '@/lib/theme-import/parse-zed-theme';
import { importedThemeProfile } from './imported-theme-profile';
import { isRecord } from './is-record';
import { parseProfileFolder } from './parse-profile-folder';
import { type ProfileFolder, THEME_LAYER_KINDS } from './part-01';
import { vscodeThemeProfile } from './vscode-theme-profile';

/** Parse imported folder files (name -> text) into a profile folder. */
export function profileFromFiles(files: Record<string, string>): ProfileFolder | null {
  const byBase = new Map<string, string>();
  for (const [name, text] of Object.entries(files)) {
    byBase.set(name.split('/').pop()?.toLowerCase() ?? name, text);
  }
  const parse = (stem: string): unknown => {
    const text = byBase.get(`${stem}.yaml`) ?? byBase.get(`${stem}.json`);
    if (!text) return null;
    try {
      return parseYaml(text);
    } catch (error) {
      ignoreCaughtError(
        'parse imported profile file',
        error,
        'an unparseable imported theme file contributes no profile layer',
      );
      return null;
    }
  };
  // Foreign theme files import as colour-only profiles, recognised by
  // content (.agents/notes/plans/styling-theme-import.md): VS Code colour theme
  // JSON, Zed theme family JSON, Windows Terminal scheme JSON, Windows
  // `.theme` INI, iTerm2 `.itermcolors` plist.
  const manifest = parse('profile');
  if (!manifest) {
    for (const [name, text] of Object.entries(files)) {
      try {
        const doc: unknown = JSON.parse(text);
        if (isRecord(doc) && isRecord(doc.colors)) {
          const vscode = vscodeThemeProfile(doc);
          // A colours document with no mapped vars must not block a
          // recognisable theme in another file of the same import.
          if (vscode) return vscode;
        }
        const zed = parseZedTheme(doc);
        if (zed) return importedThemeProfile(zed);
        // Windows Terminal: a bare scheme, a schemes array, or a
        // settings document carrying `schemes: [...]` (first valid).
        const candidates: unknown[] = Array.isArray(doc)
          ? doc
          : isRecord(doc) && Array.isArray(doc.schemes)
            ? doc.schemes
            : [doc];
        for (const candidate of candidates) {
          const scheme = parseWindowsTerminalScheme(candidate);
          if (scheme) return importedThemeProfile(scheme);
        }
      } catch {
        // not JSON; keep looking
      }
      const windows = parseWindowsTheme(text);
      if (windows) return importedThemeProfile(windows);
      const stem = name
        .split('/')
        .pop()
        ?.replace(/\.[^.]+$/, '');
      const iterm = parseItermColors(text, stem);
      if (iterm) return importedThemeProfile(iterm);
    }
    return null;
  }
  return parseProfileFolder({
    manifest,
    layers: Object.fromEntries(THEME_LAYER_KINDS.map((kind) => [kind, parse(kind)])),
  });
}
