/**
 * Language-pack types (PLAN rows 75/77): VS Code-shaped pack container
 * (.agents/requirements/language-pack-format.md §1.1/§3) with the Dockflow
 * extension block. `messageFormat: 'icu'` packs carry ICU MessageFormat
 * strings in `translations/dockflow.icu.json`; `'vscode'` packs carry
 * `{name}`-placeholder strings in `*.i18n.json` contents modules.
 * Form follows function.
 */

export type LanguagePackMessageFormat = 'vscode' | 'icu';

export interface LanguagePackLocalization {
  languageId: string;
  languageName: string;
  localizedLanguageName: string;
  translations: { id: string; path: string }[];
  minimalTranslations?: Record<string, string>;
}

export interface LanguagePackManifest {
  name: string;
  displayName?: string;
  description?: string;
  publisher: string;
  version: string;
  engines?: Record<string, string>;
  categories?: string[];
  contributes: { localizations: LanguagePackLocalization[] };
  dockflow?: {
    localization?: {
      formatVersion?: number;
      sourceLocale?: string;
      direction?: 'ltr' | 'rtl';
      fallback?: string[];
      messageFormat?: LanguagePackMessageFormat;
      /** ICU extension file, referenced only from here (plan §3). */
      icuPath?: string;
      authors?: { name: string; role?: string }[];
      license?: string;
      /** Canonical payload namespaces (row 75). */
      namespaces?: string[];
      /** Distribution: canonical update URL for this pack. */
      updateUrl?: string;
    };
  };
  /** Unknown fields ride along losslessly (plan §6.3). */
  [key: string]: unknown;
}

/** One installed/imported pack: manifest + flattened message map per language. */
export interface LanguagePack {
  manifest: LanguagePackManifest;
  /** languageId -> message key -> raw message (vscode or ICU per format). */
  messages: Record<string, Record<string, string>>;
  messageFormat: LanguagePackMessageFormat;
  /** Non-Dockflow translation files (e.g. a real VS Code pack's
   * `vscode` id), preserved verbatim per language/translation id and
   * re-exported losslessly (plan §6.1); never merged into `messages`. */
  foreignMessages?: Record<string, Record<string, Record<string, string>>>;
  /** package.nls strings per locale ('' = package.nls.json source). */
  manifestStrings?: Record<string, Record<string, string>>;
  /** Where the pack came from: file name, URL, or 'built-in'. */
  source: string;
  installedAt: number;
  enabled: boolean;
}

export interface LanguagePackValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  /** Per-language coverage against the supplied catalogue keys. */
  coverage: Record<string, { translated: number; total: number; percent: number }>;
}
