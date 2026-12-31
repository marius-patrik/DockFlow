import { useTranslation } from 'react-i18next';
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/toast';
import { ensureLanguage, refreshLanguagePacks } from '@/i18n';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { flattenTranslations, type TranslationTree } from '@/lib/i18n-parity/flatten-translations';
import { buildTranslationReportUrl } from '@/lib/i18n-polish/build-translation-report-url';
import { translationContributionUrl } from '@/lib/i18n-polish/translation-contribution-url';
import { exportLanguagePack } from '@/lib/language-pack/export-language-pack';
import { importLanguagePack } from '@/lib/language-pack/import-language-pack';
import { installLanguagePack } from '@/lib/language-pack/install-language-pack';
import type { LanguagePack } from '@/lib/language-pack/language-pack-types';
import { loadLanguagePacks } from '@/lib/language-pack/load-language-packs';
import { removeLanguagePack } from '@/lib/language-pack/remove-language-pack';
import { setLanguagePackEnabled } from '@/lib/language-pack/set-language-pack-enabled';
import { sourceCatalogueOptions } from '@/lib/language-pack/source-catalogue-options';
import { useSetting } from '@/lib/use-setting';
import { LANGUAGES } from './LanguageMenu';
import { useChangeLanguage } from './LanguageMenu-use-change-language';

/** Community translation flow (UX §19): report a string or contribute. */
export function TranslationFlowItems() {
  const { t, i18n } = useTranslation();
  const sourceUrl = useSetting<string>('general.languagePackSourceUrl');
  const payload = useSetting<string>('general.languagePackPayload');
  const installedPacks = loadLanguagePacks();
  const exportPack = (pack: (typeof installedPacks)[number]) => {
    const blob = exportLanguagePack(pack, {
      payload: payload === 'flat' ? 'flat' : 'canonical',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${pack.manifest.name}-${pack.manifest.version}.vsix`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const changeLanguage = useChangeLanguage();
  const open = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');
  const install = async (blob: Blob, source: string) => {
    try {
      // Validate against the English source catalogue (coverage,
      // placeholder inventory) and harvest l10n source-as-key files.
      const pack = await importLanguagePack(blob, source, await sourceCatalogueOptions());
      installLanguagePack(pack);
      window.dispatchEvent(new Event('dockflow-language-packs-changed'));
      const languageId = pack.manifest.contributes.localizations[0]?.languageId ?? 'en';
      toast.success(
        t('languageMenu.packInstalled', { name: pack.manifest.name, language: languageId }),
      );
      changeLanguage(languageId);
      await ensureLanguage(languageId);
    } catch (error) {
      toast.error(
        t('languageMenu.packFailed', {
          reason: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  };
  // Runtime-editable locale files, compile-free (row 85): export the
  // active built-in locale as a pack, edit its JSON, reinstall it.
  const exportBuiltin = async () => {
    const code = ['en', 'cs', 'sk'].includes(i18n.language) ? i18n.language : 'en';
    const bundle =
      code === 'cs'
        ? (await import('@/i18n/cs')).default
        : code === 'sk'
          ? (await import('@/i18n/sk')).default
          : (await import('@/i18n/en')).default;
    const label = LANGUAGES.find((entry) => entry.code === code)?.label ?? code;
    const pack: LanguagePack = {
      manifest: {
        name: `dockflow-language-pack-${code}`,
        displayName: label,
        publisher: 'dockflow',
        version: '0.1.0',
        engines: { vscode: '^1.90.0', dockflow: '>=0.1.0' },
        categories: ['Language Packs'],
        contributes: {
          localizations: [
            {
              languageId: code,
              languageName: label,
              localizedLanguageName: label,
              translations: [{ id: 'dockflow.dockflow', path: `./translations/${code}.i18n.json` }],
            },
          ],
        },
        dockflow: { localization: { formatVersion: 1, messageFormat: 'vscode' } },
      },
      messages: { [code]: flattenTranslations(bundle as TranslationTree) },
      messageFormat: 'vscode',
      source: 'built-in',
      installedAt: Date.now(),
      enabled: true,
    };
    exportPack(pack);
  };
  const installFromSource = () => {
    if (sourceUrl?.trim()) {
      void fetch(sourceUrl)
        .then(async (response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          await install(await response.blob(), sourceUrl);
        })
        .catch((error: unknown) =>
          toast.error(
            t('languageMenu.packFailed', {
              reason: error instanceof Error ? error.message : String(error),
            }),
          ),
        );
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.vsix,.zip,.i18n.json,.icu.json,.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) void install(file, file.name);
    };
    input.click();
  };
  return (
    <>
      <DropdownMenuItem onClick={installFromSource}>
        {t('languageMenu.installPack')}
      </DropdownMenuItem>
      {installedPacks.map((pack) => {
        const id = `${pack.manifest.publisher}.${pack.manifest.name}`;
        const changed = () => window.dispatchEvent(new Event('dockflow-language-packs-changed'));
        return (
          <DropdownMenuSub key={id}>
            <DropdownMenuSubTrigger>{pack.manifest.name}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem onClick={() => exportPack(pack)}>
                {t('languageMenu.exportPack', { name: pack.manifest.name })}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  setLanguagePackEnabled(id, !pack.enabled);
                  changed();
                  fireAndForget(
                    'refresh language packs after enable/disable',
                    refreshLanguagePacks(Object.keys(pack.messages)),
                  );
                }}
              >
                {t(pack.enabled ? 'languageMenu.disablePack' : 'languageMenu.enablePack', {
                  name: pack.manifest.name,
                })}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  removeLanguagePack(id);
                  changed();
                  fireAndForget(
                    'refresh language packs after remove',
                    refreshLanguagePacks(Object.keys(pack.messages)),
                  );
                }}
              >
                {t('languageMenu.removePack', { name: pack.manifest.name })}
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        );
      })}
      <DropdownMenuItem onClick={() => void exportBuiltin()}>
        {t('languageMenu.exportBuiltin', { language: i18n.language })}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => open(buildTranslationReportUrl({ locale: i18n.language }))}>
        {t('languageMenu.reportIssue')}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => open(translationContributionUrl(i18n.language))}>
        {t('languageMenu.contribute')}
      </DropdownMenuItem>
    </>
  );
}
