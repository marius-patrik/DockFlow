/**
 * Language-pack distribution export (PLAN row 77, plan §6.3). Any
 * installed pack exports as a standards-valid `.vsix` — VS Code layout
 * `extension/package.json` with `contributes.localizations`, one
 * translation file per language (Microsoft i18n `contents` shape, or the
 * ICU extension file for ICU packs), `package.nls.json` for its own
 * name, and a README. Unknown manifest fields ride along losslessly, so
 * export → import round-trips messages and metadata.
 * Form follows function.
 */

import { localeDirection } from '../layout-direction/locale-direction';
import { zipFiles } from '../zip-files';
import { buildCanonicalPayload } from './build-canonical-payload';
import { canonicalNamespaces } from './canonical-namespaces';
import type { LanguagePack } from './language-pack-types';

export interface ExportLanguagePackOptions {
  /** `canonical` (default, row 75): contents modules by namespace.
   * `flat`: one `dockflow/shell` module. From `general.languagePackPayload`. */
  payload?: 'canonical' | 'flat';
}

/** Serialise a pack to `.vsix` bytes (a zip Blob). */
export function exportLanguagePack(
  pack: LanguagePack,
  options: ExportLanguagePackOptions = {},
): Blob {
  const files: Record<string, string> = {};
  const manifest = structuredClone(pack.manifest);
  const localizations = manifest.contributes.localizations.map((localization) => {
    const messages = pack.messages[localization.languageId] ?? {};
    if (pack.messageFormat === 'icu') {
      const icuPath = 'translations/dockflow.icu.json';
      files[`extension/${icuPath}`] = JSON.stringify(pack.messages, null, 2);
      manifest.dockflow = {
        ...manifest.dockflow,
        localization: {
          ...manifest.dockflow?.localization,
          formatVersion: 1,
          messageFormat: 'icu',
          icuPath: `./${icuPath}`,
        },
      };
      return {
        ...localization,
        translations: [{ id: 'dockflow.dockflow', path: `./${icuPath}` }],
      };
    }
    const path = `translations/${localization.languageId}.i18n.json`;
    files[`extension/${path}`] = JSON.stringify(
      options.payload === 'flat'
        ? {
            '': ['Dockflow language pack. Edit freely; reinstall to apply.'],
            contents: { 'dockflow/shell': messages },
          }
        : buildCanonicalPayload(messages),
      null,
      2,
    );
    if (options.payload !== 'flat') {
      manifest.dockflow = {
        ...manifest.dockflow,
        localization: {
          ...manifest.dockflow?.localization,
          formatVersion: 1,
          messageFormat: pack.messageFormat,
          namespaces: canonicalNamespaces(messages),
        },
      };
    }
    const translations = [{ id: 'dockflow.dockflow', path: `./${path}` }];
    // Foreign translation files ride back out verbatim (plan §6.1).
    for (const [id, foreign] of Object.entries(
      pack.foreignMessages?.[localization.languageId] ?? {},
    )) {
      const foreignPath = `translations/${id}.${localization.languageId}.i18n.json`;
      files[`extension/${foreignPath}`] = JSON.stringify(
        { '': ['Preserved from the imported pack.'], contents: { [id]: foreign } },
        null,
        2,
      );
      translations.push({ id, path: `./${foreignPath}` });
    }
    // bundle.l10n.<locale>.json (plan §1.2): the same strings in the
    // VS Code runtime authoring format, keyed by stable id.
    files[`extension/l10n/bundle.l10n.${localization.languageId}.json`] = JSON.stringify(
      messages,
      null,
      2,
    );
    return { ...localization, translations };
  });
  manifest.contributes = { ...manifest.contributes, localizations };
  // Direction rides in the manifest (plan §3): a declared value is
  // preserved losslessly; an absent one is stamped from the locale
  // ids when every localization agrees, so the exported pack states
  // its direction instead of leaving importers to derive it.
  if (!manifest.dockflow?.localization?.direction) {
    const derived = new Set(localizations.map((entry) => localeDirection(entry.languageId)));
    const [direction] = derived;
    if (derived.size === 1 && direction) {
      manifest.dockflow = {
        ...manifest.dockflow,
        localization: { ...manifest.dockflow?.localization, direction },
      };
    }
  }
  if (pack.messageFormat !== 'icu') manifest.l10n = './l10n';
  files['extension/package.json'] = JSON.stringify(manifest, null, 2);
  files['extension/package.nls.json'] = JSON.stringify(
    pack.manifestStrings?.[''] ?? {
      displayName: manifest.displayName ?? manifest.name,
      description: manifest.description ?? '',
    },
    null,
    2,
  );
  for (const [locale, strings] of Object.entries(pack.manifestStrings ?? {})) {
    if (!locale) continue;
    files[`extension/package.nls.${locale}.json`] = JSON.stringify(strings, null, 2);
  }
  const languages = localizations
    .map((entry) => `- ${entry.localizedLanguageName} (${entry.languageId})`)
    .join('\n');
  files['extension/README.md'] =
    `# ${manifest.displayName ?? manifest.name}\n\n` +
    `Language pack by ${manifest.publisher}, version ${manifest.version}.\n\n${languages}\n`;
  return zipFiles(files);
}
