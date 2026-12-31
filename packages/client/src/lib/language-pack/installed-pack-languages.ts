import type { LanguagePack } from './language-pack-types';

/** Languages offered by enabled installed packs, for the language menu. */
export function installedPackLanguages(packs: LanguagePack[]): { code: string; label: string }[] {
  const byCode = new Map<string, string>();
  for (const pack of packs) {
    if (!pack.enabled) continue;
    for (const localization of pack.manifest.contributes.localizations) {
      byCode.set(localization.languageId, localization.localizedLanguageName);
    }
  }
  return [...byCode.entries()].map(([code, label]) => ({ code, label }));
}
