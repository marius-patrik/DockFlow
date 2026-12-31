import { useEffect, useState } from 'react';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { importLanguagePack } from '@/lib/language-pack/import-language-pack';
import { installLanguagePack } from '@/lib/language-pack/install-language-pack';
import { installedPackLanguages } from '@/lib/language-pack/installed-pack-languages';
import { loadLanguagePacks } from '@/lib/language-pack/load-language-packs';
import { sourceCatalogueOptions } from '@/lib/language-pack/source-catalogue-options';
import { useSetting } from '@/lib/use-setting';
import { LANGUAGES } from './LanguageMenu';

/** Built-in locales plus every language an installed pack offers. */
export function useAvailableLanguages(): { code: string; label: string }[] {
  const [packLanguages, setPackLanguages] = useState(() =>
    installedPackLanguages(loadLanguagePacks()),
  );
  const autoUpdate = useSetting<boolean>('general.languagePackAutoUpdate');
  useEffect(() => {
    if (autoUpdate) {
      for (const pack of loadLanguagePacks()) {
        const updateUrl = pack.manifest.dockflow?.localization?.updateUrl;
        if (!updateUrl) continue;
        void fetch(updateUrl)
          .then(async (response) => {
            if (!response.ok) return;
            const fresh = await importLanguagePack(
              await response.blob(),
              updateUrl,
              await sourceCatalogueOptions(),
            );
            if (fresh.manifest.version !== pack.manifest.version) {
              installLanguagePack(fresh);
              window.dispatchEvent(new Event('dockflow-language-packs-changed'));
            }
          })
          .catch((error) => {
            ignoreCaughtError(
              'auto-update language pack',
              error,
              'a failed background update keeps the installed pack',
            );
          });
      }
    }
    const refresh = () => setPackLanguages(installedPackLanguages(loadLanguagePacks()));
    window.addEventListener('dockflow-language-packs-changed', refresh);
    return () => window.removeEventListener('dockflow-language-packs-changed', refresh);
  }, [autoUpdate]);
  const merged = new Map<string, string>(LANGUAGES.map((entry) => [entry.code, entry.label]));
  for (const entry of packLanguages) merged.set(entry.code, entry.label);
  return [...merged.entries()].map(([code, label]) => ({ code, label }));
}
