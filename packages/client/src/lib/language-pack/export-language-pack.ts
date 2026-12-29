/**
 * Language-pack distribution export (PLAN row 77, plan §6.3): any
 * installed pack exports as a standards-valid `.vsix` — VS Code layout
 * `extension/package.json` with `contributes.localizations`, one
 * translation file per language (Microsoft i18n `contents` shape, or the
 * ICU extension file for ICU packs), `package.nls.json` for its own
 * name, and a README. Unknown manifest fields ride along losslessly, so
 * export → import round-trips messages and metadata.
 * Form follows function.
 */

import { zipFiles } from '../profile-zip';
import type { LanguagePack } from './language-pack-types';

/** Serialise a pack to `.vsix` bytes (a zip Blob). */
export function exportLanguagePack(pack: LanguagePack): Blob {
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
      {
        '': ['Dockflow language pack. Edit freely; reinstall to apply.'],
        contents: { 'dockflow/shell': messages },
      },
      null,
      2,
    );
    return { ...localization, translations: [{ id: 'dockflow.dockflow', path: `./${path}` }] };
  });
  manifest.contributes = { ...manifest.contributes, localizations };
  files['extension/package.json'] = JSON.stringify(manifest, null, 2);
  files['extension/package.nls.json'] = JSON.stringify(
    {
      displayName: manifest.displayName ?? manifest.name,
      description: manifest.description ?? '',
    },
    null,
    2,
  );
  const languages = localizations
    .map((entry) => `- ${entry.localizedLanguageName} (${entry.languageId})`)
    .join('\n');
  files['extension/README.md'] =
    `# ${manifest.displayName ?? manifest.name}\n\n` +
    `Language pack by ${manifest.publisher}, version ${manifest.version}.\n\n${languages}\n`;
  return zipFiles(files);
}
